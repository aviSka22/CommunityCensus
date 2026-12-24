"""Asking whether a family with a mobile number is counted already."""

import json
import threading
import time
import uuid
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.core.actor import Actor, acting_as
from app.core.db import transaction
from app.core.errors import ApiError
from app.core.routes.declaration import declaration_of
from app.modules.quality.already_counted import routes, service
from app.modules.quality.already_counted.service import Answer, Question, answer
from tests.areas.samples import OTHER_DISTRICT, OTHER_HOBLI, OTHER_TALUK, OTHER_VILLAGE, TALUK
from tests.conftest import ErrorBodyCheck, MarkedValues
from tests.quality.conftest import PATH, Desk, midnight_in_india

NUMBER, OTHER_NUMBER = "0912345678", "0987654321"
IN_THE_OTHER_TALUK = (OTHER_DISTRICT, OTHER_TALUK, OTHER_HOBLI, OTHER_VILLAGE)
CHECKED, REFUSED = "household.already_counted_checked", "household.already_counted_refused"
NO = {"counted": False}
YES = {
    "counted": True, "taluk_id": str(TALUK.id), "taluk_name_kn": TALUK.name_kn,
    "taluk_name_en": TALUK.name_en, "date": "2027-03-08",
}  # fmt: skip


def test_a_yes_tells_a_taluk_and_a_day_and_nothing_else(desk: Desk) -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    assert desk.told(NUMBER, check_id=first) == {**NO, "checks_left": 39}
    desk.counts(1, NUMBER)
    assert desk.told(NUMBER, check_id=second) == {**YES, "checks_left": 38}
    assert desk.told(OTHER_NUMBER) == {**NO, "checks_left": 37}

    phone = desk.member.phone
    asked_by = (phone.member_id, phone.device_id, desk.hash_of(NUMBER))
    assert desk.kept()[:2] == [(first, *asked_by, False), (second, *asked_by, True)]
    about = ("already_counted_check", first)
    assert desk.audited()[:2] == [
        (CHECKED, "ok", None, *about, {"counted": False}, phone.member_id),
        (CHECKED, "ok", None, about[0], second, {"counted": True}, phone.member_id),
    ]
    assert len(desk.kept()) == len(desk.audited()) == 3


def test_the_earliest_household_that_counts_is_told(desk: Desk) -> None:
    """Whatever order they arrived in. One that is held counts, one that was taken out does not."""
    other_taluk = {
        "taluk_id": str(OTHER_TALUK.id), "taluk_name_kn": OTHER_TALUK.name_kn,
        "taluk_name_en": OTHER_TALUK.name_en,
    }  # fmt: skip
    day = "2027-03-{:02}T06:00:00Z"
    desk.counts(1, NUMBER, saved_at=day.format(9))
    desk.counts(2, NUMBER, IN_THE_OTHER_TALUK, saved_at=day.format(7))
    second = desk.counts(3, NUMBER, saved_at=day.format(8))
    assert desk.told(NUMBER) == {**YES, **other_taluk, "date": "2027-03-07", "checks_left": 39}

    state = "UPDATE household SET status = %s WHERE taluk_id = %s"
    for taken_out in ("duplicate", "withdrawn", "erased"):
        desk.world.as_admin(state, taken_out, OTHER_TALUK.id)
        assert desk.told(NUMBER)["date"] == "2027-03-08"
    desk.world.as_admin("UPDATE household SET status = 'held' WHERE id = %s", second.record_id)
    assert desk.told(NUMBER)["date"] == "2027-03-08"
    desk.world.as_admin("UPDATE household SET status = 'withdrawn'")
    assert desk.told(NUMBER)["counted"] is False


def test_the_number_of_one_person_in_a_family_is_not_told(desk: Desk) -> None:
    """Only the number that stands for the household, or anybody could look for one person."""
    persons = json.loads(desk.world.senders[2].record(1).payload)["persons"]
    persons[0]["answers"]["own_mobile"] = OTHER_NUMBER
    desk.counts(1, NUMBER, persons=persons)
    in_the_register = desk.world.rows("SELECT mobile FROM person WHERE mobile IS NOT NULL")
    assert in_the_register == [(OTHER_NUMBER,)]
    assert desk.told(OTHER_NUMBER) == {**NO, "checks_left": 39}
    assert desk.told(NUMBER)["counted"] is True


