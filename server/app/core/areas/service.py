"""What the server asks about places. No other module reads the two tables."""

import uuid
from collections.abc import Collection

from sqlalchemy import column, select, table, text
from sqlalchemy.orm import Session

from app.core.areas.models import Alias, Area, Changes, Cursor, ListVersion, Names

_AREA = table(
    "area", column("id"), column("level"), column("parent_id"), column("district_id"),
    column("taluk_id"), column("hobli_id"), column("name_kn"), column("name_en"),
    column("status"), column("changed_in"),
)  # fmt: skip
_LINE = text("""
    WITH RECURSIVE line AS (
        SELECT id, parent_id, 0 AS steps FROM area WHERE id = :id
        UNION ALL
        SELECT above.id, above.parent_id, steps + 1
        FROM line JOIN area above ON above.id = line.parent_id
    )
    SELECT id, level, area.parent_id, district_id, taluk_id, hobli_id, name_kn, name_en, status,
        changed_in
    FROM line JOIN area USING (id)
    ORDER BY steps DESC
""")
# Two looks at the end of an index and one at a key, however long the list is. A phone that has
# this version is answered with it, and most phones have it.
_LIST_VERSION = text("""
    SELECT
        (SELECT value #>> '{}' FROM config WHERE key = 'places_list_id') AS list_id,
        greatest(0, (SELECT max(changed_in) FROM area), (SELECT max(changed_in) FROM area_alias))
            AS version
""")
# Each half comes in order from its own index and stops at the page's length. The rows say of which
# list they are: another one can be loaded after a look at the version.
_CHANGES = text("""
    SELECT changed.*, (SELECT value #>> '{}' FROM config WHERE key = 'places_list_id') AS list_id
    FROM (
        (SELECT id, changed_in, status, level, parent_id, district_id, taluk_id, hobli_id, name_kn,
            name_en, NULL AS area_id, NULL AS alias
        FROM area WHERE (changed_in, id) > (:version, :id)
        ORDER BY changed_in, id LIMIT :most)
        UNION ALL
        (SELECT id, changed_in, status, NULL, NULL, NULL, NULL, NULL, NULL, NULL, area_id, alias
        FROM area_alias WHERE (changed_in, id) > (:version, :id)
        ORDER BY changed_in, id LIMIT :most)
    ) changed
    ORDER BY changed_in, id LIMIT :most
""")


def get(db: Session, area_id: uuid.UUID) -> Area | None:
    """A retired place too: earlier records name it."""
    row = db.execute(select(_AREA).where(_AREA.c.id == area_id)).one_or_none()
    return None if row is None else Area(*row)


def children(db: Session, area_id: uuid.UUID) -> list[Area]:
    """The places right below one that can be chosen today, by their English names."""
    asked = (
        select(_AREA)
        .where(_AREA.c.parent_id == area_id, _AREA.c.status == "active")
        .order_by(_AREA.c.name_en, _AREA.c.id)
    )
    return [Area(*row) for row in db.execute(asked)]


def ancestors(db: Session, area_id: uuid.UUID) -> list[Area]:
    """What a place lies in, from the state down to its parent."""
    return _line(db, area_id)[:-1]


def is_within(db: Session, area_id: uuid.UUID, other_id: uuid.UUID) -> bool:
    """Whether a place is the other one or lies in it. A place that is not known lies nowhere."""
    return any(area.id == other_id for area in _line(db, area_id))


def _line(db: Session, area_id: uuid.UUID) -> list[Area]:
    """From the state down to the place itself."""
    return [Area(*row) for row in db.execute(_LINE, {"id": area_id})]


def names(db: Session, area_ids: Collection[uuid.UUID]) -> dict[uuid.UUID, Names]:
    """What each of these is called, in one query. One that is not known is left out."""
    asked = select(_AREA.c.id, _AREA.c.name_kn, _AREA.c.name_en).where(_AREA.c.id.in_(area_ids))
    return {row.id: Names(row.name_kn, row.name_en) for row in db.execute(asked)}


def list_version(db: Session) -> ListVersion:
    """Both from one moment. Version 0 is a list without a place."""
    return ListVersion(*db.execute(_LIST_VERSION).one())


def changes_after(db: Session, cursor: Cursor, most: int) -> Changes:
    """The rows behind a cursor as they are now, places and other names in one order."""
    found = db.execute(
        _CHANGES, {"version": cursor.version, "id": cursor.id, "most": most + 1}
    ).all()
    page = found[:most]
    return Changes(
        areas=tuple(
            Area(
                row.id, row.level, row.parent_id, row.district_id, row.taluk_id, row.hobli_id,
                row.name_kn, row.name_en, row.status, row.changed_in,
            )
            for row in page
            if row.area_id is None
        ),
        aliases=tuple(
            Alias(row.id, row.area_id, row.alias, row.status, row.changed_in)
            for row in page
            if row.area_id is not None
        ),
        next_after=Cursor(page[-1].changed_in, page[-1].id) if len(found) > most else None,
        list_id=page[0].list_id if page else None,
    )  # fmt: skip
