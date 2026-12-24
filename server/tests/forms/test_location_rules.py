"""Whether phones look for their location: the reviewed file, and what applying it changes."""

import hashlib
import json
import threading
import uuid
from typing import Any

import pytest

from app.core.actor import acting_as
from app.core.db import transaction
from app.modules.forms import publish
from app.modules.forms.location_rules import Change, RefusedRulesError, apply, check
from app.modules.forms.validate import RefusedFormError
from tests.forms.conftest import NOW, OPERATOR, STATE_AND_DISTRICTS, Forms, Refused
from tests.forms.samples import FOLDER, VERSION_2

STATE = STATE_AND_DISTRICTS.areas[0]
SHIVAMOGGA, UDUPI = (
    next(area for area in STATE_AND_DISTRICTS.areas if (area.level, area.name_en) == wanted)
    for wanted in (("district", "Shivamogga"), ("district", "Udupi"))
)
TALUK = next(area for area in STATE_AND_DISTRICTS.areas if area.level == "taluk")
ROWS = """
    SELECT area_id, rule, status, change_seq, source_hash, set_by, set_at FROM location_rule
    ORDER BY change_seq
"""
ENTRIES = """
    SELECT subject_type, subject_id, detail, actor_label FROM audit_event
    WHERE action = 'form.location_rule_changed' ORDER BY id
"""


def district(area_id: uuid.UUID, name: str, rule: str = "required") -> dict[str, str]:
    return {"area_id": str(area_id), "name_en": name, "rule": rule}


def rules(state: str, *districts: dict[str, str], **other: object) -> bytes:
    return json.dumps({"format": 1, "state": state, "districts": districts, **other}).encode()


IN_SHIVAMOGGA = district(SHIVAMOGGA.id, "Shivamogga")
IN_UDUPI = district(UDUPI.id, "Udupi", "off")


def everything(forms: Forms) -> list[Any]:
    """What a change of any kind would leave behind. A number that was drawn is never given back."""
    numbers = forms.rows("SELECT last_value, is_called FROM form_change_seq")
    return [numbers, forms.rows(ROWS), forms.audit()]


def test_the_committed_file_can_be_applied() -> None:
    check((FOLDER / "location-rules.json").read_bytes())


def test_every_wrong_place_is_told() -> None:
    nobody = uuid.uuid4()
    file = rules(
        "try",
        district(nobody, "Nowhere"),
        IN_SHIVAMOGGA,
        district(STATE.id, STATE.name_en),
        district(TALUK.id, TALUK.name_en),
        district(UDUPI.id, "Shivamogga"),
        IN_SHIVAMOGGA,
    )
    with pytest.raises(RefusedRulesError) as refused:
        check(file)
    assert refused.value.faults == (
        f"Nowhere: no district has the ID {nobody}",
        f"{STATE.name_en}: no district has the ID {STATE.id}",
        f"{TALUK.name_en}: no district has the ID {TALUK.id}",
        f"Shivamogga: the ID {UDUPI.id} is that of Udupi",
        "Shivamogga: this district stands twice",
    )


@pytest.mark.parametrize(
    ("file", "fault"),
    [
        (rules("always"), "bad_shape: state: "),
        (rules("try", {**IN_SHIVAMOGGA, "rule": "Required"}), "bad_shape: districts.0.rule: "),
        (rules("try", {**IN_SHIVAMOGGA, "area_id": "1"}), "bad_shape: districts.0.area_id: "),
        (rules("try", {**IN_SHIVAMOGGA, "note": "x"}), "unknown_field: districts.0.note: "),
        (rules("try", taluks=[]), "unknown_field: taluks: "),
        (b'{"format": 1, "districts": []}', "bad_shape: state: "),
        (b'{"format": 1, "state": "try"}', "bad_shape: districts: "),
        (b'{"format": 1, "state": "try", "state": "off", "districts": []}', "key_twice: state: "),
        (rules("try", format=2), "wrong_format: format: "),
        (rules("try", format=True), "wrong_format: format: "),
        (b"[]", "wrong_format: format: "),
        (b"state: try", "not_json: "),
        (b"\xff", "not_utf8: "),
    ],
)
def test_a_file_that_is_not_format_1_is_refused(file: bytes, fault: str) -> None:
    with pytest.raises(RefusedFormError) as refused:
        check(file)
    assert str(refused.value).startswith(fault)


def test_a_server_begins_with_try_everywhere_and_only_once(forms: Forms) -> None:
    forms.load_places()
    assert forms.first_location_rule() == [Change(STATE.name_en, None, "try")]
    (row,) = forms.rows(ROWS)
    assert tuple(row)[:4] == (STATE.id, "try", "active", 1)
    assert (row.set_by, row.set_at) == ("synthetic.operator", NOW)
    before = everything(forms)
    assert forms.first_location_rule() == []
    assert everything(forms) == before

    forms.apply_rules(rules("off"))
    before = everything(forms)
    assert forms.first_location_rule() == []
    assert everything(forms) == before


