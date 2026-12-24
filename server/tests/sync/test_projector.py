"""Stored bytes make the rows of the register: the same bytes the same rows, and no others."""

import hashlib
import json
import re
import struct
import subprocess
import traceback
from dataclasses import fields, replace
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID

import pytest
from sqlalchemy import Engine, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session
from tools.synthetic.format1 import Json
from tools.synthetic.members import add_member

from app.core.actor import Actor
from app.core.audit.actions import is_code
from app.core.db import transaction
from app.modules.ledger import append
from app.modules.sync.projector import (
    Arrival,
    Projection,
    UnreadableRecord,
    parse,
    project,
    project_unreadable,
    write,
)
from app.modules.sync.projector.rows import HouseholdRow, PersonRow, Point, as_data
from app.modules.sync.projector.v1 import HOUSEHOLD_CODES, PERSON_CODES
from tests.sync.vectors import REFERENCE, VECTORS, bytes_of, changed, strange_contents, written

ROOT = Path(__file__).parents[3]
CORE_CODES = REFERENCE / "forms/core-codes-v1.json"
MEMBER = UUID("643210dc-5cc3-50b6-8f40-6588494c1674")
DEVICE = UUID("965dea53-c387-5772-9592-bcc623154a1d")
SOMEONE = UUID("3b0f6a52-9c1d-4e7a-8f42-6d5c4b3a2910")

# The household that each vector makes: `plain` in full, and in the others what differs from it.
PLAIN: dict[str, object] = {
    "id": "12470bb4-1860-4c7c-8aaa-e1fe63de0775",
    "reference": "K7FM-0001",
    "status": "active",
    "hold_reason": None,
    "version": 1,
    "village_id": "8fc3a024-6717-5dd2-bfda-7e444dc6a9ff",
    "hobli_id": "5d35c5d4-1c6c-57cb-93b8-fa918fe1ed6b",
    "taluk_id": "485961c6-cc52-553d-816d-33fc3d971c4c",
    "district_id": "afeb5ed9-89a2-5c85-8688-df8a4b37decf",
    "sub_community": "sc07",
    "sub_community_other": None,
    "head_name": "ಜಿ. ಲೋಕೇಶ",
    "name_key": None,
    "mobile": "0753320277",
    "ration_card_type": "bpl",
    "income_band": None,
    "house_tenure": None,
    "house_type": None,
    "land_band": None,
    "location": None,
    "location_accuracy": None,
    "location_reason": "rule_off",
    "location_at": None,
    "collected_by": str(MEMBER),
    "device_id": str(DEVICE),
    "organisation_id": None,
    "collected_at": "2027-03-08T05:46:03+00:00",
    "received_at": "2027-03-08T06:00:00.120000+00:00",
    "consent_at": "2027-03-08T05:40:12+00:00",
    "consent_notice_version": 1,
    "consent_contact": False,
    "respondent_person_id": None,
    "form_version": 1,
    "added_answers": {},
    "ledger_no": 1042,
    "flags": [],
    "at_home": True,
}
LITTLE: dict[str, object] = {
    "consent_contact": None,
    "sub_community": None,
    "head_name": None,
    "mobile": None,
    "ration_card_type": None,
}
SECOND: dict[str, object] = {
    "id": "0d607c29-b1a2-4c83-8aac-7a25e4e5328b",
    "reference": "K7FM-0002",
    "head_name": "ಎಸ್. ಶಿವಣ್ಣ",
    "mobile": "0838651655",
}
VOWELS = "ಶ್ರೀ ದೇವಯ್ಯ ಗೌಡ ಕೊಡಗು ಕೋಲಾರ ಮೈಸೂರು"
HOUSEHOLDS: dict[str, dict[str, object]] = {
    "plain": {},
    "keys-turned-round": {},
    "members": SECOND,
    "members-turned-round": SECOND,
    "codes-in-order": {
        **LITTLE,
        "added_answers": {"q": "no", "q1": "no", "q10": "no", "q_1": "no", "qa": "no"},
    },
    "conjuncts": {**LITTLE, "head_name": "ಲಕ್ಷ್ಮಮ್ಮ ಶ್ರೀನಿವಾಸ ಕೃಷ್ಣ"},
    "vowels-composed": {**LITTLE, "head_name": VOWELS},
    "vowels-in-parts": {**LITTLE, "head_name": VOWELS},
    "latin-in-parts": {**LITTLE, "head_name": "Jos\u00e9"},
    "marks-in-order": {**LITTLE, "head_name": "q\u0323\u0307"},
    "non-joiner": {**LITTLE, "head_name": "ರಾಜ್\u200cಕುಮಾರ್"},
    "joiner": {**LITTLE, "head_name": "ಅರ್\u200dಚನಾ"},
    "spaces-at-the-ends": {**LITTLE, "head_name": "ಮಹೇಶ"},
    "spaces-between": {**LITTLE, "head_name": "ಎನ್. ಮಹೇಶ"},
    "other-spaces": {**LITTLE, "head_name": "ಎನ್. ಮಹೇಶ"},
    "lines": {**LITTLE, "head_name": "a b c d"},
    "control-characters": {**LITTLE, "head_name": "a b c d e"},
    "only-spaces": LITTLE,
    "empty-text": LITTLE,
    "quotes": {**LITTLE, "head_name": 'a "b" \\ c'},
    "no-other-escapes": {**LITTLE, "head_name": "a/b <c> & 'd' é ಕ"},
    "beyond-16-bits": {**LITTLE, "head_name": "a \U0001f33e b"},
    "half-a-character": {**LITTLE, "head_name": "a\ufffdb"},
    "ligature-kept": {**LITTLE, "head_name": "\ufb01 \u2460"},
    "kannada-digits-kept": {**LITTLE, "head_name": "ಮನೆ ೧೨"},
    "not-answered": {**LITTLE, "land_band": "none", "added_answers": {"work": None}},
    "not-asked": {**LITTLE, "land_band": "none"},
    "not-said": {**LITTLE, "ration_card_type": "not_said"},
    "a-member-not-answered": {},
    "several-choices": {
        **LITTLE,
        "added_answers": {"q001": ["a1", "a_10", "bullock", "tractor"]},
    },
    "no-choices": {**LITTLE, "added_answers": {"q001": []}},
    "flags": {"flags": ["age_order", "large_family", "young_head"]},
    "births": {},
    "numbers": {
        **LITTLE,
        "added_answers": {"q1": 0, "q2": -3, "q3": 9_007_199_254_740_991, "q4": 1_000_000},
    },
    "reading": {
        "location": {"type": "Point", "coordinates": [75.5683, 13.93211]},
        "location_accuracy": 12,
        "location_reason": None,
        "location_at": "2027-03-08T05:41:10+00:00",
    },
    "negative-reading": {
        "location": {"type": "Point", "coordinates": [-75.5683, -0.000001]},
        "location_accuracy": 0,
        "location_reason": None,
        "location_at": "2027-03-08T05:41:10+00:00",
    },
    "met-elsewhere": {"location_reason": "met_elsewhere", "at_home": False},
    "later-revision": {"collected_at": "2027-12-31T23:59:59+00:00"},
    "long-reference": {"reference": "Z29T-10000"},
    "form-version": {**LITTLE, "form_version": 12, "added_answers": {"q014": "2027-01-31"}},
}

