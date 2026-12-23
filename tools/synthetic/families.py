"""Families whose members a test rests on, as the phone's form takes them (S12).

Who is in a family, and each answer that matters, is written down here. The names, the numbers and
the rest come from the seed. The file of each family is committed under its name.
"""

import json
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from tools.synthetic.generator import Chance
from tools.synthetic.names import INITIALS, MEN, WOMEN
from tools.synthetic.phase1 import villages

type Answers = dict[str, Any]

SEED = 12
_FORM = Path(__file__).resolve().parents[2] / "data/reference/forms/form-v0001.json"
_GROWN_UP = 40
_KANNADA, _ENGLISH = 0, 1


@dataclass(frozen=True, slots=True)
class Person:
    """One person. What is not said here, and is asked of them, the seed answers."""

    relation: str
    gender: str
    born: int | str
    """The age. Or the date of birth, of someone so old that no question hangs on the year."""
    answers: Mapping[str, str] = field(default_factory=dict)
    has_mobile: bool = False
    named_like: int | None = None
    """The number of the card of somebody who has the same name."""


@dataclass(frozen=True, slots=True)
class Family:
    """The first person is the head. Everybody lives there, unless their answers say otherwise."""

    people: tuple[Person, ...]
    answers: Mapping[str, str | None] = field(default_factory=dict)
    respondent: int = 1
    """The number of the card of the person who answers."""
    language: int = _KANNADA


def _pupil(
    relation: str,
    gender: str,
    age: int,
    study_class: str,
    *,
    education: str = "below_primary",
    named_like: int | None = None,
) -> Person:
    """A child in its class, and what it has finished before that."""
    school = {"study_class": study_class, "education": education}
    answers = {"studying": "yes", "work": "student", **school}
    return Person(relation, gender, age, answers, named_like=named_like)


_FIVE = (
    Person(
        "head",
        "male",
        43,
        {"marital_status": "married", "education": "sslc", "work": "own_farm"},
    ),
    Person(
        "spouse",
        "female",
        38,
        {"marital_status": "married", "education": "middle", "work": "home"},
        has_mobile=True,
    ),
    Person(
        "son",
        "male",
        19,
        {
            "lives_where": "elsewhere_karnataka",
            "marital_status": "never_married",
            "education": "puc",
            "studying": "yes",
            "study_class": "degree",
            "work": "student",
        },
    ),
    _pupil("daughter", "female", 9, "class_04"),
    Person(
        "mother",
        "female",
        "1955-03-07",
        {"marital_status": "widowed", "education": "never_went_to_school", "work": "no_work"},
    ),
)
_TWELVE = (
    Person("head", "male", 58, {"marital_status": "married"}),
    Person("spouse", "female", 52, {"marital_status": "married"}),
    Person("son", "male", 34, {"marital_status": "married"}, has_mobile=True),
    Person("daughter_in_law", "female", 29, {"marital_status": "married"}),
    _pupil("grandson", "male", 7, "class_02"),
    _pupil("granddaughter", "female", 4, "nursery"),
    Person("son", "male", 31, {"marital_status": "married"}, has_mobile=True),
    Person("daughter_in_law", "female", 26, {"marital_status": "married"}),
    Person("granddaughter", "female", 1),
    Person("mother", "female", "1946-04-02", {"marital_status": "widowed"}),
    Person("brother", "male", 49, {"marital_status": "divorced"}),
    Person("sister", "female", 45, {"lives_where": "outside_karnataka"}, has_mobile=True),
)
_SIXTEEN = (
    _pupil("head", "male", 17, "class_12", education="sslc"),
    Person("mother", "female", 42, {"marital_status": "widowed"}, has_mobile=True),
    _pupil("brother", "male", 14, "class_09", education="middle"),
    _pupil("sister", "female", 12, "class_07", education="primary"),
    _pupil("brother", "male", 10, "class_05"),
    _pupil("sister", "female", 7, "class_02"),
    Person("other_relative", "male", 47, {"marital_status": "married"}),
    Person("other_relative", "female", 43, {"marital_status": "married"}),
    Person("other_relative", "male", 20, {"studying": "no"}),
    _pupil("other_relative", "female", 16, "class_11", education="middle", named_like=4),
    _pupil("other_relative", "male", 9, "class_04"),
    _pupil("other_relative", "female", 5, "nursery"),
    Person("other_relative", "female", "1949-11-20", {"marital_status": "widowed"}),
    Person("other_relative", "male", 2),
    Person("not_related", "male", 25, {"studying": "no"}),
    Person("other_relative", "female", 0),
)

