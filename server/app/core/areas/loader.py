"""Loading a list of places into the tables of this server.

One load is one transaction with one entry in the audit trail, and doing it again writes nothing
but its entry. A phone asks for the rows that changed after the version that it has, so a load is
refused when it holds something that phones would never hear of.
"""

import json
from collections.abc import Iterable
from dataclasses import asdict, dataclass, replace

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import current_actor
from app.core.place_files import (
    BASE,
    Alias,
    Area,
    PlaceList,
    RefusedPlacesError,
    changes,
    gone,
    moved,
    unstamped,
)
from app.core.text import comparison_key

# Held until the transaction ends, so one load waits for the other. It comes before the audit lock.
_LOADED_LIST = text("SELECT value #>> '{}' FROM config WHERE key = 'places_list_id' FOR UPDATE")
_NAME_LIST = text("""
    UPDATE config SET value = to_jsonb(CAST(:list_id AS text)), updated_at = now(), updated_by = :by
    WHERE key = 'places_list_id' AND value #>> '{}' <> :list_id
""")
# The columns in the order in which Area and Alias hold them.
_AREAS = text("""
    SELECT id, level, parent_id, district_id, taluk_id, hobli_id, name_kn, name_en,
        kn_review = 'reviewed', source_code, list_id, synthetic, status = 'retired', changed_in
    FROM area
""")
_ALIASES = text("SELECT area_id, alias, kind, changed_in, status = 'retired' FROM area_alias")
_PUT_AREAS = text("""
    INSERT INTO area
        (id, level, parent_id, district_id, taluk_id, hobli_id, name_kn, name_en, key_kn, key_en,
         kn_review, source_code, status, retired_at, synthetic, list_id, changed_in)
    SELECT id, level, parent_id, district_id, taluk_id, hobli_id, name_kn, name_en, key_kn, key_en,
        kn_review, source_code, status, CASE WHEN status = 'retired' THEN now() END, synthetic,
        list_id, changed_in
    FROM json_populate_recordset(CAST(NULL AS area), CAST(:rows AS json))
    ON CONFLICT (id) DO UPDATE
    SET name_kn = excluded.name_kn, name_en = excluded.name_en,
        key_kn = excluded.key_kn, key_en = excluded.key_en,
        kn_review = excluded.kn_review, source_code = excluded.source_code,
        status = excluded.status,
        retired_at =
            CASE WHEN excluded.status = 'retired' THEN coalesce(area.retired_at, now()) END,
        changed_in = greatest(area.changed_in, excluded.changed_in)
""")
_PUT_ALIASES = text("""
    INSERT INTO area_alias (id, area_id, alias, alias_key, kind, status, changed_in)
    SELECT id, area_id, alias, alias_key, kind, status, changed_in
    FROM json_populate_recordset(CAST(NULL AS area_alias), CAST(:rows AS json))
    ON CONFLICT (id) DO UPDATE SET status = excluded.status, changed_in = excluded.changed_in
""")
_NO_PLACE = text("SELECT NOT EXISTS (SELECT FROM area)")


@dataclass(frozen=True, slots=True)
class Loaded:
    """The list that is loaded now, and how many rows were written for it."""

    list_id: str
    version: int
    added: int
    changed: int
    """Another name or code, a checked name, or in use again."""
    retired: int
    aliases_added: int
    aliases_retired: int


def load_base(db: Session, places: PlaceList, *, live: bool) -> Loaded | None:
    """The first places of a new database. Nothing, when there is any place."""
    db.execute(_LOADED_LIST)
    return load(db, places, live=live) if db.execute(_NO_PLACE).scalar_one() else None


def load(db: Session, places: PlaceList, *, live: bool) -> Loaded:
    """Make the tables say what the files say. Nothing is deleted: the places of another list and
    the other names that left the files are retired.

    Raises ``RefusedPlacesError`` before anything is written.
    """
    if live and places.synthetic:
        raise RefusedPlacesError([f"{places.id} is made up, and live takes no made-up place"])
    before = _loaded_now(db)
    if faults := _refusals(before, places):
        raise RefusedPlacesError(faults)

    found = changes(before, places)
    was = {area.id: area for area in before.areas}
    areas = [area for area in places.areas if _is_news(area, was.get(area.id))]
    areas += [replace(area, retired=True, changed_in=places.version) for area in found.left]
    had = {alias.id: alias for alias in before.aliases}
    aliases = [alias for alias in places.aliases if _is_other_news(alias, had.get(alias.id))]
    left = [replace(it, retired=True, changed_in=places.version) for it in found.left_aliases]
    db.execute(_PUT_AREAS, {"rows": _json(map(_area_row, areas))})
    db.execute(_PUT_ALIASES, {"rows": _json(map(_alias_row, (*aliases, *left)))})
    db.execute(_NAME_LIST, {"list_id": places.id, "by": current_actor().label})

    added = sum(area.id not in was for area in areas)
    retired = sum(area.retired and area.id in was and not was[area.id].retired for area in areas)
    loaded = Loaded(
        list_id=places.id,
        version=places.version,
        added=added,
        changed=len(areas) - added - retired,
        retired=retired,
        aliases_added=len(aliases),
        aliases_retired=len(left),
    )
    audit.write(db, "places.list_loaded", detail=asdict(loaded))
    return loaded


def _loaded_now(db: Session) -> PlaceList:
    list_id = db.execute(_LOADED_LIST).scalar_one()
    return PlaceList(
        list_id,
        tuple(Area(*row) for row in db.execute(_AREAS)),
        tuple(Alias(*row) for row in db.execute(_ALIASES)),
    )


def _refusals(before: PlaceList, places: PlaceList) -> list[str]:
    if places.id == BASE != before.id:
        return [f"{before.id} is loaded, and {BASE} alone would retire every place of it"]
    if places.version < before.version:
        stand = f"version {places.version}, and version {before.version} is loaded"
        return [f"these files are at {stand}. Take the newest ones"]
    # A phone has a list with villages. Before the first one is loaded, none asks here for changes.
    unheard = [] if before.id == BASE else unstamped(before, places)
    return moved(before, places) + gone(before, places) + unheard


def _is_news(area: Area, was: Area | None) -> bool:
    return (
        was is None
        or area.changed_in > was.changed_in
        or (area.shown, area.kn_reviewed, area.source_code)
        != (was.shown, was.kn_reviewed, was.source_code)
    )


def _is_other_news(alias: Alias, was: Alias | None) -> bool:
    return was is None or was.retired or alias.changed_in > was.changed_in


def _area_row(area: Area) -> dict[str, object]:
    return asdict(area) | {
        "key_kn": comparison_key(area.name_kn),
        "key_en": comparison_key(area.name_en),
        "kn_review": "reviewed" if area.kn_reviewed else "awaiting",
        "status": _status(area),
    }


def _alias_row(alias: Alias) -> dict[str, object]:
    return asdict(alias) | {
        "id": alias.id,
        "alias": alias.text,
        "alias_key": alias.key,
        "status": _status(alias),
    }


def _status(row: Area | Alias) -> str:
    return "retired" if row.retired else "active"


def _json(rows: Iterable[dict[str, object]]) -> str:
    return json.dumps(list(rows), ensure_ascii=False, default=str)
