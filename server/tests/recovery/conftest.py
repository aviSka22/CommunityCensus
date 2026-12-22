"""A database of the test's own, the stack's store, and the programs of the stack's image."""

import os
import stat
from pathlib import Path

import pytest
from sqlalchemy import Engine

from app.core.config import Settings, load_settings
from app.core.ops.backup import NightlyCopy
from app.core.ops.offsite import OffsiteStore
from app.core.settings import ConfigTable
from tests.databases import CensusDatabase
from tests.stack_settings import from_host, image_in_service

# The image's own pg_dump, pg_restore and age, as if they were installed here.
_PROGRAM = """#!/bin/sh
exec docker run --rm --network host --user "$(id -u):$(id -g)" \\
  $(env | sed -n 's/^\\(PG[A-Z]*\\)=.*/--env \\1/p') --volume '{folder}:{folder}' \\
  --entrypoint {name} {image} "$@"
"""


@pytest.fixture(scope="session")
def programs(tmp_path_factory: pytest.TempPathFactory) -> Path:
    folder = tmp_path_factory.mktemp("programs")
    image = image_in_service()
    for name in ("pg_dump", "pg_restore", "age"):
        program = folder / name
        mounted = tmp_path_factory.getbasetemp()
        program.write_text(_PROGRAM.format(folder=mounted, name=name, image=image))
        program.chmod(program.stat().st_mode | stat.S_IXUSR)
    return folder


@pytest.fixture(autouse=True)
def _programs_on_the_path(programs: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PATH", f"{programs}{os.pathsep}{os.environ['PATH']}")


@pytest.fixture
def scratch(tmp_path: Path) -> Path:
    folder = tmp_path / "scratch"
    folder.mkdir()
    return folder


@pytest.fixture
def copy_environment(database: CensusDatabase, scratch: Path) -> dict[str, str]:
    environment = {**from_host(), "DATABASE_URL_APP": database.app}
    del environment["DATABASE_URL_ADMIN"]
    return {**environment, "BACKUP_SCRATCH_DIR": str(scratch), "IMAGE_DIGEST": "sha256:synthetic"}


@pytest.fixture
def copy_settings(copy_environment: dict[str, str]) -> Settings:
    return load_settings(copy_environment)


@pytest.fixture
def store(copy_settings: Settings) -> OffsiteStore:
    return OffsiteStore(copy_settings)


@pytest.fixture
def nightly_copy(copy_settings: Settings, engine: Engine) -> NightlyCopy:
    return NightlyCopy(copy_settings, engine, ConfigTable(engine))
