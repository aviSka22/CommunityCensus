"""The stage-results checker: no stage is TESTED without a result for every [A] criterion.

A result is one line under the stage file's Progress notes:

    A<n> | pass or fail | value | command | commit | CI run | date

A<n> counts the [A] criteria of the file from the top. A TESTED stage needs "pass" on each.
"open" stands only where rule 5 of ROADMAP's "How work proceeds" lets a criterion wait, and
PROGRESS then names it under "Waiting for the owner" as, for example, "S01 A23".
"""

import re
from collections.abc import Iterator
from pathlib import Path

_NEEDS_RESULTS = {"TESTED", "ACCEPTED"}
_CELLS = 7


def _section(text: str, title: str) -> str:
    found = re.search(rf"^## {re.escape(title)}$(.*?)(?=^## |\Z)", text, re.MULTILINE | re.DOTALL)
    return found[1] if found else ""


def stage_status(text: str) -> str:
    """The first bold word under Status."""
    found = re.search(r"\*\*([A-Z][A-Z ]+?)\.?\*\*", _section(text, "Status"))
    return found[1] if found else ""


def stage_problems(name: str, text: str, waiting: str) -> Iterator[str]:
    """What is missing from one stage file."""
    if stage_status(text) not in _NEEDS_RESULTS:
        return
    criteria = len(re.findall(r"^- \[A\] ", _section(text, "Acceptance criteria"), re.MULTILINE))
    results: dict[int, list[str]] = {}
    for line in _section(text, "Progress notes").splitlines():
        cells = [cell.strip() for cell in line.strip().removeprefix("- ").strip("|").split("|")]
        label = re.fullmatch(r"A(\d+)", cells[0])
        if label:
            results[int(label[1])] = cells
    if not criteria:
        yield f"{name}: no [A] criterion was found"
    for number in range(1, criteria + 1):
        cells = results.get(number, [])
        if not cells:
            yield f"{name} A{number}: no result line"
        elif len(cells) != _CELLS or not all(cells):
            yield f"{name} A{number}: the result line needs {_CELLS} filled parts"
        elif cells[1] == "open":
            if not re.search(rf"\b{name} A{number}\b", waiting):
                yield f"{name} A{number}: open, and not under 'Waiting for the owner' in PROGRESS"
        elif cells[1] != "pass":
            yield f"{name} A{number}: the result is {cells[1]}, not pass"
    for number in sorted(set(results) - set(range(1, criteria + 1))):
        yield f"{name} A{number}: a result for a criterion that does not exist"


def all_problems(docs: Path) -> Iterator[str]:
    """What is missing from every stage file, and every status that disagrees with ROADMAP."""
    waiting = _section((docs / "PROGRESS.md").read_text("utf-8"), "Waiting for the owner")
    roadmap = (docs / "ROADMAP.md").read_text("utf-8")
    for path in sorted((docs / "stages").glob("S[0-9][0-9]-*.md")):
        name = path.name[:3]
        text = path.read_text("utf-8")
        yield from stage_problems(name, text, waiting)
        row = re.search(rf"^\| \[{name}\]\([^)]+\) \|[^|]+\| ([A-Z ]+?) \|", roadmap, re.MULTILINE)
        if not row or row[1] != stage_status(text):
            listed = row[1] if row else "nothing"
            yield f"{name}: the stage file says {stage_status(text)} and ROADMAP says {listed}"