@pytest.mark.parametrize(
    ("saved_at", "day"),
    [
        ("2027-03-07T18:29:59Z", "2027-03-07"),
        ("2027-03-07T18:30:00Z", "2027-03-08"),
        # A phone's clock can stand where India, which is ahead of it, has no day left.
        ("9999-12-31T23:59:59Z", "9999-12-31"),
    ],
)
def test_the_day_is_that_of_india(desk: Desk, saved_at: str, day: str) -> None:
    desk.counts(1, NUMBER, saved_at=saved_at)
    assert desk.told(NUMBER)["date"] == day


def test_a_taluk_that_this_server_does_not_know_has_no_name(desk: Desk) -> None:
    """An unknown place is stored like any other. A phone may have it in its own list."""
    unknown = {f"{level}_id": str(uuid.uuid4()) for level in ("district", "taluk", "hobli")}
    desk.counts(1, NUMBER, place={**unknown, "village_id": str(uuid.uuid4())})
    assert desk.told(NUMBER) == {
        **YES, "taluk_id": unknown["taluk_id"], "taluk_name_kn": None, "taluk_name_en": None,
        "checks_left": 39,
    }  # fmt: skip


@pytest.mark.parametrize(
    "mobile",
    ["", "091234567", "09123456789", "0912345678 ", " 0912345678", "0912345678\n", "09123 45678",
     "+910912345678", "09123a5678", "೦೯೧೨೩೪೫೬೭೮", "0912345678" * 1000],
)  # fmt: skip
def test_a_number_without_ten_digits_is_told_as_such(
    desk: Desk, standard_error: ErrorBodyCheck, mobile: str
) -> None:
    check_id = uuid.uuid4()
    refusal = desk.ask(mobile, check_id=check_id)
    assert refusal.status_code == 400
    error = standard_error(refusal.json())
    assert (error["code"], "fields" in error) == ("bad_number", False)
    member_id = desk.member.phone.member_id
    assert desk.audited() == [
        (REFUSED, "refused", "bad_number", "already_counted_check", check_id, None, member_id)
    ]
    # It is not counted, and the same question with the right number is a new one.
    assert desk.kept() == []
    assert desk.told(NUMBER, check_id=check_id)["checks_left"] == 39


def test_half_a_letter_is_no_number(desk: Desk) -> None:
    """Python takes it from a body as it is, and can write it nowhere."""
    body = f'{{"check_id": "{uuid.uuid4()}", "mobile": "09123\\ud80045678"}}'
    headers = {**desk.member.session, "Content-Type": "application/json"}
    refusal = desk.world.client.post(PATH, content=body, headers=headers)
    assert (refusal.status_code, refusal.json()["error"]["code"]) == (400, "bad_number")


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"mobile": None}, ("body.mobile", "wrong_type")),
        ({"mobile": 912345678}, ("body.mobile", "wrong_type")),
        ({"check_id": "1"}, ("body.check_id", "malformed")),
        ({"name": "Synthetika Udaharane"}, ("body", "unknown_field")),
    ],
)
def test_a_body_of_another_shape_is_no_question(
    desk: Desk, standard_error: ErrorBodyCheck, change: dict[str, Any], field: tuple[str, str]
) -> None:
    body = {"check_id": str(uuid.uuid4()), "mobile": NUMBER, **change}
    refusal = desk.world.client.post(PATH, json=body, headers=desk.member.session)
    assert refusal.status_code == 422
    error = standard_error(refusal.json())
    assert error["fields"] == [{"path": field[0], "reason": field[1]}]
    assert NUMBER not in refusal.text
    assert (desk.kept(), desk.audited()) == ([], [])


