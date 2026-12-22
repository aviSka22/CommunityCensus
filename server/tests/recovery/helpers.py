"""What both test files ask of the database and the store."""

import hashlib
from pathlib import Path
from typing import Any

import psycopg
from sqlalchemy import Engine, Row, text
from tools.synthetic.submissions import append_submissions

from app.core.ops.backup import NightlyCopy
from app.core.ops.offsite import OffsiteStore
from app.core.ops.restore import restore_dump
from app.core.ops.runs import run_program, sha256_of
from tests.databases import CensusDatabase, alone_with_the_roles
from tests.stack_settings import FOLDER

PRIVATE_KEY = FOLDER / "backup.key"


def rows(engine: Engine) -> list[Row[Any]]:
    with engine.connect() as connection:
        return list(connection.execute(text("SELECT * FROM backup_run ORDER BY finished_at")))


def seed_register(engine: Engine, count: int = 20) -> None:
    """Submissions with their ledger entries, and households of two statuses."""
    append_submissions(engine, seed=1, count=count)
    with engine.begin() as connection:
        connection.execute(
            text("""
                INSERT INTO household
                    (id, status, version, collected_by, device_id, received_at, ledger_no)
                SELECT record_id, CASE WHEN ledger_no % 3 = 0 THEN 'held' ELSE 'active' END, 1,
                       member_id, device_id, received_at, ledger_no
                FROM submission
            """)
        )


def objects_of(copy: NightlyCopy) -> list[str]:
    """Every object that the run left in the store, by the last part of its key."""
    store = copy._store
    found = store._client.list_objects_v2(Bucket=store._bucket, Prefix=copy._prefix)
    return sorted(entry["Key"].rsplit("/", 1)[1] for entry in found.get("Contents", []))


def restored(
    store: OffsiteStore, manifest: dict[str, Any], folder: Path, target: CensusDatabase
) -> None:
    """Bring a copy back with the pieces of the real code, and keep the result to look at."""
    encrypted, plain = folder / "look.age", folder / "look.pgc"
    store.download(manifest["dump_object_key"], encrypted)
    assert sha256_of(encrypted) == manifest["dump_sha256"]
    run_program(
        "age", "--decrypt", "--identity", str(key_in(folder)), "--output", str(plain),
        str(encrypted),
    )  # fmt: skip
    assert hashlib.sha256(plain.read_bytes()).hexdigest() == manifest["plain_sha256"]
    with alone_with_the_roles():
        restore_dump(plain, target.admin)


def key_in(folder: Path) -> Path:
    """The programs see only the folders of the test."""
    key = folder / "backup.key"
    if not key.exists():
        key.write_bytes(PRIVATE_KEY.read_bytes())
    return key


def count(connection: psycopg.Connection, table: str) -> int:
    ((number,),) = connection.execute(f"SELECT count(*) FROM {table}").fetchall()
    return int(number)
