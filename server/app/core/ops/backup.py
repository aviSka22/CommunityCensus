"""The nightly off-site copy (release-and-operations section 7).

A manifest exists only for a copy that was stored and read back in full. It says up to which ledger
number every record was read out of the copy's own file and found right (compare.py). The secured
marker, on which phones trim their records, is published from it and from nothing else (S17).
"""

import hashlib
import json
import logging
import shutil
from dataclasses import asdict, dataclass
from pathlib import Path

import psycopg
from sqlalchemy import Engine, text

from app.core.config import Settings
from app.core.instants import INDIAN_TIME, as_utc_text
from app.core.ops.compare import right_up_to
from app.core.ops.facts import Facts, foreign_schemas, read_facts
from app.core.ops.offsite import OffsiteStore
from app.core.ops.runs import (
    CodeError,
    Run,
    RunFailedError,
    database_time,
    postgres_environment,
    run_program,
    sha256_of,
    step,
    working_folder,
    write_row,
)
from app.core.settings import ConfigTable

_logger = logging.getLogger("app.ops")

KIND = "nightly_copy"
FORMAT_VERSION = 1

_LAST_SIZE = text("""
    SELECT coalesce(
        (SELECT (detail ->> 'dump_bytes')::bigint FROM backup_run
         WHERE kind = 'nightly_copy' AND result = 'verified' ORDER BY finished_at DESC LIMIT 1),
        -- Before the first copy: a dump is compressed, so it is smaller than the database.
        pg_database_size(current_database())
    )
""")


@dataclass(frozen=True, slots=True)
class _Dump:
    """The two files, and what the database held at the moment of the dump."""

    plain: Path
    encrypted: Path
    facts: Facts
    snapshot_at: str


class NightlyCopy:
    """One run. Each step is a method, so that a test can come between two of them."""

    def __init__(
        self,
        settings: Settings,
        engine: Engine,
        config: ConfigTable,
        store: OffsiteStore | None = None,
    ) -> None:
        if settings.backup_scratch_dir is None or settings.backup_public_key is None:
            raise ValueError("this environment names no off-site store")
        self._settings = settings
        self._engine = engine
        self._factor = config.integer("backup.scratch_factor")
        self._scratch = settings.backup_scratch_dir
        self._public_key = settings.backup_public_key
        self._store = store or OffsiteStore(settings)
        self.run = Run(KIND, settings.environment, database_time(engine))
        day = self.run.started_at.astimezone(INDIAN_TIME).date()
        self._prefix = f"nightly/{settings.environment}/{day}/{self.run.id}"

    def make(self) -> Run:
        """Always ends with a row, unless the database cannot take one."""
        try:
            with step("prepare"), working_folder(self._scratch, KIND) as folder:
                self._check_space()
                self._copy(folder)
        except RunFailedError as error:
            self.run.failed_at = error
        write_row(self._engine, self.run)
        return self.run

    def _copy(self, folder: Path) -> None:
        dump = self._dump(folder)
        compared_up_to = self._compare(dump)
        with step("encrypt"):
            run_program(
                *("age", "--encrypt", "--recipient", self._public_key),
                *("--output", str(dump.encrypted), str(dump.plain)),
            )
            plain_sha256, stored_sha256 = sha256_of(dump.plain), sha256_of(dump.encrypted)
            size = dump.encrypted.stat().st_size
        object_key = f"{self._prefix}/dump.pgc.age"
        with step("upload"):
            self._store.upload(object_key, dump.encrypted)
            self.run.checksum = stored_sha256
        with step("read_back"):
            if self._store.sha256_of(object_key) != stored_sha256:
                raise CodeError("checksum_differs")
        manifest = {
            "format_version": FORMAT_VERSION,
            "environment": self._settings.environment,
            "run_id": str(self.run.id),
            "snapshot_at": dump.snapshot_at,
            **asdict(dump.facts),
            "compared_up_to": compared_up_to,
            "dump_object_key": object_key,
            "dump_bytes": size,
            "dump_sha256": stored_sha256,
            "plain_sha256": plain_sha256,
            "encryption": {
                "scheme": "age-x25519",
                "public_key_sha256": hashlib.sha256(self._public_key.encode()).hexdigest(),
            },
            "image_digest": self._settings.image_digest,
        }
        self._publish(manifest)
        self.run.detail = {
            "ledger_epoch": dump.facts.ledger_epoch,
            "highest_ledger_no": dump.facts.highest_ledger_no,
            "highest_entry_hash": dump.facts.highest_entry_hash,
            "compared_up_to": compared_up_to,
            "dump_bytes": size,
        }

    def _check_space(self) -> None:
        with self._engine.connect() as connection:
            last: int = connection.execute(_LAST_SIZE).scalar_one()
        if shutil.disk_usage(self._scratch).free < self._factor * last:
            raise CodeError("no_space")

    def _dump(self, folder: Path) -> _Dump:
        """The facts and the dump come from one snapshot, so they describe one moment."""
        plain = folder / "dump.pgc"
        address = self._settings.database_url_app.get_secret_value()
        with (
            step("snapshot"),
            # The snapshot is held for as long as the dump takes, and does nothing meanwhile.
            psycopg.connect(
                address, connect_timeout=10, options="-c idle_in_transaction_session_timeout=0"
            ) as connection,
        ):
            connection.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
            connection.read_only = True
            ((snapshot, at),) = connection.execute(
                "SELECT pg_export_snapshot(), clock_timestamp()"
            ).fetchall()
            facts = read_facts(connection)
            foreign = [f'--exclude-schema="{name}"' for name in foreign_schemas(connection)]
            with step("dump"):
                run_program(
                    *("pg_dump", "--format=custom", "--no-password"),
                    # PostGIS brings its own table back.
                    *(*foreign, "--extension=postgis"),
                    "--exclude-table-data=public.spatial_ref_sys",
                    *(f"--snapshot={snapshot}", f"--file={plain}"),
                    environ=postgres_environment(address),
                )
        return _Dump(plain, folder / "dump.pgc.age", facts, as_utc_text(at))

    def _compare(self, dump: _Dump) -> int:
        """A wrong record does not end the run: a copy with one is still far better than none.

        It ends the markers, because the number stays below the highest one of the copy.
        """
        with step("compare"):
            compared_up_to = right_up_to(dump.plain, dump.facts)
        if compared_up_to < dump.facts.highest_ledger_no:
            _logger.error(
                "copy_holds_wrong_record",
                extra={"fields": {"run": str(self.run.id), "ledger_no": compared_up_to + 1}},
            )
        return compared_up_to

    def _publish(self, manifest: dict[str, object]) -> None:
        with step("manifest"):
            key = f"{self._prefix}/manifest.json"
            content = json.dumps(manifest, indent=1, sort_keys=True).encode()
            self._store.put(key, content)
            if self._store.get(key) != content:
                raise CodeError("checksum_differs")
            self.run.manifest_key = key
