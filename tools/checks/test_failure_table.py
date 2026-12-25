"""The check of the failure table, on the list as it is and on lists and reports with a fault."""

import json
from html import escape
from pathlib import Path

import pytest

from tools.checks.failure_table import (
    PLAN,
    Row,
    cases,
    known_stages,
    problems_of_rows,
    problems_of_tests,
    read_rows,
)

REPORTS = Path(__file__).with_name("fixtures") / "results"
IN_PLAN = PLAN.read_text("utf-8")
ROWS = read_rows()
# What goes wrong while households are sent (S16, criterion 13).
SENDING = {
    "Network drops or switches during upload",
    "The same batch is sent twice",
    "The server is down",
    "The server commits but the reply is lost",
    "The phone restarts or the battery dies",
    "The phone’s clock is wrong",  # noqa: RUF001 - the plan writes it so
}


def of_plan(rows: list[Row]) -> list[str]:
    return list(problems_of_rows(rows, IN_PLAN, known_stages()))


def test_each_row_of_the_plan_has_a_test_or_a_stage() -> None:
    assert of_plan(ROWS) == []
    assert len(cases(IN_PLAN)) == len(ROWS) == 15


def test_each_trouble_of_the_sending_has_a_test_against_the_real_server() -> None:
    assert {row["case"] for row in ROWS if row.get("run")} >= SENDING


@pytest.mark.parametrize(
    ("rows", "wrong"),
    [
        (ROWS[1:], ["App crashes during a form: no row in the list"]),
        (
            [{**ROWS[0], "case": "App crashes"}, *ROWS[1:]],
            [
                "App crashes during a form: no row in the list",
                "App crashes: no such row in the plan",
            ],
        ),
        ([*ROWS[1:], ROWS[0]], ["the rows are not in the plan's order"]),
        (
            [{"case": ROWS[0]["case"]}, *ROWS[1:]],
            ["App crashes during a form: neither a test nor a stage"],
        ),
        (
            [{"case": ROWS[0]["case"], "app": [], "stages": {}}, *ROWS[1:]],
            ["App crashes during a form: neither a test nor a stage"],
        ),
        (
            [{**ROWS[0], "phone": ["a flow"]}, *ROWS[1:]],
            ["App crashes during a form: unknown word phone"],
        ),
        (
            [{**ROWS[0], "stages": {"S99": "a flow"}}, *ROWS[1:]],
            ["App crashes during a form: there is no stage S99"],
        ),
        (
            [{**ROWS[0], "stages": {"S13": None}}, *ROWS[1:]],
            ["App crashes during a form: S13 says nothing"],
        ),
    ],
)
def test_a_list_with_a_fault_does_not_pass(rows: list[Row], wrong: list[str]) -> None:
    assert of_plan(rows) == wrong


def test_a_plan_that_cannot_be_read_does_not_pass() -> None:
    assert list(problems_of_rows([], "**Failure cases**\n", set())) == [
        "the plan has no table of failure cases that this check can read"
    ]


# Three small reports, as Node (with results.ts), pytest and Jest wrote them.
PASSED = {
    "run": ["plain"],
    "server": ["tests/sync/test_sample.py::test_plain"],
    "app": ["src/storage/sample.test.ts::a group is one", "src/storage/sample.test.ts::a gr"],
}
NOT_PASSED = {
    "run": ["with-parts", "fails-after-its-parts", "left-out"],
    "server": [
        "tests/sync/test_sample.py::test_with_values",
        "tests/sync/test_sample.py::test_left_out",
    ],
    "app": ["src/storage/sample.test.ts::a value of", "src/storage/sample.test.ts::left out"],
}
UNKNOWN = {
    "run": ["plai", "and-more"],
    "server": ["tests/sync/test_sample.py::test_pla", "tests/sync/test_other.py::test_plain"],
    "app": ["src/storage/other.test.ts::a group is one", "src/storage/sample.test.ts::group is"],
}


def test_what_passed_is_found_in_each_report() -> None:
    assert list(problems_of_tests([{"case": "A case", **PASSED}], REPORTS)) == []


@pytest.mark.parametrize(
    ("named", "what"), [(NOT_PASSED, "did not pass"), (UNKNOWN, "no such test has run")]
)
def test_what_did_not_pass_or_did_not_run_is_told(named: dict[str, list[str]], what: str) -> None:
    rows = [{"case": "A", **PASSED}, {"case": "B", **named}]
    assert list(problems_of_tests(rows, REPORTS)) == [
        f"B: {suite} {name}: {what}" for suite, names in named.items() for name in names
    ]


def test_a_report_that_is_not_there_does_not_pass(tmp_path: Path) -> None:
    assert list(problems_of_tests([{"case": "A case", "run": ["plain"]}], tmp_path)) == [
        "A case: run plain: there is no report run.json"
    ]


def test_the_parts_of_the_app_are_read_together_and_one_that_is_gone_is_missed(
    tmp_path: Path,
) -> None:
    kept, gone = "src/a.test.ts::is kept", "src/b.test.ts::is gone"
    rows = [{"case": "A case", "app": [kept, gone]}]
    for part, test in ((1, kept), (2, gone)):
        write_reports(tmp_path, {("app", test): True})
        (tmp_path / "app.json").rename(tmp_path / f"app-{part}.json")
    assert list(problems_of_tests(rows, tmp_path)) == []
    (tmp_path / "app-2.json").unlink()
    assert list(problems_of_tests(rows, tmp_path)) == [f"A case: app {gone}: no such test has run"]


def test_the_list_as_it_is_passes_where_all_have_passed(tmp_path: Path) -> None:
    """And with any one of its tests failing it does not."""
    named = [(suite, name) for row in ROWS for suite in PASSED for name in row.get(suite) or []]
    assert len(named) > 15
    for broken in [None, *named]:
        passes = {test: test != broken for test in named}
        write_reports(tmp_path, passes)
        found = list(problems_of_tests(ROWS, tmp_path))
        assert bool(found) is (broken is not None)
        assert all(problem.endswith("did not pass") for problem in found)


def write_reports(folder: Path, passes: dict[tuple[str, str], bool]) -> None:
    run = [
        {"name": name, "passed": passed}
        for (suite, name), passed in passes.items()
        if suite == "run"
    ]
    (folder / "run.json").write_text(json.dumps(run), "utf-8")
    tests = [
        f'<testcase classname="{escape(file.removesuffix(".py").replace("/", "."))}"'
        f' name="{escape(name)}">{"" if passed else "<failure/>"}</testcase>'
        for (suite, test), passed in passes.items()
        if suite == "server"
        for file, name in [test.split("::")]
    ]
    (folder / "server.xml").write_text(f"<testsuites>{''.join(tests)}</testsuites>", "utf-8")
    files = [
        {
            "name": f"/anywhere/apps/mobile/{file}",
            "assertionResults": [{"fullName": name, "status": "passed" if passed else "failed"}],
        }
        for (suite, test), passed in passes.items()
        if suite == "app"
        for file, name in [test.split("::")]
    ]
    (folder / "app.json").write_text(json.dumps({"testResults": files}), "utf-8")
