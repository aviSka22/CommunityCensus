"""The two health routes."""

from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core.errors import ApiError, ErrorResponse
from app.core.health.checks import ReadinessChecks

router = APIRouter(prefix="/health", tags=["health"])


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
def health_live() -> LiveAnswer:
    """Answers while the process runs. It checks nothing else."""
    return LiveAnswer()


@router.get("/ready", responses={503: {"model": ErrorResponse, "description": "Not ready"}})
def health_ready(request: Request) -> ReadyAnswer:
    """Answers 200 only when every registered check passes."""
    checks: ReadinessChecks = request.app.state.readiness
    results = checks.run()
    if not all(result.ok for result in results):
        raise ApiError("not_ready")
    return ReadyAnswer(checks=[ReadyCheck(name=result.name, ok=result.ok) for result in results])
