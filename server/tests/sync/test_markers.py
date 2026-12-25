"""The secured marker: the only word on which a phone removes a record, and what stops it (S17)."""

import json
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from sqlalchemy import Engine, event, text
from tools.synthetic.submissions import append_submissions

from app.core.config import Settings
from app.core.db import transaction
from app.core.files import FileStoreError
from app.core.logging.redaction import redact_fields
from app.core.ops.runs import Run, RunFailedError, database_time, write_row
from app.core.settings import ConfigTable
from app.modules.sync.markers import NoMarkerError
from app.modules.sync.pause import WHAT_TO_DO, begin_pause
from app.worker.jobs import handlers
from app.worker.registry import JobError, JobRun
from tests.databases import CensusDatabase
from tests.sync.conftest import SyncWorld, lose_after, without_guards
from tests.sync.offsite import Copies, markers, paused, settings_of

SEED = 5


@pytest.fixture
def copies(database: CensusDatabase, engine: Engine) -> Copies:
    """A test server with a store, and ten entries in its ledger."""
    append_submissions(engine, seed=SEED, count=10)
    return Copies(engine, settings_of(database))


def refused(copies: Copies, settings: Settings | None = None) -> str:
    """The code of the refusal. Nothing was published."""
    before = markers(copies.engine)
    with pytest.raises(NoMarkerError) as error:
        copies.publish(settings)
    assert markers(copies.engine) == before
    return error.value.code


def losses_told(engine: Engine) -> list[dict[str, Any]]:
    with engine.connect() as connection:
        return list(
            connection.execute(
                text("SELECT detail FROM audit_event WHERE action = 'ledger.behind_copy'")
            ).scalars()
        )


def more(copies: Copies, count: int, start: int = 10) -> None:
    append_submissions(copies.engine, seed=SEED, count=count, start=start)


# What the marker says


def test_the_copy_of_the_night_gives_a_marker_that_a_phone_can_check(
    sync_world: SyncWorld,
) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    run = copies.make()
    # Only what is in the copy counts, and not what came since.
    sender.answers(*sender.records(2))
    copies.publish()
    assert sync_world.one("SELECT backup_run_id, secured_up_to, source FROM secured_marker") == (
        run.id, 3, "standin",
    )  # fmt: skip
    secured = sender.check_in()["secured"]
    assert secured["secured_up_to"] == 3
    assert sync_world.signed(
        secured, "census-secured-v1", 3, 1, "standin", secured["published_at"], secured["key_id"]
    )


def test_one_marker_for_each_copy(copies: Copies) -> None:
    copies.publish()
    assert markers(copies.engine) == []
    copies.make()
    copies.publish()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]
    # A night in which nothing came: the marker still says all there is to say.
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]
    assert copies.store.asked == 1
    more(copies, 2)
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin"), (1, 12, "standin")]


def test_a_run_with_nothing_to_do_costs_one_statement(copies: Copies) -> None:
    copies.make()
    copies.publish()
    statements: list[str] = []
    event.listen(
        copies.engine,
        "before_cursor_execute",
        lambda _connection, _cursor, statement, *_rest: statements.append(statement),
    )
    copies.publish()
    assert len(statements) == 1
    assert copies.store.asked == 1


def test_two_workers_at_once_publish_one(copies: Copies) -> None:
    copies.make()
    with ThreadPoolExecutor(4) as pool:
        for done in [pool.submit(copies.publish) for _ in range(4)]:
            done.result()
    assert markers(copies.engine) == [(1, 10, "standin")]


# Which store may be believed


def test_live_publishes_nothing_until_its_store_is_verified(
    copies: Copies, database: CensusDatabase
) -> None:
    live = settings_of(database, ENVIRONMENT="live")
    of_live = Copies(copies.engine, live, copies.store)
    of_live.make()
    of_live.publish()
    assert markers(copies.engine) == []
    assert copies.store.asked == 0
    of_live.publish(settings_of(database, ENVIRONMENT="live", OFFSITE_STORE_VERIFIED="true"))
    assert markers(copies.engine) == [(1, 10, "offsite")]


def test_the_word_of_a_verified_store_replaces_that_of_a_stand_in(
    copies: Copies, database: CensusDatabase
) -> None:
    copies.make()
    copies.publish()
    verified = settings_of(database, OFFSITE_STORE_VERIFIED="true")
    copies.publish(verified)
    assert markers(copies.engine) == [(1, 10, "standin"), (1, 10, "offsite")]
    # And is not replaced in turn.
    more(copies, 1)
    copies.make()
    copies.publish(verified)
    copies.publish()
    assert markers(copies.engine)[2:] == [(1, 11, "offsite")]


