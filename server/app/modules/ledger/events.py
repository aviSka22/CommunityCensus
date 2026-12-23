"""Every kind of event the ledger may hold. S43 checks this list against the rebuild."""

from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType


@dataclass(frozen=True, slots=True)
class EventType:
    """One kind, and whether its entries name a subject."""

    name: str
    has_subject: bool


_EVENT_TYPES = (
    EventType("audit.checkpoint", has_subject=False),
    # A held household enters the counts (S17). Its source is a row of household_release.
    EventType("household.released", has_subject=True),
    EventType("submission.received", has_subject=True),
)

EVENT_TYPES: Mapping[str, EventType] = MappingProxyType({kind.name: kind for kind in _EVENT_TYPES})
