"""The 40 vectors of byte format 1, and records that no phone would write."""

import copy
import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from tools.synthetic.format1 import Json

REFERENCE = Path(__file__).parents[3] / "data/reference"

_FILE = REFERENCE / "record-format/vectors/format-1.json"
_BYTES: dict[str, str] = {
    vector["name"]: vector["bytes"] for vector in json.loads(_FILE.read_text("utf-8"))
}
VECTORS = tuple(_BYTES)

type Steps = tuple[str | int, ...]

_NEW_ID = "7c4a8d09-ca37-42af-9e59-3f0a5b1c2d3e"

# Each of these stands in the place of every value of a record, one at a time.
_STRANGE: tuple[Json, ...] = (
    None, "", " ", "x", "X", "yes", "no", "male", "೧", "a\"b\\c",
    _NEW_ID, _NEW_ID.upper(), _NEW_ID.replace("-", ""), "965dea53-c387-5772-9592-bcc623154a1d",
    "2027-03-08", "2027-03-08T05:46:03Z", "2027-03-08T05:46:03+00:00", "೨೦೨೭-03-08T05:46:03Z",
    "K7FM-0001", "K7FM-001", "k7fm-0001", "0.1.0", "0.1 0",
    -180_000_001, -90_000_001, -90_000_000, -1, 0, 1, 2, 90_000_000, 90_000_001, 180_000_001,
    [], ["a"], ["a", "b"], ["a", "a"], ["A"], [""], [1], [None], [[]], [{}],
    {}, {"age": 0}, {"age": -1}, {"age": "1"}, {"age": None}, {"birth_date": "1954-02-28"},
    {"birth_date": "28-02-1954"}, {"birth_date": 1}, {"age": 1, "birth_date": "1954-02-28"},
    {"reason": "no_reading"}, {"reason": "x"}, {"a": 1}, {"id": _NEW_ID, "answers": {}},
)  # fmt: skip


def bytes_of(name: str) -> bytes:
    return _BYTES[name].encode()


def content_of(name: str) -> dict[str, Json]:
    """What the bytes of a vector hold."""
    content: dict[str, Json] = json.loads(_BYTES[name])
    return content


def written(content: object) -> bytes:
    """The bytes of any content, in the writing of format 1. Nothing in it is tidied."""
    text = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return text.encode("utf-8", "surrogatepass")


def changed(name: str, *path: str | int, to: Json) -> bytes:
    """The bytes of a vector with another value in one place."""
    return written(_with(content_of(name), path, to))


def strange_contents() -> Iterator[tuple[Steps, Json]]:
    """A record that holds every kind of value, with something strange in it. And where it is.

    A list of codes never comes out of order here: the schema tells that in words only.
    """
    good: Json = {
        **content_of("births"),
        "location": content_of("reading")["location"],
        "flags": ["age_order", "young_head"],
    }
    more: dict[str, Json] = {"respondent": _NEW_ID, "q1": 5, "q2": ["a", "z"], "q3": None}
    for code, answer in more.items():
        good = _with(good, ("answers", code), answer)
    for path, value in _places(good):
        yield from ((path, _with(good, path, strange)) for strange in _STRANGE)
        if path:
            yield path, _without(good, path)
        if isinstance(value, dict):
            yield from (((*path, key), _with(good, (*path, key), 1)) for key in ("z", "Z", ""))
        if isinstance(value, list):
            yield path, _with(good, path, [*value, *value])


def _places(value: Json, path: Steps = ()) -> Iterator[tuple[Steps, Json]]:
    yield path, value
    inner: list[tuple[str | int, Json]] = []
    if isinstance(value, dict):
        inner = [*value.items()]
    elif isinstance(value, list):
        inner = [*enumerate(value)]
    for step, one in inner:
        yield from _places(one, (*path, step))


def _with(content: Json, path: Steps, value: Json) -> Json:
    if not path:
        return value
    new, place = _down_to(content, path)
    place[path[-1]] = value
    return new


def _without(content: Json, path: Steps) -> Json:
    new, place = _down_to(content, path)
    del place[path[-1]]
    return new


def _down_to(content: Json, path: Steps) -> tuple[Json, Any]:
    """A copy, and the object or list in it that holds the last step of the path."""
    new = copy.deepcopy(content)
    place: Any = new
    for step in path[:-1]:
        place = place[step]
    return new, place
