"""What the nightly copy and the restore check share: their steps, their folder, their row."""

import errno
import fcntl
import hashlib
import json
import logging
import os
import shutil
import subprocess
import uuid
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import psycopg
from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.db import transaction
from app.core.files import FileStoreError

_logger = logging.getLogger("app.ops")

_ADD = text("""
    INSERT INTO backup_run (id, kind, environment, started_at, finished_at, result, checksum,
                            manifest_key, detail)
    VALUES (:id, :kind, :environment, :started_at, clock_timestamp(), :result, :checksum,
            :manifest_key, CAST(:detail AS jsonb))
""")


class RunFailedError(Exception):
    """A run ends here. The step and the code go into its row; nothing else is known of it."""

    def __init__(self, step: str, code: str) -> None:
        self.step = step
        self.code = code
        super().__init__(f"{step}: {code}")


class CodeError(Exception):
    """Raise it inside a step, to end the run with a code of one's own."""


@contextmanager
def step(name: str) -> Iterator[None]:
    """Whatever goes wrong inside fails the run at this step. Its text may hold an address."""
    try:
        yield
    except RunFailedError:
        raise
    except CodeError as error:
        raise RunFailedError(name, str(error)) from None
    except FileStoreError as error:
        # The store's own code, such as AccessDenied, helps the operator and names nobody.
        _logger.warning("store_refused", extra={"fields": {"step": name, "reason": str(error)}})
        raise RunFailedError(name, "store_error") from None
    except (psycopg.Error, SQLAlchemyError) as error:
        _logger.warning(
            "database_refused", extra={"fields": {"step": name, "reason": type(error).__name__}}
        )
        raise RunFailedError(name, "database_error") from None
    except OSError as error:
        raise RunFailedError(
            name, "no_space" if error.errno == errno.ENOSPC else "file_error"
        ) from None


@dataclass
class Run:
    """One run, as its row will tell it."""

    kind: str
    environment: str
    started_at: datetime
    id: uuid.UUID = field(default_factory=uuid.uuid4)
    checksum: str | None = None
    manifest_key: str | None = None
    detail: dict[str, int | str] = field(default_factory=dict)
    failed_at: RunFailedError | None = None

    @property
    def verified(self) -> bool:
        return self.failed_at is None


def database_time(engine: Engine) -> datetime:
    with engine.connect() as connection:
        now: datetime = connection.execute(text("SELECT clock_timestamp()")).scalar_one()
    return now


def write_row(engine: Engine, run: Run) -> None:
    """The last act of every run. A run that dies before it leaves no row, and so no copy."""
    if run.failed_at:
        run.detail = {"step": run.failed_at.step, "code": run.failed_at.code}
    fields = {"run": str(run.id), "kind": run.kind}
    if run.failed_at:
        fields |= {"step": run.failed_at.step, "reason": run.failed_at.code}
    with transaction(engine) as db:
        db.execute(
            _ADD,
            {
                "id": run.id,
                "kind": run.kind,
                "environment": run.environment,
                "started_at": run.started_at,
                "result": "verified" if run.verified else "failed",
                "checksum": run.checksum,
                "manifest_key": run.manifest_key,
                "detail": json.dumps(run.detail),
            },
        )
    if run.verified:
        _logger.info("backup_run_verified", extra={"fields": fields})
    else:
        _logger.error("backup_run_failed", extra={"fields": fields})


@contextmanager
def working_folder(scratch: Path, kind: str) -> Iterator[Path]:
    """A folder of the run's own, gone at the end whatever happens.

    It holds everything the register holds, unencrypted. What a killed run left is removed first;
    the lock makes sure that no other run of this kind is still using it.
    """
    with (scratch / f"{kind}.lock").open("w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise CodeError("already_running") from None
        folder = scratch / kind
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(mode=0o700)
        try:
            yield folder
        finally:
            shutil.rmtree(folder)


def run_program(name: str, *arguments: str, environ: Mapping[str, str] | None = None) -> None:
    """A program of the image. Its output can hold stored rows, so only its exit code is kept."""
    done = subprocess.run(  # noqa: S603  # Every caller names the program and builds its words.
        [name, *arguments],
        env={"PATH": os.environ["PATH"], **(environ or {})},
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=False,
    )
    _require_success(name, done.returncode)


def lines_of(name: str, *arguments: str) -> Iterator[str]:
    """What a program of the image writes, line by line. Only at its end is it known to be whole."""
    with subprocess.Popen(  # noqa: S603  # As above.
        [name, *arguments],
        env={"PATH": os.environ["PATH"]},
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
    ) as program:
        for line in program.stdout or ():
            yield line.decode()
    _require_success(name, program.returncode)


def _require_success(name: str, exit_code: int) -> None:
    if exit_code != 0:
        _logger.warning("program_failed", extra={"fields": {"program": name, "exit": exit_code}})
        raise CodeError(f"{name}_failed")


def postgres_environment(address: str) -> dict[str, str]:
    """The address as the variables that PostgreSQL's programs read.

    A password on a command line could be read by every program of the machine.
    """
    return {
        option.envvar.decode(): option.val.decode()
        for option in psycopg.pq.Conninfo.parse(address.encode())
        if option.envvar and option.val
    }


def sha256_of(path: Path) -> str:
    with path.open("rb") as content:
        return hashlib.file_digest(content, "sha256").hexdigest()
