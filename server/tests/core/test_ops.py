"""The commands of the technical team."""

import json
import logging
import os
import sys
import uuid
from datetime import UTC, datetime
from typing import Any

import pytest
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions

from app.core.db import transaction
from app.core.ops.cli import main
from app.core.ops.runs import Run
from app.core.ops.status import read_status
from app.modules.sync.pause import WHAT_TO_DO, begin_pause
from app.modules.sync.resend import LOSS_FOUND_LATE, REASONS, WHEN_FOUND_LATE, Raised
from migrations.upgrade import known_revisions
from tests.conftest import STARTING_ENVIRONMENT
from tests.databases import CensusDatabase
from tests.sync.offsite import OFFSITE

OPERATOR = "synthetic.operator"


def run(monkeypatch: pytest.MonkeyPatch, *words: str, **settings: str) -> int:
    for name in list(os.environ):
        monkeypatch.delenv(name)
    for name, value in {**STARTING_ENVIRONMENT, "OPERATOR_ID": OPERATOR, **settings}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(sys, "argv", ["entry ops", *words])
    root = logging.getLogger()
    handlers, level = root.handlers, root.level
    try:
        return main()
    finally:
        # The command logs to its standard error, and this one is closed when the test ends.
        root.handlers = handlers
        root.setLevel(level)


