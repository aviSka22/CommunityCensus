"""Byte format 1 in Python, written from its description and not from the phone's code (ADR-0056).

It makes the expected bytes of the test vectors, and records for the server's tests. It takes
content that is right and refuses nothing: the phone and the server each have their own check.
"""

import json
import re
import unicodedata

type Json = str | int | list[Json] | dict[str, Json] | None

_LONE_SURROGATE = re.compile("[\ud800-\udfff]")
_SPACES = re.compile(
    "[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+"
)


def tidy_text(text: str) -> str:
    """Unicode NFC, no space at either end, one space between words."""
    composed = unicodedata.normalize("NFC", _LONE_SURROGATE.sub("\ufffd", text))
    return _SPACES.sub(" ", composed).strip(" ")


def _answer(value: Json) -> Json:
    if isinstance(value, str):
        return tidy_text(value) or None
    return _sorted(value) if isinstance(value, list) else value


def _sorted(codes: list[Json]) -> list[Json]:
    return [*sorted(str(code) for code in codes)]


def _answers(answers: Json) -> Json:
    assert isinstance(answers, dict)  # noqa: S101 - the caller is a test
    return {code: _answer(value) for code, value in answers.items()}


def record_bytes(content: dict[str, Json]) -> bytes:
    """The bytes of one revision, from its content as the phone holds it before Save."""
    persons, flags = content["persons"], content["flags"]
    assert isinstance(persons, list)  # noqa: S101
    assert isinstance(flags, list)  # noqa: S101
    written = {
        **content,
        "answers": _answers(content["answers"]),
        "persons": [
            {**person, "answers": _answers(person["answers"])}
            for person in persons
            if isinstance(person, dict)
        ],
        "flags": _sorted(flags),
    }
    text = json.dumps(written, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return text.encode("utf-8")