def test_a_repeat_gets_the_answer_again_and_is_not_counted_again(desk: Desk) -> None:
    """The first answer was lost on the way. Every call has its entry in the audit trail."""
    before, after = uuid.uuid4(), uuid.uuid4()
    no = desk.told(NUMBER, check_id=before)
    desk.counts(1, NUMBER)
    # It said no then, and the question is the same.
    assert desk.told(NUMBER, check_id=before) == no == {**NO, "checks_left": 39}
    yes = desk.told(NUMBER, check_id=after)
    assert desk.told(NUMBER, check_id=after) == yes == {**YES, "checks_left": 38}
    kept = desk.kept()
    assert [(row[0], row[-1]) for row in kept] == [(before, False), (after, True)]
    assert [(entry[4], entry[5]["counted"]) for entry in desk.audited()] == [
        (before, False), (before, False), (after, True), (after, True)
    ]  # fmt: skip

    # A family that was taken out meanwhile is not told any more.
    desk.world.as_admin("UPDATE household SET status = 'withdrawn'")
    assert desk.told(NUMBER, check_id=after) == {**NO, "checks_left": 38}
    assert desk.kept() == kept


@pytest.mark.parametrize("what", ["another number", "another member"])
def test_an_id_belongs_to_one_question_of_one_member(
    desk: Desk, standard_error: ErrorBodyCheck, what: str
) -> None:
    desk.counts(1, NUMBER)
    check_id = uuid.uuid4()
    desk.told(NUMBER, check_id=check_id)
    kept, asker = desk.kept(), desk.member
    if what == "another number":
        refusal = desk.ask(OTHER_NUMBER, check_id=check_id)
    else:
        asker = desk.other_member
        refusal = desk.ask(NUMBER, check_id=check_id, by=asker)
    assert refusal.status_code == 409
    assert standard_error(refusal.json())["code"] == "repeat_key_reused"
    assert desk.kept() == kept
    assert desk.audited()[1:] == [
        (REFUSED, "refused", "repeat_key_reused", "already_counted_check", check_id, None,
         asker.phone.member_id)
    ]  # fmt: skip


def test_the_forty_first_question_of_a_day_is_refused(
    desk: Desk, standard_error: ErrorBodyCheck
) -> None:
    desk.counts(1, NUMBER)
    first = uuid.uuid4()
    left = [desk.told(NUMBER, check_id=first)["checks_left"]]
    left += [desk.told(NUMBER)["checks_left"] for _ in range(39)]
    assert left == [*range(39, -1, -1)]
    asked_at, last = datetime.now(UTC), uuid.uuid4()
    refusal = desk.ask(NUMBER, check_id=last)
    assert refusal.status_code == 429
    error = standard_error(refusal.json())
    assert error["code"] == "limit_reached"
    until_tomorrow = (midnight_in_india(asked_at, days=1) - asked_at).total_seconds()
    assert 0 <= until_tomorrow + 1 - error["retry_after_seconds"] < 10
    assert refusal.headers["Retry-After"] == str(error["retry_after_seconds"])
    assert "taluk" not in refusal.text
    # The refusal is told, and not counted. A question that was asked before is answered.
    member_id = desk.member.phone.member_id
    assert desk.audited()[-1] == (
        REFUSED, "refused", "limit_reached", "already_counted_check", last, None, member_id
    )  # fmt: skip
    assert len(desk.kept()) == 40
    assert len(desk.audited()) == 41
    assert desk.told(NUMBER, check_id=first) == {**YES, "checks_left": 0}
    # The limit is each member's own.
    assert desk.told(NUMBER, by=desk.other_member) == {**YES, "checks_left": 39}


def test_the_limit_is_the_setting(desk: Desk) -> None:
    first = uuid.uuid4()
    desk.world.set("already_counted_daily_limit", 1)
    assert desk.told(NUMBER, check_id=first)["checks_left"] == 0
    assert desk.ask(NUMBER).status_code == 429
    desk.world.set("already_counted_daily_limit", 3)
    assert desk.told(NUMBER)["checks_left"] == 1
    # Set to less than was asked already: nobody has fewer than none left.
    desk.world.set("already_counted_daily_limit", 0)
    assert desk.ask(NUMBER).status_code == 429
    assert desk.told(NUMBER, check_id=first)["checks_left"] == 0


