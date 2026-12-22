"""Give new rows their IDs, and say in which version each row last changed."""

import csv
import io
import uuid
from collections.abc import Iterable

from faults import faults_of
from folders import Folder, lists_of

from app.core.place_files import (
    BASE,
    Alias,
    Area,
    PlaceList,
    RefusedPlacesError,
    changes,
    read_places,
)
from app.core.place_files.read import columns_of, lower_file, rows_of, version_of

type Table = list[dict[str, str]]


def stamped(now: Folder, before: Folder) -> Folder:
    """The files as they are to be committed. They are the same when nothing has changed.

    ``before``: the files at the last stamping. Raises ``RefusedPlacesError``.
    """
    version = version_of(before.get) + 1
    lower = [lower_file(list_id) for list_id in lists_of(now)]
    tables = {name: _table(now, name) for name in ("area-ids.csv", "aliases.csv", *lower)}
    for name in lower:
        for row in tables[name]:
            row["area_id"] = row["area_id"] or str(uuid.uuid4())
        if name in before:
            tables[name] += _gone(_table(before, name), tables[name])

    # Read with the new version in every row, and then each row gets its own.
    for row in (row for table in tables.values() for row in table):
        row["changed_in"] = str(version)
    draft = _with(now, tables, version)
    changed_in: dict[uuid.UUID, int] = {}
    for list_id in (BASE, *lists_of(now)):
        was = read_places(before.get, list_id if lower_file(list_id) in before else BASE)
        places = read_places(draft.get, list_id)
        changed_in |= _versions(was, places, version)
    for name in ("area-ids.csv", *lower):
        for row in tables[name]:
            row["changed_in"] = str(changed_in[uuid.UUID(row["area_id"])])
    for row, alias in zip(tables["aliases.csv"], places.aliases, strict=True):
        row["changed_in"] = str(changed_in[alias.id])
    new = _with(now, tables, max(version - 1, *changed_in.values()))
    if faults := faults_of(new, earlier=[before], ids=[before["area-ids.csv"]]):
        raise RefusedPlacesError(faults)
    return new


def _versions(was: PlaceList, now: PlaceList, version: int) -> dict[uuid.UUID, int]:
    found = changes(was, now)
    news = {area.id for area in (*found.added, *found.changed)}
    news |= {alias.id for alias in found.added_aliases}
    # An alias that is gone has no row that could say so. Its place does.
    news |= {alias.area_id for alias in found.left_aliases}
    before = {row.id: row.changed_in for row in _rows(was)}
    return {row.id: version if row.id in news else before[row.id] for row in _rows(now)}


def _rows(places: PlaceList) -> tuple[Area | Alias, ...]:
    return (*places.areas, *places.aliases)


def _gone(before: Table, now: Table) -> Table:
    """The rows that somebody took out. An earlier record still shows its village."""
    stay = {row["area_id"] for row in now}
    return [{**row, "status": "retired"} for row in before if row["area_id"] not in stay]


def _table(folder: Folder, name: str) -> Table:
    return [dict(row.values) for row in rows_of(folder.get, name)]


def _with(folder: Folder, tables: dict[str, Table], version: int) -> Folder:
    texts = {name: _text(name, table) for name, table in tables.items()}
    return {**folder, **texts, "VERSION": f"{version}\n"}


def _text(name: str, rows: Iterable[dict[str, str]]) -> str:
    text = io.StringIO()
    file = csv.DictWriter(text, columns_of(name), lineterminator="\n")
    file.writeheader()
    file.writerows(rows)
    return text.getvalue()
