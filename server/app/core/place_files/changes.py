"""What differs between two states of a list, and whether phones would hear of it.

A phone asks for the rows whose ``changed_in`` is above the version that it has.
"""

from dataclasses import dataclass

from app.core.place_files.rows import Alias, Area, PlaceList


@dataclass(frozen=True, slots=True)
class Changes:
    """Each row as it is now, but for those that are no longer there."""

    added: tuple[Area, ...]
    changed: tuple[Area, ...]
    """Another name, or another status."""
    moved: tuple[Area, ...]
    """Another level, or in another place. That is never one place."""
    left: tuple[Area, ...]
    added_aliases: tuple[Alias, ...]
    left_aliases: tuple[Alias, ...]


def changes(before: PlaceList, now: PlaceList) -> Changes:
    was = {area.id: area for area in before.areas}
    stay = {area.id: area for area in now.areas}
    had = {alias.id: alias for alias in before.aliases}
    keep = {alias.id: alias for alias in now.aliases}
    both = [(was[area.id], area) for area in now.areas if area.id in was]
    return Changes(
        added=tuple(area for area in now.areas if area.id not in was),
        changed=tuple(new for old, new in both if new.shown != old.shown),
        moved=tuple(
            new for old, new in both if (new.level, new.parent_id) != (old.level, old.parent_id)
        ),
        left=tuple(area for area in before.areas if area.id not in stay),
        added_aliases=tuple(alias for key, alias in keep.items() if key not in had),
        left_aliases=tuple(alias for key, alias in had.items() if key not in keep),
    )


def unstamped(before: PlaceList, now: PlaceList) -> list[str]:
    """What a phone that has ``before`` would not be told, or would be told wrongly."""
    found = changes(before, now)
    faults = [
        f"{_said(area)} changed its level or what it lies in. A place that moves is retired, and"
        " added again with a new ID"
        for area in found.moved
    ]
    faults += [
        f"{_said(area)} is new or changed, and not stamped"
        for area in (*found.added, *found.changed)
        if area.changed_in <= before.version
    ]
    faults += [
        f"an alias of {alias.area_id} is new, and not stamped"
        for alias in found.added_aliases
        if alias.changed_in <= before.version
    ]
    if (found.left or found.left_aliases) and now.version <= before.version:
        faults.append("rows are gone, and that is not stamped")
    return faults


def _said(area: Area) -> str:
    return f"{area.level} {area.name_en} ({area.id})"
