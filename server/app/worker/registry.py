"""What a job's code gets, and which code runs which kind."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Engine

from app.core.settings import ConfigTable


@dataclass(frozen=True, slots=True)
class JobRun:
    """One attempt at one job. The payload holds IDs, codes and numbers only."""

    id: int
    kind: str
    payload: Mapping[str, Any]
    attempt: int
    engine: Engine
    config: ConfigTable


type Handler = Callable[[JobRun], None]
"""Must be safe to repeat: a worker can die after the work and before the job is marked done."""


class JobError(Exception):
    """Raise it to end an attempt with a code of one's own in ``job.last_error_code``."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)