# The same for the people: a person of whom nothing was asked in full, and what each has beside.
NOBODY: dict[str, object] = {
    "status": "active",
    "version": 1,
    "name": None,
    "name_key": None,
    "relation": None,
    "gender": None,
    "lives_where": None,
    "marital_status": None,
    "education": None,
    "studying": None,
    "study_class": None,
    "work": None,
    "birth_date": None,
    "age_stated": None,
    "mobile": None,
    "added_answers": {},
}


def _relative(key: str, name: str, relation: str, gender: str, age: int) -> dict[str, object]:
    return {
        "id": key,
        "name": name,
        "relation": relation,
        "gender": gender,
        "age_stated": age,
        "lives_where": "here",
    }


THE_HEAD = "0450f02d-d19c-4da7-9fcd-8afa55466169"
FAMILY = [
    _relative(THE_HEAD, "ಎಸ್. ಶಿವಣ್ಣ", "head", "male", 39),
    _relative("fb993266-a59c-4c46-a8e9-7e92769cd04f", "ಎಸ್. ಯಶೋದಾ", "spouse", "female", 39),
    _relative("6548fa4f-8995-45fa-8134-0bdc536f7e67", "ಎಸ್. ಭಾಗ್ಯಮ್ಮ", "child", "female", 13),
    _relative("3fe66bb4-c185-459a-9ced-57bf3350e068", "ಎಸ್. ಪ್ರಕಾಶ", "child", "male", 15),
    _relative("e57dca79-c091-43fd-9e9d-6f98cc55ff63", "ಎಸ್. ಕುಮಾರ", "child", "male", 10),
    _relative("ea7152b3-6c8b-473a-b454-12ce1bbad6bd", "ಎಸ್. ಗೀತಾ", "child", "female", 12),
]
PEOPLE: dict[str, list[dict[str, object]]] = {
    "members": FAMILY,
    "members-turned-round": FAMILY[::-1],
    "a-member-not-answered": [{"id": "e32309dc-30c8-4e91-b972-120b84f20f10"}],
    "births": [
        {"id": "37362b7a-f984-4d9c-880b-75f0d9b3baba", "birth_date": "1954-02-28"},
        {"id": "223b7998-07e6-4d10-bd29-961753ed1bc6", "age_stated": 0},
        {"id": "1dc51bd0-65df-4d1e-aad0-060b958e4bc4", "age_stated": 101},
    ],
}


