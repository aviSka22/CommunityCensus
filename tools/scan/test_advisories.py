"""Which advisories stop a build, and when an exception ends."""

import datetime as dt
from typing import Any

import pytest

from tools.scan.advisories import entry_problems, judge

TODAY = dt.date(2026, 6, 1)
ENTRY = {
    "id": "GHSA-sample",
    "package": "sample",
    "why": "no-fix",
    "reason": "Only used while building",
    "expires": "2026-06-30",
}


def report(severity: str, fixed: str | None = None, word: str = "") -> dict[str, Any]:
    events = [{"introduced": "0"}, *([{"fixed": fixed}] if fixed else [])]
    advisory = {
        "id": "GHSA-sample",
        "database_specific": {"severity": word},
        "affected": [{"package": {"name": "sample"}, "ranges": [{"events": events}]}],
    }
    package = {
        "package": {"name": "sample", "version": "1.0.0"},
        "groups": [{"ids": ["GHSA-sample"], "max_severity": severity}],
        "vulnerabilities": [advisory],
    }
    return {"results": [{"source": {"path": "x.lock"}, "packages": [package]}]}


@pytest.mark.parametrize(
    ("severity", "word", "stops"),
    [
        ("9.8", "", 1),
        ("7.0", "", 1),
        ("6.9", "", 0),
        ("", "HIGH", 1),
        ("", "MODERATE", 0),
        ("", "", 1),
    ],
)
def test_high_critical_and_not_rated_stop(severity: str, word: str, stops: int) -> None:
    found, notes = judge(report(severity, "1.0.1", word), [])
    assert (len(found), len(notes)) == (stops, 1 - stops)


def test_an_entry_allows_an_advisory_that_has_no_fix() -> None:
    assert judge(report("9.8"), [ENTRY])[0] == []
    assert len(judge(report("9.8"), [{**ENTRY, "package": "another"}])[0]) == 1


def test_an_entry_ends_when_a_fix_appears() -> None:
    assert len(judge(report("9.8", "1.0.1"), [ENTRY])[0]) == 1
    assert judge(report("9.8", "2.0.0"), [{**ENTRY, "why": "needs-new-sdk"}])[0] == []


def test_an_entry_ends_on_its_date() -> None:
    assert list(entry_problems([ENTRY], TODAY)) == []
    assert list(entry_problems([ENTRY], dt.date(2026, 6, 30))) == []
    assert len(list(entry_problems([ENTRY], dt.date(2026, 7, 1)))) == 1


@pytest.mark.parametrize("part", sorted(ENTRY))
def test_an_entry_needs_every_part(part: str) -> None:
    assert len(list(entry_problems([{**ENTRY, part: ""}], TODAY))) == 1
    without = {key: value for key, value in ENTRY.items() if key != part}
    assert len(list(entry_problems([without], TODAY))) == 1


def test_an_empty_report_is_clean() -> None:
    assert judge({"results": None}, []) == ([], [])
