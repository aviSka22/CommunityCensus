"""Bring a database to a revision, as ``census_release`` and as nobody else."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, create_engine, text
from sqlalchemy.pool import NullPool

from app.core.db import driver_address

FOLDER = Path(__file__).parent
RELEASE_LOGIN = "census_release"
_ROLES = (RELEASE_LOGIN, "census_app", "census_erasure", "census_retention")


class NotPreparedError(Exception):
    """The database or the login is not what a migration needs. Nothing was changed."""


def configuration(folder: Path = FOLDER) -> Config:
    config = Config()
    config.set_main_option("script_location", str(folder).replace("%", "%%"))
    return config


def known_revisions(folder: Path = FOLDER) -> tuple[str, ...]:
    """Every revision that this code knows, oldest first. The last one is the head."""
    scripts = ScriptDirectory.from_config(configuration(folder))
    return tuple(script.revision for script in scripts.walk_revisions())[::-1]


def upgrade(address: str, revision: str = "head") -> None:
    engine = create_engine(driver_address(address), poolclass=NullPool)
    with engine.connect() as connection:
        _check(connection)
        # Alembic opens a transaction for each revision, so none may be open now.
        connection.rollback()
        config = configuration()
        config.attributes["connection"] = connection
        command.upgrade(config, revision)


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
