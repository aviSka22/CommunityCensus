"""A provider's admin account is no superuser. The whole way must work with its rights alone."""

import secrets
import subprocess
import time
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest

from app.core.config import load_settings
from app.core.db import make_engine
from app.core.ops.restore import RestoreVerify
from migrations.bootstrap import bootstrap
from migrations.upgrade import upgrade
from tests.recovery.helpers import key_in, rows, seed_register
from tests.recovery.test_restore_verify import copy_now

IMAGE = (Path(__file__).parents[3] / "tools/dev/db-image").read_text().strip()


@pytest.fixture
def hosted() -> Iterator[str]:
    """A PostgreSQL of its own, because roles belong to the whole server. Gives its address."""
    name = f"census-hosted-{secrets.token_hex(4)}"
    subprocess.run(
        ["docker", "run", "--detach", "--name", name, "--publish", "127.0.0.1::5432",
         "--env", "POSTGRES_HOST_AUTH_METHOD=trust", IMAGE],
        check=True, capture_output=True,
    )  # fmt: skip
    try:
        port = subprocess.run(
            ["docker", "port", name, "5432"], check=True, capture_output=True, text=True
        ).stdout.strip().rsplit(":", 1)[1]  # fmt: skip
        address = f"127.0.0.1:{port}"
        with ready(f"postgresql://postgres@{address}/postgres") as superuser:
            superuser.execute("CREATE ROLE provider_admin LOGIN CREATEROLE CREATEDB")
        with psycopg.connect(
            f"postgresql://provider_admin@{address}/postgres", autocommit=True
        ) as admin:
            for database in ("source", "target"):
                # The provider lets its admin add PostGIS. Here it is in the template.
                admin.execute(f"CREATE DATABASE {database} TEMPLATE template_postgis")
        yield address
    finally:
        subprocess.run(["docker", "rm", "--force", "--volumes", name], check=True,
                       capture_output=True)  # fmt: skip


def ready(address: str) -> psycopg.Connection:
    """The image starts twice, and only the second start listens on the network."""
    for _ in range(120):
        try:
            return psycopg.connect(address, connect_timeout=2, autocommit=True)
        except psycopg.OperationalError:
            time.sleep(0.5)
    pytest.fail("the database does not answer")


def test_the_whole_way_without_a_superuser(
    hosted: str, copy_environment: dict[str, str], tmp_path: Path
) -> None:
    source = {
        login: f"postgresql://{login}@{hosted}/source"
        for login in ("provider_admin", "census_release", "census_app")
    }
    bootstrap(source["provider_admin"])
    upgrade(source["census_release"])
    settings = load_settings({**copy_environment, "DATABASE_URL_APP": source["census_app"]})
    engine = make_engine(source["census_app"], pool_size=2)
    try:
        seed_register(engine)
        manifest = copy_now(settings, engine)
        run = RestoreVerify(settings, engine).check(
            manifest, key_in(tmp_path), f"postgresql://provider_admin@{hosted}/target"
        )
        assert run.verified, rows(engine)[-1].detail
    finally:
        engine.dispose()