def test_a_server_without_a_store_has_no_marker(
    copies: Copies, database_settings: Settings
) -> None:
    copies.make()
    copies.publish(database_settings)
    assert markers(copies.engine) == []


# What stops it: the copy


@pytest.mark.parametrize(
    ("changed", "code"),
    [
        # Criterion A2: another environment, another file than the one that was read back, and an
        # epoch that has moved. A failed copy is below.
        ({"environment": "live"}, "environment_differs"),
        ({"dump_sha256": "ab" * 32}, "dump_sha256_differs"),
        ({"ledger_epoch": 2}, "ledger_epoch_differs"),
        ({"run_id": "00000000-0000-4000-8000-000000000000"}, "run_id_differs"),
        ({"highest_ledger_no": 11}, "highest_ledger_no_differs"),
        ({"highest_entry_hash": "ab" * 32}, "highest_entry_hash_differs"),
        ({"compared_up_to": 9}, "compared_up_to_differs"),
        ({"format_version": 2}, "format_version_differs"),
    ],
)
def test_a_manifest_that_says_something_else_than_the_row(
    copies: Copies, changed: dict[str, Any], code: str
) -> None:
    copies.make(manifest=changed)
    assert refused(copies) == code
    assert not paused(copies.engine)


def test_a_failed_copy_is_never_taken(copies: Copies) -> None:
    def fails() -> None:
        failed = Run("nightly_copy", "test", database_time(copies.engine))
        failed.failed_at = RunFailedError("read_back", "checksum_differs")
        write_row(copies.engine, failed)

    fails()
    copies.publish()
    assert markers(copies.engine) == []
    # What the night before had proved stays true.
    copies.make()
    fails()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]


def test_an_older_copy_never_takes_the_place_of_a_wrong_one(copies: Copies) -> None:
    copies.make()
    more(copies, 2)
    copies.make(manifest={"dump_sha256": "ab" * 32})
    assert refused(copies) == "dump_sha256_differs"
    assert refused(copies) == "dump_sha256_differs"
    assert markers(copies.engine) == []


def test_a_copy_of_another_environment_is_not_the_newest_one(
    copies: Copies, database: CensusDatabase
) -> None:
    Copies(copies.engine, settings_of(database, ENVIRONMENT="live"), copies.store).make()
    copies.publish()
    assert markers(copies.engine) == []


def test_the_copy_of_a_server_with_no_record_yet(database: CensusDatabase, engine: Engine) -> None:
    """The first night of a new server. It is no loss, and there is nothing to tell a phone."""
    nothing = {"highest_ledger_no": 0, "compared_up_to": 0, "highest_entry_hash": "0" * 64}
    append_submissions(engine, seed=SEED, count=1)
    copies = Copies(engine, settings_of(database))
    copies.make(detail=nothing, manifest=nothing)
    copies.publish()
    assert markers(engine) == []
    assert not paused(engine)


@pytest.mark.parametrize("compared", [0, 6, 9, None])
def test_a_copy_that_holds_a_wrong_record(copies: Copies, compared: int | None) -> None:
    """However few or many are right: the marker speaks of all, or it is none."""
    copies.make(detail={"compared_up_to": compared}, manifest={"compared_up_to": compared})
    assert refused(copies) == "copy_holds_wrong_record"
    # The next night's copy is right.
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]


def test_a_copy_that_nobody_compared(copies: Copies, database: CensusDatabase) -> None:
    run = copies.make()
    without_guards(database, "UPDATE backup_run SET detail = detail - 'compared_up_to'")
    assert run.manifest_key is not None
    manifest = json.loads(copies.store.objects[run.manifest_key])
    del manifest["compared_up_to"]
    copies.store.objects[run.manifest_key] = json.dumps(manifest).encode()
    assert refused(copies) == "copy_holds_wrong_record"


def test_a_copy_older_than_the_marker(copies: Copies) -> None:
    more(copies, 5)
    copies.make()
    copies.publish()
    copies.make(up_to=12)
    assert refused(copies) == "copy_older_than_marker"
    assert markers(copies.engine) == [(1, 15, "standin")]
    assert not paused(copies.engine)


def restore_check(
    copies: Copies, copy: Run, failed_at: str | None = None, *, environment: str = "test"
) -> None:
    """The row that a check of this copy leaves. ``failed_at``: the step that failed."""
    done = Run("restore_verify", environment, database_time(copies.engine))
    done.manifest_key = copy.manifest_key
    if failed_at is not None:
        done.failed_at = RunFailedError(failed_at, "synthetic")
    write_row(copies.engine, done)


