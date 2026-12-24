"""The adjustable numbers: checked, read rarely, and changed with an audit entry."""

import os
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest
from sqlalchemy import Engine, event, text

from app.core.actor import Actor, acting_as
from app.core.db import transaction
from app.core.settings import KEYS, ConfigTable, Key
from app.core.settings.change import RefusedValueError, change
from tests.databases import CensusDatabase

OPERATOR = Actor("technical", label="synthetic.operator")
SERVER_FOLDER = Path(__file__).resolve().parents[2]


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


def test_the_migrations_seed_every_key_with_its_default(engine: Engine) -> None:
    with transaction(engine) as db:
        rows = db.execute(text("SELECT key, value, value_type FROM config")).all()
    assert {row.key: (row.value, row.value_type) for row in rows} == {
        name: (key.default, key.value_type) for name, key in KEYS.items()
    }


def test_a_change_is_seen_within_a_minute_and_read_once(engine: Engine) -> None:
    clock = Clock()
    table = ConfigTable(engine, clock)
    reads: list[str] = []
    event.listen(
        engine, "before_cursor_execute",
        lambda _connection, _cursor, statement, *_rest: reads.append(statement),
    )  # fmt: skip
    assert [table.integer("worker.poll_seconds") for _ in range(100)] == [5] * 100
    assert len(reads) == 1
    with acting_as(OPERATOR):
        assert change(engine, "worker.poll_seconds", 7) == 5
    clock.now = 59.9
    assert table.integer("worker.poll_seconds") == 5
    clock.now = 60.0
    assert table.integer("worker.poll_seconds") == 7


def test_nobody_waits_while_another_reads_the_table(
    engine: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = Clock()
    table = ConfigTable(engine, clock)
    assert table.integer("worker.poll_seconds") == 5
    reading, go_on = threading.Event(), threading.Event()

    def slow_read() -> dict[str, int]:
        reading.set()
        assert go_on.wait(10)
        return {"worker.poll_seconds": 7}

    monkeypatch.setattr(table, "_read", slow_read)
    clock.now = 60.0
    with ThreadPoolExecutor(1) as pool:
        reader = pool.submit(table.integer, "worker.poll_seconds")
        assert reading.wait(10)
        assert table.integer("worker.poll_seconds") == 5
        go_on.set()
        assert reader.result() == 7
    assert table.integer("worker.poll_seconds") == 7


def test_a_change_writes_one_audit_entry(engine: Engine) -> None:
    with acting_as(OPERATOR):
        change(engine, "worker.poll_seconds", 9)
        change(engine, "worker.poll_seconds", 9)
    with transaction(engine) as db:
        (row,) = db.execute(text("SELECT actor_label, action, detail FROM audit_event")).all()
        updated_by = db.execute(
            text("SELECT updated_by FROM config WHERE key = 'worker.poll_seconds'")
        ).scalar_one()
    assert tuple(row) == (
        "synthetic.operator",
        "config.changed",
        {"key": "worker.poll_seconds", "before": 5, "after": 9},
    )
    assert updated_by == "synthetic.operator"


def test_the_checkpoint_interval_moves_its_schedule(engine: Engine) -> None:
    with acting_as(OPERATOR):
        change(engine, "audit.checkpoint_seconds", 60)
    with transaction(engine) as db:
        seconds = db.execute(
            text("SELECT every_seconds FROM job_schedule WHERE name = 'audit.checkpoint'")
        ).scalar_one()
    assert seconds == 60


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("made.up", 1),
        ("worker.poll_seconds", 0),
        ("worker.poll_seconds", 61),
        ("worker.poll_seconds", "5"),
        ("worker.poll_seconds", True),
    ],
)
def test_a_wrong_value_changes_nothing(engine: Engine, name: str, value: int | str) -> None:
    with acting_as(OPERATOR), pytest.raises(RefusedValueError):
        change(engine, name, value)
    with transaction(engine) as db:
        assert db.execute(text("SELECT count(*) FROM audit_event")).scalar_one() == 0


def test_each_type_takes_only_its_own_values() -> None:
    number, yes, words = Key("n", 1, 0, 9), Key("b", default=True), Key("t", "a", 1, 3)
    values: tuple[object, ...] = (5, 10, False, "ab", "abcd", None, 1.5)
    accepted = [[key.accepts(value) for value in values] for key in (number, yes, words)]
    assert accepted == [
        [True, False, False, False, False, False, False],
        [False, False, True, False, False, False, False],
        [False, False, False, True, False, False, False],
    ]


def test_a_missing_or_wrong_row_is_not_complete(engine: Engine, database: CensusDatabase) -> None:
    table = ConfigTable(engine)
    assert table.complete()
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute("UPDATE config SET value = '\"x\"' WHERE key = 'worker.poll_seconds'")
        assert not table.complete()
        # The server goes on with what the code says, and is not ready.
        assert table.integer("worker.poll_seconds") == 5
        admin.execute("DELETE FROM config WHERE key = 'worker.poll_seconds'")
        assert not table.complete()


def run_command(database: CensusDatabase, *words: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # The words are written in this file.
        [sys.executable, "-m", "app.core.settings.change", *words],
        cwd=SERVER_FOLDER,
        env={
            "PATH": os.environ["PATH"],
            "DATABASE_URL_APP": database.app,
            "OPERATOR_ID": "synthetic.operator",
        },
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def test_the_command(database: CensusDatabase) -> None:
    changed = run_command(database, "worker.poll_seconds", "10")
    assert changed.returncode == 0
    assert "worker.poll_seconds: was 5, is 10" in changed.stdout
    refused = run_command(database, "worker.poll_seconds", "1000")
    assert refused.returncode == 2
    assert "from 1 to 60" in refused.stderr


def test_nobody_ends_the_pause_of_the_markers_by_hand(
    engine: Engine, database: CensusDatabase
) -> None:
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute("UPDATE config SET value = 'true' WHERE key = 'markers_paused'")
    refused = run_command(database, "markers_paused", "false")
    assert refused.returncode == 2
    assert "Only ops/sync/raise-epoch takes it back." in refused.stderr
    with transaction(engine) as db:
        paused = text("SELECT value FROM config WHERE key = 'markers_paused'")
        assert db.execute(paused).scalar_one() is True
        assert db.execute(text("SELECT count(*) FROM audit_event")).scalar_one() == 0


def test_the_audit_trail_can_name_every_key(engine: Engine) -> None:
    by_hand = {name: key for name, key in KEYS.items() if key.taken_back_by is None}
    assert KEYS.keys() - by_hand.keys() == {"markers_paused"}
    with acting_as(OPERATOR):
        for name, key in by_hand.items():
            changed: int | str
            if isinstance(key.default, str):
                changed = f"{key.default}-1"
            elif isinstance(key.default, bool):
                changed = not key.default
            else:
                changed = key.default + (1 if key.default < key.most else -1)
            assert change(engine, name, changed) == key.default
    with transaction(engine) as db:
        rows = db.execute(text("SELECT detail->>'key' FROM audit_event ORDER BY id")).scalars()
        assert list(rows) == list(by_hand)
