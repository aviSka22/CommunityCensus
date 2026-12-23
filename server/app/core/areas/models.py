"""What the two tables of the places hold, as the rest of the server sees it."""

import re
import uuid
from dataclasses import dataclass
from typing import Literal, Self

type Level = Literal["state", "district", "taluk", "hobli", "village", "ward"]
type Status = Literal["active", "retired"]


@dataclass(frozen=True, slots=True)
class Area:
    """A place. The four IDs are what it lies in, not itself. ``parent_id`` is the nearest."""

    id: uuid.UUID
    level: Level
    parent_id: uuid.UUID | None
    district_id: uuid.UUID | None
    taluk_id: uuid.UUID | None
    hobli_id: uuid.UUID | None
    name_kn: str
    name_en: str
    status: Status
    changed_in: int


@dataclass(frozen=True, slots=True)
class Alias:
    """Another name by which a place is found. It is never shown."""

    id: uuid.UUID
    area_id: uuid.UUID
    alias: str
    status: Status
    changed_in: int


@dataclass(frozen=True, slots=True)
class Names:
    """What a place is called."""

    kn: str
    en: str


@dataclass(frozen=True, slots=True)
class ListVersion:
    """Which list is loaded, and the version in which one of its rows last changed."""

    list_id: str
    version: int


_LAST_ID = uuid.UUID(int=2**128 - 1)
_CURSOR = re.compile(r"([1-9][0-9]{0,8})\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})", re.ASCII)


@dataclass(frozen=True, slots=True)
class Cursor:
    """A row in the order in which changes are told: by version, and by ID within one.

    A row that changes again gets a higher version, so it moves behind every cursor.
    """

    version: int
    id: uuid.UUID = _LAST_ID

    @classmethod
    def read(cls, given: str) -> Self | None:
        """What ``str`` wrote, or None."""
        found = _CURSOR.fullmatch(given)
        return found and cls(int(found[1]), uuid.UUID(found[2]))

    def __str__(self) -> str:
        return f"{self.version}.{self.id}"


@dataclass(frozen=True, slots=True)
class Changes:
    """A page of the rows that changed after a cursor."""

    areas: tuple[Area, ...] = ()
    aliases: tuple[Alias, ...] = ()
    # The last row of the page, when there are more behind it.
    next_after: Cursor | None = None
    # The list that was loaded when they were read. None without a row.
    list_id: str | None = None
