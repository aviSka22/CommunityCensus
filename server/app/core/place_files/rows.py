"""One place, one other name of a place, and a list of both."""

import uuid
from dataclasses import dataclass
from functools import cached_property

from app.core.text import comparison_key

LEVELS = ("state", "district", "taluk", "hobli", "village", "ward")


@dataclass(frozen=True, slots=True)
class Area:
    """A place. ``district_id``, ``taluk_id`` and ``hobli_id`` are what it lies in, not itself."""

    id: uuid.UUID
    level: str
    parent_id: uuid.UUID | None
    district_id: uuid.UUID | None
    taluk_id: uuid.UUID | None
    hobli_id: uuid.UUID | None
    name_kn: str
    name_en: str
    kn_reviewed: bool
    """Whether a native reader has checked the Kannada name."""
    source_code: str | None
    list_id: str
    synthetic: bool
    retired: bool
    changed_in: int

    @property
    def shown(self) -> tuple[str, str, bool]:
        """What a phone holds of it and may change. The rest never does."""
        return self.name_kn, self.name_en, self.retired


@dataclass(frozen=True, slots=True)
class Alias:
    """Another name by which a place is found. It is never shown."""

    area_id: uuid.UUID
    text: str
    kind: str
    changed_in: int
    retired: bool = False
    """Only in a database. The files hold an alias, or they do not."""

    @property
    def key(self) -> str:
        return comparison_key(self.text)

    @property
    def id(self) -> uuid.UUID:
        """The same on the server and in the app, because it is made of what it says."""
        return uuid.uuid5(self.area_id, self.key)


@dataclass(frozen=True)
class PlaceList:
    """The districts and taluks with what stands below them in one list.

    ``areas`` holds each place after the one it lies in.
    """

    id: str
    areas: tuple[Area, ...]
    aliases: tuple[Alias, ...]

    @cached_property
    def version(self) -> int:
        """A phone that has it asks for what changed after it. 0 when there is no place."""
        changed = [area.changed_in for area in self.areas]
        return max(changed + [alias.changed_in for alias in self.aliases], default=0)

    @property
    def synthetic(self) -> bool:
        return any(area.synthetic for area in self.areas)
