"""What a member would answer for synthetic households in the first form: no members, no step
"Who is answering" (S07). The heads are those of the generator, the places the made-up ones.
"""

import json
from pathlib import Path

from tools.synthetic.generator import Chance, make_household

type Answers = dict[str, str | None]

_ROOT = Path(__file__).resolve().parents[2]
_CODES = _ROOT / "data/reference/forms/core-codes-v1.json"
_PLACES = _ROOT / "apps/mobile/src/services/places/fixed-places.json"
_LEVELS = ("district", "taluk", "hobli", "village")
_OPTIONAL = ("income_band", "house_ownership", "house_type", "land")

SEED = 7
"""Of the committed set, `phase1-households-20.json`."""
_IN_ONE_VILLAGE = 7


def _options() -> dict[str, tuple[str, ...]]:
    questions = json.loads(_CODES.read_text("utf-8"))["questions"]
    return {
        question["code"]: tuple(question.get("options", ()))
        for question in questions
        if question["scope"] == "household"
    }


def _villages() -> list[dict[str, str]]:
    """The villages of the first hobli, each with what it lies in."""
    places = json.loads(_PLACES.read_text("utf-8"))
    chosen: dict[str, str] = {}
    parent = None
    for level in _LEVELS[:-1]:
        parent = next(p["id"] for p in places if (p["level"], p["parent"]) == (level, parent))
        chosen[f"{level}_id"] = parent
    return [{**chosen, "village_id": place["id"]} for place in places if place["parent"] == parent]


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
    }


def as_json(seed: int, count: int) -> bytes:
    """The file as it is committed."""
    made = [make_answers(seed, number) for number in range(count)]
    return (json.dumps(made, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
