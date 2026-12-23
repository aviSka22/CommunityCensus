"""A database with forms in it, and somebody who loads them."""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import Engine, Row, text

from app.core.actor import Actor, acting_as
from app.core.areas import loader
from app.core.db import transaction
from app.core.place_files import IN_THIS_REPOSITORY, in_folder, read_places
from app.modules.forms import location_rules
from app.modules.forms import publish as change
from app.modules.forms.review import Review
from app.modules.forms.validate import CheckedForm
from tests.forms.samples import VERSION_1

OPERATOR = Actor("technical", label="synthetic.operator")
NOW = datetime(2027, 1, 18, 6, 30, tzinfo=UTC)
NOTHING_READ = Review({}, {})
STATE_AND_DISTRICTS = read_places(in_folder(IN_THIS_REPOSITORY))


@dataclass(frozen=True, slots=True)
class Forms:
    """The commands on one database, at a time that the test sets."""

    engine: Engine
    now: datetime = NOW
    live: bool = False
    review: Review = NOTHING_READ
    lead_hours: int = 48

    def on(self, **other: Any) -> "Forms":  # noqa: ANN401 - as dataclasses.replace has it
        return replace(self, **other)

    def later(self, **time: float) -> "Forms":
        return self.on(now=self.now + timedelta(**time))

    def check(self, file: bytes) -> CheckedForm:
        with transaction(self.engine) as db:
            return change.check_next(db, file)

    def load(self, file: bytes, *, as_withdrawn: bool = False) -> change.Version:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return change.load(
                db, file, live=self.live, review=self.review, now=self.now,
                as_withdrawn=as_withdrawn,
            )  # fmt: skip

    def load_base(self, file: bytes = VERSION_1) -> change.Version | None:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return change.load_base(db, file, live=self.live, review=self.review, now=self.now)

    def publish(self, number: int, starts_at: datetime | None = None) -> change.Version:
        """With the shortest lead, unless a start is given."""
        starts_at = starts_at or self.now + timedelta(hours=self.lead_hours)
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return change.publish(
                db, number, starts_at, live=self.live, lead_hours=self.lead_hours, now=self.now
            )

    def withdraw(self, number: int) -> change.Version:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return change.withdraw(db, number, now=self.now)

    def load_places(self) -> None:
        """The state with its districts and taluks, which a location rule names."""
        with acting_as(OPERATOR), transaction(self.engine) as db:
            loader.load_base(db, STATE_AND_DISTRICTS, live=self.live)

    def first_location_rule(self) -> list[location_rules.Change]:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return location_rules.load_base(db, now=self.now)

    def apply_rules(self, file: bytes) -> list[location_rules.Change]:
        with acting_as(OPERATOR), transaction(self.engine) as db:
            return location_rules.apply(db, file, now=self.now)

    def rows(self, query: str, **given: object) -> list[Row[Any]]:
        with transaction(self.engine) as db:
            return list(db.execute(text(query), given).all())

    def one(self, query: str, **given: object) -> Any:  # noqa: ANN401 - whatever is stored there
        ((value,),) = self.rows(query, **given)
        return value

    def audit(self) -> list[tuple[str, dict[str, Any] | None]]:
        rows = self.rows("SELECT action, detail FROM audit_event ORDER BY id")
        return [(row.action, row.detail) for row in rows]


@pytest.fixture
def forms(engine: Engine) -> Forms:
    """On a server that is not live, with no form and no place yet."""
    return Forms(engine)


type Refused = Callable[[Callable[[], object]], str]


@pytest.fixture
def refused() -> Refused:
    """The code with which a change is refused."""

    def code_of(attempt: Callable[[], object]) -> str:
        with pytest.raises(change.RefusedChangeError) as error:
            attempt()
        return error.value.code

    return code_of
