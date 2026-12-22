"""Every form version that is loaded is taken for the whole census (master plan Part 7)."""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from tools.synthetic.format1_records import Record

from app.core.db import transaction
from app.modules.ledger import verify_chain
from app.modules.sync.projector.v1 import HOUSEHOLD_CODES, PERSON_CODES
from tests.forms.conftest import Forms
from tests.forms.samples import VERSION_2, form_of, next_after
from tests.sync.conftest import SyncWorld
from tests.sync.test_batch import carrying
from tests.sync.vectors import written


@pytest.fixture
def forms(sync_world: SyncWorld) -> Forms:
    """The commands on the server of these phones, three days ago. Version 1 is in use there."""
    return Forms(sync_world.engine, now=datetime.now(UTC) - timedelta(days=3))


def content_of(record: Record) -> dict[str, Any]:
    content: dict[str, Any] = json.loads(record.payload)
    return content


def test_an_old_a_withdrawn_and_a_tested_version_are_received(
    sync_world: SyncWorld, forms: Forms
) -> None:
    third, fourth = next_after(VERSION_2), next_after(next_after(VERSION_2))
    forms.load(VERSION_2)
    forms.publish(2)
    forms.load(third)
    forms.publish(3)
    forms.withdraw(3)
    forms.load(fourth)
    states = sync_world.rows(
        "SELECT version_no, status, starts_at < now() FROM form_version ORDER BY version_no"
    )
    # A new form takes version 2 since yesterday.
    assert states == [
        (1, "published", True),
        (2, "published", True),
        (3, "withdrawn", True),
        (4, "testing", None),
    ]

    sender = sync_world.senders[0]
    records = [sender.record(number, form_version=number) for number in (1, 2, 3, 4)]
    answers = sender.answers(*records)
    assert [(answer["answer"], answer.get("reason")) for answer in answers] == [
        ("received", None)
    ] * 4
    in_the_register = sync_world.rows(
        "SELECT id, status, form_version FROM household ORDER BY ledger_no"
    )
    assert in_the_register == [
        (record.record_id, "active", number) for number, record in enumerate(records, start=1)
    ]
    assert sync_world.audited() == []


def test_a_missing_or_unknown_version_is_stored_signed_for_and_held(sync_world: SyncWorld) -> None:
    """It is refused by nobody, and it is read again on the day when its form is loaded."""
    sender = sync_world.senders[0]
    unknown = sender.record(0, form_version=999)
    content = content_of(sender.record(1))
    del content["form_version"]
    missing = carrying(sender.record(1), written(content))
    good = sender.record(2)
    answers = sender.answers(unknown, missing, good)

    assert [(answer["answer"], answer.get("reason")) for answer in answers] == [
        ("held", "unreadable"),
        ("held", "unreadable"),
        ("received", None),
    ]
    for answer, record, number in zip(answers, (unknown, missing), (999, None), strict=False):
        assert sync_world.signs_for(answer, record)
        assert sync_world.one(
            "SELECT s.payload, s.form_version, h.status, h.hold_reason, h.form_version, h.head_name"
            " FROM submission s JOIN household h ON h.id = s.record_id WHERE s.record_id = :id",
            id=record.record_id,
        ) == (record.payload, number, "held", "unreadable", None, None)
    assert sync_world.audited() == [
        ("sync.unreadable", "failed", "form_version_unknown", unknown.record_id),
        ("sync.unreadable", "failed", "form_version_unknown", missing.record_id),
    ]
    with transaction(sync_world.engine) as db:
        assert verify_chain(db) is None


def test_a_version_counts_from_the_moment_it_is_loaded(sync_world: SyncWorld, forms: Forms) -> None:
    sender = sync_world.senders[0]
    early, late = (sender.record(number, form_version=2) for number in range(2))
    assert [answer["answer"] for answer in sender.answers(early)] == ["held"]
    forms.load(VERSION_2)
    assert [answer["answer"] for answer in sender.answers(late)] == ["received"]


def test_added_answers_stand_under_their_codes(sync_world: SyncWorld, forms: Forms) -> None:
    """A question that was not asked has no key. One that was asked and not answered is empty."""
    forms.load(VERSION_2)
    sender = sync_world.senders[0]
    before = sender.record(0)
    answered = _with_added(
        sender.record(1, form_version=2), {"q001": "yes", "q002": ["light", "pump"]}, "ಕಂಬಳಿ ನೇಯ್ಗೆ"
    )
    unanswered = _with_added(sender.record(2, form_version=2), {"q001": None}, None)
    answers = sender.answers(before, answered, unanswered)
    assert [answer["answer"] for answer in answers] == ["received"] * 3

    of_household = "SELECT added_answers FROM household WHERE id = :id"
    of_first_person = "SELECT added_answers FROM person WHERE household_id = :id AND position = 1"
    of_others = """
        SELECT count(*) FROM person
        WHERE household_id = :id AND position > 1 AND added_answers <> '{}'
    """
    stored = [
        (
            sync_world.one(of_household, id=record.record_id)[0],
            sync_world.one(of_first_person, id=record.record_id)[0],
            sync_world.one(of_others, id=record.record_id)[0],
        )
        for record in (before, answered, unanswered)
    ]
    assert stored == [
        ({}, {}, 0),
        ({"q001": "yes", "q002": ["light", "pump"]}, {"q003": "ಕಂಬಳಿ ನೇಯ್ಗೆ"}, 0),
        ({"q001": None}, {"q003": None}, 0),
    ]
    # The desk asks for it in this way (S48).
    assert sync_world.rows(
        "SELECT id, added_answers ->> 'q001' FROM household WHERE added_answers ? 'q001'"
        " ORDER BY ledger_no"
    ) == [(answered.record_id, "yes"), (unanswered.record_id, None)]


def _with_added(record: Record, answers: dict[str, object], of_first_person: str | None) -> Record:
    """The record with answers to the questions that version 2 added."""
    content = content_of(record)
    content["answers"] |= answers
    content["persons"][0]["answers"]["q003"] = of_first_person
    return carrying(record, written(content))


def test_every_added_question_is_kept_and_every_core_question_has_its_column() -> None:
    """The projector knows the core questions by name, and takes any other for an added one."""
    core = {
        scope: {
            asked.code
            for asked in form_of(VERSION_2).questions
            if asked.core and asked.scope == scope
        }
        for scope in ("household", "member")
    }
    assert core == {"household": HOUSEHOLD_CODES, "member": PERSON_CODES}