def with_consent(name: str) -> bytes:
    """The bytes of a vector. 27 of them hold no answer about consent, which every record has."""
    return changed(name, "answers", "consent_count", to="yes")


def arrival_of(payload: bytes) -> Arrival:
    """What the stored submission of these bytes would say."""
    content = json.loads(payload)
    at = datetime(2027, 3, 8, 6, 0, 0, 120_000, UTC)
    return Arrival(UUID(content["record_id"]), content["rev"], MEMBER, DEVICE, at, 1042, None)


def rows_of(payload: bytes, arrival: Arrival | None = None) -> Projection:
    return project(arrival or arrival_of(payload), parse(payload))


def refusal(payload: bytes, arrival: Arrival | None = None) -> str:
    with pytest.raises(UnreadableRecord) as caught:
        rows_of(payload, arrival)
    assert is_code(caught.value.code)
    return caught.value.code


@pytest.mark.parametrize("name", VECTORS)
def test_a_vector_makes_the_expected_rows(name: str) -> None:
    rows = rows_of(with_consent(name))
    household = {**PLAIN, **HOUSEHOLDS[name]}
    assert as_data(rows.household) == household
    assert [as_data(person) for person in rows.persons] == [
        {**NOBODY, "household_id": household["id"], "position": position, **person}
        for position, person in enumerate(PEOPLE.get(name, []), start=1)
    ]


@pytest.mark.parametrize("name", VECTORS)
def test_the_same_input_twice_makes_equal_rows(name: str) -> None:
    payload = with_consent(name)
    assert rows_of(payload) == rows_of(payload)
    assert parse(payload) == parse(payload)


def test_a_vector_without_consent_is_unreadable_as_it_stands() -> None:
    without = [name for name in VECTORS if with_consent(name) != bytes_of(name)]
    assert len(without) == 27
    assert {refusal(bytes_of(name)) for name in without} == {"answers.consent_count"}


@pytest.mark.parametrize("answer", ["no", "Yes", None, 1, ["yes"], {"age": 1}])
def test_only_yes_is_consent(answer: Json) -> None:
    assert refusal(changed("plain", "answers", "consent_count", to=answer)) == (
        "answers.consent_count"
    )


def test_the_consent_record_is_the_one_in_the_bytes() -> None:
    """Every vector has the first notice, and a 1 that stood there by habit would look the same."""
    consent: Json = {"at": "2027-02-28T23:59:59Z", "notice_version": 4}
    household = rows_of(changed("plain", "consent", to=consent)).household
    assert household.consent_at == datetime(2027, 2, 28, 23, 59, 59, tzinfo=UTC)
    assert household.consent_notice_version == 4


def test_every_core_code_has_its_column() -> None:
    """An answer of a kind that its column cannot hold is refused by name, so none is forgotten."""
    codes: dict[str, set[str]] = {"household": set(), "member": set()}
    for one in json.loads(CORE_CODES.read_text("utf-8"))["questions"]:
        codes[one["scope"]].add(one["code"])
    assert codes == {"household": HOUSEHOLD_CODES, "member": PERSON_CODES}
    for path, scope in ((("answers",), "household"), (("persons", 0, "answers"), "member")):
        for code in codes[scope]:
            assert refusal(changed("members", *path, code, to=[code])) == f"answers.{code}"


