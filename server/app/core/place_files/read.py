"""Read the files, and refuse them with every fault that they have (README of the folder)."""

import csv
import io
import re
import unicodedata
import uuid
from collections import Counter
from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

from app.core.place_files.rows import Alias, Area, PlaceList

# At the same place beside server/ in the repository and in the image (ops/image/Dockerfile).
IN_THIS_REPOSITORY = Path(__file__).resolve().parents[4] / "data/reference/places"

BASE = "base"
"""The districts and taluks alone, when no list below them is loaded."""
SYNTHETIC = re.compile(r"synthetic-[0-9]{1,3}")
"""The ID of a made-up list. Live takes none."""
_LIST_ID = re.compile(r"(synthetic|karnataka)-[0-9]{1,3}")
# The source code of every row of a made-up list, and of no other.
_MADE_UP = re.compile(r"SYN-[0-9]+")

_COLUMNS: Mapping[str, tuple[str, ...]] = {
    "area-ids.csv": ("level", "district_name", "taluk_name", "area_id", "changed_in"),
    "district-names.csv": (
        "district_name", "district_name_kn", "district_former_name", "district_former_name_kn",
        "confidence", "other_spellings_or_note",
    ),
    "taluk-names.csv": (
        "district_name", "taluk_name", "taluk_name_kn", "confidence", "other_spellings_or_note",
    ),
    "aliases.csv": (
        "level", "district_name", "taluk_name", "alias", "kind", "source", "changed_in",
    ),
    "earlier-test-places.csv": ("level", "area_id", "parent_id", "name_en", "name_kn"),
    "lower": (
        "level", "district_name", "taluk_name", "hobli_name", "name_en", "name_kn", "source_code",
        "area_id", "status", "changed_in",
    ),
}  # fmt: skip

_FIXED = {"state": 1, "district": 31, "taluk": 240}
_STATE = ("ಕರ್ನಾಟಕ", "Karnataka")
_ABOVE = {
    "state": None, "district": "state", "taluk": "district", "hobli": "taluk", "village": "hobli",
    "ward": "hobli",
}  # fmt: skip
_CONFIDENCES = ("high", "check", "reviewed")
_KINDS = ("former_name", "older_spelling", "short_form", "kn_variant")
_SOURCES = ("boundary_files", "session_awaiting_review", "reviewed")
_LOWER = ("hobli", "village", "ward")
_STATUSES = ("active", "retired")

# Letters of the two scripts, digits and plain punctuation. A joiner stands only where it has a
# meaning, after the sign that takes the vowel away.
_PLAIN = re.compile("(?:[A-Za-z0-9 .,()/&'\\-\u0c80-\u0cff]|(?<=\u0ccd)[\u200c\u200d])+")
_MORE = "holds more than the two scripts, digits and punctuation"
_LETTER = {"kn": re.compile("[\u0c85-\u0cb9]"), "en": re.compile("[A-Za-z]")}
_WHOLE_NUMBER = re.compile(r"[1-9][0-9]{0,5}")
_FAULTS_SHOWN = 20

type Files = Callable[[str], str | None]
"""The text of a file by its name in the folder, or nothing when it is not there."""


class RefusedPlacesError(Exception):
    """The files break a rule. Nothing was made of them."""

    def __init__(self, faults: Sequence[str]) -> None:
        shown = [*faults[:_FAULTS_SHOWN]]
        if len(faults) > _FAULTS_SHOWN:
            shown.append(f"and {len(faults) - _FAULTS_SHOWN} more")
        super().__init__("\n".join(shown))
        self.faults = tuple(faults)


def in_folder(folder: Path) -> Files:
    def read(name: str) -> str | None:
        path = folder / name
        if not path.is_file():
            return None
        try:
            return path.read_bytes().decode("utf-8")
        except UnicodeDecodeError as error:
            raise RefusedPlacesError([f"{name} is not in UTF-8"]) from error

    return read


@dataclass(frozen=True, slots=True)
class Row:
    """One line of a file."""

    file: str
    line: int
    values: Mapping[str, str]

    def __getitem__(self, column: str) -> str:
        return self.values[column]

    @property
    def names(self) -> tuple[str, str]:
        return self["district_name"], self["taluk_name"]


def columns_of(name: str) -> tuple[str, ...]:
    return _COLUMNS["lower" if name.startswith("lower/") else name]


def rows_of(files: Files, name: str) -> list[Row]:
    """The lines of a file as they stand. Raises for a file that cannot be read as one."""
    text = files(name)
    if text is None:
        raise RefusedPlacesError([f"{name} is missing"])
    columns = columns_of(name)
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    rows = []
    try:
        if tuple(next(reader, ())) != columns:
            raise RefusedPlacesError([f"{name}: the columns are not {', '.join(columns)}"])
        for values in reader:
            if len(values) != len(columns):
                raise RefusedPlacesError([f"{name}:{reader.line_num}: not {len(columns)} values"])
            rows.append(Row(name, reader.line_num, dict(zip(columns, values, strict=True))))
    except csv.Error as error:
        raise RefusedPlacesError([f"{name}:{reader.line_num}: {error}"]) from error
    return rows


