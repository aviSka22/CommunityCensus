"""A database with a list of places in it."""

from dataclasses import dataclass
from typing import Any

import pytest
from sqlalchemy import Engine, Row, text

from app.core.db import transaction
from app.core.place_files import Alias, Area, PlaceList
from app.core.text import comparison_key

_AREA = text("""
    INSERT INTO area
        (id, level, parent_id, district_id, taluk_id, hobli_id, name_kn, name_en, key_kn, key_en,
         kn_review, source_code, status, retired_at, synthetic, list_id, changed_in)
    VALUES
        (:id, :level, :parent_id, :district_id, :taluk_id, :hobli_id, :name_kn, :name_en, :key_kn,
         :key_en, 'awaiting', :source_code, :status,
         CASE WHEN :status = 'retired' THEN now() END, :synthetic, :list_id, :changed_in)
    ON CONFLICT (id) DO UPDATE SET
        name_kn = excluded.name_kn, name_en = excluded.name_en, key_kn = excluded.key_kn,
        key_en = excluded.key_en, status = excluded.status, retired_at = excluded.retired_at,
        changed_in = excluded.changed_in
""")
_ALIAS = text("""
    INSERT INTO area_alias (id, area_id, alias, alias_key, kind, status, changed_in)
    VALUES (:id, :area_id, :alias, :alias_key, :kind, 'active', :changed_in)
    ON CONFLICT (id) DO UPDATE SET changed_in = excluded.changed_in
""")


def _area(area: Area) -> dict[str, object]:
    return {
        "id": area.id,
        "level": area.level,
        "parent_id": area.parent_id,
        "district_id": area.district_id,
        "taluk_id": area.taluk_id,
        "hobli_id": area.hobli_id,
        "name_kn": area.name_kn,
        "name_en": area.name_en,
        "key_kn": comparison_key(area.name_kn),
        "key_en": comparison_key(area.name_en),
        "source_code": area.source_code,
        "status": "retired" if area.retired else "active",
        "synthetic": area.synthetic,
        "list_id": area.list_id,
        "changed_in": area.changed_in,
    }


def _alias(alias: Alias) -> dict[str, object]:
    return {
        "id": alias.id,
        "area_id": alias.area_id,
        "alias": alias.text,
        "alias_key": alias.key,
        "kind": alias.kind,
        "changed_in": alias.changed_in,
    }


@dataclass(frozen=True, slots=True)
class Places:
    """The tables of one database, by the application's own login."""

    engine: Engine

    def load(self, places: PlaceList) -> None:
        """In one transaction, as every load."""
        with transaction(self.engine) as db:
            db.execute(_AREA, [_area(area) for area in places.areas])
            if places.aliases:
                db.execute(_ALIAS, [_alias(alias) for alias in places.aliases])
            db.execute(
                text("UPDATE config SET value = to_jsonb(CAST(:id AS text))"
                     " WHERE key = 'places_list_id'"),
                {"id": places.id},
            )  # fmt: skip

    def rows(self, query: str, **given: object) -> list[Row[Any]]:
        with transaction(self.engine) as db:
            return list(db.execute(text(query), given).all())


@pytest.fixture
def places(engine: Engine) -> Places:
    return Places(engine)
