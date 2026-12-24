"""Building the database: by the release login, forwards only, and keeping what is stored."""

import hashlib
import shutil
import sys
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import psycopg
import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions, phone_of

from app.core.db import make_engine, transaction
from app.modules.ledger import verify_chain, verify_submissions
from migrations import frozen
from migrations.__main__ import main
from migrations.bootstrap import bootstrap
from migrations.upgrade import (
    FOLDER,
    NotPreparedError,
    configuration,
    known_revisions,
    upgrade,
)
from tests.databases import CensusDatabase, bootstrap_alone, new_database, prepare
from tests.db.conftest import Logins


def test_the_release_login_built_everything_and_no_login_is_a_superuser(
    two_logins: Logins,
) -> None:
    revision = two_logins.app.execute("SELECT version_num FROM alembic_version").fetchall()
    assert revision == [(known_revisions()[-1],)]
    owners = two_logins.admin.execute("""
        SELECT DISTINCT pg_get_userbyid(c.relowner) FROM pg_class c
        WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    """).fetchall()
    assert owners == [("census_release",)]
    superusers = two_logins.admin.execute("""
        SELECT rolname FROM pg_roles
        WHERE rolname LIKE 'census\\_%'
          AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls)
    """).fetchall()
    assert superusers == []


def test_the_bootstrap_step_is_safe_to_run_twice(database: CensusDatabase) -> None:
    bootstrap_alone(database)
    upgrade(database.release)


def test_a_login_password_reaches_the_server_only_as_a_hash(database: CensusDatabase) -> None:
    hidden = f"synthetic-{uuid.uuid4().hex}"
    address = database.app.replace("census_app@", f"census_app:{hidden}@")
    with psycopg.connect(database.admin, autocommit=True) as admin:
        try:
            bootstrap(database.admin, database.release, address)
            row = admin.execute(
                "SELECT rolpassword FROM pg_authid WHERE rolname = 'census_app'"
            ).fetchone()
        finally:
            admin.execute("ALTER ROLE census_app PASSWORD NULL")
    assert row is not None
    assert row[0].startswith("SCRAM-SHA-256$")
    assert hidden not in row[0]


@pytest.mark.parametrize("login", ["app", "admin"])
def test_a_migration_refuses_every_other_login(login: str) -> None:
    with new_database() as database:
        bootstrap_alone(database)
        with pytest.raises(NotPreparedError, match="census_release"):
            upgrade({"app": database.app, "admin": database.admin}[login])
        assert tables_of(database) == []


def test_a_migration_names_the_missing_bootstrap_step() -> None:
    with new_database() as database, pytest.raises(NotPreparedError, match=r"PostGIS.*bootstrap"):
        upgrade(database.release)


def tables_of(database: CensusDatabase) -> list[str]:
    with psycopg.connect(database.admin) as admin:
        rows = admin.execute("""
            SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace
              AND relkind = 'r' AND relname <> 'spatial_ref_sys'
        """)
        return [name for (name,) in rows]


def test_no_revision_can_be_taken_back() -> None:
    for script in ScriptDirectory.from_config(configuration()).walk_revisions():
        with pytest.raises(RuntimeError, match="never taken back"):
            script.module.downgrade()


def facts(engine: Engine) -> list[tuple[object, ...]]:
    with transaction(engine) as db:
        assert verify_chain(db) is None
        assert verify_submissions(db) == []
        rows = db.execute(text("""
            SELECT s.record_id, s.payload_hash, encode(sha256(s.payload), 'hex'), e.*
            FROM submission s JOIN ledger_entry e USING (ledger_no) ORDER BY ledger_no
        """))  # fmt: skip
        return [tuple(row) for row in rows]


# As the first revision has it, before any later one added a column.
_FIRST_SUBMISSION = text("""
    INSERT INTO submission
        (record_id, rev, payload, payload_hash, device_id, member_id, received_at, ledger_no)
    VALUES
        (:record_id, 1, :payload, :payload_hash, :device_id, :member_id, :received_at, :ledger_no)
""")


def test_records_stored_under_the_first_revision_survive_every_later_one() -> None:
    with new_database() as database:
        prepare(database, known_revisions()[0])
        engine = make_engine(database.app, pool_size=2)
        phone = phone_of(3)
        with transaction(engine) as db:
            ids = {"member": phone.id, "device": phone.device_id}
            db.execute(text("INSERT INTO member (id) VALUES (:member)"), ids)
            db.execute(text("INSERT INTO device (id, member_id) VALUES (:device, :member)"), ids)
        append_submissions(engine, seed=3, count=200, statement=_FIRST_SUBMISSION)
        before = facts(engine)
        upgrade(database.release)
        assert len(before) == 200
        assert facts(engine) == before
        engine.dispose()


_WAITS = "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted AND relation = %s::regclass)"


