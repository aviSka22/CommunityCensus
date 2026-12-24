"""The committed answers for the first form are what the seed gives, and answer that form."""

import csv
import io
import json
import re
import subprocess
from itertools import pairwise
from pathlib import Path

from tools.synthetic.phase1 import make_answers
from tools.synthetic.place_list import place_list

HERE = Path(__file__).parent
FIXTURE = HERE / "phase1-households-20.json"
CODES = HERE.parents[1] / "data/reference/forms/core-codes-v1.json"
IDS = HERE.parents[1] / "data/reference/places/area-ids.csv"


def test_the_committed_file_is_what_the_seed_gives() -> None:
    command = [str(HERE / "phase1-households"), "--count", "20"]
    made = subprocess.run(command, check=True, capture_output=True).stdout
    assert made == FIXTURE.read_bytes()


def test_every_answer_is_one_that_the_form_offers() -> None:
    questions = {
        question["code"]: question.get("options")
        for question in json.loads(CODES.read_text("utf-8"))["questions"]
    }
    households = json.loads(FIXTURE.read_text("utf-8"))
    for household in households:
        assert household["at_home"] in {"yes", "no"}
        answers = household["answers"]
        for code, answer in answers.items():
            offered = questions[code]
            assert offered is None or answer is None or answer in offered
        assert re.fullmatch(r"0\d{9}", answers["mobile"])
        assert (answers["sub_community"] == "other") == ("sub_community_other" in answers)
        # A household of one: the head, whose name and relation the form knows by then.
        [card] = household["people"]
        assert {"gender", "birth", "marital_status", "education", "work"} <= card.keys()
        for code, answer in card.items():
            assert code == "birth" or answer in questions[code]
        assert ("studying" in card) == (card["birth"]["age"] <= 25)
    left_open = [code for one in households for code, given in one["answers"].items() if not given]
    assert set(left_open) == {"income_band", "house_ownership", "house_type", "land"}
    assert {one["answers"]["sub_community"] for one in households} > {"other"}


def test_the_families_live_in_villages_that_the_made_up_list_offers() -> None:
    with IDS.open(encoding="utf-8", newline="") as file:
        named = {
            row["area_id"]: (row["level"], row["district_name"], row["taluk_name"])
            for row in csv.DictReader(file)
        }
    lower = {row["area_id"]: row for row in csv.DictReader(io.StringIO(place_list()))}
    places = [make_answers(1, number)["place"] for number in range(30)]
    for place in places:
        assert isinstance(place, dict)
        village, hobli = lower[place["village_id"]], lower[place["hobli_id"]]
        assert (village["level"], village["status"]) == ("village", "active")
        assert (hobli["level"], hobli["name_en"]) == ("hobli", village["hobli_name"])
        for row in (village, hobli):
            within = (row["district_name"], row["taluk_name"])
            assert named[place["taluk_id"]] == ("taluk", *within)
            assert named[place["district_id"]] == ("district", within[0], "")
    # The place of the last household is right for the next one, most of the time.
    changes = sum(before != after for before, after in pairwise(places))
    assert changes == 4
