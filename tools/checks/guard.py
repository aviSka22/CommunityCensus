"""The test guard: no test is quietly skipped, and none quietly goes (PA-48)."""

import re
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

REASONS = Path("tests/skip-reasons.md")
# The guard's own fixtures hold skips and gaps on purpose.
_NOT_OURS = re.compile(r"(^|/)(node_modules|\.venv|fixtures|dist)/|^apps/mobile/(ios|android)/")


@dataclass(frozen=True, slots=True)
class Suite:
    """How to find the tests of one kind, and the ways to switch one off."""

    name: str
    files: re.Pattern[str]
    tests: re.Pattern[str] | None
    markers: re.Pattern[str]


SUITES = (
    Suite(
        name="python",
        files=re.compile(r"(^|/)(test_[^/]+|conftest)\.py$"),
        tests=re.compile(r"^[ \t]*(?:async[ \t]+)?def (test_\w+)", re.MULTILINE),
        markers=re.compile(
            r"\b(?:mark\.(?:skip|skipif|xfail)\b|pytest\.(?:skip|xfail|importorskip)\("
            r"|unittest\.skip|collect_ignore)"
        ),
    ),
    Suite(
        name="javascript",
        files=re.compile(r"\.(test|spec)\.(ts|tsx|js|mjs)$"),
        tests=re.compile(
            r"\b(?:test|it)(?:\.each\b[^'\"`]*?\)\(|\()\s*['\"`](.+?)['\"`]", re.DOTALL
        ),
        markers=re.compile(
            r"\b(?:(?:test|it|describe)\.(?:skip|todo|only|failing|concurrent\.skip)\b"
            r"|(?:xit|xtest|xdescribe|fit|fdescribe)\()"
        ),
    ),
    Suite(
        name="phone flows",
        files=re.compile(r"(^|/)e2e/.+\.ya?ml$"),
        tests=None,  # one file is one test
        markers=re.compile(r"^\s*(?:-\s*)?optional:\s*true\b", re.MULTILINE),
    ),
)


@dataclass(frozen=True, slots=True)
class Found:
    """The tests of one suite and how often each file switches one off."""

    tests: frozenset[str]
    count: int
    markers: dict[str, int]


def look(tree: Path) -> dict[str, Found]:
    """Every test and every skip marker of a tree of files."""
    return {suite.name: _look_for(suite, tree) for suite in SUITES}


def _look_for(suite: Suite, tree: Path) -> Found:
    tests: list[str] = []
    markers: dict[str, int] = {}
    for path in sorted(tree.rglob("*")):
        relative = path.relative_to(tree).as_posix()
        if _NOT_OURS.search(relative) or not suite.files.search(relative) or not path.is_file():
            continue
        text = path.read_text("utf-8")
        if suite.tests is None:
            tests.append(relative)
        else:
            tests += [f"{relative}::{name}" for name in suite.tests.findall(text)]
        switched_off = len(suite.markers.findall(text))
        if switched_off:
            markers[relative] = switched_off
    return Found(frozenset(tests), len(tests), markers)


def read_reasons(text: str) -> list[tuple[str, str]]:
    """The rows of skip-reasons.md that are complete: what (skip or removed) and which test."""
    rows: list[tuple[str, str]] = []
    for line in text.splitlines():
        cells = [cell.strip().strip("`") for cell in line.strip().strip("|").split("|")]
        if len(cells) == 5 and cells[0] in {"skip", "removed"} and all(cells):  # noqa: PLR2004
            rows.append((cells[0], cells[1]))
    return rows


def problems(base: dict[str, Found] | None, head: dict[str, Found], reasons: str) -> Iterator[str]:
    """What is wrong with ``head``. ``base`` is the last green commit, or None before the first."""
    rows = read_reasons(reasons)
    for suite, now in head.items():
        for path, switched_off in now.markers.items():
            listed = sum(what == "skip" and test.split("::")[0] == path for what, test in rows)
            if switched_off > listed:
                yield (
                    f"{path} switches off {switched_off} test(s) and {REASONS} lists {listed}. "
                    "Fix the test, or write down why it is off."
                )
        before = base.get(suite) if base else None
        if before and now.count < before.count:
            gone = before.tests - now.tests
            listed = sum(what == "removed" and test in gone for what, test in rows)
            if before.count - now.count > listed:
                yield (
                    f"The {suite} suite fell from {before.count} to {now.count} tests and "
                    f"{REASONS} lists {listed} of them. Gone: {', '.join(sorted(gone)) or 'none'}"
                )