def test_no_phone_waits_long_behind_a_migration_that_waits() -> None:
    """The nightly copy reads a table for minutes, and a migration that changes it has to wait.

    Everybody who writes to the table stands behind the migration then. A record that a phone sends
    waits for five seconds and is turned away (``sync_lock_wait_ms``).
    """
    with new_database() as database, ThreadPoolExecutor(1) as release:
        prepare(database, "0010")
        with (
            psycopg.connect(database.admin) as copy,
            psycopg.connect(database.app, autocommit=True) as phone,
        ):
            copy.execute("LOCK TABLE household IN ACCESS SHARE MODE")
            migration = release.submit(upgrade, database.release, "0011")
            while phone.execute(_WAITS, ["household"]).fetchone() == (False,):
                assert not migration.done()
            phone.execute("SET lock_timeout = '5s'")
            with phone.transaction():
                phone.execute("LOCK TABLE household IN ROW EXCLUSIVE MODE")
            with pytest.raises(NotPreparedError, match=r"in use.*nightly copy.*again later"):
                migration.result(timeout=30)
        assert revision_of(database) == "0010"
        # The copy is made.
        upgrade(database.release, "0011")
        assert revision_of(database) == "0011"


def revision_of(database: CensusDatabase) -> str:
    with psycopg.connect(database.admin) as admin:
        ((revision,),) = admin.execute("SELECT version_num FROM alembic_version").fetchall()
        return str(revision)


# The file of the newest revision, which nothing else is built on.
NEWEST = max(path.name for path in (FOLDER / "versions").glob("0*.py"))


@pytest.fixture
def revisions(tmp_path: Path) -> Path:
    """A copy of the migrations, whose lock file counts as committed."""
    folder = tmp_path / "migrations"
    shutil.copytree(FOLDER, folder, ignore=shutil.ignore_patterns("__pycache__"))
    return folder


def lock_of(folder: Path) -> str:
    return (folder / frozen.LOCK).read_text("utf-8")


def new_revision(folder: Path, name: str, revision: str, after: str) -> Path:
    body = (folder / "versions" / "0002_register.py").read_text("utf-8")
    body = body.replace('revision = "0002"', f'revision = "{revision}"', 1)
    path = folder / "versions" / name
    path.write_text(body.replace('down_revision = "0001"', f'down_revision = "{after}"'), "utf-8")
    return path


def add_line(folder: Path, path: Path) -> None:
    line = f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
    (folder / frozen.LOCK).write_text(lock_of(folder) + line, "utf-8")


def test_the_committed_revisions_are_unchanged() -> None:
    assert frozen.problems() == []


def test_a_new_revision_with_its_line_is_welcome(revisions: Path) -> None:
    committed = lock_of(revisions)
    path = new_revision(revisions, "0099_new.py", "0099", known_revisions()[-1])
    assert frozen.problems(revisions, [committed]) == [f"0099_new.py has no line in {frozen.LOCK}"]
    add_line(revisions, path)
    assert frozen.problems(revisions, [committed]) == []


def edit(folder: Path) -> None:
    path = folder / "versions" / "0002_register.py"
    path.write_bytes(path.read_bytes().replace(b"households", b"Households", 1))


def edit_with_its_line(folder: Path) -> None:
    old = hashlib.sha256((folder / "versions/0002_register.py").read_bytes()).hexdigest()
    edit(folder)
    new = hashlib.sha256((folder / "versions/0002_register.py").read_bytes()).hexdigest()
    (folder / frozen.LOCK).write_text(lock_of(folder).replace(old, new), "utf-8")


def rename(folder: Path) -> None:
    path = folder / "versions" / "0002_register.py"
    path.rename(path.with_name("0002_households.py"))


def delete(folder: Path) -> None:
    (folder / "versions" / NEWEST).unlink()


def delete_with_its_line(folder: Path) -> None:
    delete(folder)
    kept = [line for line in lock_of(folder).splitlines(keepends=True) if NEWEST not in line]
    (folder / frozen.LOCK).write_text("".join(kept), "utf-8")


def second_head(folder: Path) -> None:
    add_line(folder, new_revision(folder, "0099_aside.py", "0099", "0001"))


@pytest.mark.parametrize(
    ("spoil", "said"),
    [
        (edit, "0002_register.py was changed after"),
        (edit_with_its_line, "the committed line of 0002_register.py was changed"),
        (rename, "0002_register.py is in versions.lock and its file is gone"),
        (delete, f"{NEWEST} is in versions.lock and its file is gone"),
        (delete_with_its_line, f"the committed line of {NEWEST} was changed or removed"),
        (second_head, "there must be one head, and there are 2"),
    ],
)
def test_a_committed_revision_is_frozen(
    revisions: Path, spoil: Callable[[Path], None], said: str
) -> None:
    committed = lock_of(revisions)
    assert frozen.problems(revisions, [committed]) == []
    spoil(revisions)
    assert any(said in problem for problem in frozen.problems(revisions, [committed]))


@pytest.mark.parametrize("step", ["bootstrap", "upgrade"])
def test_a_wrong_address_is_said_in_one_sentence(
    step: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    hidden = "synthetic-hidden-word"
    for name in ("ADMIN", "RELEASE", "APP"):
        login = {"ADMIN": "postgres", "RELEASE": "census_release", "APP": "census_app"}[name]
        address = f"postgresql://{login}:{hidden}@127.0.0.1:1/none"
        monkeypatch.setenv(f"DATABASE_URL_{name}", address)
    if step == "upgrade":
        for name in ("ADMIN", "APP"):
            monkeypatch.delenv(f"DATABASE_URL_{name}")
    monkeypatch.setattr(sys, "argv", ["migrations", step])
    assert main() == 2
    said = capsys.readouterr()
    assert said.err == (
        "The database does not answer at the given address, or refuses this login.\n"
    )
    assert hidden not in said.out + said.err
