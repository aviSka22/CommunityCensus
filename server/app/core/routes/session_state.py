"""What the server knows of a session, in the one order in which it is told.

The five answers that the app understands (security.md section 2): a member's state comes before
that of the phone, and the phone's before that of the session, because a session that ended for
one of the first two reasons is better explained by that reason.
"""

from typing import Any

from sqlalchemy import Row

# Of the tables member m, device d and session s. Needs the parameter ``idle_days``.
STATE_COLUMNS = """
    m.state AS member_state, m.frozen, d.binding_state,
    (s.ended_at IS NOT NULL
     OR s.refresh_last_used_at <= now() - make_interval(days => :idle_days)
     OR (s.absolute_expires_at IS NOT NULL AND s.absolute_expires_at <= now())) AS is_over
"""
IDLE_DAYS = "refresh_idle_days"


def refusal_of(row: Row[Any]) -> str | None:
    """The code to answer with, or None for a session that lives."""
    if row.member_state != "active":
        return "member_switched_off"
    if row.frozen:
        return "frozen"
    if row.binding_state != "bound":
        return "phone_lost" if row.binding_state == "lost" else "phone_replaced"
    return "session_expired" if row.is_over else None
