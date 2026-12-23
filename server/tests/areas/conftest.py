"""A database with a list of places in it."""

from dataclasses import dataclass
from typing import Any

import pytest
from sqlalchemy import Engine, Row, text

from app.core.actor import Actor, acting_as
from app.core.areas import loader
from app.core.db import transaction
from app.core.place_files import PlaceList

OPERATOR = Actor("technical", label="synthetic.operator")


@dataclass(frozen=True, slots=True)
class Places:
    """The tables of one database, by the application's own login."""

    engine: Engine

    def load(self, places: PlaceList, *, live: bool = False) -> loader.Loaded:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return loader.load(db, places, live=live)

    def load_base(self, places: PlaceList, *, live: bool = False) -> loader.Loaded | None:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return loader.load_base(db, places, live=live)

    def rows(self, query: str, **given: object) -> list[Row[Any]]:
        with transaction(self.engine) as db:
            return list(db.execute(text(query), given).all())


@pytest.fixture
def places(engine: Engine) -> Places:
    return Places(engine)