def test_only_a_place_whose_rule_changed_gets_a_row_and_an_entry(forms: Forms) -> None:
    forms.load_places()
    forms.first_location_rule()
    (first,) = forms.rows(ROWS)
    later = forms.later(days=2)
    file = rules("try", IN_SHIVAMOGGA, IN_UDUPI)
    source = hashlib.sha256(file).hexdigest()
    assert later.apply_rules(file) == [
        Change("Shivamogga", None, "required"), Change("Udupi", None, "off")
    ]  # fmt: skip
    new = ("active", source, "synthetic.operator", later.now)
    assert [(row.area_id, row.rule, row.status, *row[4:]) for row in forms.rows(ROWS)] == [
        (STATE.id, "try", "active", *first[4:]),
        (SHIVAMOGGA.id, "required", *new),
        (UDUPI.id, "off", *new),
    ]
    entries = [tuple(row) for row in forms.rows(ENTRIES)]
    assert entries[1:] == [
        ("area", SHIVAMOGGA.id, {"rule": "required", "hash": source}, "synthetic.operator"),
        ("area", UDUPI.id, {"rule": "off", "hash": source}, "synthetic.operator"),
    ]

    before = everything(forms)
    assert forms.later(days=3).apply_rules(file) == []
    assert everything(forms) == before
    # The same rules in other words are no change either.
    assert forms.apply_rules(rules("try", IN_UDUPI, IN_SHIVAMOGGA)) == []
    assert everything(forms) == before

    file = rules("try", {**IN_SHIVAMOGGA, "rule": "try"}, IN_UDUPI)
    assert forms.apply_rules(file) == [Change("Shivamogga", "required", "try")]
    # The entry names the rule that holds from now on, and the file that says so.
    now = {"rule": "try", "hash": hashlib.sha256(file).hexdigest()}
    assert [tuple(row) for row in forms.rows(ENTRIES)] == [
        *entries, ("area", SHIVAMOGGA.id, now, "synthetic.operator")
    ]  # fmt: skip
    kept = forms.rows(f"SELECT rule, status FROM ({ROWS}) AS r WHERE area_id = :id",
                      id=SHIVAMOGGA.id)  # fmt: skip
    assert [tuple(row) for row in kept] == [("required", "replaced"), ("try", "active")]


def test_a_district_that_left_the_file_follows_the_state_from_then_on(forms: Forms) -> None:
    """A phone hears of a rule, and never that one is gone. It would hold Required for ever."""
    forms.load_places()
    forms.apply_rules(rules("try", IN_SHIVAMOGGA))
    assert forms.apply_rules(rules("try")) == [Change("Shivamogga", "required", "try")]
    changes = forms.apply_rules(rules("off"))
    assert changes == [Change(STATE.name_en, "try", "off"), Change("Shivamogga", "try", "off")]
    active = forms.rows(f"SELECT area_id, rule FROM ({ROWS}) AS r WHERE status = 'active'")
    assert [tuple(row) for row in active] == [(STATE.id, "off"), (SHIVAMOGGA.id, "off")]


def test_a_server_without_the_districts_changes_nothing(forms: Forms, refused: Refused) -> None:
    before = everything(forms)
    assert refused(forms.first_location_rule) == "places_missing"
    assert refused(lambda: forms.apply_rules(rules("try", IN_SHIVAMOGGA))) == "places_missing"
    assert everything(forms) == before


@pytest.mark.parametrize(
    ("what", "after_it"), [("apply", [("required", 1), ("off", 2)]), ("first", [("required", 1)])]
)
def test_a_rule_waits_for_other_changes(
    forms: Forms, what: str, after_it: list[tuple[str, int]]
) -> None:
    """Otherwise a phone could pass the number of a change that it has not seen, and the first
    rule could take the place of one that somebody just applied."""
    forms.load_places()
    forms.load_base()
    forms.load(VERSION_2)
    done = threading.Event()

    def attempt() -> None:
        forms.first_location_rule() if what == "first" else forms.apply_rules(rules("off"))
        done.set()

    with acting_as(OPERATOR), transaction(forms.engine) as db:
        publish.withdraw(db, 2, now=NOW)
        apply(db, rules("required"), now=NOW)
        other = threading.Thread(target=attempt)
        other.start()
        assert not done.wait(0.5)
    other.join(10)
    assert done.is_set()
    withdrawn = forms.one("SELECT change_seq FROM form_version WHERE version_no = 2")
    assert [(row.rule, row.change_seq - withdrawn) for row in forms.rows(ROWS)] == after_it