def test_a_copy_that_could_not_be_restored(copies: Copies) -> None:
    """All copies are encrypted alike, so what one check found is true of the next ones too."""
    copy = copies.make(up_to=8)
    restore_check(copies, copy)
    copies.publish()
    restore_check(copies, copy, "decrypt")
    copies.make()
    assert refused(copies) == "restore_check_failed"
    restore_check(copies, copy, environment="live")
    assert refused(copies) == "restore_check_failed"
    # Somebody tried again, with the right key this time.
    restore_check(copies, copy)
    copies.publish()
    assert markers(copies.engine) == [(1, 8, "standin"), (1, 10, "standin")]


def test_an_older_copy_puts_no_failed_check_right(copies: Copies) -> None:
    """The fault came between the two. Only a newer copy that passes shows that it is gone."""
    older = copies.make(up_to=8)
    restore_check(copies, copies.make(), "decrypt")
    restore_check(copies, older)
    assert refused(copies) == "restore_check_failed"
    more(copies, 2)
    newer = copies.make()
    assert refused(copies) == "restore_check_failed"
    restore_check(copies, newer)
    # And it counts for later copies, whatever becomes of an older one.
    more(copies, 1, start=12)
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 13, "standin")]


def test_a_check_that_passed_before_puts_nothing_right(copies: Copies) -> None:
    """Of two checks the first says nothing of what the second one found."""
    copies.make(up_to=8)
    newer = copies.make()
    restore_check(copies, newer)
    restore_check(copies, newer, "decrypt")
    assert refused(copies) == "restore_check_failed"


@pytest.mark.parametrize("failed_at", ["prepare", "target", "manifest"])
def test_a_check_that_found_no_copy_says_nothing(copies: Copies, failed_at: str) -> None:
    """Somebody mistyped the key. Of a copy that is known each failure counts."""
    mistyped = Run("nightly_copy", "test", database_time(copies.engine))
    mistyped.manifest_key = "nightly/test/2026-02-01/none/manifest.json"
    copy = copies.make()
    restore_check(copies, mistyped, failed_at)
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]
    more(copies, 1)
    copies.make()
    restore_check(copies, copy, failed_at)
    assert refused(copies) == "restore_check_failed"


@pytest.mark.parametrize("failed_at", ["fetch", "decrypt", "restore", "chain"])
def test_a_failed_check_of_a_copy_that_the_ledger_does_not_know(
    copies: Copies, failed_at: str
) -> None:
    """After a restore the rows of the copies since then are gone, and their files are not."""
    unknown = Run("nightly_copy", "test", database_time(copies.engine))
    unknown.manifest_key = "nightly/test/2026-02-01/unknown/manifest.json"
    known = copies.make()
    restore_check(copies, unknown, failed_at)
    # It can be older than the other one, and nobody here knows.
    restore_check(copies, known)
    assert refused(copies) == "restore_check_failed"
    restore_check(copies, unknown)
    copies.publish()
    restore_check(copies, unknown, failed_at)
    more(copies, 2)
    newer = copies.make()
    assert refused(copies) == "restore_check_failed"
    restore_check(copies, newer)
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin"), (1, 12, "standin")]


def test_no_phone_is_told_a_marker_after_a_failed_restore_check(sync_world: SyncWorld) -> None:
    """The copies of the nights before were made alike, and their markers are out already."""
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    copy = copies.make()
    copies.publish()
    assert sender.check_in()["secured"]["secured_up_to"] == 3
    restore_check(copies, copy, "decrypt")
    assert "secured" not in sender.check_in()
    assert "secured" not in sender.check_in(sender.alone)
    restore_check(copies, copy)
    assert sender.check_in()["secured"]["secured_up_to"] == 3


def test_no_phone_lets_go_after_a_failed_restore_check(sync_world: SyncWorld) -> None:
    """Perhaps nobody can open a copy. Then what a phone still has is the only other one, also of a
    household that an earlier marker has secured and whose seven days are over."""
    sender = sync_world.senders[0]
    due = [answer["receipt"] for answer in sender.answers(*sender.records(3))]
    copies = Copies(sync_world.engine, settings_of(sync_world.database))
    copy = copies.make()
    copies.publish()

    def held(headers: dict[str, str] | None = None) -> int | None:
        answer = sender.check_in(headers, trim_due=due)
        return len(answer["held"]["records"]) if "held" in answer else None

    assert held() == 3
    restore_check(copies, copy, "decrypt")
    assert (held(), held(sender.alone)) == (None, None)
    # The server looks at each of them all the same, and sees when it has lost one.
    assert not paused(copies.engine)
    lose_after(sync_world.database, 2)
    assert held() is None
    assert paused(copies.engine)
    restore_check(copies, copy)
    assert (held(), held(sender.alone)) == (2, 2)


