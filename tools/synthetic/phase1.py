"""What a collector would answer for synthetic households of one person, who is the head and
answers for it (S07, S12). The heads are those of the generator, the places the made-up ones.
"""

import csv
import json
from pathlib import Path

from tools.synthetic.generator import Chance, Member, make_household

type Answers = dict[str, str | None]
type Card = dict[str, str | dict[str, int]]

_ROOT = Path(__file__).resolve().parents[2]
_CODES = _ROOT / "data/reference/forms/core-codes-v1.json"
_PLACES = _ROOT / "data/reference/places/earlier-test-places.csv"
_LEVELS = ("district", "taluk", "hobli", "village")
_OPTIONAL = ("income_band", "house_ownership", "house_type", "land")

SEED = 7
"""Of the committed set, `phase1-households-20.json`."""
_IN_ONE_VILLAGE = 7
_OLDEST_STUDENT = 25


def _options(scope: str = "household") -> dict[str, tuple[str, ...]]:
    questions = json.loads(_CODES.read_text("utf-8"))["questions"]
    return {
        question["code"]: tuple(question.get("options", ()))
        for question in questions
        if question["scope"] == scope
    }


def _villages() -> list[dict[str, str]]:
    """The villages of the first hobli, each with what it lies in."""
    with _PLACES.open(encoding="utf-8", newline="") as file:
        places = list(csv.DictReader(file))
    chosen: dict[str, str] = {}
    parent = ""
    for level in _LEVELS[:-1]:
        inside = (place for place in places if place["parent_id"] == parent)
        parent = next(place["area_id"] for place in inside if place["level"] == level)
        chosen[f"{level}_id"] = parent
    return [
        {**chosen, "village_id": place["area_id"]}
        for place in places
        if place["parent_id"] == parent
    ]


def _card(head: Member, chance: Chance) -> Card:
    """What the card of the head asks. The name stands there already, and Head, and lives here."""
    options = _options("member")
    # The youngest head may still study, and whoever does not has no class to say.
    studies = {"studying": "no"} if head.age <= _OLDEST_STUDENT else {}
    asked = {code: chance.pick(options[code]) for code in ("marital_status", "education", "work")}
    return {"gender": head.gender, "birth": {"age": head.age}, **asked, **studies}


def make_answers(seed: int, number: int) -> dict[str, object]:
    """Household ``number`` of ``seed``."""
    chance = Chance(f"phase1:{seed}:{number}")
    options = _options()
    villages = _villages()
    household = make_household(seed, number)
    head = household.members[0]
    answers: Answers = {
        "consent_count": "yes",
        "consent_contact": chance.pick(("yes", "no")),
        "sub_community": chance.pick(options["sub_community"]),
        "head_name": head.name_kn,
        "mobile": household.mobile,
        "ration_card": chance.pick(options["ration_card"]),
    }
    for code in _OPTIONAL:
        answers[code] = chance.pick(options[code]) if chance.often(0.7) else None
    # Some of every set have a name of their own, whatever chance says.
    if number % 9 == 4:  # noqa: PLR2004 - one in nine
        answers |= {"sub_community": "other", "sub_community_other": f"ಮಾದರಿ ಗುಂಪು {number}"}
    elif answers["sub_community"] == "other":
        answers["sub_community"] = options["sub_community"][0]
    return {
        "at_home": chance.pick(("yes", "no")),
        "place": villages[number // _IN_ONE_VILLAGE % len(villages)],
        "answers": answers,
        "people": [_card(head, chance)],
    }


def as_json(seed: int, count: int) -> bytes:
    """The file as it is committed."""
    made = [make_answers(seed, number) for number in range(count)]
    return (json.dumps(made, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
