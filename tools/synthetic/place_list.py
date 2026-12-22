"""The made-up list of places, `synthetic-1`: 30,000 hoblis, villages and wards, for development
and test only, until the official lists arrive (decision D5).

The taluks are the real ones. What stands below them is made of a few ordinary words by chance
and says nothing about any real place. Each hobli is called "Sample", so that the line under every
village shows it, and each row has a source code that begins with SYN-.

It is the same, byte for byte, every time: phones and servers hold its IDs. Another list is
`synthetic-2`.
"""

import csv
import io
from collections.abc import Callable, Iterator
from itertools import accumulate, pairwise
from pathlib import Path

from tools.synthetic.generator import Chance
from tools.synthetic.names import INITIALS

LIST_ID = "synthetic-1"
FILE = f"lower/{LIST_ID}.csv"
"""Its name in data/reference/places/."""
ROWS = 30_000
_SEED = 1

ROOT = Path(__file__).resolve().parents[2]
_TALUKS = ROOT / "data/reference/places/taluk-names.csv"
_COLUMNS = (
    "level", "district_name", "taluk_name", "hobli_name", "name_en", "name_kn", "source_code",
    "area_id", "status", "changed_in",
)  # fmt: skip

type Name = tuple[str, str]
"""In Kannada and in English."""

# What the next version of the list changes, for the tests of an update. All three villages lie in
# the hobli Sample Parijata of the taluk Mysuru: Kogilekoppa is gone, Bellipura has this name, and
# the last one is new.
_NEXT = {
    "SYN-20870": {"status": "retired"},
    "SYN-20871": {"name_en": "Muttinapura", "name_kn": "ಮುತ್ತಿನಪುರ"},
}
_NEW = {"name_en": "Navilukatte", "name_kn": "ನವಿಲುಕಟ್ಟೆ", "source_code": f"SYN-{ROWS + 1}"}

# Trees, birds, stones and colours. Two end in a joiner, as names do that are written with the
# sign that takes the vowel away.
_BEGINNINGS: tuple[Name, ...] = (
    ("ಕದಂಬ", "Kadamba"), ("ನವಿಲು", "Navilu"), ("ಹೊಂಗೆ", "Honge"), ("ಬೇವಿನ", "Bevina"),
    ("ಮಾವಿನ", "Mavina"), ("ಹಲಸಿನ", "Halasina"), ("ತೆಂಗಿನ", "Tengina"), ("ಸಂಪಿಗೆ", "Sampige"),
    ("ಮಲ್ಲಿಗೆ", "Mallige"), ("ಕಮಲ", "Kamala"), ("ತಾವರೆ", "Tavare"), ("ಜಿಂಕೆ", "Jinke"),
    ("ಗಿಳಿ", "Gili"), ("ಹಂಸ", "Hamsa"), ("ಗರುಡ", "Garuda"), ("ಮರಳು", "Maralu"),
    ("ಬಿಳಿ", "Bili"), ("ಕೆಂಪು", "Kempu"), ("ಹಸಿರು", "Hasiru"), ("ನೀಲಿ", "Nili"),
    ("ಚಂದ್ರ", "Chandra"), ("ಸೂರ್ಯ", "Surya"), ("ತಾರೆ", "Tare"), ("ಮೇಘ", "Megha"),
    ("ಬೆಳ್ಳಿ", "Belli"), ("ಮುತ್ತು", "Muttu"), ("ಹವಳ", "Havala"), ("ರತ್ನ", "Ratna"),
    ("ಅಡಿಕೆ", "Adike"), ("ಏಲಕ್ಕಿ", "Elakki"), ("ಮೆಣಸು", "Menasu"), ("ರಾಗಿ", "Ragi"),
    ("ಜೋಳ", "Jola"), ("ಭತ್ತ", "Bhatta"), ("ಕಬ್ಬು", "Kabbu"), ("ಎಳ್ಳು", "Ellu"),
    ("ಗಂಧ", "Gandha"), ("ಬಿದಿರು", "Bidiru"), ("ಕೋಗಿಲೆ", "Kogile"), ("ಪಾರಿಜಾತ", "Parijata"),
    ("ರಾಜ್\u200c", "Raj"), ("ಹೊಸ್\u200c", "Hos"),
)  # fmt: skip
_ENDINGS: tuple[Name, ...] = (
    ("ಹಳ್ಳಿ", "halli"), ("ಪುರ", "pura"), ("ಕೆರೆ", "kere"), ("ಗಿರಿ", "giri"), ("ವಾಡಿ", "vadi"),
    ("ಪಾಳ್ಯ", "palya"), ("ಕೊಪ್ಪ", "koppa"), ("ಹುಂಡಿ", "hundi"), ("ದೊಡ್ಡಿ", "doddi"),
    ("ಗುಡ್ಡ", "gudda"), ("ಕಟ್ಟೆ", "katte"), ("ಹಾಳ", "hala"), ("ಬೈಲು", "bailu"), ("ಕೋಟೆ", "kote"),
    ("ತೋಪು", "topu"), ("ಮೂಲೆ", "mule"),
)  # fmt: skip
_FIRST_WORDS: tuple[Name, ...] = (
    ("ದೊಡ್ಡ", "Dodda"), ("ಚಿಕ್ಕ", "Chikka"), ("ಹೊಸ", "Hosa"), ("ಹಳೆ", "Hale"), ("ಮೇಲಿನ", "Melina"),
    ("ಕೆಳಗಿನ", "Kelagina"), ("ನಡು", "Nadu"),
)  # fmt: skip
_SIDES: tuple[Name, ...] = (
    ("ಪೂರ್ವ", "East"), ("ಪಶ್ಚಿಮ", "West"), ("ಉತ್ತರ", "North"), ("ದಕ್ಷಿಣ", "South"),
)  # fmt: skip