FAMILIES: Mapping[str, Family] = {
    # Every question that can be asked has an answer, and everything that stands there already is
    # met: the gender by the relation and not by it, somebody who lives elsewhere, the head who
    # answers. The second one is for a form in English, with a number of its own.
    "family-of-five": Family(
        _FIVE, {"sub_community": "other", "sub_community_other": "ಮಾದರಿ ಗುಂಪು 5"}
    ),
    "family-of-five-en": Family(
        _FIVE,
        {"sub_community": "other", "sub_community_other": "Sample group 5"},
        language=_ENGLISH,
    ),
    # More than seven grown-ups, so who answers is found in a list, and it is not the head.
    "family-of-twelve": Family(_TWELVE, {"income_band": None, "land": None}, respondent=3),
    # The three soft checks that need nothing but the form: more than 15 people, a head under 18,
    # and one name twice.
    "family-of-sixteen": Family(_SIXTEEN, respondent=2),
}


def _is_asked(question: Answers, age: int, given: Answers) -> bool:
    """The rule of the form engine, for a question about one person."""
    ages = question.get("ask_age", {})
    condition = question.get("condition")
    return ages.get("min", 0) <= age <= ages.get("max", age) and (
        condition is None or given.get(condition["question"]) == condition["option"]
    )


def _mobile(chance: Chance) -> str:
    return "0" + "".join(str(chance.below(10)) for _ in range(9))


def _names(people: tuple[Person, ...], language: int, chance: Chance) -> list[str]:
    """One for each. The family shares its initial, and no name comes twice by chance."""
    initial = chance.pick(INITIALS)[language]
    left = {"male": list(MEN), "female": list(WOMEN)}
    names: list[str] = []
    for person in people:
        if person.named_like is not None:
            names.append(names[person.named_like - 1])
            continue
        of_gender = left[person.gender]
        names.append(f"{initial} {of_gender.pop(chance.below(len(of_gender)))[language]}")
    return names


def _card(person: Person, name: str, questions: list[Answers], chance: Chance) -> Answers:
    """What is given on the card. That somebody lives there stands on it already."""
    is_age = isinstance(person.born, int)
    age = person.born if isinstance(person.born, int) else _GROWN_UP
    card: Answers = {
        "name": name,
        "relation": person.relation,
        "gender": person.gender,
        "birth": {"age" if is_age else "birth_date": person.born},
    }
    for question in questions:
        code = question["code"]
        if code in card or not _is_asked(question, age, card):
            continue
        if code in person.answers:
            card[code] = person.answers[code]
        elif code == "own_mobile" and person.has_mobile:
            card[code] = _mobile(chance)
        elif question["mandatory"] and code != "lives_where":
            card[code] = chance.pick(tuple(option["code"] for option in question["options"]))
    return card


def make_family(name: str, seed: int = SEED) -> Answers:
    """The family of this name, as the fixtures of the form hold a household."""
    family = FAMILIES[name]
    form = json.loads(_FORM.read_text("utf-8"))
    chance = Chance(f"{name}:{seed}")
    names = _names(family.people, family.language, chance)

    def offered(code: str) -> tuple[str, ...]:
        """The placeholders of the 26 names, or the options of the question."""
        if code == "sub_community":
            return tuple(
                one["code"] for one in form["lists"]["sub_community"] if one["code"] != "other"
            )
        [question] = [one for one in form["questions"] if one["code"] == code]
        return tuple(option["code"] for option in question["options"])

    def of_household(code: str) -> str | None:
        return family.answers[code] if code in family.answers else chance.pick(offered(code))

    answers: Answers = {
        "consent_count": "yes",
        "consent_contact": "yes",
        "sub_community": of_household("sub_community"),
        "head_name": names[0],
        "mobile": _mobile(chance),
    }
    for code in ("ration_card", "income_band", "house_ownership", "house_type", "land"):
        answers[code] = of_household(code)
    if "sub_community_other" in family.answers:
        answers["sub_community_other"] = family.answers["sub_community_other"]
    of_member = [one for one in form["questions"] if one["scope"] == "member"]
    cards = [
        _card(person, name, of_member, chance)
        for person, name in zip(family.people, names, strict=True)
    ]
    # The form itself writes the name of the head on the first card, and that it is the head.
    del cards[0]["name"], cards[0]["relation"]
    return {
        "at_home": "yes",
        "place": villages()[0],
        "answers": answers,
        "people": cards,
        "respondent": family.respondent,
    }


def as_json(name: str, seed: int = SEED) -> bytes:
    """The file as it is committed."""
    text = json.dumps(make_family(name, seed), ensure_ascii=False, indent=2)
    return text.encode("utf-8") + b"\n"
