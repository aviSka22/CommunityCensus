"""A reader and a projector for every byte format ever released. None is ever taken out."""

import json
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from types import MappingProxyType
from uuid import UUID

from app.modules.sync.format1 import Record1, UnreadableRecord, read_format1
from app.modules.sync.projector import v1
from app.modules.sync.projector.rows import Arrival, HouseholdRow, Projection


@dataclass(frozen=True, slots=True)
class _Format:
    read: Callable[[bytes], Record1]
    project: Callable[[Arrival, Record1], Projection]


_FORMATS: Mapping[int, _Format] = MappingProxyType({1: _Format(read_format1, v1.project)})


@dataclass(frozen=True, slots=True)
class Parsed:
    """What the bytes say, and in which format they say it."""

    byte_format: int
    record: Record1

    @property
    def member_id(self) -> UUID:
        return self.record.member_id

    @property
    def device_id(self) -> UUID:
        return self.record.device_id

    @property
    def form_version(self) -> int:
        """It always fits its column in ``submission``."""
        return self.record.form_version


def parse(payload: bytes) -> Parsed:
    """The slow part, for before any lock. Raises ``UnreadableRecord``."""
    byte_format = _byte_format(payload)
    if byte_format not in _FORMATS:
        raise UnreadableRecord("unknown_format")
    return Parsed(byte_format, _FORMATS[byte_format].read(payload))


def project(arrival: Arrival, parsed: Parsed) -> Projection:
    """The rows of a record. Raises ``UnreadableRecord`` when the bytes do not fit the register."""
    return _FORMATS[parsed.byte_format].project(arrival, parsed.record)


def project_unreadable(arrival: Arrival) -> Projection:
    """The row of a record that cannot be read: it is held, and only the arrival speaks (PA-51)."""
    return Projection(
        HouseholdRow(
            id=arrival.record_id,
            status="held",
            hold_reason="unreadable",
            version=1,
            collected_by=arrival.member_id,
            device_id=arrival.device_id,
            received_at=arrival.received_at,
            ledger_no=arrival.ledger_no,
        )
    )


def _byte_format(payload: bytes) -> int:
    """What the bytes call themselves. The reader of that format then reads them from the start."""
    try:
        content: object = json.loads(payload.decode("utf-8"))
    except (ValueError, RecursionError):
        raise UnreadableRecord("not_json") from None
    byte_format = content.get("format") if isinstance(content, dict) else None
    if not isinstance(byte_format, int):
        raise UnreadableRecord("unknown_format")
    return byte_format
