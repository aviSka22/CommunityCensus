"""Why a record is held when it arrives (sync-protocol.md section 7). Its content is no reason.

``unreadable`` comes from the projector. ``after_close`` is reserved for the closing of the census
and never given here.
"""

from typing import Literal

from app.modules.sync.resolver import Uploader

type HoldReason = Literal["not_bound_phone", "member_inactive", "no_live_sign_in"]


def reason_to_hold(uploader: Uploader) -> HoldReason | None:
    """The first one that applies, or None: the record counts.

    The phone comes first. What a lost or replaced phone sends always waits for a leader, while
    the other two reasons can end by themselves when the member is back (PA-44).
    """
    if not uploader.phone_is_bound:
        return "not_bound_phone"
    if not uploader.member_is_active:
        return "member_inactive"
    if uploader.auth_mode == "credential":
        return "no_live_sign_in"
    return None
