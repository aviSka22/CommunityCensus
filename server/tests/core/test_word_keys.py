"""The words by which a place is found are the same on both sides, by one file of vectors."""

import json
from pathlib import Path

import pytest

from app.core.text import comparison_key, word_keys

VECTORS_FILE = Path(__file__).resolve().parents[3] / "data/reference/text/word-keys-v1.json"
SHARED = json.loads(VECTORS_FILE.read_text(encoding="utf-8"))
NAMES = [(vector["input"], vector["words"], vector["note"]) for vector in SHARED["names"]]
FINDS = [(line["typed"], line["name"], line["found"], line["note"]) for line in SHARED["finds"]]


@pytest.mark.parametrize(("name", "words", "_note"), NAMES, ids=[note for *_, note in NAMES])
def test_words_of_a_name(name: str, words: list[str], _note: str) -> None:
    assert word_keys(name) == words
    # Each is a comparison key, and a word of its own.
    for word in words:
        assert comparison_key(word) == word
        assert word_keys(word) == [word]


@pytest.mark.parametrize(
    ("typed", "name", "found", "_note"), FINDS, ids=[note for *_, note in FINDS]
)
def test_what_finds_a_name(typed: str, name: str, found: bool, _note: str) -> None:
    # Typed words end at spaces and brackets only, as `typedWordKeys` of the phone has it.
    asked = [word_keys(word)[0] for word in typed.replace("(", " ").split()]
    assert all(any(key.startswith(word) for key in word_keys(name)) for word in asked) == found