@pytest.mark.parametrize(
    ("content", "code"),
    [(None, "manifest_missing"), (b"{", "manifest_unreadable"), (b"[]", "manifest_unreadable")],
)
def test_a_manifest_that_cannot_be_read(copies: Copies, content: bytes | None, code: str) -> None:
    key = str(copies.make().manifest_key)
    if content is None:
        del copies.store.objects[key]
    else:
        copies.store.objects[key] = content
    assert refused(copies) == code


def test_a_store_that_does_not_answer(copies: Copies) -> None:
    copies.make()
    copies.store.refuses = True
    with pytest.raises(FileStoreError):
        copies.publish()
    assert markers(copies.engine) == []
    copies.store.refuses = False
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]


# What stops it: the ledger


def test_entries_lost_since_the_copy(
    copies: Copies, database: CensusDatabase, caplog: pytest.LogCaptureFixture
) -> None:
    """Nobody told the server that it lost some. It finds out at its next run."""
    copies.make()
    copies.publish()
    lose_after(database, 8)
    assert refused(copies) == "ledger_lost_entries"
    assert paused(copies.engine)
    assert losses_told(copies.engine) == [{"ledger_no": 10, "ledger_epoch": 1}]
    # Said once. What follows is for a person to do, and the log says what that is.
    copies.make()
    copies.publish()
    (said,) = [vars(one) for one in caplog.records if one.message == "markers_paused"]
    assert (said["levelname"], redact_fields(said["fields"])) == (
        "ERROR",
        {"ledger_epoch": 1, "found_by": "publish_marker", "what_to_do": WHAT_TO_DO},
    )
    assert losses_told(copies.engine) == [{"ledger_no": 10, "ledger_epoch": 1}]
    assert markers(copies.engine) == [(1, 10, "standin")]


@pytest.mark.parametrize("again", [2, 5])
def test_lost_numbers_that_other_households_have_now(
    copies: Copies, database: CensusDatabase, again: int
) -> None:
    """The ledger is as long as it was, or longer. But its entry 10 is not the one of the copy."""
    copies.make()
    lose_after(database, 8)
    more(copies, again, start=100)
    assert refused(copies) == "ledger_lost_entries"
    assert paused(copies.engine)


@pytest.mark.parametrize("again", [2, 5])
def test_a_loss_and_a_new_copy_between_two_runs(
    copies: Copies, database: CensusDatabase, again: int
) -> None:
    """The newest copy fits the ledger. The last marker does not, and phones may have it."""
    copies.make()
    copies.publish()
    lose_after(database, 8)
    more(copies, again, start=100)
    copies.make()
    assert refused(copies) == "ledger_lost_entries"
    assert paused(copies.engine)
    assert losses_told(copies.engine) == [{"ledger_no": 10, "ledger_epoch": 1}]


def test_nothing_is_published_during_a_pause(copies: Copies) -> None:
    copies.make()
    pause(copies)
    copies.publish()
    assert markers(copies.engine) == []
    assert copies.store.asked == 0


def pause(copies: Copies) -> None:
    with transaction(copies.engine) as db:
        assert begin_pause(db, epoch=1, by="synthetic")


def test_a_pause_or_a_new_epoch_while_the_store_answers(
    copies: Copies, database: CensusDatabase
) -> None:
    copies.make()
    copies.store.meanwhile = lambda: pause(copies)
    copies.publish()
    assert (copies.store.asked, markers(copies.engine)) == (1, [])

    without_guards(database, "UPDATE config SET value = 'false' WHERE key = 'markers_paused'")
    copies.store.meanwhile = lambda: without_guards(database, "UPDATE ledger_head SET epoch = 2")
    copies.publish()
    assert (copies.store.asked, markers(copies.engine)) == (2, [])


def test_a_new_epoch_has_its_own_markers(copies: Copies, database: CensusDatabase) -> None:
    """After a restore the old copies say nothing about the ledger, and nobody calls that a loss."""
    copies.make()
    copies.publish()
    lose_after(database, 6)
    without_guards(database, "UPDATE ledger_head SET epoch = 2")
    copies.publish()
    more(copies, 2, start=100)
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin")]
    copies.make()
    copies.publish()
    assert markers(copies.engine) == [(1, 10, "standin"), (2, 8, "standin")]
    assert not paused(copies.engine)


# The job


def test_the_job_tells_why_there_is_no_marker(copies: Copies, database: CensusDatabase) -> None:
    run = handlers(copies.settings)["sync.publish_marker"]
    job = JobRun(1, "sync.publish_marker", {}, 1, copies.engine, ConfigTable(copies.engine))
    run(job)
    copies.make()
    # The store of these settings does not exist.
    with pytest.raises(JobError, match="store_error"):
        run(job)
    lose_after(database, 8)
    with pytest.raises(JobError, match="ledger_lost_entries"):
        run(job)
    # From now on the job keeps the pause in the store too.
    with pytest.raises(JobError, match="store_error"):
        run(job)
