"""What a phone gets when it asks for the form versions and location rules that it has not seen."""

import hashlib
import random
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from itertools import cycle
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, event
from tools.load.seed_phones import seed_phones

from app.core.actor import acting_as
from app.core.db import transaction
from app.core.routes.declaration import declaration_of
from app.modules.forms import routes
from app.modules.forms.publish import set_test_group
from tests.conftest import ErrorBodyCheck
from tests.forms.conftest import NOW, OPERATOR, Forms
from tests.forms.samples import VERSION_1, VERSION_2, next_after
from tests.forms.test_location_rules import IN_SHIVAMOGGA, IN_UDUPI, SHIVAMOGGA, STATE, UDUPI
from tests.forms.test_location_rules import rules as location_rules

PATH = "/v1/reference/forms"
RULES = ("off", "try", "required")

type Json = dict[str, Any]


@dataclass
class Phone:
    """A member's phone. What it holds, it holds by the rules that the contract gives a phone."""

    client: TestClient
    forms: Forms
    member_id: uuid.UUID
    token: str
    marker: int = 0
    in_group: bool = False
    texts: dict[int, str] = field(default_factory=dict)
    states: dict[int, tuple[str, str | None]] = field(default_factory=dict)
    rules: dict[str, str] = field(default_factory=dict)

    def ask(self, **query: object) -> httpx2.Response:
        headers = {"Authorization": f"Bearer {self.token}"}
        return self.client.get(PATH, params={**query}, headers=headers)  # type: ignore[dict-item]

    def page(self, **query: object) -> Json:
        answer = self.ask(**query)
        assert answer.status_code == 200, answer.text
        page: Json = answer.json()
        assert set(page) == {"marker", "has_more", "test_group", "versions", "location_rules"}
        for part in ("versions", "location_rules"):
            numbers = [change["change_seq"] for change in page[part]]
            assert numbers == sorted(set(numbers))
            assert not numbers or numbers[-1] <= page["marker"]
        return page

    def numbers(self, **query: object) -> list[int]:
        return [version["version_no"] for version in self.page(**query)["versions"]]

    def in_test_group(self, *, on: bool) -> None:
        with acting_as(OPERATOR), transaction(self.forms.engine) as db:
            set_test_group(db, self.member_id, in_group=on)

    def catch_up(self, limit: int) -> None:
        """Everything that is new, page after page. One that is stored is never asked for again."""
        more = True
        while more:
            page = self.page(since=self.marker, limit=limit)
            if page["test_group"] and not self.in_group:
                self.in_group, self.marker = True, 0
                continue
            self.in_group = page["test_group"]
            for version in page["versions"]:
                number, content = version["version_no"], version["definition_text"]
                assert hashlib.sha256(content.encode()).hexdigest() == version["definition_hash"]
                self.texts[number] = content
                self.states[number] = version["status"], version["starts_at"]
            self.rules |= {rule["area_id"]: rule["rule"] for rule in page["location_rules"]}
            self.marker, more = page["marker"], page["has_more"]


@pytest.fixture
def phones(database_client: TestClient, forms: Forms) -> list[Phone]:
    """Two members who are signed in."""
    with acting_as(OPERATOR):
        return [
            Phone(database_client, forms, uuid.UUID(kept["member_id"]), kept["access_token"])
            for kept in seed_phones(forms.engine, 2)
        ]


@pytest.fixture
def phone(phones: list[Phone]) -> Phone:
    return phones[0]


def versions(count: int) -> Iterator[bytes]:
    """The files of version 1, 2 and so on."""
    file = VERSION_1
    for _ in range(count):
        yield file
        file = next_after(file)


def test_the_first_version_comes_byte_for_byte(phone: Phone, forms: Forms) -> None:
    # A clock has more decimals than a phone reads.
    forms.later(microseconds=123_456).load_base()
    answer = phone.ask()
    assert answer.status_code == 200
    (version,) = answer.json()["versions"]
    assert version["definition_text"].encode() == VERSION_1
    assert version == {
        "version_no": 1,
        "status": "published",
        "starts_at": "2027-01-18T06:30:00Z",
        "definition_hash": hashlib.sha256(VERSION_1).hexdigest(),
        "change_seq": version["change_seq"],
        "definition_text": VERSION_1.decode(),
    }
    nothing = {
        "marker": version["change_seq"], "has_more": False, "test_group": False, "versions": [],
        "location_rules": [],
    }  # fmt: skip
    assert {**answer.json(), "versions": []} == nothing
    # Three bytes for a Kannada letter, not the six of an escape.
    assert "ಕುಟುಂಬ" in answer.text
    # The next time there is nothing new.
    assert phone.page(since=version["change_seq"]) == nothing


