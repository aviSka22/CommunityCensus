"""Synthetic households as a phone would send them: format 1 bytes, their hash and their IDs."""

import base64
import hashlib
import uuid
from collections.abc import Iterator
from dataclasses import dataclass

from tools.synthetic.format1 import Json, record_bytes
from tools.synthetic.generator import Member, make_household

_LEVELS = ("district", "taluk", "hobli", "village")
_CHILD = {"male": "son", "female": "daughter"}
_GROWN = 18
_IN_SCHOOL = 5


@dataclass(frozen=True, slots=True)
class Phone:
    """Whose phone the households are entered on."""

    member_id: uuid.UUID
    device_id: uuid.UUID
    device_code: str


@dataclass(frozen=True, slots=True)
class Record:
    record_id: uuid.UUID
    rev: int
    payload: bytes
    payload_hash: str

    def as_item(self) -> dict[str, str | int]:
        """As it stands in a batch."""
        return {
            "record_id": str(self.record_id),
            "rev": self.rev,
            "payload_hash": self.payload_hash,
            "payload": base64.b64encode(self.payload).decode("ascii"),
        }


def format1_records(count: int, seed: int, phone: Phone, start: int = 0) -> Iterator[Record]:
    """The households ``start`` to ``start + count`` of a seed: the same bytes every time."""
    return (format1_record(seed, number, phone) for number in range(start, start + count))


def format1_record(seed: int, number: int, phone: Phone, **changes: Json) -> Record:
    """One household with its members and every core question. ``changes`` replace whole parts."""
    content = {**_content(seed, number, phone), **changes}
    payload, rev = record_bytes(content), content["rev"]
    assert isinstance(rev, int)  # noqa: S101 - the format says so
    return Record(
        record_id=uuid.UUID(str(content["record_id"])),
        rev=rev,
        payload=payload,
        payload_hash=hashlib.sha256(payload).hexdigest(),
    )


def _content(seed: int, number: int, phone: Phone) -> dict[str, Json]:
    household = make_household(seed, number)
    minute, village = number % 60, number // 40
    place = {
        f"{level}_id": str(uuid.uuid5(uuid.NAMESPACE_OID, f"{level}:{village // 8**up}"))
        for up, level in enumerate(reversed(_LEVELS))
    }
    return {
        "format": 1,
        "record_id": household.household_id,
        "rev": 1,
        "reference": f"{phone.device_code}-{number % 10_000 + 1:04}",
        "form_version": 1,
        "member_id": str(phone.member_id),
        "device_id": str(phone.device_id),
        "app": {"build": 42, "version": "0.1.0"},
        "saved_at": f"2027-03-08T06:{minute:02}:40Z",
        "consent": {"at": f"2027-03-08T05:{minute:02}:12Z", "notice_version": 1},
        "place": {**place},
        "answers": {
            "consent_count": "yes",
            "consent_contact": _one_of(number, "yes", "no"),
            "sub_community": f"sc{number % 26 + 1:02}",
            "head_name": household.members[0].name_kn,
            "mobile": household.mobile,
            "ration_card": _one_of(number, "bpl", "apl", "antyodaya", "none", "not_said"),
            "income_band": _one_of(number, "upto_50000", "upto_100000", "not_said"),
            "house_ownership": _one_of(number, "own", "rented"),
            "house_type": _one_of(number, "pucca", "semi_pucca", "kutcha"),
            "land": _one_of(number, "none", "upto_1_acre", "upto_2_acres"),
            "respondent": household.members[-1].person_id,
        },
        "persons": [
            {"id": member.person_id, "answers": _answers_of(member, number)}
            for member in household.members
        ],
        "location": {
            "lat_ud": 12_971_600 + number % 50_000,
            "lon_ud": 77_594_600 + number % 50_000,
            "accuracy_m": 5 + number % 40,
            "at": f"2027-03-08T05:{minute:02}:50Z",
        },
        "flags": [],
        "at_home": "yes",
    }


def _answers_of(member: Member, number: int) -> dict[str, Json]:
    grown, at_school = member.age >= _GROWN, _IN_SCHOOL <= member.age < _GROWN
    answers: dict[str, Json] = {
        "name": member.name_kn,
        "relation": _CHILD[member.gender] if member.relation == "child" else member.relation,
        "gender": member.gender,
        "birth": {"age": member.age},
        "lives_where": "here",
        "marital_status": "married" if member.relation in {"head", "spouse"} else "never_married",
        "education": _one_of(number, "primary", "sslc", "degree") if grown else "below_primary",
        "studying": "yes" if at_school else "no",
        "work": _one_of(number, "own_farm", "daily_wage", "home") if grown else "student",
        "own_mobile": None,
    }
    if at_school:
        answers["study_class"] = f"class_{min(12, member.age - _IN_SCHOOL + 1):02}"
    return answers


def _one_of(number: int, *options: str) -> str:
    return options[number % len(options)]
