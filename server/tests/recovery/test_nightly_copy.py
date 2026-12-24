"""The nightly copy: a manifest exists for a copy that was read back, and for nothing else."""

import json
import shutil
import threading
from collections.abc import Callable, Mapping
from pathlib import Path

import psycopg
import pytest
from sqlalchemy import Engine
from tools.synthetic.submissions import append_submissions

from app.core.config import Settings, load_settings
from app.core.ops import backup
from app.core.ops.backup import NightlyCopy
from app.core.ops.offsite import OffsiteStore
from app.core.ops.runs import run_program
from app.core.settings import ConfigTable
from app.worker.jobs.nightly_copy import follow_settings, handler
from app.worker.registry import JobError, JobRun
from tests.databases import CensusDatabase, new_database
from tests.recovery.helpers import count, objects_of, restored, rows, seed_register
from tests.recovery.relay import relay_to


def around_the_dump(
    monkeypatch: pytest.MonkeyPatch,
    before: Callable[[], object] = lambda: None,
    beside: Callable[[], object] = lambda: None,
) -> None:
    """Both come after the snapshot was taken: one before pg_dump starts, one while it runs."""

    def program(name: str, *arguments: str, environ: Mapping[str, str] | None = None) -> None:
        if name != "pg_dump":
            run_program(name, *arguments, environ=environ)
            return
        before()
        thread = threading.Thread(target=beside)
        thread.start()
        run_program(name, *arguments, environ=environ)
        thread.join()

    monkeypatch.setattr(backup, "run_program", program)


def test_a_copy_holds_one_moment_and_its_manifest_says_which(
    nightly_copy: NightlyCopy,
    store: OffsiteStore,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    scratch: Path,
) -> None:
    seed_register(engine)
    around_the_dump(
        monkeypatch,
        before=lambda: append_submissions(engine, seed=2, count=25),
        beside=lambda: append_submissions(engine, seed=2, count=25, start=25),
    )
    run = nightly_copy.make()
    assert run.verified, run.detail
    assert objects_of(nightly_copy) == ["dump.pgc.age", "manifest.json"]
    assert [file.name for file in scratch.iterdir()] == ["nightly_copy.lock"]

    (row,) = rows(engine)
    assert (row.kind, row.environment, row.result) == ("nightly_copy", "test", "verified")
    assert row.finished_at > row.started_at
    manifest = json.loads(store.get(row.manifest_key))
    assert row.checksum == manifest["dump_sha256"]
    assert row.detail == {
        "ledger_epoch": 1, "highest_ledger_no": 20, "compared_up_to": 20,
        "highest_entry_hash": manifest["highest_entry_hash"], "dump_bytes": manifest["dump_bytes"],
    }  # fmt: skip
    assert manifest["compared_up_to"] == 20
    assert (manifest["format_version"], manifest["environment"]) == (1, "test")
    assert (manifest["run_id"], manifest["image_digest"]) == (str(run.id), "sha256:synthetic")
    assert manifest["encryption"]["scheme"] == "age-x25519"

    # What the dump really holds, counted in a database that was made from it.
    with new_database() as target:
        restored(store, manifest, tmp_path, target)
        with psycopg.connect(target.admin) as copy:
            highest = copy.execute(
                "SELECT ledger_no, entry_hash FROM ledger_entry ORDER BY ledger_no DESC LIMIT 1"
            ).fetchone()
            counted = {table: count(copy, table) for table in manifest["row_counts"]}
            status: dict[str, int] = dict(
                copy.execute("SELECT status, count(*) FROM household GROUP BY 1").fetchall()
            )
    assert (manifest["highest_ledger_no"], manifest["highest_entry_hash"]) == highest
    assert manifest["row_counts"] == counted
    assert manifest["households_by_status"] == status == {"active": 14, "held": 6}
    assert counted["submission"] == counted["ledger_entry"] == 20
    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT count(*) FROM submission").scalar_one() == 70


