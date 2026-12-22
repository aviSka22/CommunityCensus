"""The made-up list of places (S14, activity 3)."""

import csv
import hashlib
import io
import subprocess
from collections import Counter

import pytest

from tools.synthetic.place_list import FILE, LIST_ID, ROOT, ROWS, place_list


@pytest.fixture(scope="module")
def text() -> str:
    return place_list()


@pytest.fixture(scope="module")
def rows(text: str) -> list[dict[str, str]]:
    return list(csv.DictReader(io.StringIO(text)))


def test_it_never_changes(text: str) -> None:
    """Phones and servers for tests hold its IDs. Another list has another number."""
    assert hashlib.sha256(text.encode()).hexdigest() == (
        "7ce8eecffc270fc35b40db368be103bcaaf4538207b8687053c46610a9ec1900"
    )


def test_it_has_30000_rows_under_all_real_taluks(rows: list[dict[str, str]]) -> None:
    assert len(rows) == ROWS
    levels = Counter(row["level"] for row in rows)
    assert levels == {"village": 28_131, "ward": 1_000, "hobli": 869}
    assert len({(row["district_name"], row["taluk_name"]) for row in rows}) == 240


def test_it_says_everywhere_that_it_is_made_up(rows: list[dict[str, str]]) -> None:
    assert LIST_ID.startswith("synthetic-")
    assert all(row["source_code"].startswith("SYN-") for row in rows)
    for row in rows:
        # The name of the hobli stands under each village on the screen.
        hobli = row["name_en"] if row["level"] == "hobli" else row["hobli_name"]
        assert hobli.startswith("Sample ")
        assert row["level"] != "hobli" or row["name_kn"].startswith("ಮಾದರಿ ")


@pytest.mark.parametrize(
    "form", ["\u200c", "-", "(ಉತ್ತರ)", "ಕೆ.", "ಕೆ. ", "ದೊಡ್ಡ ", "ವಾರ್ಡ್ 12 "], ids=ascii
)
def test_it_has_names_in_every_form_that_a_search_must_find(
    rows: list[dict[str, str]], form: str
) -> None:
    assert sum(form in row["name_kn"] for row in rows) >= 10


def test_git_never_takes_it() -> None:
    made_up = f"data/reference/places/{FILE}"
    official = made_up.replace("synthetic", "karnataka")
    asked = subprocess.run(
        ["git", "check-ignore", made_up, official], cwd=ROOT, check=True, stdout=subprocess.PIPE
    )
    assert asked.stdout.decode().split() == [made_up]
