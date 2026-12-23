"""Projector version 1: from byte format 1 to the register.

The mapping, column by column, is in ``docs/data-dictionary.md``. An unknown code or area is stored
like any other. Unreadable is only what has no place in its column, and a family that did not agree
to be counted.
"""

from datetime import date, datetime
from uuid import UUID

from app.modules.sync.format1 import (
    ID,
    LARGEST_STORED,
    Answers,
    NoReading,
    Person,
    Reading,
    Record1,
    UnreadableRecord,
)
from app.modules.sync.projector.rows import Arrival, HouseholdRow, PersonRow, Point, Projection

# The codes of data/reference/forms/core-codes-v1.json. Each has its line below; an answer under
# any other code is an added answer, so none is dropped.
HOUSEHOLD_CODES = frozenset({
    "consent_count", "consent_contact", "sub_community", "sub_community_other", "head_name",
    "mobile", "ration_card", "income_band", "house_ownership", "house_type", "land", "respondent",
})  # fmt: skip
PERSON_CODES = frozenset({
    "name", "relation", "gender", "birth", "lives_where", "marital_status", "education",
    "studying", "study_class", "work", "own_mobile",
})  # fmt: skip


def project(arrival: Arrival, record: Record1) -> Projection:
    """The household, held or active, and its people."""
    if record.record_id != arrival.record_id:
        raise UnreadableRecord("another_record")
    if record.rev != arrival.rev:
        raise UnreadableRecord("another_revision")
    if len({person.id for person in record.persons}) != len(record.persons):
        raise UnreadableRecord("a_person_twice")
    return Projection(
        _household(arrival, record),
        tuple(
            _person(arrival, position, person)
            for position, person in enumerate(record.persons, start=1)
        ),
    )


def _household(arrival: Arrival, record: Record1) -> HouseholdRow:
    answers = record.answers
    if answers.get("consent_count") != "yes":
        raise UnreadableRecord("answers.consent_count")
    point, accuracy, read_at, no_reading_because = _location(record)
    return HouseholdRow(
        id=arrival.record_id,
        reference=record.reference,
        status="active" if arrival.hold_reason is None else "held",
        hold_reason=arrival.hold_reason,
        version=1,
        village_id=record.place.village_id,
        hobli_id=record.place.hobli_id,
        taluk_id=record.place.taluk_id,
        district_id=record.place.district_id,
        sub_community=_text(answers, "sub_community"),
        sub_community_other=_text(answers, "sub_community_other"),
        head_name=_text(answers, "head_name"),
        mobile=_text(answers, "mobile"),
        ration_card_type=_text(answers, "ration_card"),
        income_band=_text(answers, "income_band"),
        house_tenure=_text(answers, "house_ownership"),
        house_type=_text(answers, "house_type"),
        land_band=_text(answers, "land"),
        location=point,
        location_accuracy=accuracy,
        location_reason=no_reading_because,
        location_at=read_at,
        collected_by=arrival.member_id,
        device_id=arrival.device_id,
        collected_at=record.saved_at,
        received_at=arrival.received_at,
        consent_at=record.consent.at,
        consent_notice_version=record.consent.notice_version,
        consent_contact=_yes_or_no(answers, "consent_contact"),
        respondent_person_id=_person_id(answers, "respondent"),
        form_version=record.form_version,
        added_answers=_added(answers, HOUSEHOLD_CODES),
        ledger_no=arrival.ledger_no,
        flags=record.flags,
        at_home=record.at_home,
    )


def _person(arrival: Arrival, position: int, person: Person) -> PersonRow:
    answers = person.answers
    birth_date, age = _birth(answers, "birth")
    return PersonRow(
        id=person.id,
        household_id=arrival.record_id,
        position=position,
        status="active",
        version=1,
        name=_text(answers, "name"),
        relation=_text(answers, "relation"),
        gender=_text(answers, "gender"),
        lives_where=_text(answers, "lives_where"),
        marital_status=_text(answers, "marital_status"),
        education=_text(answers, "education"),
        studying=_text(answers, "studying"),
        study_class=_text(answers, "study_class"),
        work=_text(answers, "work"),
        birth_date=birth_date,
        age_stated=age,
        mobile=_text(answers, "own_mobile"),
        added_answers=_added(answers, PERSON_CODES),
    )


def _location(
    record: Record1,
) -> tuple[Point, int, datetime, None] | tuple[None, None, None, str]:
    """The reading with its accuracy and its time, or the reason why there is none."""
    match record.location:
        case Reading() as reading:
            return Point(reading.lat_ud, reading.lon_ud), reading.accuracy_m, reading.at, None
        case NoReading() as none:
            return None, None, None, none.reason


def _refused(code: str) -> UnreadableRecord:
    return UnreadableRecord(f"answers.{code}")


def _text(answers: Answers, code: str) -> str | None:
    """A text or a code. Not asked and not answered are both an empty column."""
    answer = answers.get(code)
    if answer is not None and not isinstance(answer, str):
        raise _refused(code)
    return answer


def _yes_or_no(answers: Answers, code: str) -> bool | None:
    match answers.get(code):
        case None:
            return None
        case "yes":
            return True
        case "no":
            return False
        case _:
            raise _refused(code)


def _person_id(answers: Answers, code: str) -> UUID | None:
    answer = _text(answers, code)
    if answer is None:
        return None
    if ID.fullmatch(answer) is None:
        raise _refused(code)
    return UUID(answer)


def _birth(answers: Answers, code: str) -> tuple[date | None, int | None]:
    """The birth date, or the age in years where the family knows no date."""
    match answers.get(code):
        case None:
            return None, None
        case {"birth_date": str() as day}:
            try:
                return date.fromisoformat(day), None
            except ValueError:
                raise _refused(code) from None
        case {"age": int() as years} if years <= LARGEST_STORED:
            return None, years
        case _:
            raise _refused(code)


def _added(answers: Answers, core: frozenset[str]) -> Answers:
    return {code: answer for code, answer in answers.items() if code not in core}