def test_every_core_answer_lands_in_its_column() -> None:
    answers = {code: f"about_{code}" for code in HOUSEHOLD_CODES}
    answers |= {"consent_count": "yes", "consent_contact": "yes", "respondent": str(SOMEONE)}
    person = {code: f"about_{code}" for code in PERSON_CODES - {"birth"}}
    payload = written(
        {
            **json.loads(bytes_of("plain")),
            "answers": answers,
            "persons": [{"id": str(SOMEONE), "answers": person}],
        }
    )
    rows = rows_of(payload)
    columns = {"ration_card": "ration_card_type", "house_ownership": "house_tenure"}
    columns |= {"land": "land_band", "own_mobile": "mobile"}
    household, one = as_data(rows.household), as_data(rows.persons[0])
    for row, given in ((household, answers), (one, person)):
        for code, answer in given.items():
            if code not in {"consent_count", "consent_contact", "respondent"}:
                assert row[columns.get(code, code)] == answer
    assert household["consent_contact"] is True
    assert household["respondent_person_id"] == str(SOMEONE)
    assert household["added_answers"] == one["added_answers"] == {}


def test_an_unknown_code_is_stored_and_never_dropped() -> None:
    """A phone may have a newer form than this server. What it asked is kept as it came."""
    added: dict[str, Json] = {"q100": None, "q101": {"age": 3}, "work": "farming", "name": 7}
    payload = changed("plain", "answers", "ration_card", to="a_new_card")
    content = json.loads(payload)
    content["answers"] |= added
    content["persons"] = [{"id": str(SOMEONE), "answers": {"head_name": ["a"], "gender": "new"}}]
    rows = rows_of(written(content))
    assert rows.household.ration_card_type == "a_new_card"
    assert rows.household.added_answers == added
    assert rows.persons[0].gender == "new"
    assert rows.persons[0].added_answers == {"head_name": ["a"]}


@pytest.mark.parametrize(
    ("path", "value", "code"),
    [
        (("answers", "consent_contact"), "perhaps", "answers.consent_contact"),
        (("answers", "mobile"), 753320277, "answers.mobile"),
        (("answers", "respondent"), "head", "answers.respondent"),
        (("answers", "respondent"), str(SOMEONE).upper(), "answers.respondent"),
        (("persons", 0, "answers", "birth"), "1954-02-28", "answers.birth"),
        (("persons", 0, "answers", "birth"), {"birth_date": "1954-02-30"}, "answers.birth"),
        (("persons", 0, "answers", "birth"), {"birth_date": "0000-01-01"}, "answers.birth"),
        (("persons", 0, "answers", "birth"), {"age": 2**31}, "answers.birth"),
        (("persons", 1, "id"), THE_HEAD, "a_person_twice"),
    ],
)
def test_what_has_no_place_in_the_register_is_unreadable(
    path: tuple[str | int, ...], value: Json, code: str
) -> None:
    assert refusal(changed("members", *path, to=value)) == code


def test_bytes_of_another_record_are_unreadable() -> None:
    payload = bytes_of("plain")
    arrival = arrival_of(payload)
    assert refusal(payload, replace(arrival, record_id=SOMEONE)) == "another_record"
    assert refusal(payload, replace(arrival, rev=2)) == "another_revision"


def test_the_submission_says_who_collected() -> None:
    """The bytes may name an ID that the member had before a restore (PA-51)."""
    payload = bytes_of("plain")
    rows = rows_of(payload, replace(arrival_of(payload), member_id=SOMEONE))
    assert as_data(rows.household) == {**PLAIN, "collected_by": str(SOMEONE)}


def test_a_version_keeps_every_time_in_utc() -> None:
    """A database may give it in another zone. A rebuild must write the same version again."""
    payload = bytes_of("plain")
    arrival = arrival_of(payload)
    in_india = arrival.received_at.astimezone(timezone(timedelta(hours=5, minutes=30)))
    rows = rows_of(payload, replace(arrival, received_at=in_india))
    assert as_data(rows.household) == PLAIN


def test_a_held_household_differs_in_nothing_else() -> None:
    payload = bytes_of("members")
    held = rows_of(payload, replace(arrival_of(payload), hold_reason="member_inactive"))
    active = rows_of(payload)
    assert held.household == replace(active.household, status="held", hold_reason="member_inactive")
    assert held.persons == active.persons


