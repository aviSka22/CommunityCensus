"""Connections of the database tests."""

from collections.abc import Iterator
from typing import NamedTuple

import psycopg
import pytest

from tests.databases import ADMIN_ADDRESS, CensusDatabase


@pytest.fixture(scope="session")
def admin_connection() -> Iterator[psycopg.Connection]:
    """A connection as the database's own admin. No database: the tests fail, never skip."""
    with psycopg.connect(ADMIN_ADDRESS, connect_timeout=5, autocommit=True) as connection:
        yield connection


class Logins(NamedTuple):
    """One connection for each login, and the admin's for what a test must force."""

    app: psycopg.Connection
    release: psycopg.Connection
    admin: psycopg.Connection


@pytest.fixture
def two_logins(database: CensusDatabase) -> Iterator[Logins]:
    with (
        psycopg.connect(database.app, autocommit=True) as app,
        psycopg.connect(database.release, autocommit=True) as release,
        psycopg.connect(database.admin, autocommit=True) as admin,
    ):
        yield Logins(app, release, admin)
