"""The list of places that the app carries: one SQLite file, `places.db`.

Its tables are described in docs/data-dictionary.md, "Places file". The same places make the same
bytes, whatever the version of SQLite, so a build can be repeated and compared.
"""

import sqlite3
from collections import defaultdict
from collections.abc import Iterable, Iterator
from pathlib import Path

from app.core.place_files import PlaceList
from app.core.text import word_keys

FORMAT = 1
"""`PRAGMA user_version` of the file. The app replaces a copy that has another."""

_SCHEMA = """
    CREATE TABLE place (
        row_id INTEGER PRIMARY KEY,
        id BLOB NOT NULL UNIQUE,
        level TEXT NOT NULL,
        parent_row INTEGER,
        district_row INTEGER,
        taluk_row INTEGER,
        hobli_row INTEGER,
        name_kn TEXT NOT NULL,
        name_en TEXT NOT NULL,
        status TEXT NOT NULL,
        changed_in INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX place_in ON place (parent_row);

    CREATE TABLE place_alias (
        id BLOB NOT NULL PRIMARY KEY,
        place_row INTEGER NOT NULL,
        alias TEXT NOT NULL
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX place_alias_of ON place_alias (place_row);

    CREATE TABLE place_word (
        level TEXT NOT NULL,
        taluk_row INTEGER NOT NULL,
        word_key TEXT NOT NULL,
        place_row INTEGER NOT NULL,
        from_alias INTEGER NOT NULL,
        first_word INTEGER NOT NULL,
        district_row INTEGER NOT NULL,
        PRIMARY KEY (level, taluk_row, word_key, place_row, from_alias)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX place_word_everywhere ON place_word (level, word_key);

    CREATE TABLE place_meta (
        list_id TEXT NOT NULL,
        version INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE place_staging (
        id BLOB NOT NULL PRIMARY KEY,
        level TEXT NOT NULL,
        parent_id BLOB,
        district_id BLOB,
        taluk_id BLOB,
        hobli_id BLOB,
        name_kn TEXT NOT NULL,
        name_en TEXT NOT NULL,
        status TEXT NOT NULL,
        changed_in INTEGER NOT NULL
    ) STRICT, WITHOUT ROWID;
    CREATE TABLE alias_staging (
        id BLOB NOT NULL PRIMARY KEY,
        area_id BLOB NOT NULL,
        alias TEXT NOT NULL,
        status TEXT NOT NULL,
        changed_in INTEGER NOT NULL
    ) STRICT, WITHOUT ROWID;
"""
_ADD_PLACE = "INSERT INTO place VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
_ADD_ALIAS = "INSERT INTO place_alias VALUES (?, ?, ?)"
_ADD_WORD = "INSERT INTO place_word VALUES (?, ?, ?, ?, ?, ?, ?)"

# Where a file says which version of SQLite wrote it, and what every file of ours says there: the
# oldest one that can read it.
_WRITTEN_BY = slice(96, 100)
_OLDEST_READER = (3_037_000).to_bytes(4)

type Word = tuple[str, int, str, int, bool, bool, int]


def build(places: PlaceList, path: Path) -> None:
    """Write the file, or put it in the place of an older one."""
    unfinished = path.with_name(f"{path.name}.new")
    unfinished.unlink(missing_ok=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    memory = sqlite3.connect(":memory:", isolation_level=None)
    try:
        # What a page no longer holds becomes zeros, and not whatever this build of SQLite leaves.
        memory.execute("PRAGMA secure_delete = ON")
        memory.executescript(_SCHEMA)
        memory.execute(f"PRAGMA user_version = {FORMAT}")
        _fill(memory, places)
        memory.execute("VACUUM INTO ?", (str(unfinished),))
    finally:
        memory.close()
    content = bytearray(unfinished.read_bytes())
    content[_WRITTEN_BY] = _OLDEST_READER
    unfinished.write_bytes(content)
    unfinished.replace(path)


def _fill(database: sqlite3.Connection, places: PlaceList) -> None:
    # A place stands after the one it lies in, so that a row never names a later one.
    row_of = {area.id: row for row, area in enumerate(places.areas, start=1)}
    aliases = defaultdict(list)
    for alias in places.aliases:
        aliases[alias.area_id].append(alias)
    database.executemany(
        _ADD_PLACE,
        (
            (
                row_of[area.id],
                area.id.bytes,
                area.level,
                *(
                    None if above is None else row_of[above]
                    for above in (area.parent_id, area.district_id, area.taluk_id, area.hobli_id)
                ),
                area.name_kn,
                area.name_en,
                "retired" if area.retired else "active",
                area.changed_in,
            )
            for area in places.areas
        ),
    )
    database.executemany(
        _ADD_ALIAS,
        ((alias.id.bytes, row_of[alias.area_id], alias.text) for alias in places.aliases),
    )
    for area in places.areas:
        if not area.retired:
            names = (area.name_kn, area.name_en)
            others = [alias.text for alias in aliases[area.id]]
            taluk = row_of[area.taluk_id] if area.taluk_id else 0
            district = row_of[area.district_id] if area.district_id else 0
            database.executemany(
                _ADD_WORD,
                (
                    (area.level, taluk, word, row_of[area.id], from_alias, first, district)
                    for from_alias, texts in ((False, names), (True, others))
                    for word, first in _words(texts)
                ),
            )
    database.execute("INSERT INTO place_meta VALUES (?, ?)", (places.id, places.version))


def _words(texts: Iterable[str]) -> Iterator[tuple[str, bool]]:
    """Each word once, and whether one of the texts begins with it."""
    begins: dict[str, bool] = {}
    for text in texts:
        for position, word in enumerate(word_keys(text)):
            begins[word] = begins.get(word, False) or position == 0
    yield from begins.items()