def test_before_any_form_is_loaded_there_is_nothing(phone: Phone) -> None:
    nothing = {
        "marker": 0, "has_more": False, "test_group": False, "versions": [], "location_rules": [],
    }  # fmt: skip
    assert phone.page() == nothing
    assert phone.ask(since=1).status_code == 400


def test_a_version_that_is_tried_out_is_for_the_test_group_alone(
    phones: list[Phone], forms: Forms
) -> None:
    tester, other = phones
    tester.in_test_group(on=True)
    forms.load_base()
    forms.load(VERSION_2)
    assert (tester.numbers(), other.numbers()) == ([1, 2], [1])
    assert (tester.page()["test_group"], other.page()["test_group"]) == (True, False)
    new = tester.page()["versions"][1]
    assert (new["status"], new["starts_at"]) == ("testing", None)
    assert new["definition_text"].encode() == VERSION_2

    for one in phones:
        one.catch_up(5)
    forms.publish(2, NOW + timedelta(days=3))
    for one in phones:
        (published,) = one.page(since=one.marker)["versions"]
        assert (published["version_no"], published["status"]) == (2, "published")
        assert datetime.fromisoformat(published["starts_at"]) == NOW + timedelta(days=3)
        assert published["definition_text"].encode() == VERSION_2


def test_a_withdrawal_reaches_every_phone(phones: list[Phone], forms: Forms) -> None:
    """A phone that did not hear of it would go on and offer the version for new forms."""
    tester, other = phones
    tester.in_test_group(on=True)
    forms.load_base()
    forms.load(VERSION_2)
    forms.publish(2)
    for one in phones:
        one.catch_up(5)
    forms.withdraw(2)
    for one in phones:
        (withdrawn,) = one.page(since=one.marker)["versions"]
        assert (withdrawn["version_no"], withdrawn["status"]) == (2, "withdrawn")
        assert withdrawn["starts_at"] == "2027-01-20T06:30:00Z"
    # A phone that was set up only now gets it too: records name it.
    assert other.numbers() == [1, 2]


def test_a_phone_that_passed_the_loading_of_a_version_gets_it_later(
    phone: Phone, forms: Forms
) -> None:
    """The version was tried out by others while this phone followed a change behind it."""
    forms.load_base()
    forms.load(VERSION_2)
    forms.load(next_after(VERSION_2))
    forms.publish(3)
    phone.catch_up(5)
    created = forms.one("SELECT created_seq FROM form_version WHERE version_no = 2")
    assert phone.marker > created
    assert 2 not in phone.texts
    forms.publish(2)
    phone.catch_up(5)
    assert phone.texts[2].encode() == VERSION_2


def test_seven_versions_come_in_pages(phone: Phone, forms: Forms) -> None:
    phone.in_test_group(on=True)
    first, *others = versions(7)
    forms.load_base(first)
    for file in others:
        forms.load(file)

    def pages(**query: int) -> Iterator[Json]:
        since = 0
        while True:
            page = phone.page(since=since, **query)
            yield page
            since = page["marker"]
            if not page["has_more"]:
                return

    def sizes(**query: int) -> list[int]:
        found = list(pages(**query))
        seen = [version["version_no"] for page in found for version in page["versions"]]
        assert seen == [1, 2, 3, 4, 5, 6, 7]
        return [len(page["versions"]) for page in found]

    assert sizes() == [5, 2]  # as the setting says
    assert sizes(limit=3) == [3, 3, 1]
    assert sizes(limit=7) == [7]
    assert sizes(limit=10) == [7]
    assert sizes(limit=1) == [1] * 7

    # What changes between two pages moves behind them, so it is given again and not lost.
    start = phone.page(limit=3)
    forms.publish(2)
    rest = phone.page(since=start["marker"])
    assert [version["version_no"] for version in start["versions"]] == [1, 2, 3]
    assert [version["version_no"] for version in rest["versions"]] == [4, 5, 6, 7, 2]
    assert [version["status"] for version in rest["versions"]][-1] == "published"


