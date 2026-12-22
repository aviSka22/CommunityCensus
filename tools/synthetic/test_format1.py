"""The committed vectors of byte format 1 are what the Python writer makes, byte for byte."""

import json
from pathlib import Path

from tools.synthetic.format1 import record_bytes, tidy_text
from tools.synthetic.format1_vectors import as_file, contents

VECTORS = Path(__file__).resolve().parents[2] / "data/reference/record-format/vectors/format-1.json"


def test_the_committed_vectors_are_made_again_unchanged() -> None:
    assert as_file() == VECTORS.read_text("utf-8")


def test_the_file_says_what_was_written() -> None:
    """An escape or an editor in between would change a content without changing its bytes."""
    vectors = json.loads(VECTORS.read_text("utf-8"))
    assert [(one["name"], one["content"]) for one in vectors] == [
        (name, content) for name, _, content in contents()
    ]
    assert all(record_bytes(one["content"]).decode("utf-8") == one["bytes"] for one in vectors)


def test_a_tidy_text_stays_as_it_is() -> None:
    assert tidy_text(tidy_text(" ಎನ್.\u00a0 ಮಹೇಶ\t")) == "ಎನ್. ಮಹೇಶ"
