"""The comparison key of the server is the comparison key of the phone, by one file of vectors."""

import json
from pathlib import Path

import pytest

from app.core.text import comparison_key

VECTORS_FILE = Path(__file__).resolve().parents[3] / "data/reference/text/comparison-key-v1.json"
VECTORS = [
    (vector["input"], vector["key"], vector["note"])
    for vector in json.loads(VECTORS_FILE.read_text(encoding="utf-8"))["vectors"]
]


def test_there_are_enough_vectors() -> None:
    assert len(VECTORS) >= 30


@pytest.mark.parametrize(("typed", "key", "_note"), VECTORS, ids=[note for *_, note in VECTORS])
def test_key(typed: str, key: str, _note: str) -> None:
    assert comparison_key(typed) == key
    # The key of a key is itself, so it does not matter whether a text was a key already.
    assert comparison_key(key) == key
