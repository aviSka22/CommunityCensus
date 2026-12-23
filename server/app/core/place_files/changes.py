"""What differs between two states of a list, and whether phones would hear of it.

A phone asks for the rows whose ``changed_in`` is above the version that it has.
"""

from dataclasses import dataclass

from app.core.place_files.read import BASE
from app.core.place_files.rows import Alias, Area, PlaceList


@dataclass(frozen=True, slots=True)
class Changes:
    """Each row as it is now, but for those that are no longer there."""

    added: tuple[Area, ...]
    changed: tuple[Area, ...]
    """Another name, or another status."""
    left: tuple[Area, ...]
    """No longer there. One that was retired before is no change."""
    added_aliases: tuple[Alias, ...]
    left_aliases: tuple[Alias, ...]


def changes(before: PlaceList, now: PlaceList) -> Changes:
    was = {area.id: area for area in before.areas}
    stay = {area.id for area in now.areas}
    had = {alias.id for alias in before.aliases if not alias.retired}
    keep = {alias.id for alias in now.aliases if not alias.retired}
    return Changes(
        added=tuple(area for area in now.areas if area.id not in was),
        changed=tuple(
            area for area in now.areas if area.id in was and area.shown != was[area.id].shown
        ),
        left=tuple(area for area in before.areas if area.id not in stay and not area.retired),
        added_aliases=tuple(it for it in now.aliases if it.id in keep and it.id not in had),
        left_aliases=tuple(it for it in before.aliases if it.id in had and it.id not in keep),
    )


def moved(before: PlaceList, now: PlaceList) -> list[str]:
    """Each place that has another level, or lies in another place. That is never one place."""
    was = {area.id: (area.level, area.parent_id) for area in before.areas}
    return [
        f"{_said(area)} changed its level or what it lies in. A place that moves is retired, and"
        " added again as a new row"
        for area in now.areas
        if was.get(area.id, (area.level, area.parent_id)) != (area.level, area.parent_id)
    ]


def gone(before: PlaceList, now: PlaceList) -> list[str]:
    """Each place that the files lost: another ID, or a file that was cut off.

    The places of another list are not lost. They are retired when this one takes its place.
    """
    stay = {area.id for area in now.areas}
    return [
        f"{_said(area)} is gone. A row stays, as retired"
        for area in before.areas
        if area.id not in stay and area.list_id in (BASE, now.id)
    ]


def unstamped(before: PlaceList, now: PlaceList) -> list[str]:
    """What a phone that has ``before`` would never be told of."""
    found = changes(before, now)
    faults = [
        f"{_said(area)} is new or changed, and not stamped"
        for area in (*found.added, *found.changed)
        if area.changed_in <= before.version
    ]
    faults += [
        f"the other name {alias.id} of {alias.area_id} is new, and not stamped"
        for alias in found.added_aliases
        if alias.changed_in <= before.version
    ]
    if (found.left or found.left_aliases) and now.version <= before.version:
        faults.append("rows are gone, and that is not stamped")
    return faults


def _said(area: Area) -> str:
    return f"{area.level} {area.name_en} ({area.id})"
