"""Whether each row of the plan's failure table has a test that passed, or a stage that owns it."""

import json
import re
import sys
from collections.abc import Callable, Iterator, Mapping
from pathlib import Path
from typing import Any

# Python's own reader of XML is enough: it reads one file, which pytest wrote in this very run, and
# whoever could change that could change this program too. It also never opens what an entity names.
from xml.etree import ElementTree as ET  # nosemgrep: use-defused-xml

import yaml

ROOT = Path(__file__).resolve().parents[2]
LIST = ROOT / "tools/fault-injection/failure-table.yaml"
PLAN = ROOT / "docs/master-plan.md"
STAGES = ROOT / "docs/stages"

type Row = dict[str, Any]
# The names of the tests that ran, and whether each of them passed.
type Results = list[tuple[str, bool]]

# In the plan: the title of the table, its header, and its rows up to the first line without one.
TABLE = re.compile(
    r"^\*\*Failure cases\*\*\n\n\| Case \| What happens \|\n\| --- \| --- \|\n((?:\|.*\n)+)",
    re.MULTILINE,
)


def cases(plan: str) -> list[str]:
    """The first cell of each row."""
    found = TABLE.search(plan)
    return [row.split("|")[1].strip() for row in found[1].splitlines()] if found else []


def _of_run(report: Path) -> Results:
    """What tools/fault-injection/runner/results.ts wrote."""
    return [(test["name"], test["passed"]) for test in json.loads(report.read_text("utf-8"))]


def _of_server(report: Path) -> Results:
    """What pytest wrote. The values that one test ran with are parts of it."""
    # Why that is enough stands at the import.
    root = ET.parse(report).getroot()  # noqa: S314 # nosemgrep: use-defused-xml-parse
    return [
        (
            f"{test.attrib['classname'].replace('.', '/')}.py::{test.attrib['name'].split('[')[0]}",
            all(test.find(trouble) is None for trouble in ("failure", "error", "skipped")),
        )
        for test in root.iter("testcase")
    ]


def _of_app(report: Path) -> Results:
    """What Jest wrote. It names each file as the machine has it."""
    return [
        (f"{file['name'].partition('/apps/mobile/')[2]}::{test['fullName']}", passed)
        for file in json.loads(report.read_text("utf-8"))["testResults"]
        for test in file["assertionResults"]
        for passed in [test["status"] == "passed"]
    ]


# Where a test can stand: the report that says how it went, and who reads that. The app's tests run
# in parts, each with a report of its own. A part that is gone is a test that has not run.
SUITES: Mapping[str, tuple[str, Callable[[Path], Results]]] = {
    "run": ("run.json", _of_run),
    "server": ("server.xml", _of_server),
    "app": ("app*.json", _of_app),
}


def _is(name: str, test: str, suite: str) -> bool:
    """Of a test in Jest the beginning is enough: many a name ends with a value or a number."""
    return test.startswith(name) if suite == "app" else test == name


def problems_of_rows(rows: list[Row], plan: str, stages: set[str]) -> Iterator[str]:
    """What is wrong with the list itself, whatever has run."""
    planned, listed = cases(plan), [str(row.get("case")) for row in rows]
    if not planned:
        yield "the plan has no table of failure cases that this check can read"
    yield from (f"{case}: no row in the list" for case in planned if case not in listed)
    yield from (f"{case}: no such row in the plan" for case in listed if case not in planned)
    if sorted(planned) == sorted(listed) and planned != listed:
        yield "the rows are not in the plan's order"
    for case, row in zip(listed, rows, strict=True):
        owners = row.get("stages") or {}
        if not owners and not any(row.get(suite) for suite in SUITES):
            yield f"{case}: neither a test nor a stage"
        yield from (
            f"{case}: unknown word {word}" for word in row.keys() - {"case", "stages", *SUITES}
        )
        yield from (f"{case}: there is no stage {stage}" for stage in owners if stage not in stages)
        yield from (f"{case}: {stage} says nothing" for stage, what in owners.items() if not what)


def problems_of_tests(rows: list[Row], reports: Path) -> Iterator[str]:
    """Which of the tests that the list names did not run, or did not pass."""
    results = {
        suite: [result for file in sorted(files) for result in read(file)] if files else None
        for suite, (name, read) in SUITES.items()
        for files in [list(reports.glob(name))]
    }
    for row in rows:
        for suite, tests in results.items():
            for name in row.get(suite) or []:
                where = f"{row['case']}: {suite} {name}"
                if tests is None:
                    yield f"{where}: there is no report {SUITES[suite][0]}"
                    continue
                passed = [has_passed for test, has_passed in tests if _is(name, test, suite)]
                if not passed:
                    yield f"{where}: no such test has run"
                elif not all(passed):
                    yield f"{where}: did not pass"


def read_rows() -> list[Row]:
    rows: list[Row] = yaml.safe_load(LIST.read_text("utf-8"))
    return rows


def known_stages() -> set[str]:
    return {file.name.partition("-")[0] for file in STAGES.glob("S*-*.md")}


def main() -> None:
    if len(sys.argv) != 2:  # noqa: PLR2004 - the program and the folder
        sys.exit("usage: tools/checks/failure-table <folder with the reports>")
    rows = read_rows()
    found = [
        *problems_of_rows(rows, PLAN.read_text("utf-8"), known_stages()),
        *problems_of_tests(rows, Path(sys.argv[1])),
    ]
    for problem in found:
        print(problem, file=sys.stderr)
    if found:
        sys.exit(1)
    named = sum(len(row.get(suite) or []) for row in rows for suite in SUITES)
    print(f"{len(rows)} rows, each with a test or a stage; the {named} tests all passed")


if __name__ == "__main__":
    main()