@pytest.mark.parametrize(
    ("asked_at", "wait"),
    [
        (datetime(2027, 3, 8, 18, 29, 59, 500_000, UTC), 1),
        (datetime(2027, 3, 8, 0, 0, tzinfo=UTC), 18 * 3600 + 1800),
        (datetime(2027, 3, 7, 18, 30, tzinfo=UTC), 24 * 3600),
    ],
)
def test_the_day_of_the_limit_is_that_of_india(desk: Desk, asked_at: datetime, wait: int) -> None:
    """8 March there begins at 18:30 of the 7th in UTC. What was asked before it does not count."""
    begins = datetime(2027, 3, 7, 18, 30, tzinfo=UTC)

    def left_of_one() -> int:
        with being_asked(desk, asked_at, limit=1) as found:
            return found.checks_left

    desk.asked_at(begins - timedelta(microseconds=1), begins - timedelta(days=1))
    desk.asked_at(begins + timedelta(days=-1, seconds=1), by=desk.other_member)
    assert left_of_one() == 0
    # That one is counted. The next day there is one again.
    with pytest.raises(ApiError) as refusal:
        left_of_one()
    assert (refusal.value.entry.code, refusal.value.retry_after_seconds) == ("limit_reached", wait)
    asked_at = begins + timedelta(days=1)
    assert left_of_one() == 0


def test_a_new_phone_brings_no_new_questions(desk: Desk) -> None:
    """The limit is the member's: what was asked on the phone before counts today as well."""
    morning = datetime(2027, 3, 8, 3, 30, tzinfo=UTC)
    desk.asked_at(morning, on=desk.other_member.phone.device_id)
    with being_asked(desk, morning + timedelta(hours=1), limit=2) as found:
        assert found.checks_left == 0
    with pytest.raises(ApiError) as refusal, being_asked(desk, morning + timedelta(hours=2), 2):
        pass
    assert refusal.value.entry.code == "limit_reached"


@contextmanager
def being_asked(
    desk: Desk, asked_at: datetime, limit: int = 40, check_id: uuid.UUID | None = None
) -> Iterator[Answer]:
    """A question at a time of its own. It is committed at the end of the block."""
    phone = desk.member.phone
    question = Question(
        check_id or uuid.uuid4(), phone.member_id, phone.device_id, NUMBER, asked_at
    )
    actor = Actor("member", id=phone.member_id, device_id=phone.device_id)
    with acting_as(actor), transaction(desk.world.engine) as db:
        yield answer(db, question, hash_key=desk.hash_key, daily_limit=limit)


def test_no_two_questions_are_both_the_last_one(desk: Desk) -> None:
    """Eight at once, with one question left. A loose count would let a phone ask without end."""
    desk.world.set("already_counted_daily_limit", 5)
    for _ in range(4):
        desk.told(NUMBER)
    start = threading.Barrier(8)

    def ask(_: int) -> int:
        start.wait()
        return desk.ask(NUMBER).status_code

    with ThreadPoolExecutor(8) as pool:
        codes = sorted(pool.map(ask, range(8)))
    assert codes == [200] + [429] * 7
    assert len(desk.kept()) == 5


def test_an_id_that_two_members_use_at_once_belongs_to_the_first(desk: Desk) -> None:
    check_id = uuid.uuid4()
    with ThreadPoolExecutor(1) as pool:
        with being_asked(desk, datetime.now(UTC), check_id=check_id):
            other = pool.submit(desk.ask, NUMBER, check_id=check_id, by=desk.other_member)
            with pytest.raises(TimeoutError):
                other.result(timeout=0.5)
        assert other.result(timeout=10).status_code == 409
    ((kept, member_id, *_),) = desk.kept()
    assert (kept, member_id) == (check_id, desk.member.phone.member_id)
    assert [entry[:3] for entry in desk.audited()] == [
        (CHECKED, "ok", None), (REFUSED, "refused", "repeat_key_reused")
    ]  # fmt: skip


def test_one_question_that_comes_many_times_at_once_is_one(desk: Desk) -> None:
    desk.counts(1, NUMBER)
    check_id, start = uuid.uuid4(), threading.Barrier(8)

    def ask(_: int) -> dict[str, Any]:
        start.wait()
        return desk.told(NUMBER, check_id=check_id)

    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(ask, range(8)))
    assert answers == [{**YES, "checks_left": 39}] * 8
    assert len(desk.kept()) == 1
    assert len(desk.audited()) == 8


