"""Run the two SQL files in one transaction, as the admin account."""

from pathlib import Path

import psycopg

_FILES = ("roles.sql", "grants.sql")


def bootstrap(admin_address: str, *login_addresses: str) -> None:
    """Prepare one database. Safe to run twice.

    The password in each login's own address becomes that login's password. It is hashed here,
    so the server and its log never see it. An address without one changes no password.
    """
    folder = Path(__file__).parent
    with psycopg.connect(admin_address, connect_timeout=10) as connection:
        for name in _FILES:
            connection.execute((folder / name).read_bytes())
        for address in login_addresses:
            _set_password(connection, address)


def _set_password(connection: psycopg.Connection, address: str) -> None:
    parts = psycopg.conninfo.conninfo_to_dict(address)
    login, password = str(parts.get("user", "")), str(parts.get("password") or "")
    if password:
        connection.pgconn.change_password(login.encode(), password.encode())
