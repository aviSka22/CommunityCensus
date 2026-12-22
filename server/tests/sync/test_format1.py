"""Format 1 is read as its schema and its writing rules say. Everything else is unreadable."""

import json
import re
import traceback
from dataclasses import asdict
from datetime import datetime
from typing import Any

import pytest
from tools.synthetic.format1 import Json

from app.core.audit.actions import is_code
from app.modules.sync.format1 import NoReading, Record1, UnreadableRecord, read_format1
from tests.sync.vectors import (
    REFERENCE,
    VECTORS,
    bytes_of,
    changed,
    content_of,
    strange_contents,
    written,
)

SCHEMA: dict[str, Any] = json.loads(
    (REFERENCE / "record-format/format-1.schema.json").read_text("utf-8")
)
MEMBERS = bytes_of("members")


def refusal(payload: bytes) -> str | None:
    """The code of the refusal, or nothing for a record that is read."""
    try:
        read_format1(payload)
    except UnreadableRecord as error:
        return error.code
    return None


def written_again(record: Record1) -> bytes:
    """The bytes, from nothing but what the reader gave."""
    if isinstance(record.location, NoReading):
        location = asdict(record.location)
    else:
        location = {**asdict(record.location), "at": _time(record.location.at)}
    return written(
        {
            "format": 1,
            "record_id": str(record.record_id),
            "rev": record.rev,
            "reference": record.reference,
            "form_version": record.form_version,
            "member_id": str(record.member_id),
            "device_id": str(record.device_id),
            "app": asdict(record.app),
            "saved_at": _time(record.saved_at),
            "consent": {**asdict(record.consent), "at": _time(record.consent.at)},
            "place": {level: str(area) for level, area in asdict(record.place).items()},
            "answers": record.answers,
            "persons": [{"id": str(one.id), "answers": one.answers} for one in record.persons],
            "location": location,
            "flags": [*record.flags],
            "at_home": "yes" if record.at_home else "no",
        }
    )


def _time(at: datetime) -> str:
    return at.isoformat().replace("+00:00", "Z")


@pytest.mark.parametrize("name", VECTORS)
def test_a_vector_is_read_and_nothing_of_it_is_lost(name: str) -> None:
    assert written_again(read_format1(bytes_of(name))) == bytes_of(name)


def test_a_text_is_taken_as_it_stands() -> None:
    """A phone composes with the Unicode version that its system has (README, "Reading it")."""
    text = " Jose\u0301\u00a0\u00a0\u2028\u007f \ufeff"
    record = read_format1(changed("plain", "answers", "head_name", to=text))
    assert record.answers["head_name"] == text


@pytest.mark.parametrize(
    "payload",
    [
        b"",
        b"[" * 262_144,
        b'{"answers":' * 23_831,
        b"1" * 262_144,
        MEMBERS + MEMBERS,
        b"\xef\xbb\xbf" + MEMBERS,
        MEMBERS.decode().encode("utf-16"),
        MEMBERS.replace("ಶ".encode(), "ಶ".encode()[:2], 1),
        changed("members", "answers", "head_name", to="half a \ud83c character"),
        MEMBERS.replace(b"female", b"\x00", 1),
        MEMBERS.replace(b"female", b"\n", 1),
    ],
    ids=[
        "nothing", "lists without end", "objects without end", "one long number", "two records",
        "a byte-order mark", "UTF-16", "a broken character", "half a character", "a NUL",
        "a line end in a text",
    ],
)  # fmt: skip
def test_what_is_not_json_is_unreadable(payload: bytes) -> None:
    assert refusal(payload) == "not_json"


@pytest.mark.parametrize(
    ("before", "after"),
    [
        ('"rev":1', '"rev":1.0'),
        ('"rev":1', '"rev":1e0'),
        ('"rev":1', '"rev":true'),
        ('"build":42', '"build":-0'),
        ('"build":42', '"build":NaN'),
        ('"build":42', '"build":Infinity'),
        ('"build":42', '"build":1e400'),
        ('"build":42', '"build":0.1e-9999999999'),
        ('"rev":1', '"rev": 1'),
        ('"rev":1', '"rev":1,"rev":1'),
        ('"rev":1', '"rev":2,"rev":1'),
        ('"build":42,"version":"0.1.0"', '"version":"0.1.0","build":42'),
        ('"female"', '"fem\\u0061le"'),
        ('"female"', '"female\\/"'),
        ('"female"', '"female\\n"'),
        ('"female"', '"\\u0000"'),
        ('"female"', '"\\ud83c"'),
        ('"female"', '"\\ud83c\\udf3e"'),
    ],
)
def test_another_way_of_writing_is_unreadable(before: str, after: str) -> None:
    """It would be a format of its own (ADR-0056). Python's own reader takes all of these."""
    strange = MEMBERS.replace(before.encode(), after.encode(), 1)
    json.loads(strange)
    assert refusal(strange) == "not_as_written"


def test_a_line_end_after_the_record_is_unreadable() -> None:
    assert refusal(MEMBERS + b"\n") == "not_as_written"


