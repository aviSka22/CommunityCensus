"""The list of readiness checks. A later stage adds its own with ``add``."""

import logging
from collections.abc import Callable
from dataclasses import dataclass

_logger = logging.getLogger("app.health")

type Check = Callable[[], bool]


@dataclass(frozen=True, slots=True)
class CheckResult:
    """A check's name and whether it passed. Nothing else about it leaves the server."""

    name: str
    ok: bool


class ReadinessChecks:
    """Checks run in the order in which they were added."""

    def __init__(self) -> None:
        self._checks: dict[str, Check] = {}

    def add(self, name: str, check: Check) -> None:
        if name in self._checks:
            raise ValueError(f"the readiness check {name} is already registered")
        self._checks[name] = check

    def run(self) -> list[CheckResult]:
        return [
            CheckResult(name, self._passes(name, check)) for name, check in self._checks.items()
        ]

    @staticmethod
    def _passes(name: str, check: Check) -> bool:
        try:
            passed = check()
        except Exception:
            _logger.exception("readiness_check_raised", extra={"fields": {"check": name}})
            return False
        if not passed:
            _logger.warning("readiness_check_failed", extra={"fields": {"check": name}})
        return passed
