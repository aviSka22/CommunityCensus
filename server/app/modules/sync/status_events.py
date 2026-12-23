"""What happened to a member's households after they came, told by the ledger (S17).

A stage that adds an event to the register names the status that the phone shows for it here.
"""

import uuid
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Literal, NamedTuple

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.modules.ledger import EVENT_TYPES
from app.modules.sync import release

type LaterStatus = Literal[
    "released", "returned", "duplicate", "withdrawn", "corrected", "erased", "cleared"
]
type ReasonFn = Callable[[Session, Sequence[int]], Mapping[int, str]]
"""Gives the reason code of each of these ledger entries that has one. Asked once for a page."""


@dataclass(frozen=True, slots=True)
class _Told:
    status: LaterStatus
    reason_fn: ReasonFn


_TOLD: dict[str, _Told] = {}


def register(event_type: str, status: LaterStatus, reason_fn: ReasonFn) -> None:
    """From now on a phone hears of this event. ``cleared`` takes an earlier status back."""
    if event_type not in EVENT_TYPES or not event_type.startswith("household."):
        raise ValueError(f"{event_type} is no event of a household")
    if event_type in _TOLD:
        raise ValueError(f"{event_type} has a status already")
    _TOLD[event_type] = _Told(status, reason_fn)


register(release.RELEASED, "released", release.reasons_of)


# A marker of an earlier epoch counts as the lowest of its number and of every floor since: what
# was told above a floor is lost, and is told again under its new number (PA-25). LEAST passes
# over a floor that does not exist.
_NEWEST = text("""
    SELECT record_id, event_type, ledger_no FROM (
        SELECT DISTINCT ON (entry.subject_id)
            entry.subject_id AS record_id, entry.event_type, entry.ledger_no
        FROM ledger_entry AS entry JOIN household ON household.id = entry.subject_id
        WHERE household.collected_by = :member_id
            AND entry.event_type LIKE 'household.%' AND entry.event_type = ANY(:event_types)
            AND entry.ledger_no <= :last_no
            AND entry.ledger_no > LEAST(:known_no, (
                SELECT min(floor) FROM resend_instruction WHERE ledger_epoch > :known_epoch))
        ORDER BY entry.subject_id, entry.ledger_no DESC
    ) AS newest
    ORDER BY ledger_no LIMIT :most
""")


class Position(NamedTuple):
    """A place in the ledger. A number alone says nothing once a restore has raised the epoch."""

    epoch: int
    ledger_no: int


@dataclass(frozen=True, slots=True)
class RecordStatus:
    record_id: uuid.UUID
    status: LaterStatus
    reason_code: str | None
    ledger_no: int


@dataclass(frozen=True, slots=True)
class Statuses:
    """One page. ``upto`` is what the phone names the next time."""

    statuses: list[RecordStatus]
    upto: Position
    more: bool


def statuses_after(
    db: Session, member_id: uuid.UUID, known: Position, head: Position, most: int
) -> Statuses:
    """The newest status of each household of this member that changed after ``known``.

    ``head`` was read before this, so an entry that comes meanwhile is told the next time.
    """
    found = db.execute(
        _NEWEST,
        {
            "member_id": member_id,
            "event_types": list(_TOLD),
            "known_no": known.ledger_no,
            "known_epoch": known.epoch,
            "last_no": head.ledger_no,
            "most": most + 1,
        },
    ).all()
    page = found[:most]
    more = len(found) > most
    reasons: dict[int, str] = {}
    for event_type in {row.event_type for row in page}:
        numbers = [row.ledger_no for row in page if row.event_type == event_type]
        reasons |= _TOLD[event_type].reason_fn(db, numbers)
    return Statuses(
        [
            RecordStatus(
                row.record_id,
                _TOLD[row.event_type].status,
                reasons.get(row.ledger_no),
                row.ledger_no,
            )
            for row in page
        ],
        upto=Position(head.epoch, page[-1].ledger_no) if more else head,
        more=more,
    )