def version_of(files: Files) -> int:
    """The number of the last stamping."""
    text = (files("VERSION") or "").strip()
    if not _WHOLE_NUMBER.fullmatch(text):
        raise RefusedPlacesError(["VERSION holds no whole number"])
    return int(text)


def lower_file(list_id: str) -> str:
    return f"lower/{list_id}.csv"


def read_places(files: Files, list_id: str = BASE) -> PlaceList:
    """The districts and taluks, their other names, and one list of what stands below them.

    Raises ``RefusedPlacesError`` with every fault that is found.
    """
    if list_id != BASE and not _LIST_ID.fullmatch(list_id):
        raise RefusedPlacesError([f"{list_id!r} is no name of a list, as synthetic-1 is"])
    return _Reading(files, list_id).places()


class _Reading:
    """One reading of the files. It goes on after a fault, so that all are told at once."""

    def __init__(self, files: Files, list_id: str) -> None:
        self._files = files
        self._list_id = list_id
        self._made_up = SYNTHETIC.fullmatch(list_id) is not None
        self._stamped = version_of(files)
        self._faults: list[str] = []
        self._areas: dict[uuid.UUID, Area] = {}
        # Each district and taluk by its two names, as the boundary files spell them.
        self._fixed: dict[tuple[str, str], Area] = {}

    def places(self) -> PlaceList:
        self._read_fixed()
        aliases = tuple(self._read_aliases())
        if self._list_id != BASE:
            if self._made_up:
                self._read_earlier_test_places()
            self._read_lower()
        if self._faults:
            raise RefusedPlacesError(self._faults)
        return PlaceList(self._list_id, tuple(self._areas.values()), aliases)

    def _wrong(self, row: Row, what: str) -> None:
        self._faults.append(f"{row.file}:{row.line}: {what}")

    # The 272 rows with fixed IDs.

    def _read_fixed(self) -> None:
        names = self._names()
        rows = rows_of(self._files, "area-ids.csv")
        count = Counter(row["level"] for row in rows)
        if count != _FIXED:
            self._faults.append(f"area-ids.csv holds {dict(count)} and not {_FIXED}")
        for level in _FIXED:
            for row in rows:
                if row["level"] != level:
                    continue
                name = names.pop((level, *row.names), None)
                if name is None:
                    self._wrong(row, "no such name, or it stands twice")
                    continue
                above = ("", "") if level == "district" else (row["district_name"], "")
                area = self._add(
                    row,
                    level=level,
                    parent=None if level == "state" else self._fixed.get(above),
                    name_kn=name[0],
                    name_en=name[1],
                    kn_reviewed=name[2],
                )
                if area is not None:
                    self._fixed[row.names] = area
        for level, *of_place in names:
            self._faults.append(f"area-ids.csv has no {level} {' / '.join(filter(None, of_place))}")

    def _names(self) -> dict[tuple[str, str, str], tuple[str, str, bool]]:
        """By level, district and taluk: the Kannada name, the English one, and whether the
        Kannada was checked."""
        found = {("state", "", ""): (*_STATE, False)}
        for level, file, columns in (
            ("district", "district-names.csv", ("district_name", "district_name_kn")),
            ("taluk", "taluk-names.csv", ("taluk_name", "taluk_name_kn")),
        ):
            for row in rows_of(self._files, file):
                key = (level, row["district_name"], row["taluk_name"] if level == "taluk" else "")
                if key in found:
                    self._wrong(row, "this place stands twice")
                if row["confidence"] not in _CONFIDENCES:
                    self._wrong(row, f"confidence is not {' or '.join(_CONFIDENCES)}")
                name_en, name_kn = (row[column] for column in columns)
                self._check_name(row, columns[0], name_en, "en")
                self._check_name(row, columns[1], name_kn, "kn")
                found[key] = (name_kn, name_en, row["confidence"] == "reviewed")
        return found

    def _read_aliases(self) -> Iterator[Alias]:
        seen = set()
        for row in rows_of(self._files, "aliases.csv"):
            area = self._fixed.get(row.names)
            if area is None or area.level != row["level"]:
                self._wrong(row, "no such district or taluk")
                continue
            for column, allowed in (("kind", _KINDS), ("source", _SOURCES)):
                if row[column] not in allowed:
                    self._wrong(row, f"{column} is not {' or '.join(allowed)}")
            script = "kn" if _LETTER["kn"].search(row["alias"]) else "en"
            self._check_name(row, "alias", row["alias"], script)
            alias = Alias(area.id, row["alias"], row["kind"], self._changed_in(row))
            if alias.id in seen:
                self._wrong(row, "the place has this alias already")
            seen.add(alias.id)
            yield alias

    # What stands below them.

    def _read_earlier_test_places(self) -> None:
        """What a test build offered before there was a list (S07). Records name them."""
        for row in rows_of(self._files, "earlier-test-places.csv"):
            parent_id = _id_of(row["parent_id"])
            parent = self._areas.get(parent_id) if parent_id else self._fixed.get(("", ""))
            if parent is not None and not parent.synthetic and parent.level != "state":
                self._wrong(row, "a made-up place lies in a real one")
            self._check_names(row)
            self._add(
                row,
                level=row["level"],
                parent=parent,
                name_kn=row["name_kn"],
                name_en=row["name_en"],
                made_up=True,
                retired=True,
            )

    def _read_lower(self) -> None:
        rows = rows_of(self._files, lower_file(self._list_id))
        hoblis: dict[tuple[str, str, str], Area] = {}
        for row in _hoblis_first(rows):
            level, status = row["level"], row["status"]
            if level not in _LOWER:
                self._wrong(row, f"level is not {' or '.join(_LOWER)}")
                continue
            if status not in _STATUSES:
                self._wrong(row, f"status is not {' or '.join(_STATUSES)}")
            if bool(_MADE_UP.fullmatch(row["source_code"])) != self._made_up:
                self._wrong(row, "SYN- is the source code of made-up rows, and only of them")
            if row["source_code"] and not _PLAIN.fullmatch(row["source_code"]):
                self._wrong(row, f"source_code {_MORE}")
            self._check_names(row)
            parent = self._fixed.get(row.names)
            if parent is None or parent.level != "taluk":
                self._wrong(row, "no such taluk in this district")
                continue
            if level != "hobli":
                parent = hoblis.get((*row.names, row["hobli_name"]))
                if parent is None:
                    # A record always names a hobli, so a family there could not be saved.
                    self._wrong(row, "it names no hobli of this taluk")
                    continue
                if parent.retired and status == "active":
                    self._wrong(row, "its hobli is retired")
            elif row["hobli_name"]:
                self._wrong(row, "a hobli has its own name in name_en, and no hobli_name")
            area = self._add(
                row,
                level=level,
                parent=parent,
                name_kn=row["name_kn"],
                name_en=row["name_en"],
                made_up=self._made_up,
                source_code=row["source_code"] or None,
                retired=status == "retired",
            )
            if area is not None and level == "hobli":
                known = hoblis.setdefault((*row.names, row["name_en"]), area)
                if known is not area:
                    self._wrong(row, "the taluk has two hoblis of this name")

    # What every row has.

    def _add(
        self,
        row: Row,
        *,
        level: str,
        parent: Area | None,
        name_kn: str,
        name_en: str,
        kn_reviewed: bool = False,
        made_up: bool = False,
        source_code: str | None = None,
        retired: bool = False,
    ) -> Area | None:
        area_id = _id_of(row["area_id"])
        if area_id is None:
            self._wrong(row, "area_id is no ID. A new row gets one from tools/load-places/stamp")
            return None
        if area_id in self._areas:
            self._wrong(row, "this ID stands twice")
            return None
        if _ABOVE.get(level, level) != (parent.level if parent else None):
            self._wrong(row, "it does not lie in a place of the level above it")
            return None
        above = _above(parent)
        area = Area(
            id=area_id,
            level=level,
            parent_id=parent.id if parent else None,
            district_id=above.get("district"),
            taluk_id=above.get("taluk"),
            hobli_id=above.get("hobli"),
            name_kn=name_kn,
            name_en=name_en,
            kn_reviewed=kn_reviewed,
            source_code=source_code,
            list_id=BASE if level in _FIXED and not made_up else self._list_id,
            synthetic=made_up,
            retired=retired,
            changed_in=self._changed_in(row) if "changed_in" in row.values else 1,
        )
        self._areas[area_id] = area
        return area

    def _changed_in(self, row: Row) -> int:
        given = row["changed_in"]
        if _WHOLE_NUMBER.fullmatch(given) and int(given) <= self._stamped:
            return int(given)
        self._wrong(row, "changed_in is no version up to VERSION: tools/load-places/stamp sets it")
        return 1

    def _check_names(self, row: Row) -> None:
        self._check_name(row, "name_en", row["name_en"], "en")
        self._check_name(row, "name_kn", row["name_kn"], "kn")

    def _check_name(self, row: Row, column: str, name: str, script: str) -> None:
        if not name:
            self._wrong(row, f"{column} is empty")
        elif not _PLAIN.fullmatch(name):
            self._wrong(row, f"{column} {_MORE}")
        elif not _LETTER[script].search(name):
            self._wrong(row, f"{column} holds no {'Kannada' if script == 'kn' else 'Latin'} letter")
        elif name != " ".join(name.split()):
            self._wrong(row, f"{column} holds a stray space")
        elif not unicodedata.is_normalized("NFC", name):
            self._wrong(row, f"{column} is not in the normal form (NFC)")


def _hoblis_first(rows: Iterable[Row]) -> list[Row]:
    return sorted(rows, key=lambda row: row["level"] != "hobli")


def _above(parent: Area | None) -> dict[str, uuid.UUID | None]:
    if parent is None:
        return {}
    return {
        "district": parent.district_id,
        "taluk": parent.taluk_id,
        "hobli": parent.hobli_id,
        parent.level: parent.id,
    }


def _id_of(given: str) -> uuid.UUID | None:
    """An ID in its one written form."""
    try:
        found = uuid.UUID(given)
    except ValueError:
        return None
    return found if str(found) == given else None
