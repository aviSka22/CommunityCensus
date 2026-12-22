"""Run the SQL files of this folder."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import psycopg

_FOLDER = Path(__file__).parent


def bootstrap(admin_address: str, *login_addresses: str) -> None:
    """Prepare one database. Safe to run twice.

    The password in each login's own address becomes that login's password. It is hashed here,
    so the server and its log never see it. An address without one changes no password.
    """
    with psycopg.connect(admin_address, connect_timeout=10) as connection:
        for name in ("roles.sql", "grants.sql"):
            connection.execute((_FOLDER / name).read_bytes())
        for address in login_addresses:
            _set_password(connection, address)


@contextmanager
def around_a_restore(admin_address: str) -> Iterator[None]:
    """Prepare an empty database, let the block restore into it as census_release, and hand over
    what a dump cannot name. No password is set: the roles may be those of a server in service.
    """
    bootstrap(admin_address)
    _as_release(admin_address, "before_restore.sql")
    yield
    _as_release(admin_address, "after_restore.sql")


def _as_release(admin_address: str, name: str) -> None:
    with psycopg.connect(
        admin_address, connect_timeout=10, options="-c role=census_release"
    ) as connection:
        connection.execute((_FOLDER / name).read_bytes())


def _set_password(connection: psycopg.Connection, address: str) -> None:
    parts = psycopg.conninfo.conninfo_to_dict(address)
    login, password = str(parts.get("user", "")), str(parts.get("password") or "")
    if password:
        connection.pgconn.change_password(login.encode(), password.encode())
