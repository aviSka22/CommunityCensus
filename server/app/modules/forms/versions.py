"""What the phones and the sync route ask about the form versions and location rules of a server."""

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
        greatest(
            0,
            (SELECT max(change_seq) FROM form_version),
            (SELECT max(change_seq) FROM location_rule)
        ) AS last_change
    FROM member WHERE id = :member_id
""")
# A rule that was replaced has a successor with a higher number, so the highest is one in use.
_NEWEST_CHANGE = text("""
    SELECT form_test_group AS in_group,
        greatest(0, rule.last, (SELECT max(change_seq) FROM form_version)) AS last_change,
        greatest(0, rule.last, (
            SELECT max(change_seq) FROM form_version WHERE status <> 'testing' OR form_test_group
        )) AS last_seen
    FROM member CROSS JOIN (SELECT max(change_seq) AS last FROM location_rule) AS rule
    WHERE id = :member_id
""")
# Versions and rules have numbers of one sequence, and the marker says that a phone has all up to
# it. So both come from one statement, which sees one moment: with two, a version that is loaded
# between them would have a lower number than a rule after it, and would be passed for ever.
#
# A version comes with its text every time. A phone may have passed the number under which it was
# loaded and still not have it: it was only tried out then, or it changed again and stood on a
# later page.
_CHANGES = text("""
    (
        SELECT change_seq, version_no, status, starts_at, definition_hash, definition_text,
            NULL AS area_id, NULL AS rule
        FROM form_version
        WHERE change_seq > :since AND (status <> 'testing' OR :in_group)
        ORDER BY change_seq
        LIMIT :most
    )
    UNION ALL
    SELECT change_seq, NULL, NULL, NULL, NULL, NULL, area_id, rule
    FROM location_rule
    WHERE change_seq > :since AND status = 'active'
    ORDER BY change_seq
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
    location_rules: Sequence[Row[Any]]
    has_more: bool
    # The number to ask from the next time.
    marker: int


@dataclass(frozen=True, slots=True)
class NewestChange:
    """Whether this member tries versions out, and the marker that their phone should have."""

    in_group: bool
    marker: int


def newest_change(db: Session, member_id: uuid.UUID, known: int) -> NewestChange:
    """``known`` itself when ``changes_since(known)`` has nothing for this member.

    So a phone asks only when the two differ. A version that is only tried out is no news to one
    who does not get it, and after a restore the phone may know a number that was never given.
    """
    row = db.execute(_NEWEST_CHANGE, {"member_id": member_id}).one()
    has_all = row.last_seen <= known <= row.last_change
    return NewestChange(row.in_group, known if has_all else row.last_seen)


def changes_since(db: Session, member_id: uuid.UUID, since: int, most: int) -> Changes:
    """What changed after change number ``since``, each once and as it stands now.

    ``most`` counts versions. A rule comes with the versions around it, for rules are few and
    small.

    Refuses a number that was never given. After a restore a phone can hold one, and would
    otherwise wait for the server to come past it.
    """
    asker = db.execute(_WHO_ASKS, {"member_id": member_id}).one()
    if since > asker.last_change:
        raise ApiError("bad_marker")
    found = db.execute(
        _CHANGES, {"in_group": asker.in_group, "since": since, "most": most + 1}
    ).all()
    versions = [change for change in found if change.area_id is None]
    later = versions[most:]
    page = [change for change in found if not later or change.change_seq < later[0].change_seq]
    return Changes(
        in_group=asker.in_group,
        versions=versions[:most],
        location_rules=[change for change in page if change.area_id is not None],
        has_more=bool(later),
        marker=page[-1].change_seq if page else since,
    )