def with_place_list(files: Callable[[str], str | None]) -> Callable[[str], str | None]:
    """The files of a folder, and this one, made anew. No commit holds it."""
    return lambda name: place_list() if name == FILE else files(name)


def place_list() -> str:
    """The text of `FILE`."""
    text = io.StringIO()
    file = csv.writer(text, lineterminator="\n")
    file.writerow(_COLUMNS)
    for number, (chance, *row) in enumerate(_rows(), start=1):
        file.writerow((*row, f"SYN-{number:05}", chance.new_id(), "active", 1))
    return text.getvalue()


def next_place_list(version: int) -> str:
    """The same after one change of each kind. `VERSION` beside it has this number."""
    rows = list(csv.DictReader(io.StringIO(place_list())))
    for row in rows:
        if row["source_code"] in _NEXT:
            row.update(_NEXT[row["source_code"]], changed_in=str(version))
            neighbour = row
    new_id = Chance(f"places:{_SEED}:next").new_id()
    text = io.StringIO()
    file = csv.DictWriter(text, _COLUMNS, lineterminator="\n")
    file.writeheader()
    file.writerows([*rows, neighbour | _NEW | {"area_id": new_id}])
    return text.getvalue()


def _rows() -> Iterator[tuple[Chance, str, str, str, str, str, str]]:
    """Each row up to its source code, with the chance that also makes its ID."""
    with _TALUKS.open(encoding="utf-8", newline="") as names:
        taluks = [(row["district_name"], row["taluk_name"]) for row in csv.DictReader(names)]
    chances = [Chance(f"places:{_SEED}:{'/'.join(taluk)}") for taluk in taluks]
    hoblis = [chance.between(2, 5) for chance in chances]
    wards = [chance.between(20, 35) if chance.often(0.15) else 0 for chance in chances]
    # A large taluk has many times the villages of a small one, and all of them make 30,000 rows.
    shares = [0, *accumulate(chance.between(25, 175) for chance in chances)]
    villages = ROWS - sum(hoblis) - sum(wards)
    ends = [villages * share // shares[-1] for share in shares]
    for number, ((start, end), taluk) in enumerate(zip(pairwise(ends), taluks, strict=True)):
        yield from _taluk(chances[number], taluk, hoblis[number], wards[number], end - start)


def _taluk(
    chance: Chance, taluk: tuple[str, str], hoblis: int, wards: int, villages: int
) -> Iterator[tuple[Chance, str, str, str, str, str, str]]:
    beginnings: list[Name] = []
    while len(beginnings) < hoblis:
        beginning = chance.pick(_BEGINNINGS)
        if beginning not in beginnings:
            beginnings.append(beginning)
    share = [villages * number // hoblis for number in range(hoblis + 1)]
    for number, (kannada, english) in enumerate(beginnings):
        hobli = f"Sample {english}"
        in_kannada = f"ಮಾದರಿ {kannada}".removesuffix("\u200c")
        yield chance, "hobli", *taluk, "", hobli, in_kannada
        # The town lies in the first hobli.
        for ward in range(1, wards + 1 if number == 0 else 1):
            name = _one_word(chance)
            yield chance, "ward", *taluk, hobli, f"Ward {ward} {name[1]}", f"ವಾರ್ಡ್ {ward} {name[0]}"
        taken: set[Name] = set()
        while len(taken) < share[number + 1] - share[number]:
            name = _village(chance)
            if name not in taken:
                taken.add(name)
                yield chance, "village", *taluk, hobli, name[1], name[0]


def _one_word(chance: Chance) -> Name:
    beginning, ending = chance.pick(_BEGINNINGS), chance.pick(_ENDINGS)
    return beginning[0] + ending[0], beginning[1] + ending[1]


def _village(chance: Chance) -> Name:
    """Most names are one word. The others are written in every way that a list writes names."""
    kannada, english = _one_word(chance)
    if chance.often(0.25):
        first = chance.pick(_FIRST_WORDS)
        kannada, english = f"{first[0]} {kannada}", f"{first[1]} {english}"
    if chance.often(0.02):
        side = chance.pick(_SIDES)
        kannada, english = f"{kannada} ({side[0]})", f"{english} ({side[1]})"
    elif chance.often(0.02):
        other = _one_word(chance)
        kannada, english = f"{kannada}-{other[0]}", f"{english}-{other[1]}"
    elif chance.often(0.02):
        initial = chance.pick(INITIALS)
        space = " " if chance.often(0.5) else ""
        kannada, english = f"{initial[0]}{space}{kannada}", f"{initial[1]}{space}{english}"
    return kannada, english
