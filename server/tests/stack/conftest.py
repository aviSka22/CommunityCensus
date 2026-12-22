"""The running stack, from outside: its scripts, its containers and variants of its image."""

import secrets
import subprocess
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from sqlalchemy import Engine

from app.core.db import make_engine
from tests.stack_settings import from_host, image_in_service

ROOT = Path(__file__).parents[3]


def run(*words: str, fails: bool = False, given: str | None = None) -> str:
    """Both outputs of a program, which must end as expected."""
    done = subprocess.run(
        words, check=False, cwd=ROOT, input=given, stdout=subprocess.PIPE, text=True,
        stderr=subprocess.STDOUT,
    )  # fmt: skip
    # Not the whole result: its arguments can hold a throwaway secret, and this goes to a log.
    failed = done.returncode != 0
    assert failed == fails, done.stdout
    return done.stdout


def in_stack(*words: str, fails: bool = False) -> str:
    return run("ops/compose/stack", "run", *words, fails=fails)


@pytest.fixture
def register() -> Iterator[Engine]:
    """The stack's own database, as the application's login."""
    engine = make_engine(from_host()["DATABASE_URL_APP"], pool_size=2)
    yield engine
    engine.dispose()


@pytest.fixture
def variant() -> Iterator[Callable[[str], str]]:
    """The image in service with something added: what a bad release looks like."""
    made: list[str] = []
    # A recipe can name an image by its tag only.
    base = f"stack-test:{secrets.token_hex(4)}"
    run("docker", "tag", image_in_service(), base)

    def build(recipe: str) -> str:
        text = f"FROM {base}\nUSER 0\n{recipe}\nUSER 10001:10001\n"
        made.append(
            run("docker", "build", "--quiet", "--provenance=false", "-", given=text).strip()
        )
        return made[-1]

    yield build
    run("docker", "image", "rm", "--force", base, *made)
