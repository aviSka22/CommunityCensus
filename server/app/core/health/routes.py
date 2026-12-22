"""The two health routes."""

from typing import Literal

from fastapi import Request
from pydantic import BaseModel

from app.core.errors import ApiError, ErrorField, ErrorResponse
from app.core.health.checks import ReadinessChecks
from app.core.routes import declare, gated_router

router = gated_router("/health", "health")

_SAYS_NOTHING = "It tells nothing about anyone, and a monitor asks for it all day."


class LiveAnswer(BaseModel):
    """The process runs."""

    status: Literal["ok"] = "ok"


class ReadyCheck(BaseModel):
    """One check that passed."""

    name: str
    ok: bool


class ReadyAnswer(BaseModel):
    """The server can do its work."""

    status: Literal["ok"] = "ok"
    checks: list[ReadyCheck]


@router.get("/live")
@declare("public", write=False, repeat="none", no_audit_reason=_SAYS_NOTHING)
def health_live() -> LiveAnswer:
    """Answers while the process runs. It checks nothing else."""
    return LiveAnswer()


@router.get("/ready", responses={503: {"model": ErrorResponse, "description": "Not ready"}})
@declare("public", write=False, repeat="none", no_audit_reason=_SAYS_NOTHING)
def health_ready(request: Request) -> ReadyAnswer:
    """Answers 200 only when every registered check passes."""
    checks: ReadinessChecks = request.app.state.readiness
    results = checks.run()
    if not all(result.ok for result in results):
        failed = [result.name for result in results if not result.ok and not result.skipped]
        # The names alone: whoever watches the server needs them, and they tell nothing else.
        raise ApiError(
            "not_ready", fields=[ErrorField(path=name, reason="check_failed") for name in failed]
        )
    return ReadyAnswer(checks=[ReadyCheck(name=result.name, ok=result.ok) for result in results])