def test_status_tells_numbers_and_names_the_operator(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    append_submissions(engine, seed=1, count=3)
    assert run(monkeypatch, "status", DATABASE_URL_APP=database.app) == 0
    told = json.loads(capsys.readouterr().out)
    assert told["schema_revision"] == known_revisions()[-1]
    assert (told["ledger_epoch"], told["ledger_head"]) == (1, 3)
    assert told["last_checkpoint_at"] is None
    assert told["connections_needed"] == 25
    assert told["connections_fit"] is True
    with engine.connect() as connection:
        used = connection.execute(
            text("SELECT actor_type, actor_label, action, detail FROM audit_event")
        ).one()
        payload = connection.execute(text("SELECT payload FROM submission LIMIT 1")).scalar_one()
    assert tuple(used) == ("technical", OPERATOR, "ops.used", {"command": "status"})
    # Every value it told is a number, a time, a code or a yes: nothing of a stored row.
    assert all(isinstance(value, int | str | None) for value in told.values())
    assert not any(str(value) in payload.decode() for value in told.values() if len(str(value)) > 4)


def test_status_says_what_to_do_about_a_pause(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """The numbers stay for a program to read, and the sentence is for a person."""

    def said() -> tuple[bool, bool]:
        assert run(monkeypatch, "status", DATABASE_URL_APP=database.app) == 0
        output = capsys.readouterr()
        return json.loads(output.out)["markers_paused"], f"{WHAT_TO_DO}\n" in output.err

    assert said() == (False, False)
    with transaction(engine) as db:
        assert begin_pause(db, epoch=1, by="synthetic")
    assert said() == (True, True)
    assert LOSS_FOUND_LATE in WHAT_TO_DO


def test_status_gives_the_last_run_of_each_kind(engine: Engine) -> None:
    append_submissions(engine, seed=1, count=1)
    with engine.begin() as connection:
        for minutes, kind, result in (
            (2, "nightly_copy", "verified"),
            (1, "nightly_copy", "failed"),
            (3, "restore_verify", "verified"),
        ):
            connection.execute(
                text("""
                    INSERT INTO backup_run (id, kind, environment, started_at, finished_at, result,
                                            checksum, manifest_key)
                    VALUES (gen_random_uuid(), :kind, 'test', now(),
                            now() - make_interval(mins => :minutes), :result, repeat('0', 64), 'm')
                """),
                {"kind": kind, "result": result, "minutes": minutes},
            )
    told = read_status(engine, pools=20)
    assert told["nightly_copy_result"] == "failed"
    assert told["restore_verify_result"] == "verified"
    assert told["nightly_copy_at"] > told["restore_verify_at"]


def test_status_says_when_the_pools_do_not_fit(engine: Engine) -> None:
    limit = read_status(engine, pools=0)["connection_limit"]
    assert read_status(engine, pools=limit - 5)["connections_fit"] is True
    assert read_status(engine, pools=limit - 4)["connections_fit"] is False


def test_a_command_without_an_operator_is_refused(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(monkeypatch, "status", OPERATOR_ID="") == 2
    assert "OPERATOR_ID is missing" in capsys.readouterr().err


def test_the_settings_check_names_what_is_missing_and_touches_nothing(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(monkeypatch, "settings", "check", OPERATOR_ID="") == 0
    assert run(monkeypatch, "settings", "check", IDENTIFIER_HASH_KEY="") == 2
    assert "IDENTIFIER_HASH_KEY is missing" in capsys.readouterr().err


def test_a_database_out_of_reach_is_said_without_its_address(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    hidden = "synthetic-hidden-word"
    address = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    assert run(monkeypatch, "status", DATABASE_URL_APP=address) == 1
    said = capsys.readouterr()
    assert "does not answer" in said.err
    assert hidden not in said.err + said.out
    assert "127.0.0.1" not in said.err + said.out


@pytest.mark.parametrize(
    ("words", "why"),
    [
        (("record-restore", "--manifest", "nightly/test/none"), "does not answer or refuses"),
        (
            ("raise-epoch", "--restore", str(uuid.uuid4()), "--reason", "restored_from_copy"),
            "There is no record of this restore.",
        ),
    ],
)
def test_a_refusal_after_a_restore_is_told_in_a_sentence(
    database: CensusDatabase,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    words: tuple[str, ...],
    why: str,
) -> None:
    """What the two commands do is in ``tests/sync`` and ``tests/recovery``."""
    address = {"DATABASE_URL_APP": database.app}
    assert run(monkeypatch, "sync", *words, **address, **OFFSITE) == 2
    assert why in capsys.readouterr().err
    assert run(monkeypatch, "sync", *words, **address) == 2
    assert "OFFSITE_BUCKET" in capsys.readouterr().err


def test_the_raise_says_why_its_floor_is_lower(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """And as long as phones may still believe an old receipt, when it has to be 0."""

    def said(floor: int, why_lower: str | None) -> tuple[dict[str, Any], bool]:
        raised = Raised(3, floor, datetime.now(UTC), "0123456789abcdef", "synthetic", why_lower)
        monkeypatch.setattr("app.core.ops.cli.raise_epoch", lambda *_given, **_named: raised)
        words = ("sync", "raise-epoch", "--restore", str(uuid.uuid4()), "--reason", REASONS[0])
        assert run(monkeypatch, *words, DATABASE_URL_APP=database.app, **OFFSITE) == 0
        output = capsys.readouterr()
        return json.loads(output.out), WHEN_FOUND_LATE in output.err

    assert said(80, None) == ({"ledger_epoch": 3, "floor": 80}, True)
    lower = {"ledger_epoch": 3, "floor": 80, "why_lower": "Synthetic"}
    assert said(80, "Synthetic") == (lower, True)
    assert said(0, "Synthetic") == (lower | {"floor": 0}, False)


def test_the_record_of_a_restore_says_what_comes_next(
    database: CensusDatabase, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Nobody has to remember the fourth reason."""
    restore = Run("restore", "test", datetime.now(UTC))
    monkeypatch.setattr("app.core.ops.cli.record_restore", lambda *_given: restore)
    words = ("sync", "record-restore", "--manifest", "synthetic")
    assert run(monkeypatch, *words, DATABASE_URL_APP=database.app, **OFFSITE) == 0
    output = capsys.readouterr()
    assert json.loads(output.out)["run"] == str(restore.id)
    assert f"Next: ops/sync/raise-epoch --restore {restore.id}. {WHEN_FOUND_LATE}\n" in output.err
    assert LOSS_FOUND_LATE in REASONS
    assert LOSS_FOUND_LATE in WHEN_FOUND_LATE


def test_the_nightly_comparison_by_command(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def said(word: str) -> tuple[int, dict[str, Any] | None]:
        code = run(monkeypatch, "reconcile", word, DATABASE_URL_APP=database.app)
        return code, json.loads(capsys.readouterr().out)

    assert said("show") == (0, None)
    code, balanced = said("run")
    assert balanced is not None
    assert (code, balanced["result"], balanced["head_no"]) == (0, "balanced", 0)
    # These are in the ledger, but nobody ever got a receipt for them.
    append_submissions(engine, seed=1, count=3)
    code, differs = said("run")
    assert differs is not None
    assert (code, differs["result"]) == (1, "difference")
    assert differs["totals"]["unmatched_receipts"] == 3
    assert said("show") == (0, differs)