def test_a_changed_byte_in_the_store_ends_in_no_manifest(
    nightly_copy: NightlyCopy, engine: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    seed_register(engine)
    store = nightly_copy._store
    upload = store.upload

    def tampered(key: str, file: Path) -> None:
        upload(key, file)
        content = bytearray(file.read_bytes())
        content[len(content) // 2] ^= 1
        store.put(key, bytes(content))

    monkeypatch.setattr(store, "upload", tampered)
    assert not nightly_copy.make().verified
    (row,) = rows(engine)
    assert (row.result, row.manifest_key) == ("failed", None)
    assert row.detail == {"step": "read_back", "code": "checksum_differs"}
    assert objects_of(nightly_copy) == ["dump.pgc.age"]


def test_a_store_lost_during_the_upload_fails_this_run_and_not_the_next(
    copy_environment: dict[str, str], engine: Engine, scratch: Path
) -> None:
    seed_register(engine)
    host, port = copy_environment["OFFSITE_ENDPOINT"].removeprefix("http://").split(":")
    with relay_to(host, int(port)) as relay:
        settings = load_settings({**copy_environment, "OFFSITE_ENDPOINT": relay.address})
        relay.allowed = 6000
        first = NightlyCopy(settings, engine, ConfigTable(engine))
        assert not first.make().verified
        assert relay.broken > 0
        assert objects_of_directly(copy_environment, first) == []
        assert [file.name for file in scratch.iterdir()] == ["nightly_copy.lock"]
        relay.allowed = None
        second = NightlyCopy(settings, engine, ConfigTable(engine))
        assert second.make().verified
    failed, verified = rows(engine)
    assert (failed.result, verified.result) == ("failed", "verified")
    assert failed.detail == {"step": "upload", "code": "store_error"}
    assert (failed.checksum, failed.manifest_key) == (None, None)


def objects_of_directly(environment: dict[str, str], copy: NightlyCopy) -> list[str]:
    copy._store = OffsiteStore(load_settings(environment))
    return objects_of(copy)


def test_a_store_out_of_reach(copy_environment: dict[str, str], engine: Engine) -> None:
    settings = load_settings({**copy_environment, "OFFSITE_ENDPOINT": "http://127.0.0.1:1"})
    assert not NightlyCopy(settings, engine, ConfigTable(engine)).make().verified
    assert rows(engine)[0].detail == {"step": "upload", "code": "store_error"}


def test_too_little_room(
    nightly_copy: NightlyCopy, engine: Engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Full:
        free = 1000

    monkeypatch.setattr(shutil, "disk_usage", lambda _folder: Full)
    assert not nightly_copy.make().verified
    assert rows(engine)[0].detail == {"step": "prepare", "code": "no_space"}
    assert objects_of(nightly_copy) == []


def test_what_a_killed_run_left_is_removed_and_two_runs_never_meet(
    copy_settings: Settings, engine: Engine, scratch: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    (scratch / "nightly_copy").mkdir()
    (scratch / "nightly_copy" / "dump.pgc").write_bytes(b"synthetic")
    seen: list[list[str]] = []
    inner = NightlyCopy(copy_settings, engine, ConfigTable(engine))

    def look() -> None:
        seen.append([file.name for file in (scratch / "nightly_copy").iterdir()])
        inner.make()

    around_the_dump(monkeypatch, before=look)
    assert NightlyCopy(copy_settings, engine, ConfigTable(engine)).make().verified
    assert seen == [[]]
    second, first = rows(engine)
    assert first.result == "verified"
    assert second.detail == {"step": "prepare", "code": "already_running"}


def test_a_run_that_dies_leaves_no_row(
    nightly_copy: NightlyCopy, engine: Engine, scratch: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    def die(*_arguments: str, environ: Mapping[str, str] | None = None) -> None:
        raise SystemExit(1)

    monkeypatch.setattr(backup, "run_program", die)
    with pytest.raises(SystemExit):
        nightly_copy.make()
    assert rows(engine) == []
    assert not (scratch / "nightly_copy").exists()


def scheduled(database: CensusDatabase) -> bool:
    with psycopg.connect(database.admin) as admin:
        ((enabled,),) = admin.execute(
            "SELECT enabled FROM job_schedule WHERE name = 'backup.nightly_copy'"
        ).fetchall()
    return bool(enabled)


def test_the_worker_copies_where_a_store_is_named(
    copy_settings: Settings, database_settings: Settings, database: CensusDatabase, engine: Engine
) -> None:
    config = ConfigTable(engine)
    job = JobRun(1, "backup.nightly_copy", {}, 1, engine, config)
    assert not scheduled(database)
    follow_settings(engine, copy_settings)
    assert scheduled(database)
    handler(copy_settings)(job)
    assert rows(engine)[0].result == "verified"

    follow_settings(engine, database_settings)
    assert not scheduled(database)
    with pytest.raises(JobError, match="no_offsite_store"):
        handler(database_settings)(job)


def test_a_failed_copy_is_a_failed_job(copy_environment: dict[str, str], engine: Engine) -> None:
    settings = load_settings({**copy_environment, "BACKUP_PUBLIC_KEY": "age1synthetic"})
    job = JobRun(1, "backup.nightly_copy", {}, 1, engine, ConfigTable(engine))
    with pytest.raises(JobError, match="age_failed"):
        handler(settings)(job)
    assert rows(engine)[0].detail == {"step": "encrypt", "code": "age_failed"}
