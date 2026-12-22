"""The real database that these tests use. Start one with ``tools/dev/db-up``."""

import os
from collections.abc import Iterator

import psycopg
import pytest

# The address that tools/dev/db-up prints. A session database holds synthetic data only and
# listens on its own machine only, so it has no password.
_SESSION_DATABASE = "postgresql://postgres@127.0.0.1:55432/postgres"


@pytest.fixture(scope="session")
def admin_connection() -> Iterator[psycopg.Connection]:
    """A connection as the database's own admin. No database: the tests fail, never skip."""
    address = os.environ.get("TEST_DATABASE_ADMIN_URL", _SESSION_DATABASE)
    with psycopg.connect(address, connect_timeout=5, autocommit=True) as connection:
        yield connection
