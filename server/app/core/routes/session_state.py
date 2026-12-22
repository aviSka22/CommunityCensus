"""What the server knows of a session, in the one order in which it is told.

The five answers that the app understands (security.md section 2): a member's state comes before
that of the phone, and the phone's before that of the session, because a session that ended for
one of the first two reasons is better explained by that reason.
"""

from typing import Any

from sqlalchemy import Row, Select, column, select, table, text

SESSION = table("session", column("member_id"), column("device_id")).alias("s")
_MEMBER = table("member", column("id")).alias("m")
_DEVICE = table("device", column("id")).alias("d")
_STATE = text("""
    m.state AS member_state, m.frozen, d.binding_state,
    (s.ended_at IS NOT NULL
     OR s.refresh_last_used_at <= now() - make_interval(days => :idle_days)
     OR (s.absolute_expires_at IS NOT NULL AND s.absolute_expires_at <= now())) AS is_over
""")
IDLE_DAYS = "refresh_idle_days"


def with_state(columns: str, found_by: str) -> Select[Any]:
    """These columns of session s and what ``refusal_of`` needs. Asks for ``idle_days``."""
    return (
        select(text(columns), _STATE)
        .select_from(
            SESSION.join(_MEMBER, _MEMBER.c.id == SESSION.c.member_id).join(
                _DEVICE, _DEVICE.c.id == SESSION.c.device_id
            )
        )
        .where(text(found_by))
    )


def refusal_of(row: Row[Any]) -> str | None:
    """The code to answer with, or None for a session that lives."""
    if row.member_state != "active":
        return "member_switched_off"
    if row.frozen:
        return "frozen"
    if row.binding_state != "bound":
        return "phone_lost" if row.binding_state == "lost" else "phone_replaced"
    return "session_expired" if row.is_over else None
