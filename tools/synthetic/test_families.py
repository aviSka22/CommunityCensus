"""The committed families are what the seed gives, answer form version 1, and hold what the tests
of the form rest on.
"""

import json
import re
import subprocess
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from tools.synthetic.families import FAMILIES

HERE = Path(__file__).parent
FORM = json.loads((HERE.parents[1] / "data/reference/forms/form-v0001.json").read_text("utf-8"))
QUESTIONS = {question["code"]: question for question in FORM["questions"]}

type Household = dict[str, Any]


def family(name: str) -> Household:
    read: Household = json.loads((HERE / f"{name}.json").read_text("utf-8"))
    return read


def age_of(card: Household) -> int:
    """Whoever has a date of birth here is old, on any day that a test may run."""
    if "age" in card["birth"]:
        return int(card["birth"]["age"])
    assert card["birth"]["birth_date"] < "1960"
    return 60


def is_asked(code: str, card: Household) -> bool:
    question = QUESTIONS[code]
    ages = question.get("ask_age", {"min": 0})
    if not ages.get("min", 0) <= age_of(card) <= ages.get("max", 120):
        return False
    condition = question.get("condition")
    return condition is None or card.get(condition["question"]) == condition["option"]


def offered(code: str) -> set[str]:
    listed = FORM["lists"].get(code) or QUESTIONS[code].get("options")
    return {option["code"] for option in listed}


@pytest.mark.parametrize("name", FAMILIES)
def test_the_committed_file_is_what_the_seed_gives(name: str) -> None:
    made = subprocess.run([str(HERE / "family"), name], check=True, capture_output=True).stdout
    assert made == (HERE / f"{name}.json").read_bytes()


@pytest.mark.parametrize("name", FAMILIES)
def test_each_question_that_is_asked_has_an_answer_that_the_form_offers(name: str) -> None:
    one = family(name)
    answers = one["answers"]
    of_household = [code for code, question in QUESTIONS.items() if question["scope"] != "member"]
    for code in of_household:
        if code in {"respondent", "sub_community_other"}:
            continue
        assert code in answers
        if answers[code] is None:
            assert not QUESTIONS[code]["mandatory"]
        elif QUESTIONS[code]["type"] in {"single_choice", "sub_community"}:
            assert answers[code] in offered(code)
    assert answers["consent_count"] == "yes"
    assert ("sub_community_other" in answers) == (answers["sub_community"] == "other")
    # The form writes on the first card whose it is.
    head, *others = one["people"]
    assert not {"name", "relation"} & head.keys()
    assert all(card["name"] and card["relation"] != "head" for card in others)
    assert 1 <= one["respondent"] <= len(one["people"])
    for card in one["people"]:
        known = {"name": "", "relation": "head", "lives_where": "here", **card}
        for code, question in QUESTIONS.items():
            if question["scope"] != "member":
                continue
            if not is_asked(code, card):
                assert code not in card
            elif question["mandatory"]:
                assert code in known
            if code in card and question["type"] == "single_choice":
                assert card[code] in offered(code)


def test_the_mobile_numbers_are_nobodys_and_each_comes_once() -> None:
    twenty = json.loads((HERE / "phase1-households-20.json").read_text("utf-8"))
    numbers = [one["answers"]["mobile"] for one in twenty]
    for name in FAMILIES:
        one = family(name)
        numbers.append(one["answers"]["mobile"])
        numbers += [card["own_mobile"] for card in one["people"] if "own_mobile" in card]
    assert all(re.fullmatch(r"0\d{9}", number) for number in numbers)
    assert len(set(numbers)) == len(numbers) > len(twenty) + len(FAMILIES)


@pytest.mark.parametrize("name", ["family-of-five", "family-of-five-en"])
def test_a_family_of_five_is_asked_everything_and_meets_all_that_stands_there(name: str) -> None:
    one = family(name)
    people = one["people"]
    assert len(people) == 5
    assert None not in one["answers"].values()
    answered = {code for card in people for code in card}
    assert answered == {
        code for code, question in QUESTIONS.items() if question["scope"] == "member"
    }
    # The relation says the gender of some, and of others it does not.
    assert [card.get("relation") for card in people] == [
        None,
        "spouse",
        "son",
        "daughter",
        "mother",
    ]
    assert [card.get("lives_where") for card in people].count(None) == 4
    assert {tuple(card["birth"]) for card in people} == {("age",), ("birth_date",)}
    assert (one["respondent"], age_of(people[0]) >= 18) == (1, True)
    is_ascii = {card["name"].isascii() for card in people[1:]} | {
        one["answers"]["head_name"].isascii()
    }
    assert is_ascii == {name.endswith("-en")}


def names_of(one: Household) -> list[str]:
    return [one["answers"]["head_name"], *(card["name"] for card in one["people"][1:])]


def test_in_the_family_of_twelve_somebody_answers_who_is_found_in_a_list() -> None:
    one = family("family-of-twelve")
    assert len(one["people"]) == 12
    assert sum(age_of(card) >= 18 for card in one["people"]) > 7
    assert one["respondent"] != 1


def test_the_family_of_sixteen_raises_the_three_soft_checks_and_no_other_family_does() -> None:
    for name in FAMILIES:
        one = family(name)
        twice = [found for found, count in Counter(names_of(one)).items() if count > 1]
        raised = (len(one["people"]) > 15, age_of(one["people"][0]) < 18, len(twice))
        expected = (True, True, 1) if name == "family-of-sixteen" else (False, False, 0)
        assert raised == expected
