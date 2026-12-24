"""Databases for tests, on the real PostgreSQL that ``tools/dev/db-up`` starts.

One database is built once by the bootstrap step and the migrations; each test gets a copy.
"""

import fcntl
import os
import tempfile
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import psycopg
from psycopg import sql
from sqlalchemy import make_url

from app.core.actor import Actor, acting_as
from app.core.db import make_engine, transaction
from app.modules.forms.publish import load_base
from app.modules.forms.review import FORMS, Review
from migrations.bootstrap import bootstrap
from migrations.upgrade import upgrade

# The address that tools/dev/db-up prints. A session database holds synthetic data only and
# listens on its own machine only, so it has no password.
ADMIN_ADDRESS = os.environ.get(
    "TEST_DATABASE_ADMIN_URL", "postgresql://postgres@127.0.0.1:55432/postgres"
)

FIRST_FORM = FORMS / "form-v0001.json"

_TURN = Path(tempfile.gettempdir()) / "communitycensus-tests.turn"


@dataclass(frozen=True, slots=True)
class CensusDatabase:
    """One database and the address of it for each login."""

    name: str

    def _address(self, login: str | None = None) -> str:
        address = make_url(ADMIN_ADDRESS).set(database=self.name)
        if login is not None:
            address = address.set(username=login)
        return address.render_as_string(hide_password=False)

    @property
    def admin(self) -> str:
        return self._address()

    @property
    def release(self) -> str:
        return self._address("census_release")

    @property
    def app(self) -> str:
        return self._address("census_app")


@contextmanager
def new_database(copy_of: CensusDatabase | None = None) -> Iterator[CensusDatabase]:
    """An empty database, or a copy of another. It is gone after the block."""
    database = CensusDatabase(f"census_test_{uuid.uuid4().hex[:12]}")
    name = sql.Identifier(database.name)
    source = sql.SQL("") if copy_of is None else sql.Identifier(copy_of.name)
    create = sql.SQL("CREATE DATABASE {} TEMPLATE {}" if copy_of else "CREATE DATABASE {}{}")
    with psycopg.connect(ADMIN_ADDRESS, connect_timeout=5, autocommit=True) as admin:
        admin.execute(create.format(name, source))
        # Nothing here has to outlive a power cut, and waiting for the disk is most of a test.
        admin.execute(sql.SQL("ALTER DATABASE {} SET synchronous_commit = off").format(name))
        try:
            yield database
        finally:
            admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(name))


def put_back(database: CensusDatabase, copy: CensusDatabase) -> None:
    """The database is lost, and what a copy of it holds takes its place. Nobody is connected."""
    name = sql.Identifier(database.name)
    with psycopg.connect(ADMIN_ADDRESS, connect_timeout=5, autocommit=True) as admin:
        admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(name))
        create = sql.SQL("CREATE DATABASE {} TEMPLATE {}")
        admin.execute(create.format(name, sql.Identifier(copy.name)))
        admin.execute(sql.SQL("ALTER DATABASE {} SET synchronous_commit = off").format(name))
    bootstrap_alone(database)


def prepare(database: CensusDatabase, revision: str = "head") -> None:
    """The two steps of a real host: the admin's, then the release login's."""
    bootstrap_alone(database)
    upgrade(database.release, revision)


def load_form(database: CensusDatabase) -> None:
    """Version 1 of the form, as every deployment brings it.

    For every test that sends records: one that names a form version nobody has loaded is held.
    """
    engine = make_engine(database.app, pool_size=1)
    try:
        with acting_as(Actor("technical", label="synthetic.deployment")), transaction(engine) as db:
            load_base(
                db,
                FIRST_FORM.read_bytes(),
                live=False,
                review=Review({}, {}),
                now=datetime.now(UTC),
            )
    finally:
        engine.dispose()


def bootstrap_alone(database: CensusDatabase) -> None:
    with alone_with_the_roles():
        bootstrap(database.admin)


@contextmanager
def alone_with_the_roles() -> Iterator[None]:
    """Roles belong to the whole server, so tests that run side by side take turns here."""
    with _TURN.open("w") as turn:
        fcntl.flock(turn, fcntl.LOCK_EX)
        yield