def test_an_unreadable_household_says_only_how_it_came() -> None:
    arrival = replace(arrival_of(bytes_of("plain")), hold_reason="member_inactive")
    rows = project_unreadable(arrival)
    kept = {"id", "version", "collected_by", "device_id", "received_at", "ledger_no", "flags"}
    assert as_data(rows.household) == {
        **{column: PLAIN[column] if column in kept else None for column in PLAIN},
        "status": "held",
        "hold_reason": "unreadable",
    }
    assert rows.persons == ()


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        (b"", "not_json"),
        (b"\xff", "not_json"),
        (b"[" * 262_144, "not_json"),
        (b"[]", "unknown_format"),
        (b"{}", "unknown_format"),
        (b'{ "format": 2 }', "unknown_format"),
        (b'{"format":1.0}', "unknown_format"),
        (b'{"format":[1]}', "unknown_format"),
        (b'{"format":true}', "not_as_written"),
        (b'{"format":1}', "record"),
        (changed("plain", "format", to=2), "unknown_format"),
        (changed("plain", "format", to="1"), "unknown_format"),
    ],
)
def test_the_format_is_found_before_it_is_read(payload: bytes, code: str) -> None:
    with pytest.raises(UnreadableRecord) as caught:
        parse(payload)
    assert caught.value.code == code


def test_what_the_batch_needs_before_it_stores() -> None:
    parsed = parse(bytes_of("form-version"))
    assert (parsed.byte_format, parsed.form_version) == (1, 12)
    assert (parsed.member_id, parsed.device_id) == (MEMBER, DEVICE)


# From here on, in the database.


@pytest.fixture
def ready(engine: Engine) -> Engine:
    """With the member and the phone that every record here comes from."""
    with transaction(engine) as db:
        add_member(db, MEMBER, phone=DEVICE)
    return engine


def receive(db: Session, payload: bytes) -> Arrival:
    """The entry in the ledger, and what the submission would say."""
    said = arrival_of(payload)
    entry = append(
        db,
        "submission.received",
        subject_id=said.record_id,
        content_hash=hashlib.sha256(payload).hexdigest(),
        actor=Actor("member", id=MEMBER, device_id=DEVICE),
    )
    return replace(said, received_at=entry.at, ledger_no=entry.ledger_no)


def check_stored(db: Session, arrival: Arrival, projection: Projection) -> None:
    """The tables hold the rows, and the version of each the same row again."""
    check_row(db, arrival, projection.household)
    for person in projection.persons:
        check_row(db, arrival, person)


def check_row(db: Session, arrival: Arrival, row: HouseholdRow | PersonRow) -> None:
    table = "household" if isinstance(row, HouseholdRow) else "person"
    stored = dict(
        db.execute(text(f"SELECT * FROM {table} WHERE id = :id"), {"id": row.id}).mappings().one()
    )
    assert stored == {
        column.name: _as_the_driver_gives_it(getattr(row, column.name)) for column in fields(row)
    }
    version = db.execute(
        text(f"SELECT * FROM {table}_version WHERE {table}_id = :id"), {"id": row.id}
    )
    assert dict(version.mappings().one()) == {
        **({"household_id": arrival.record_id} if table == "person" else {}),
        f"{table}_id": row.id,
        "version": 1,
        "ledger_no": arrival.ledger_no,
        "event_type": "submission.received",
        "at": arrival.received_at,
        "data": as_data(row),
    }
    read_back = text(f"""
        SELECT jsonb_populate_record(CAST(NULL AS {table}), v.data) IS NOT DISTINCT FROM t
        FROM {table} t JOIN {table}_version v ON v.{table}_id = t.id
        WHERE t.id = :id
    """)
    assert db.execute(read_back, {"id": row.id}).scalar_one() is True


def _as_the_driver_gives_it(value: object) -> object:
    if isinstance(value, Point):  # little-endian, with its SRID, and the longitude first
        point = struct.pack("<BII", 1, 0x20000001, 4326)
        return (point + struct.pack("<dd", value.lon_ud / 1e6, value.lat_ud / 1e6)).hex().upper()
    return [*value] if isinstance(value, tuple) else value


def test_every_vector_is_stored_as_it_was_projected(ready: Engine) -> None:
    for name in VECTORS:
        payload = with_consent(name)
        with transaction(ready) as db, db.begin_nested() as savepoint:
            arrival = receive(db, payload)
            rows = rows_of(payload, arrival)
            write(db, rows)
            check_stored(db, arrival, rows)
            assert len(rows.persons) == _count(db, "person") == _count(db, "person_version")
            savepoint.rollback()  # many vectors are of the same household


def _count(db: Session, table: str) -> int:
    count: int = db.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
    return count