def test_a_changed_rule_comes_once_and_the_others_do_not(phone: Phone, forms: Forms) -> None:
    forms.load_places()
    forms.load_base()
    forms.first_location_rule()
    page = phone.page()
    (rule,) = page["location_rules"]
    assert rule == {"area_id": str(STATE.id), "rule": "try", "change_seq": page["marker"]}
    assert len(page["versions"]) == 1

    # The marker of a rule is a marker like any other.
    forms.apply_rules(location_rules("try", IN_SHIVAMOGGA))
    page = phone.page(since=page["marker"])
    (rule,) = page["location_rules"]
    assert (rule["area_id"], rule["rule"]) == (str(SHIVAMOGGA.id), "required")
    assert (page["versions"], page["marker"]) == ([], rule["change_seq"])
    assert phone.page(since=page["marker"])["location_rules"] == []
    assert phone.ask(since=page["marker"] + 1).status_code == 400

    # What was replaced is told to nobody, however long a phone was away.
    forms.apply_rules(location_rules("off", {**IN_SHIVAMOGGA, "rule": "try"}))
    told = {rule["area_id"]: rule["rule"] for rule in phone.page()["location_rules"]}
    assert told == {str(STATE.id): "off", str(SHIVAMOGGA.id): "try"}


@pytest.mark.parametrize("limit", range(1, 6))
def test_no_page_passes_a_rule_that_it_does_not_carry(
    phone: Phone, forms: Forms, limit: int
) -> None:
    """Numbers 1 to 9: two rules, a version, a rule, two versions, a version that is only tried
    out, a rule and a version."""
    forms.load_places()
    forms.apply_rules(location_rules("try", IN_SHIVAMOGGA))
    first, second, third, tried_out, last = versions(5)
    forms.load_base(first)
    forms.apply_rules(location_rules("off", IN_SHIVAMOGGA))
    for file in (second, third, tried_out):
        forms.load(file, as_withdrawn=file is not tried_out)
    forms.apply_rules(location_rules("off", IN_SHIVAMOGGA, IN_UDUPI))
    forms.load(last, as_withdrawn=True)

    active = {2: SHIVAMOGGA, 4: STATE, 8: UDUPI}
    versions_seen: list[int] = []
    rules_seen: list[int] = []
    since, more = 0, True
    while more:
        page = phone.page(since=since, limit=limit)
        numbers = [version["change_seq"] for version in page["versions"]]
        rules = {rule["change_seq"]: rule["area_id"] for rule in page["location_rules"]}
        marker, more = page["marker"], page["has_more"]
        # Each rule up to the marker is in the page, and none after it.
        assert rules == {
            number: str(area.id) for number, area in active.items() if since < number <= marker
        }
        assert len(numbers) == limit or not more
        since, versions_seen = marker, versions_seen + numbers
        rules_seen += list(rules)
    assert (versions_seen, rules_seen, since) == ([3, 5, 6, 9], [2, 4, 8], 9)


def test_what_changes_while_a_phone_is_answered_reaches_it(phone: Phone, forms: Forms) -> None:
    """Each statement sees a moment of its own. After every one of them a version is loaded here,
    and then the rule is changed: a phone that got the rule alone would pass the version for ever.
    """
    forms.load_places()
    forms.load_base()
    files = versions(9)
    next(files)
    rules = cycle((location_rules("off"), location_rules("try")))
    changed: list[str] = []

    def change_it(_: Connection, __: object, statement: str, *___: object) -> None:
        if "form_version" in statement or "location_rule" in statement:
            forms.load(next(files), as_withdrawn=True)
            forms.apply_rules(next(rules))
            changed.append(statement)

    app: Any = phone.client.app
    event.listen(app.state.engine, "after_cursor_execute", change_it)
    try:
        phone.catch_up(10)
    finally:
        event.remove(app.state.engine, "after_cursor_execute", change_it)
    assert changed
    phone.catch_up(10)
    assert set(phone.texts) == set(range(1, len(changed) + 2))
    assert phone.rules == {str(STATE.id): forms.one("SELECT rule FROM location_rule"
                                                    " WHERE status = 'active'")}  # fmt: skip


@pytest.mark.parametrize(
    "since", ["-1", "x", "", "1.5", "0x1", "2", "9223372036854775808", "9" * 5000, "0;1"]
)
def test_a_marker_that_was_never_given_is_told_as_such(
    phone: Phone, forms: Forms, standard_error: ErrorBodyCheck, since: str
) -> None:
    """The highest number so far is 1. A phone starts again from 0 when it hears this."""
    forms.load_base()
    answer = phone.ask(since=since)
    assert answer.status_code == 400
    assert standard_error(answer.json())["code"] == "bad_marker"