def test_a_full_register_is_no_slower(desk: Desk) -> None:
    """Three seconds are allowed, and the mobile network takes most of them (S15)."""
    desk.counts(1, NUMBER)
    desk.world.as_admin("""
        INSERT INTO household
        SELECT other.* FROM household h, generate_series(1, 100000) AS n, jsonb_populate_record(
            h, jsonb_build_object('id', gen_random_uuid(), 'mobile', lpad(n::text, 10, '0'))
        ) AS other
    """)
    took = []
    for asked in range(20):
        began = time.perf_counter()
        told = desk.told(f"{asked * 5000 + 1:010}" if asked else NUMBER)
        took.append(time.perf_counter() - began)
        assert told["counted"] is True
    assert max(took) < 1, took


def test_the_questions_of_a_day_are_counted_from_their_index(desk: Desk) -> None:
    """The table holds a week of everybody's questions, and each new one counts its member's."""
    with transaction(desk.world.engine) as db:
        db.execute(text("SET LOCAL enable_seqscan = off"))
        given = {"member_id": uuid.uuid4(), "midnight": datetime.now(UTC)}
        plan = db.execute(text(f"EXPLAIN {service._ASKED_TODAY.text}"), given).scalars().all()
    assert "already_counted_check_member_idx" in "".join(plan)


def test_the_database_takes_no_number_in_place_of_its_hash(desk: Desk) -> None:
    phone = desk.member.phone
    given = {
        "check_id": uuid.uuid4(), "member_id": phone.member_id, "device_id": phone.device_id,
        "asked_at": datetime.now(UTC), "number_hash": NUMBER, "counted": False,
    }  # fmt: skip
    with pytest.raises(IntegrityError, match="number_hash"), transaction(desk.world.engine) as db:
        db.execute(service._REMEMBER, given)
    assert desk.kept() == []


def test_only_a_member_who_is_signed_in_may_ask(desk: Desk, standard_error: ErrorBodyCheck) -> None:
    body = {"check_id": str(uuid.uuid4()), "mobile": NUMBER}
    for headers in (
        {},
        {"Authorization": "Bearer cca_synthetic-token-0000000000000000000000"},
        desk.member.alone,
    ):
        refusal = desk.world.client.post(PATH, json=body, headers=headers)
        assert refusal.status_code == 401
        assert standard_error(refusal.json())["code"] == "sign_in_required"
    assert (desk.kept(), desk.audited()) == ([], [])
    declared = declaration_of(routes.already_counted)
    assert declared is not None
    assert (declared.route_class, declared.write, declared.repeat, declared.audit) == (
        "member", True, "natural", CHECKED
    )  # fmt: skip


def test_a_database_that_is_away_is_told_as_such(
    client: TestClient, standard_error: ErrorBodyCheck, marked_values: MarkedValues
) -> None:
    answer = client.post(
        PATH,
        json={"check_id": str(uuid.uuid4()), "mobile": marked_values.number},
        headers={"Authorization": "Bearer cca_synthetic-token-0000000000000000000000"},
    )
    assert answer.status_code == 503
    assert standard_error(answer.json())["code"] == "try_later"


def test_a_failure_in_the_middle_tells_no_number_and_counts_nothing(desk: Desk) -> None:
    """The database refuses the question. Its own words would hold the values."""
    desk.counts(1, NUMBER)
    desk.world.as_admin(
        "ALTER TABLE already_counted_check ADD CONSTRAINT synthetic CHECK (NOT counted)"
    )
    failed = TestClient(desk.world.app, raise_server_exceptions=False).post(
        PATH,
        json={"check_id": str(uuid.uuid4()), "mobile": NUMBER},
        headers=desk.member.session,
    )
    assert failed.status_code == 500
    assert "sqlalchemy.exc.IntegrityError" in desk.world.log.text
    assert (desk.kept(), desk.audited()) == ([], [])


def test_a_household_that_arrives_does_not_wait_for_a_question(desk: Desk) -> None:
    """The same member's phone sends one while the question is being answered."""
    desk.world.set("sync_lock_wait_ms", 200)
    with being_asked(desk, datetime.now(UTC)):
        (stored,) = desk.member.answers(desk.member.record(1))
    assert stored["answer"] == "received"
