"""The stack that ``ops/compose/stack up`` started, for the tests that need more than a database."""

import subprocess
from pathlib import Path

import pytest

FOLDER = Path.home() / ".cache/communitycensus-stack"
PROJECT = "census-stack"


def from_host() -> dict[str, str]:
    """The settings of the stack's server, with the addresses that this machine sees."""
    file = FOLDER / "from-host.env"
    if not file.is_file():
        pytest.fail("the stack is not running: start it with ops/compose/stack up")
    return dict(line.split("=", 1) for line in file.read_text().splitlines())


def container(service: str) -> str:
    return f"{PROJECT}-{service}-1"


def image_in_service() -> str:
    asked = ["docker", "inspect", "--format", "{{.Image}}", container("api")]
    return subprocess.run(asked, check=True, capture_output=True, text=True).stdout.strip()