@pytest.mark.parametrize(
    ("limit", "reason"), [("0", "out_of_range"), ("11", "out_of_range"), ("x", "malformed")]
)
def test_a_wrong_limit_is_refused(
    phone: Phone, standard_error: ErrorBodyCheck, limit: str, reason: str
) -> None:
    answer = phone.ask(limit=limit)
    assert answer.status_code == 422
    error = standard_error(answer.json())
    assert error["code"] == "invalid_request"
    assert error["fields"] == [{"path": "query.limit", "reason": reason}]


def test_only_a_member_who_is_signed_in_is_answered(
    database_client: TestClient, forms: Forms, standard_error: ErrorBodyCheck
) -> None:
    forms.load_base()
    with acting_as(OPERATOR):
        (kept,) = seed_phones(forms.engine, 1)
    for headers in (
        {},
        {"Authorization": "Bearer cca_synthetic-token-0000000000000000000000"},
        {"X-Upload-Credential": kept["upload_credential"]},
    ):
        # The caller is asked for first: a stranger learns nothing about markers.
        for since in ("0", "x"):
            answer = database_client.get(PATH, params={"since": since}, headers=headers)
            assert answer.status_code == 401
            assert standard_error(answer.json())["code"] == "sign_in_required"
    declaration = declaration_of(routes.form_versions)
    assert declaration is not None
    assert (declaration.route_class, declaration.write) == ("member", False)


def test_the_same_question_has_the_same_answer_and_writes_nothing(
    phone: Phone, forms: Forms
) -> None:
    forms.load_places()
    forms.load_base()
    forms.first_location_rule()
    forms.load(VERSION_2)
    before = forms.audit()
    first, second = phone.ask(), phone.ask()
    assert first.content == second.content
    assert forms.audit() == before


def test_a_database_that_is_away_is_told_as_such(
    client: TestClient, standard_error: ErrorBodyCheck
) -> None:
    headers = {"Authorization": "Bearer cca_synthetic-token-0000000000000000000000"}
    answer = client.get(PATH, headers=headers)
    assert answer.status_code == 503
    error = standard_error(answer.json())
    assert (error["code"], error["retry_after_seconds"]) == ("try_later", 30)


@pytest.mark.parametrize("seed", range(4))
def test_whatever_happens_every_phone_ends_with_the_forms_and_rules_as_they_are(
    phones: list[Phone], forms: Forms, seed: int
) -> None:
    """Versions are loaded, published and withdrawn, the location rules change, one member joins
    and leaves the test group and one never does, and the phones ask now and then. No phone ever
    lacks the text of a version that it may use, or a rule.
    """
    chance = random.Random(seed)  # noqa: S311 - the same walk every time
    comes_and_goes, _never_there = phones
    forms.load_places()
    forms.load_base()
    file, states = VERSION_1, {1: "published"}
    for _ in range(80):
        match chance.choice(("load", "publish", "withdraw", "group", "rules", "ask", "ask")):
            case "load":
                file = next_after(file)
                states[len(states) + 1] = "testing"
                forms.load(file)
            case "publish":
                for number in [one for one, state in states.items() if state == "testing"][:1]:
                    forms.publish(number)
                    states[number] = "published"
            case "withdraw":
                # Never version 1: something has to stay in use.
                found = [one for one, state in states.items() if one > 1 and state != "withdrawn"]
                for number in found and [chance.choice(found)]:
                    forms.withdraw(number)
                    states[number] = "withdrawn"
            case "group":
                comes_and_goes.in_test_group(on=chance.random() < 0.6)
            case "rules":
                own = [
                    {**place, "rule": chance.choice(RULES)}
                    for place in (IN_SHIVAMOGGA, IN_UDUPI)
                    if chance.random() < 0.6
                ]
                forms.apply_rules(location_rules(chance.choice(RULES), *own))
            case "ask":
                chance.choice(phones).catch_up(chance.randint(1, 10))
    active = forms.rows("SELECT area_id, rule FROM location_rule WHERE status = 'active'")
    assert len(active) == 3
    for one in phones:
        one.catch_up(5)
        assert one.rules == {str(row.area_id): row.rule for row in active}
        seen = {number: state for number, (state, _) in one.states.items()}
        may_see = {
            number: state for number, state in states.items() if one.in_group or state != "testing"
        }
        assert may_see.items() <= seen.items()
        # A tester who left keeps what was tried out then. It is never offered to them again.
        assert {seen[number] for number in seen.keys() - may_see.keys()} <= {"testing"}
    assert len(states) > 5
    assert {"withdrawn", "published"} <= set(states.values())