def _digits(length: int) -> str:
    """A text that PostgreSQL cannot pack small enough for an index."""
    chunks = (hashlib.sha256(bytes([place])).hexdigest() for place in range(length // 64))
    return "0" + "".join(chunks)


@pytest.mark.parametrize(
    "refused",
    [
        pytest.param(
            changed("births", "persons", 0, "id", to=THE_HEAD),
            id="a person whom another household has",
        ),
        pytest.param(
            changed("plain", "answers", "mobile", to=_digits(6400)),
            id="a text too long for an index",
        ),
    ],
)
def test_a_record_that_the_database_refuses_harms_nothing(ready: Engine, refused: bytes) -> None:
    good = bytes_of("members")
    with transaction(ready) as db:
        first = receive(db, good)
        write(db, rows_of(good, first))
    with transaction(ready) as db:
        arrival = receive(db, refused)
        with pytest.raises(UnreadableRecord) as caught, db.begin_nested():
            write(db, rows_of(refused, arrival))
        write(db, project_unreadable(arrival))
    said = "".join(traceback.format_exception(caught.value))
    assert caught.value.code == "refused_by_database"
    assert THE_HEAD not in said
    assert _digits(6400)[:64] not in said
    with transaction(ready) as db:
        check_stored(db, arrival, project_unreadable(arrival))
        check_stored(db, first, rows_of(good, first))
        assert (_count(db, "household"), _count(db, "person")) == (2, len(FAMILY))


def test_a_value_that_postgresql_does_not_know_is_refused(ready: Engine) -> None:
    """The reader lets none through. Should one come all the same, the record alone is held."""
    payload = bytes_of("plain")
    with transaction(ready) as db:
        rows = rows_of(payload, receive(db, payload))
        strange = replace(rows, household=replace(rows.household, head_name="a\x00b"))
        with pytest.raises(UnreadableRecord, match="refused_by_database"), db.begin_nested():
            write(db, strange)
        write(db, rows)


def test_trouble_of_the_server_is_not_a_fault_of_the_record(ready: Engine) -> None:
    payload = bytes_of("members")
    with transaction(ready) as db:
        rows = rows_of(payload, receive(db, payload))
        db.execute(text("SET TRANSACTION READ ONLY"))
        with pytest.raises(DBAPIError), db.begin_nested():
            write(db, rows)


def test_whatever_is_read_is_stored_or_unreadable(ready: Engine) -> None:
    """No record, however strange, ends in an error of the server."""
    stored, codes = 0, []
    with transaction(ready) as db:
        arrival = receive(db, bytes_of("births"))
        for _, content in strange_contents():
            try:
                rows = project(arrival, parse(written(content)))
            except UnreadableRecord as error:
                codes.append(error.code)
                continue
            with db.begin_nested() as savepoint:
                write(db, rows)
                savepoint.rollback()
            stored += 1
    assert min(stored, len(codes)) > 100
    assert all(is_code(code) for code in codes)


WRITES = re.compile(
    r"""\b (insert\s+into | update | delete\s+from | merge\s+into | truncate(\s+table)? | copy)
        \s+ (only\s+)? (public\.)? "? (household|person)(_version)? \b""",
    re.IGNORECASE | re.VERBOSE,
)


@pytest.mark.parametrize(
    ("statement", "found"),
    [
        ("INSERT INTO household (id) VALUES (:id)", True),
        ('insert\n  into public."person_version"', True),
        ("UPDATE household SET status = 'held'", True),
        ("UPDATE ONLY person\nSET name = NULL", True),
        ("DELETE FROM household_version", True),
        ("TRUNCATE TABLE person", True),
        ("SELECT count(*) FROM household", False),
        ("INSERT INTO household_request (id)", False),
        ("INSERT INTO submission (record_id)", False),
    ],
)
def test_the_search_knows_a_write_when_it_sees_one(statement: str, found: bool) -> None:
    assert (WRITES.search(statement) is not None) == found


def test_nothing_but_the_projector_writes_the_register() -> None:
    """No other code and no tool. The migrations make the tables, and tests may fill them."""
    ours = ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"]
    listed = subprocess.run(
        [*ours, "server/app", "tools", "ops"], cwd=ROOT, check=True, capture_output=True, text=True
    )
    files = [ROOT / name for name in listed.stdout.split("\0") if name]
    writers = [
        file.relative_to(ROOT).as_posix()
        for file in files
        if file.is_file() and WRITES.search(file.read_text("utf-8", errors="replace"))
    ]
    assert writers == ["server/app/modules/sync/projector/write.py"]
