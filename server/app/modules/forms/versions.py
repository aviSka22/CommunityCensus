"""What the phones and the sync route ask about the versions that are loaded."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.core.errors import ApiError

_IS_LOADED = text("SELECT EXISTS (SELECT FROM form_version WHERE version_no = :number)")
_WHO_ASKS = text("""
    SELECT form_test_group AS in_group,
        (SELECT coalesce(max(change_seq), 0) FROM form_version) AS last_change
    FROM member WHERE id = :member_id
""")
# With its text every time. A phone may have passed the number under which a version was loaded and
# still not have the version: it was only tried out then, or it changed again and stood on a later
# page.
_CHANGES = text("""
    SELECT version_no, status, starts_at, definition_hash, change_seq, definition_text
    FROM form_version
    WHERE change_seq > :since AND (status <> 'testing' OR :in_group)
    ORDER BY change_seq
    LIMIT :most
""")


def is_loaded(db: Session, number: int) -> bool:
    """Whether records may name this version: in use, only tried out, or withdrawn long ago."""
    loaded: bool = db.execute(_IS_LOADED, {"number": number}).scalar_one()
    return loaded


@dataclass(frozen=True, slots=True)
class Changes:
    """A page of what a member's phone has not seen yet."""

    in_group: bool
    versions: Sequence[Row[Any]]
    has_more: bool
    # The number to ask from the next time.
    marker: int


def changes_since(db: Session, member_id: uuid.UUID, since: int, most: int) -> Changes:
    """The versions that changed after change number ``since``, each once and as it stands now.

    Refuses a number that was never given. After a restore a phone can hold one, and would
    otherwise wait for the server to come past it.
    """
    asker = db.execute(_WHO_ASKS, {"member_id": member_id}).one()
    if since > asker.last_change:
        raise ApiError("bad_marker")
    found = db.execute(
        _CHANGES, {"in_group": asker.in_group, "since": since, "most": most + 1}
    ).all()
    page = found[:most]
    return Changes(
        in_group=asker.in_group,
        versions=page,
        has_more=len(found) > most,
        marker=page[-1].change_seq if page else since,
    )
