"""Who a member's request comes from: one indexed read of session, member and phone."""

from fastapi import Request

from app.core.errors import ApiError
from app.core.routes.callers import Caller
from app.core.routes.session_state import IDLE_DAYS, refusal_of, with_state
from app.core.tokens import ACCESS, token_hash

_SCHEME = "bearer"
_FIND = with_state(
    "s.id, s.member_id, s.device_id, s.access_expires_at <= now() AS access_is_over",
    "s.access_hash = :access_hash",
)


def member_of(request: Request) -> Caller:
    """Refuses with ``sign_in_required`` when renewing may help, else with the session's state."""
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != _SCHEME or not token.startswith(ACCESS):
        raise ApiError("sign_in_required")
    asked = {
        "access_hash": token_hash(token),
        "idle_days": request.app.state.config_table.integer(IDLE_DAYS),
    }
    with request.app.state.engine.connect() as connection:
        found = connection.execute(_FIND, asked).one_or_none()
    if found is None:
        raise ApiError("sign_in_required")
    refusal = refusal_of(found)
    if refusal is not None:
        raise ApiError(refusal)
    if found.access_is_over:
        raise ApiError("sign_in_required")
    return Caller(member_id=found.member_id, device_id=found.device_id, session_id=found.id)
