"""Prove that a nightly copy can be restored and holds what its manifest says.

The target is an empty database of this environment, made for this one run. It is dropped at the
end, also when the check fails, because it then holds everything that the register holds.
"""

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import psycopg
from psycopg import conninfo, errors, sql
from sqlalchemy import Engine, NullPool, create_engine

from app.core.config import Settings
from app.core.db import transaction
from app.core.ops.facts import read_facts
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
from app.modules.ledger import verify_chain, verify_submissions
from migrations.bootstrap import around_a_restore

KIND = "restore_verify"
_FORMAT_VERSIONS = {1}

# A table, view or sequence that no extension brought. A provider's own extensions may be there.
_HOLDS_SOMETHING = """
    SELECT EXISTS (
        SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
          AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_toast'
          AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    )
"""
# The facts that must be equal. The versions of the two servers may differ.
_SAME = (
    ("counts", ("schema_revision", "row_counts", "households_by_status")),
    ("ledger_head", ("ledger_epoch", "highest_ledger_no", "highest_entry_hash")),
)


@dataclass(frozen=True, slots=True)
class _Target:
    """The address holds the admin account of the target."""

    admin: str

    def as_role(self, role: str) -> str:
        return conninfo.make_conninfo(self.admin, options=f"-c role={role}")

    @property
    def name(self) -> str:
        return str(conninfo.conninfo_to_dict(self.admin).get("dbname") or "")

    def drop(self) -> None:
        elsewhere = conninfo.make_conninfo(self.admin, dbname="postgres", connect_timeout=10)
        with psycopg.connect(elsewhere, autocommit=True) as admin:
            admin.execute(
                sql.SQL(" ").join(
                    [sql.SQL("DROP DATABASE"), sql.Identifier(self.name), sql.SQL("WITH (FORCE)")]
                )
            )


def restore_dump(plain: Path, target_address: str) -> None:
    """Into an empty database, with every right and owner as in the source."""
    with around_a_restore(target_address):
        run_program(
            *("pg_restore", "--exit-on-error", "--no-owner", "--no-comments", "--no-password"),
            *("--role=census_release", f"--dbname={_Target(target_address).name}", str(plain)),
            environ=postgres_environment(target_address),
        )


class RestoreVerify:
    """One run. ``source`` is the database that keeps the record of the run."""

    def __init__(
        self, settings: Settings, source: Engine, store: OffsiteStore | None = None
    ) -> None:
        if settings.backup_scratch_dir is None:
            raise ValueError("this environment names no off-site store")
        self._environment = settings.environment
        self._scratch = settings.backup_scratch_dir
        self._source = source
        self._store = store or OffsiteStore(settings)

    def check(self, manifest_key: str, private_key_file: Path, target_address: str) -> Run:
        run = Run(KIND, self._environment, database_time(self._source), manifest_key=manifest_key)
        target = _Target(target_address)
        try:
            with step("prepare"), working_folder(self._scratch, KIND) as folder:
                self._refuse_unfit(manifest_key, target)
                manifest = self._manifest(manifest_key)
                dump = self._fetch(manifest, folder)
                run.checksum = manifest["dump_sha256"]
                with step("decrypt"):
                    plain = folder / "dump.pgc"
                    run_program(
                        *("age", "--decrypt", "--identity", str(private_key_file)),
                        *("--output", str(plain), str(dump)),
                    )
                    if sha256_of(plain) != manifest["plain_sha256"]:
                        raise CodeError("checksum_differs")
                try:
                    with step("restore"):
                        restore_dump(plain, target.admin)
                    self._compare(manifest, target)
                finally:
                    with step("drop_target"):
                        target.drop()
            run.detail = {
                "ledger_epoch": manifest["ledger_epoch"],
                "highest_ledger_no": manifest["highest_ledger_no"],
            }
        except RunFailedError as error:
            run.failed_at = error
        write_row(self._source, run)
        return run

    def _refuse_unfit(self, manifest_key: str, target: _Target) -> None:
        """Before anything is fetched. Live data must never reach a server of another kind."""
        with step("target"):
            if not manifest_key.startswith(f"nightly/{self._environment}/"):
                raise CodeError("other_environment")
            with psycopg.connect(target.admin, connect_timeout=10) as connection:
                ((holds_something,),) = connection.execute(_HOLDS_SOMETHING).fetchall()
            if holds_something:
                raise CodeError("target_not_empty")

    def _manifest(self, key: str) -> dict[str, Any]:
        with step("manifest"):
            manifest: dict[str, Any] = json.loads(self._store.get(key))
            if manifest.get("format_version") not in _FORMAT_VERSIONS:
                raise CodeError("unknown_format")
            if manifest["environment"] != self._environment:
                raise CodeError("other_environment")
        return manifest

    def _fetch(self, manifest: dict[str, Any], folder: Path) -> Path:
        with step("fetch"):
            dump = folder / "dump.pgc.age"
            self._store.download(manifest["dump_object_key"], dump)
            if sha256_of(dump) != manifest["dump_sha256"]:
                raise CodeError("checksum_differs")
        return dump

    @staticmethod
    def _compare(manifest: dict[str, Any], target: _Target) -> None:
        """As the application's own login, which also proves that its rights came back."""
        as_app = target.as_role("census_app")
        with step("counts"), psycopg.connect(as_app, connect_timeout=10) as connection:
            facts = asdict(read_facts(connection))
        for name, fields in _SAME:
            with step(name):
                if any(facts[field] != manifest[field] for field in fields):
                    raise CodeError("differs_from_manifest")
        engine = create_engine(
            "postgresql+psycopg://", creator=lambda: psycopg.connect(as_app), poolclass=NullPool
        )
        try:
            with transaction(engine) as db:
                with step("chain"):
                    if verify_chain(db) is not None:
                        raise CodeError("chain_broken")
                with step("submissions"):
                    if verify_submissions(db):
                        raise CodeError("submission_differs")
        finally:
            engine.dispose()
        with step("rights"), psycopg.connect(as_app, connect_timeout=10) as connection:
            try:
                connection.execute("DELETE FROM submission")
            except errors.InsufficientPrivilege:
                return
            raise CodeError("may_delete")
