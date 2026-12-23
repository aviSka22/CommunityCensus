"""A marker from a real copy, what a damaged copy does to it, and a real restore (S17).

Each rule has its own test in ``tests/core`` and ``tests/sync``. Here the pieces meet the programs
of the image and a real store.
"""

import json
from collections.abc import Callable, Iterator, Mapping
from dataclasses import replace
from itertools import batched
from pathlib import Path

import pytest
from sqlalchemy import Engine
from tools.synthetic.format1_records import Record

from app.core.actor import SYSTEM, acting_as
from app.core.config import Settings, load_settings
from app.core.db import make_engine
from app.core.files import FileStore
from app.core.ops import backup
from app.core.ops.backup import NightlyCopy
from app.core.ops.offsite import OffsiteStore
from app.core.ops.restore import restore_dump
from app.core.ops.runs import Run, lines_of, postgres_environment, run_program
from app.core.settings import ConfigTable
from app.modules.sync.markers import NoMarkerError, publish_newest
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.reconcile import reconcile
from app.modules.sync.resend import raise_epoch, record_restore
from tests.conftest import LogCapture
from tests.databases import CensusDatabase, alone_with_the_roles, load_form, new_database
from tests.recovery.helpers import restored, seed_register
from tests.sync.conftest import (
    NO_RECORDS,
    OPERATOR,
    Json,
    Sender,
    without_guards,
    world_on,
)  # fmt: skip
from tests.sync.offsite import markers


def signer(settings: Settings) -> ReceiptSigner:
    return ReceiptSigner(settings.receipt_signing_key)


def copy_now(settings: Settings, engine: Engine) -> Run:
    run = NightlyCopy(settings, engine, ConfigTable(engine)).make()
    assert run.verified, run.failed_at
    return run


# What a loss in the copy does


type Damage = Callable[[Path, list[str]], None]


def lost_in_the_file(monkeypatch: pytest.MonkeyPatch, damage: Damage) -> None:
    """The register stays whole. Only the file that ``pg_dump`` wrote is not what it was."""

    def program(name: str, *arguments: str, environ: Mapping[str, str] | None = None) -> None:
        run_program(name, *arguments, environ=environ)
        if name == "pg_dump":
            (file,) = (word[7:] for word in arguments if word.startswith("--file="))
            damage(Path(file), [word for word in arguments if not word.startswith("--snapshot=")])

    monkeypatch.setattr(backup, "run_program", program)


def of_a_register_after(statement: str) -> Damage:
    """The same file of a database in which this has happened."""

    def damage(file: Path, arguments: list[str]) -> None:
        with new_database() as other:
            with alone_with_the_roles():
                restore_dump(file, other.admin)
            # What keeps the bytes and their hash together, so a changed byte is no mere query.
            check = "ALTER TABLE submission DROP CONSTRAINT submission_bytes_match_hash"
            without_guards(other, check, statement)
            run_program("pg_dump", *arguments, environ=postgres_environment(other.app))

    return damage


ONE_BIT_CHANGED = """
    UPDATE submission SET payload = set_byte(payload, 9, get_byte(payload, 9) # 1)
    WHERE ledger_no = 7
"""
NOTHING_ABOVE_18 = """
    WITH gone AS (DELETE FROM submission WHERE ledger_no > 18)
    DELETE FROM ledger_entry WHERE ledger_no > 18
"""


@pytest.mark.parametrize(
    ("statement", "right"),
    [
        # In the ledger, and not in the copy.
        ("DELETE FROM submission WHERE ledger_no = 7", 6),
        (ONE_BIT_CHANGED, 6),
        ("DELETE FROM ledger_entry WHERE ledger_no = 7", 6),
        ("UPDATE ledger_entry SET content_hash = repeat('ab', 32) WHERE ledger_no = 7", 6),
        # The file is a moment older than the copy says.
        (NOTHING_ABOVE_18, 18),
    ],
)  # fmt: skip
def test_a_copy_that_lacks_something_gives_no_marker(
    copy_settings: Settings, engine: Engine, log_capture: LogCapture,
    monkeypatch: pytest.MonkeyPatch, statement: str, right: int,
) -> None:  # fmt: skip
    seed_register(engine)
    with monkeypatch.context() as damaged:
        lost_in_the_file(damaged, of_a_register_after(statement))
        run = copy_now(copy_settings, engine)
    assert (run.detail["highest_ledger_no"], run.detail["compared_up_to"]) == (20, right)
    assert "copy_holds_wrong_record" in log_capture.text
    with pytest.raises(NoMarkerError, match="copy_holds_wrong_record"):
        publish_newest(engine, copy_settings, signer(copy_settings))
    assert markers(engine) == []

    # The next night's copy of the same register is whole.
    copy_now(copy_settings, engine)
    publish_newest(engine, copy_settings, signer(copy_settings))
    assert markers(engine) == [(1, 20, "standin")]


