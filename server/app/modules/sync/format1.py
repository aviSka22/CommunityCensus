"""Reading byte format 1: one revision of a household, as its phone wrote it down at Save.

Made from the same files as the phone's writer, in ``data/reference/record-format`` (ADR-0056). The
format never changes, so what this reader accepts may not change either.
"""

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import TypeIs
from uuid import UUID

# None: asked and not answered. A question that was not asked has no key at all.
type Answer = str | int | list[str] | dict[str, str] | dict[str, int] | None
type Answers = Mapping[str, Answer]


# The code of a record that names no form version, or one that is not loaded.
FORM_VERSION_UNKNOWN = "form_version_unknown"


class UnreadableRecord(Exception):  # noqa: N818 - the word for it in the plan (sync-protocol 7)
    """These bytes make no row of the register. The fault is the record's, not the server's.

    ``code`` says where, in names of our own. It never holds anything that stands in the bytes.
    """

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True, slots=True)
class App:
    """The app that saved the record."""

    build: int
    version: str


@dataclass(frozen=True, slots=True)
class Consent:
    """When the family was asked, and the notice that was read to it."""

    at: datetime
    notice_version: int


@dataclass(frozen=True, slots=True)
class Place:
    """Four area IDs."""

    district_id: UUID
    taluk_id: UUID
    hobli_id: UUID
    village_id: UUID


@dataclass(frozen=True, slots=True)
class Person:
    """One person of the family."""

    id: UUID
    answers: Answers


@dataclass(frozen=True, slots=True)
class Reading:
    """Where the phone was, in whole microdegrees and metres."""

    lat_ud: int
    lon_ud: int
    accuracy_m: int
    at: datetime


@dataclass(frozen=True, slots=True)
class NoReading:
    """Why there is no reading."""

    reason: str


@dataclass(frozen=True, slots=True, kw_only=True)
class Record1:
    """Everything that the bytes say."""

    record_id: UUID
    rev: int
    reference: str
    form_version: int
    member_id: UUID
    device_id: UUID
    app: App
    saved_at: datetime
    consent: Consent
    place: Place
    answers: Answers
    persons: tuple[Person, ...]
    location: Reading | NoReading
    flags: tuple[str, ...]
    at_home: bool


_RECORD = (
    "answers", "app", "at_home", "consent", "device_id", "flags", "form_version", "format",
    "location", "member_id", "persons", "place", "record_id", "reference", "rev", "saved_at",
)  # fmt: skip
_READING = ("lat_ud", "lon_ud", "accuracy_m", "at")

ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
_NEW_ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
_REFERENCE = re.compile(r"[0-9A-Z]+-[0-9]{4,}")
_APP_VERSION = re.compile(r"[0-9A-Za-z.+-]+")
_TIME = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z")
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
_CODE = re.compile(r"[a-z][a-z0-9_]*")
_YES_OR_NO = re.compile(r"yes|no")
_REASON = re.compile(
    r"rule_off|no_reading|no_signal_indoors|permission_refused|entered_later|met_elsewhere"
)

# The schema names no largest revision, form version or accuracy, but a column holds each of them.
LARGEST_STORED = 2**31 - 1
_LARGEST_ANSWER = 2**53 - 1

# How format 1 is written: nothing between the signs, whole numbers without a point or an exponent,
# and in a text no escape but those of `"` and `\`.
_WRITTEN = re.compile(
    r"""(?: [][{}:,] | null | 0 | -?[1-9][0-9]*+ | "(?: [^"\\\x00-\x1f]++ | \\["\\] )*+" )*+""",
    re.VERBOSE,
)


def read_format1(payload: bytes) -> Record1:
    """What the bytes say, when they fit the schema and are written the way format 1 is.

    A text is taken as it stands: a phone composes with the Unicode version that its system has.
    """
    record = _Part(_content(payload), "record", _RECORD, set(_RECORD) - {"form_version"})
    record.whole("format", 1, 1)
    if not record.has("form_version"):
        raise UnreadableRecord(FORM_VERSION_UNKNOWN)
    app = record.part("app", ("build", "version"))
    consent = record.part("consent", ("at", "notice_version"))
    place = record.part("place", ("district_id", "taluk_id", "hobli_id", "village_id"))
    location = record.part("location", _READING, ("reason",))
    return Record1(
        record_id=record.id("record_id", _NEW_ID),
        rev=record.whole("rev", 1),
        reference=record.text("reference", _REFERENCE),
        form_version=record.whole("form_version", 1),
        member_id=record.id("member_id"),
        device_id=record.id("device_id"),
        app=App(app.whole("build", 0), app.text("version", _APP_VERSION)),
        saved_at=record.time("saved_at"),
        consent=Consent(consent.time("at"), consent.whole("notice_version", 1)),
        place=Place(
            district_id=place.id("district_id"),
            taluk_id=place.id("taluk_id"),
            hobli_id=place.id("hobli_id"),
            village_id=place.id("village_id"),
        ),
        answers=record.answers("answers"),
        persons=tuple(
            Person(person.id("id", _NEW_ID), person.answers("answers"))
            for person in record.parts("persons", ("id", "answers"))
        ),
        location=NoReading(location.text("reason", _REASON))
        if location.has("reason")
        else Reading(
            lat_ud=location.whole("lat_ud", -90_000_000, 90_000_000),
            lon_ud=location.whole("lon_ud", -180_000_000, 180_000_000),
            accuracy_m=location.whole("accuracy_m", 0),
            at=location.time("at"),
        ),
        flags=tuple(record.codes("flags")),
        at_home=record.text("at_home", _YES_OR_NO) == "yes",
    )


