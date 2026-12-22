"""The generator repeats itself exactly and makes only synthetic people."""

import json
import re
import subprocess
from pathlib import Path

import pytest

from tools.synthetic.generator import as_line, households, make_household

COMMAND = Path(__file__).with_name("generate")
KANNADA = re.compile(r"[\u0c80-\u0cff. ]+")
ENGLISH = re.compile(r"[A-Za-z. ]+")


def written(seed: int, count: int) -> bytes:
    options = ["--seed", str(seed), "--count", str(count)]
    return subprocess.run([COMMAND, *options], check=True, capture_output=True).stdout


def test_one_seed_gives_the_same_bytes() -> None:
    first = written(seed=11, count=500)
    assert first == written(seed=11, count=500)
    assert first == b"".join(as_line(household) for household in households(11, 500))
    assert first != written(seed=12, count=500)


def test_a_set_can_be_made_in_parts() -> None:
    parts = [*households(3, 40), *households(3, 60, start=40)]
    assert parts == list(households(3, 100))
    assert make_household(3, 77) == parts[77]


@pytest.fixture(scope="module")
def ten_thousand() -> list[dict[str, object]]:
    return [json.loads(line) for line in written(seed=2026, count=10_000).splitlines()]


def test_every_mobile_number_is_synthetic(ten_thousand: list[dict[str, object]]) -> None:
    numbers = [str(household["mobile"]) for household in ten_thousand]
    assert sum(bool(re.fullmatch(r"0\d{9}", number)) for number in numbers) == 10_000


def test_every_name_is_in_both_scripts(ten_thousand: list[dict[str, object]]) -> None:
    for household in ten_thousand:
        members = household["members"]
        assert isinstance(members, list)
        assert members
        for member in members:
            assert KANNADA.fullmatch(member["name_kn"])
            assert ENGLISH.fullmatch(member["name_en"])


def test_no_id_is_used_twice(ten_thousand: list[dict[str, object]]) -> None:
    ids = [household["household_id"] for household in ten_thousand]
    for household in ten_thousand:
        members = household["members"]
        assert isinstance(members, list)
        ids += [member["person_id"] for member in members]
        assert [member["position"] for member in members] == list(range(1, len(members) + 1))
        assert all(0 <= member["age"] <= 120 for member in members)
    assert len(set(ids)) == len(ids)
