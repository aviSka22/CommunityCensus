"""Which Kannada a native reader has checked. Until then a text awaits review."""

import csv
import json
from collections import Counter
from collections.abc import Mapping
from pathlib import Path

from tools.i18n.texts import APP, Text

REVIEW = APP / "src/i18n/review.json"
REVIEWED = "reviewed"
AWAITING = "awaiting review"
NOT_PICTURED = "not pictured"
COLUMNS = ("source", "key", "prefix", "english", "kannada", "status", "picture")

type Review = Mapping[str, str]
"""The id of a text and the hash of the Kannada that was checked."""


def read_review(path: Path = REVIEW) -> dict[str, str]:
    """What was checked so far."""
    checked: dict[str, str] = json.loads(path.read_text("utf-8"))
    return checked


def status_of(text: Text, review: Review) -> str:
    """A text that changed after its review awaits review again."""
    return REVIEWED if review.get(text.id) == text.kn_hash else AWAITING


def pictures_by_key(path: Path | None) -> dict[str, str]:
    """One picture for each key, from the list that the screenshot harness writes."""
    if path is None:
        return {}
    pictures: dict[str, str] = {}
    for picture, keys in json.loads(path.read_text("utf-8")).items():
        for key in keys:
            pictures.setdefault(key, picture)
    return pictures


def write_sheet(path: Path, texts: list[Text], review: Review, pictures: Mapping[str, str]) -> None:
    """One row for each text. The mark at the start tells a spreadsheet that it is UTF-8."""
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        sheet = csv.writer(file)
        sheet.writerow(COLUMNS)
        for text in texts:
            shown_as = f"glossary.{text.key}" if text.source == "glossary" else text.key
            sheet.writerow(
                (
                    text.source,
                    text.key,
                    text.prefix,
                    text.en,
                    text.kn,
                    status_of(text, review),
                    pictures.get(shown_as, NOT_PICTURED),
                )
            )


def reviewed_rows(sheet: Path, texts: list[Text]) -> tuple[dict[str, str], list[str]]:
    """The rows that the reader set to "reviewed", and those that cannot be taken.

    A row is taken only when its Kannada is what the repository holds now. A correction goes
    into the text's own file first, and is then checked like any other text.
    """
    by_id = {text.id: text for text in texts}
    taken: dict[str, str] = {}
    refused: list[str] = []
    with sheet.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            if row["status"].strip().lower() != REVIEWED:
                continue
            text = by_id.get(f"{row['source']}:{row['key']}")
            if text is None:
                refused.append(f"{row['source']}:{row['key']}: there is no such text now")
            elif row["kannada"] != text.kn:
                refused.append(f"{text.id}: the Kannada in the sheet is not the one in the file")
            else:
                taken[text.id] = text.kn_hash
    return taken, refused


def write_review(review: Review, texts: list[Text], path: Path = REVIEW) -> None:
    """Texts that no longer exist leave the file."""
    ids = {text.id for text in texts}
    kept = {key: review[key] for key in sorted(review) if key in ids}
    path.write_text(json.dumps(kept, indent=2) + "\n", "utf-8")


def report(texts: list[Text], review: Review) -> str:
    """How many texts await review, by source and by prefix."""
    total: Counter[tuple[str, str]] = Counter()
    awaiting: Counter[tuple[str, str]] = Counter()
    for text in texts:
        part = (text.source, text.prefix)
        total[part] += 1
        awaiting[part] += status_of(text, review) == AWAITING
    lines = ["| Source | Prefix | Texts | Awaiting review |", "| --- | --- | --- | --- |"]
    lines += [f"| {part[0]} | {part[1]} | {total[part]} | {awaiting[part]} |" for part in total]
    lines.append(f"| all | | {total.total()} | {awaiting.total()} |")
    return "\n".join(lines)
