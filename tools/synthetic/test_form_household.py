"""The committed family of twelve is what the seed gives, and it answers form version 1."""

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FORM = ROOT / "data/reference/forms/form-v0001.json"
FAMILY = ROOT / "apps/mobile/src/services/form-engine/fixtures/household-12-members.json"


def test_the_committed_file_is_what_the_seed_gives() -> None:
    command = [str(ROOT / "tools/synthetic/form-household"), "--seed", "11", "--size", "12"]
    command.append(str(FORM))
    assert subprocess.run(command, check=True, capture_output=True).stdout == FAMILY.read_bytes()


def test_it_answers_every_question_of_the_form() -> None:
    questions = json.loads(FORM.read_text("utf-8"))["questions"]
    family = json.loads(FAMILY.read_text("utf-8"))
    assert len(family["persons"]) == 12
    for scope, given in [
        ("household", family["answers"]),
        *(("member", person["answers"]) for person in family["persons"]),
    ]:
        assert set(given) == {one["code"] for one in questions if one["scope"] == scope}
        for one in questions:
            if one["scope"] == scope and "options" in one:
                assert given[one["code"]] in {option["code"] for option in one["options"]}