def _content(payload: bytes) -> object:
    """The JSON value: objects, lists, texts, whole numbers and null."""
    try:
        text = payload.decode("utf-8")
        content: object = json.loads(text, object_pairs_hook=_in_order)
    except (ValueError, RecursionError):  # no UTF-8 and a number of 5,000 digits are ValueErrors
        raise UnreadableRecord("not_json") from None
    if _WRITTEN.fullmatch(text) is None:
        raise UnreadableRecord("not_as_written")
    return content


def _in_order(pairs: list[tuple[str, object]]) -> dict[str, object]:
    """Keys stand in the order of their code points, so none of them stands twice."""
    row = dict(pairs)
    if [key for key, _ in pairs] != sorted(row):
        raise UnreadableRecord("not_as_written")
    return row


class _Part:
    """An object of the record that has exactly the keys of one of these shapes."""

    def __init__(self, value: object, where: str, *shapes: Iterable[str]) -> None:
        if not isinstance(value, dict) or set(value) not in [set(shape) for shape in shapes]:
            raise UnreadableRecord(where)
        self._values = value
        self._where = where

    def _at(self, key: str) -> str:
        return f"{self._where}.{key}"

    def has(self, key: str) -> bool:
        return key in self._values

    def part(self, key: str, *shapes: Iterable[str]) -> "_Part":
        return _Part(self._values[key], self._at(key), *shapes)

    def parts(self, key: str, shape: Iterable[str]) -> "list[_Part]":
        values = self._values[key]
        if not isinstance(values, list):
            raise UnreadableRecord(self._at(key))
        return [_Part(value, self._at(key), shape) for value in values]

    def text(self, key: str, form: re.Pattern[str]) -> str:
        value = self._values[key]
        if not isinstance(value, str) or form.fullmatch(value) is None:
            raise UnreadableRecord(self._at(key))
        return value

    def id(self, key: str, form: re.Pattern[str] = ID) -> UUID:
        return UUID(self.text(key, form))

    def time(self, key: str) -> datetime:
        try:
            return datetime.fromisoformat(self.text(key, _TIME))
        except ValueError:  # the 30th of February has the form of a time too
            raise UnreadableRecord(self._at(key)) from None

    def whole(self, key: str, least: int, most: int = LARGEST_STORED) -> int:
        value = self._values[key]
        if not isinstance(value, int) or not least <= value <= most:
            raise UnreadableRecord(self._at(key))
        return value

    def codes(self, key: str) -> list[str]:
        value = self._values[key]
        if not _are_codes(value):
            raise UnreadableRecord(self._at(key))
        return value

    def answers(self, key: str) -> Answers:
        value = self._values[key]
        if not _are_answers(value):
            raise UnreadableRecord(self._at(key))
        return value


def _are_answers(value: object) -> TypeIs[dict[str, Answer]]:
    return isinstance(value, dict) and all(
        _CODE.fullmatch(code) and _is_answer(answer) for code, answer in value.items()
    )


def _is_answer(value: object) -> TypeIs[Answer]:
    match value:
        case None:
            return True
        case str():
            return value != ""
        case int():
            return -_LARGEST_ANSWER <= value <= _LARGEST_ANSWER
        case dict():
            return _is_birth(value)
        case _:
            return _are_codes(value)


def _is_birth(value: dict[str, object]) -> bool:
    """The birth date, or the age in years where the family knows no date."""
    match [*value.items()]:
        case [("birth_date", str() as day)]:
            return _DATE.fullmatch(day) is not None
        case [("age", int() as years)]:
            return years >= 0
        case _:
            return False


def _are_codes(value: object) -> TypeIs[list[str]]:
    """Several codes stand in the order of their code points, and none of them twice."""
    return (
        isinstance(value, list)
        and all(isinstance(code, str) and _CODE.fullmatch(code) for code in value)
        and value == sorted(set(value))
    )