@pytest.mark.parametrize("sign", [*b'"\\{}[]:, 0-a\x00\x1f\xff', None])
def test_a_changed_byte_is_refused_or_read_as_it_stands(sign: int | None) -> None:
    """At every place of a record. What is read has one way of writing, so nothing was guessed."""
    payload = bytes_of("births")
    new = b"" if sign is None else bytes([sign])
    for at in range(len(payload)):
        for rest in (at, at + 1):  # one byte more, and another byte
            strange = payload[:at] + new + payload[rest:]
            try:
                record = read_format1(strange)
            except UnreadableRecord:
                continue
            assert written_again(record) == strange


def test_a_record_cut_short_anywhere_is_unreadable() -> None:
    assert {refusal(MEMBERS[:length]) for length in range(len(MEMBERS))} == {"not_json"}


def test_the_reader_and_the_schema_agree() -> None:
    """On a record with something strange at every place of it, one at a time."""
    codes = []
    for path, content in strange_contents():
        codes.append(refusal(written(content)))
        assert (codes[-1] is None) == fits(content, SCHEMA), (path, content)
    refused = {code for code in codes if code}
    assert codes.count(None) > 100
    assert len(refused) > 20
    assert all(is_code(code) for code in refused)


LARGEST = 2**31 - 1


@pytest.mark.parametrize(
    ("path", "value"),
    [
        # An integer column holds no more than this. The schema names no limit.
        (("rev",), LARGEST + 1),
        (("form_version",), LARGEST + 1),
        (("consent", "notice_version"), LARGEST + 1),
        (("location", "accuracy_m"), LARGEST + 1),
        (("app", "build"), 10**4000),
        # These have the form of a time, and no calendar holds them.
        (("saved_at",), "2027-02-29T05:46:03Z"),
        (("saved_at",), "2027-03-08T24:00:00Z"),
        (("saved_at",), "0000-01-01T00:00:00Z"),
        (("consent", "at"), "2027-13-08T05:46:03Z"),
        (("location", "at"), "2027-03-08T05:46:61Z"),
        # The schema says it in words only.
        (("flags",), ["young_head", "age_order"]),
    ],
)
def test_what_the_schema_cannot_say_is_checked_too(path: tuple[str, ...], value: Json) -> None:
    assert refusal(changed("reading", *path, to=value)) == ".".join(("record", *path))


@pytest.mark.parametrize("answer", [2**53, -(2**53), ["b", "a"], True])
def test_an_answer_that_no_phone_writes_is_unreadable(answer: Json) -> None:
    assert refusal(changed("plain", "answers", "q001", to=answer)) is not None


def test_the_limits_themselves_are_read() -> None:
    assert read_format1(changed("reading", "rev", to=LARGEST)).rev == LARGEST
    for text in ("0001-01-01T00:00:00Z", "2028-02-29T23:59:59Z", "9999-12-31T23:59:59Z"):
        assert _time(read_format1(changed("reading", "saved_at", to=text)).saved_at) == text


def test_a_refusal_says_nothing_of_what_the_bytes_hold() -> None:
    """Neither in its code nor in what a log would write of it."""
    marked = "Synthetika Udaharane"
    content = {**content_of("members"), "answers": {"head_name": marked, marked: marked}}
    for payload in (written(content), written(content)[:-1], written([marked]), marked.encode()):
        with pytest.raises(UnreadableRecord) as caught:
            read_format1(payload)
        assert is_code(caught.value.code)
        assert marked not in "".join(traceback.format_exception(caught.value))


KINDS = {"object": dict, "array": list, "string": str, "integer": int, "null": type(None)}
WORDS = {
    "$defs", "$ref", "$schema", "additionalProperties", "const", "description", "enum", "items",
    "maximum", "minLength", "minimum", "oneOf", "pattern", "properties", "propertyNames",
    "required", "title", "type", "uniqueItems",
}  # fmt: skip


def fits(value: Json, rule: dict[str, Any]) -> bool:
    """JSON Schema, as far as this schema uses it."""
    assert rule.keys() <= WORDS
    if "$ref" in rule:
        return fits(value, SCHEMA["$defs"][rule["$ref"].rpartition("/")[2]])
    return (
        ("oneOf" not in rule or sum(fits(value, one) for one in rule["oneOf"]) == 1)
        and ("const" not in rule or value == rule["const"])
        and ("enum" not in rule or value in rule["enum"])
        and ("type" not in rule or isinstance(value, KINDS[rule["type"]]))
        and _inside_fits(value, rule)
    )


def _inside_fits(value: Json, rule: dict[str, Any]) -> bool:
    match value:
        case int():
            return bool(rule.get("minimum", value) <= value <= rule.get("maximum", value))
        case str():
            pattern = rule.get("pattern", "").replace("$", r"\Z")
            return len(value) >= rule.get("minLength", 0) and bool(re.search(pattern, value))
        case list():
            once = len({written(one) for one in value}) == len(value)
            return (once or not rule.get("uniqueItems")) and all(
                fits(one, rule.get("items", {})) for one in value
            )
        case dict():
            named, others = rule.get("properties", {}), rule.get("additionalProperties", {})
            return value.keys() >= set(rule.get("required", ())) and all(
                fits(key, rule.get("propertyNames", {}))
                and (key in named or others is not False)
                and fits(one, named.get(key, others))
                for key, one in value.items()
            )
    return True