def one_bit_flipped_in(table: str) -> Damage:
    """In its data, which begins with a mark and with the number that the list of the file says."""

    def damage(file: Path, _arguments: list[str]) -> None:
        name = f" TABLE DATA public {table} "
        (entry,) = (line for line in lines_of("pg_restore", "--list", str(file)) if name in line)
        content = bytearray(file.read_bytes())
        begins = content.rindex(b"\1\0" + int(entry.split(";")[0]).to_bytes(4, "little"))
        content[begins + 40] ^= 1
        file.write_bytes(content)

    return damage


@pytest.mark.parametrize("table", ["ledger_entry", "submission", "config"])
def test_a_file_that_cannot_be_read_back_is_no_copy(
    copy_settings: Settings, engine: Engine, monkeypatch: pytest.MonkeyPatch, table: str
) -> None:
    """Also when the bit stands in a table that is not compared."""
    seed_register(engine)
    lost_in_the_file(monkeypatch, one_bit_flipped_in(table))
    run = NightlyCopy(copy_settings, engine, ConfigTable(engine)).make()
    assert run.failed_at is not None
    assert (run.failed_at.step, run.failed_at.code) == ("compare", "pg_restore_failed")
    publish_newest(engine, copy_settings, signer(copy_settings))
    assert markers(engine) == []


# What comes back after a restore


@pytest.fixture
def settings(copy_environment: dict[str, str]) -> Settings:
    """Of an environment of its own, because the store remembers the epochs of each."""
    return load_settings({**copy_environment, "ENVIRONMENT": "development"})


@pytest.fixture
def store(settings: Settings) -> Iterator[OffsiteStore]:
    store = OffsiteStore(settings)

    def forget() -> None:
        for key in store.keys("resend/development/"):
            store._client.delete_object(Bucket=store._bucket, Key=key)

    forget()
    yield store
    forget()


def send(phone: Sender, records: list[Record]) -> list[Json]:
    """The receipts, for as many records as a phone sends at once."""
    batches = batched(records, 20, strict=False)
    return [answer["receipt"] for some in batches for answer in phone.answers(*some)]


def test_what_a_restore_lost_comes_back(
    database: CensusDatabase, settings: Settings, store: OffsiteStore, engine: Engine,
    copy_environment: dict[str, str], file_store: FileStore, log_capture: LogCapture,
    tmp_path: Path,
) -> None:  # fmt: skip
    """``restore-and-resend`` (criterion A7), the server's half: 300 sent, and a copy at 200."""
    load_form(database)
    with world_on(database, settings, engine, file_store, log_capture) as before:
        phones = [before.sender(number) for number in range(4)]
        kept = [phone.records(50) for phone in phones]
        for phone, records in zip(phones, kept, strict=True):
            send(phone, records)
        run = copy_now(settings, engine)
        publish_newest(engine, settings, signer(settings))
        assert markers(engine) == [(1, 200, "standin")]
        assert phones[0].check_in()["secured"]["secured_up_to"] == 200
        lost = [phone.records(25) for phone in phones]
        newest = [send(phone, records)[-1] for phone, records in zip(phones, lost, strict=True)]
        assert before.one("SELECT count(*), max(ledger_no) FROM submission") == (300, 300)

    manifest = json.loads(store.get(str(run.manifest_key)))
    with new_database() as target:
        restored(store, manifest, tmp_path, target)
        again = load_settings(
            {**copy_environment, "ENVIRONMENT": "development", "DATABASE_URL_APP": target.app}
        )
        restored_engine = make_engine(target.app, pool_size=12)
        try:
            record = record_restore(restored_engine, again, str(run.manifest_key))
            with acting_as(OPERATOR):
                told = raise_epoch(
                    restored_engine, again, signer(again),
                    restore_id=record.id, reason="restored_from_copy",
                )  # fmt: skip
            assert (told.ledger_epoch, told.floor) == (2, 200)
            with world_on(target, again, restored_engine, file_store, log_capture) as after:
                for old, records, receipt in zip(phones, lost, newest, strict=True):
                    phone = replace(old, world=after)
                    (instruction,) = phone.check_in(
                        counts=NO_RECORDS | {"received": 75},
                        highest_receipt={"epoch": 1, "ledger_no": receipt["ledger_no"]},
                    )["resend"]
                    assert (instruction["ledger_epoch"], instruction["floor"]) == (2, 200)
                    assert {one["ledger_epoch"] for one in send(phone, records)} == {2}
                assert dict(after.rows("SELECT record_id, payload_hash FROM submission")) == {
                    record.record_id: record.payload_hash
                    for records in (*kept, *lost)
                    for record in records
                }
                with acting_as(SYSTEM):
                    found = reconcile(restored_engine)
                assert (found.result, found.totals["submissions"]) == ("balanced", 300)

                # The next night's copy gives the new epoch its first marker.
                publish_newest(restored_engine, again, signer(again))
                assert markers(restored_engine) == []
                copy_now(again, restored_engine)
                publish_newest(restored_engine, again, signer(again))
                assert markers(restored_engine) == [(2, 301, "standin")]
        finally:
            restored_engine.dispose()
