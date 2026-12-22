"""The 272 places with IDs of their own: the state, its 31 districts and its 240 taluks."""

import csv
import io
import subprocess
import uuid
from collections.abc import Iterator
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_BOUNDARY_LIST = ROOT / "data/boundaries/karnataka_taluks_list.csv"
_COLUMNS = ("level", "district_name", "taluk_name", "area_id", "changed_in")

type Place = tuple[str, str, str]
"""Level, district and taluk, spelt as in the boundary files."""


def boundary_places() -> list[Place]:
    """What the supplied files name, the state first, then the districts, then the taluks."""
    with _BOUNDARY_LIST.open(encoding="utf-8", newline="") as file:
        pairs = [(row["district_name"], row["taluk_name"]) for row in csv.DictReader(file)]
    districts = dict.fromkeys(district for district, _ in pairs)
    return [
        ("state", "", ""),
        *(("district", district, "") for district in districts),
        *(("taluk", *pair) for pair in pairs),
    ]


def new_ids() -> str:
    """The text of `area-ids.csv`, with IDs that nobody had before."""
    text = io.StringIO()
    rows = csv.writer(text, lineterminator="\n")
    rows.writerow(_COLUMNS)
    rows.writerows((*place, uuid.uuid4(), 1) for place in boundary_places())
    return text.getvalue()


def ids_in(text: str) -> dict[Place, str]:
    return {
        (row["level"], row["district_name"], row["taluk_name"]): row["area_id"]
        for row in csv.DictReader(io.StringIO(text))
    }


def changed_ids(before: str, now: str) -> Iterator[str]:
    """Each place of an earlier `area-ids.csv` that has another ID now, or none."""
    has = ids_in(now)
    for place, area_id in ids_in(before).items():
        if has.get(place) != area_id:
            yield f"{' / '.join(filter(None, place))} had the ID {area_id}"


def git(*command: str) -> str:
    """What git says of this repository. A question that git cannot answer is an error."""
    return subprocess.run(
        ["git", *command], cwd=ROOT, check=True, stdout=subprocess.PIPE, encoding="utf-8"
    ).stdout
