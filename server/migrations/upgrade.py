"""Bring a database to a revision, as ``census_release`` and as nobody else."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from psycopg.errors import LockNotAvailable
from sqlalchemy import Connection, create_engine, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import NullPool

from app.core.db import driver_address

FOLDER = Path(__file__).parent
RELEASE_LOGIN = "census_release"
_ROLES = (RELEASE_LOGIN, "census_app", "census_erasure", "census_retention")

# Whoever writes to a table that a migration waits for has to wait behind it, and a record that a
# phone sends does so for five seconds (``sync_lock_wait_ms``). A revision that has to wait longer,
# as one that builds an index CONCURRENTLY, sets its own.
_LONGEST_WAIT = "3s"


class NotPreparedError(Exception):
    """The database or the login is not what a migration needs now. The step changed nothing."""


def configuration(folder: Path = FOLDER) -> Config:
    config = Config()
    config.set_main_option("script_location", str(folder).replace("%", "%%"))
    return config


def known_revisions(folder: Path = FOLDER) -> tuple[str, ...]:
    """Every revision that this code knows, oldest first. The last one is the head."""
    scripts = ScriptDirectory.from_config(configuration(folder))
    return tuple(script.revision for script in scripts.walk_revisions())[::-1]


def upgrade(address: str, revision: str = "head") -> None:
    """Every step to the revision. One that has to wait for a table gives up, and can come again."""
    engine = create_engine(driver_address(address), poolclass=NullPool)
    with engine.connect() as connection:
        _check(connection)
        connection.execute(
            text("SELECT set_config('lock_timeout', :longest, false)"), {"longest": _LONGEST_WAIT}
        )
        # Alembic opens a transaction for each revision, so none may be open now.
        connection.commit()
        config = configuration()
        config.attributes["connection"] = connection
        try:
            command.upgrade(config, revision)
        except OperationalError as error:
            if not isinstance(error.orig, LockNotAvailable):
                raise
            raise NotPreparedError(
                f"A table that this migration changes has been in use for {_LONGEST_WAIT}, by the "
                "nightly copy for instance. Phones would wait behind it. Run it again later."
            ) from None


def _check(connection: Connection) -> None:
    login, superuser = connection.execute(
        text("SELECT current_user, rolsuper FROM pg_roles WHERE rolname = current_user")
    ).one()
    if login != RELEASE_LOGIN or superuser:
        raise NotPreparedError(f"Migrations run as {RELEASE_LOGIN}, which is no superuser.")
    present = set(connection.execute(text("SELECT rolname FROM pg_roles")).scalars())
    missing = [role for role in _ROLES if role not in present]
    if not connection.execute(
        text("SELECT EXISTS (SELECT FROM pg_extension WHERE extname = 'postgis')")
    ).scalar_one():
        missing.append("the PostGIS extension")
    if missing:
        raise NotPreparedError(
            f"This database lacks {', '.join(missing)}. Run the bootstrap step first: "
            "python -m migrations bootstrap"
        )
