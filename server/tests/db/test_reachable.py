"""The database the tests run against is the one that the toolchain record names."""

import re
from pathlib import Path

import psycopg

IMAGE = Path(__file__).resolve().parents[3] / "tools" / "dev" / "db-image"


def test_postgis_answers_with_the_recorded_version(admin_connection: psycopg.Connection) -> None:
    recorded = re.match(r"postgis/postgis:(\d+)-(\d+\.\d+)@sha256:", IMAGE.read_text("utf-8"))
    assert recorded is not None
    admin_connection.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    row = admin_connection.execute(
        "SELECT current_setting('server_version_num')::int / 10000, postgis_lib_version()"
    ).fetchone()
    assert row is not None
    assert str(row[0]) == recorded[1]
    assert row[1].startswith(f"{recorded[2]}.")
