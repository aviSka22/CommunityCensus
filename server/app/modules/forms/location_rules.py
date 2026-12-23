"""Whether phones look for their location while a form is open (master plan Part 7, "Location").

The state has one rule, and a district one of its own where the committee asked for it (D13). The
technical team sets them from a reviewed file, until the Forms area does (S56). No rule ever keeps
a household from being saved.
"""

import uuid
from collections.abc import Iterator, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.db import hold_form_lock
from app.core.place_files import BASE, IN_THIS_REPOSITORY, in_folder, read_places
from app.modules.forms.publish import RefusedChangeError, name_of_actor
from app.modules.forms.validate import hash_of, read_as, read_text

type Rule = Literal["off", "try", "required"]

# What every server begins with.
_FIRST = b'{"format": 1, "state": "try", "districts": []}'

_ACTIVE = text("SELECT area_id, rule FROM location_rule WHERE status = 'active'")
_ANY = text("SELECT EXISTS (SELECT FROM location_rule)")
_HERE = text("SELECT count(*) FROM area WHERE id = ANY(:ids)")
_REPLACE = text("""
    UPDATE location_rule SET status = 'replaced' WHERE area_id = :area_id AND status = 'active'
""")
_ADD = text("""
    INSERT INTO location_rule (area_id, rule, status, change_seq, source_hash, set_by, set_at)
    VALUES (:area_id, :rule, 'active', nextval('form_change_seq'), :hash, :by, :now)
""")


class _Part(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class _District(_Part):
    area_id: uuid.UUID
    # For the people who read the file. It must be the name of that ID.
    name_en: str
    rule: Rule


class _File(_Part):
    format: Literal[1]
    state: Rule
    districts: tuple[_District, ...]


class RefusedRulesError(Exception):
    """The file names a place that cannot have a rule. Its text holds every fault."""

    def __init__(self, faults: Sequence[str]) -> None:
        super().__init__("\n".join(faults))
        self.faults = tuple(faults)


@dataclass(frozen=True, slots=True)
class Rules:
    """A file that may be applied."""

    hash: str
    of_state: Rule
    # By the ID of the state, and of each district that the file names.
    by_place: Mapping[uuid.UUID, Rule]
    # Of the state and of every district.
    names: Mapping[uuid.UUID, str]


@dataclass(frozen=True, slots=True)
class Change:
    """A place that has another rule now."""

    name: str
    before: Rule | None
    rule: Rule


def check(file: bytes) -> Rules:
    """Hold a file against format 1 and against the 31 districts. It needs no database.

    Raises ``RefusedFormError`` for its form, and ``RefusedRulesError`` for its places.
    """
    content = read_text(file)
    asked = read_as(_File, content)
    base = read_places(in_folder(IN_THIS_REPOSITORY), BASE).areas
    names = {area.id: area.name_en for area in base if area.level in ("state", "district")}
    (state,) = (area.id for area in base if area.level == "state")
    faults = list(_faults(asked, {place: names[place] for place in names if place != state}))
    if faults:
        raise RefusedRulesError(faults)
    rules = {state: asked.state} | {place.area_id: place.rule for place in asked.districts}
    return Rules(hash_of(content), asked.state, rules, names)


def _faults(asked: _File, districts: Mapping[uuid.UUID, str]) -> Iterator[str]:
    seen = set()
    for place in asked.districts:
        name = districts.get(place.area_id)
        if name is None:
            yield f"{place.name_en}: no district has the ID {place.area_id}"
        elif name != place.name_en:
            yield f"{place.name_en}: the ID {place.area_id} is that of {name}"
        elif place.area_id in seen:
            yield f"{name}: this district stands twice"
        seen.add(place.area_id)


def apply(db: Session, file: bytes, *, now: datetime) -> list[Change]:
    """Make the rules of this server those of a file. The same file again changes nothing.

    A phone hears of rules, and never that one is gone. So a district that the file no longer
    names keeps a row of its own, which follows the state from then on.
    """
    rules = check(file)
    hold_form_lock(db)
    held: dict[uuid.UUID, Rule] = {row.area_id: row.rule for row in db.execute(_ACTIVE)}
    wanted = dict.fromkeys(held, rules.of_state) | dict(rules.by_place)
    changed = {place: rule for place, rule in wanted.items() if held.get(place) != rule}
    if db.execute(_HERE, {"ids": list(changed)}).scalar_one() != len(changed):
        raise RefusedChangeError("places_missing")
    for place, rule in changed.items():
        given = {"area_id": place, "rule": rule, "hash": rules.hash, "now": now}
        db.execute(_REPLACE, given)
        db.execute(_ADD, {**given, "by": name_of_actor()})
        audit.write(
            db,
            "form.location_rule_changed",
            subject=("area", place),
            detail={"rule": rule, "hash": rules.hash},
        )
    return [Change(rules.names[place], held.get(place), changed[place]) for place in changed]


def load_base(db: Session, *, now: datetime) -> list[Change]:
    """The state's first rule, Try, when there is no rule at all."""
    hold_form_lock(db)
    return [] if db.execute(_ANY).scalar_one() else apply(db, _FIRST, now=now)
