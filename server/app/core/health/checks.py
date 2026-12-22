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
        self._checks: dict[str, tuple[Check, str | None]] = {}

    def add(self, name: str, check: Check, *, needs: str | None = None) -> None:
        """A check that ``needs`` another fails without being run when that one failed."""
        if name in self._checks:
            raise ValueError(f"the readiness check {name} is already registered")
        if needs is not None and needs not in self._checks:
            raise ValueError(f"the readiness check {name} needs {needs}, which must come first")
        self._checks[name] = (check, needs)

    def run(self) -> list[CheckResult]:
        passed: dict[str, bool] = {}
        for name, (check, needs) in self._checks.items():
            passed[name] = (needs is None or passed[needs]) and self._passes(name, check)
        return [CheckResult(name, ok) for name, ok in passed.items()]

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
