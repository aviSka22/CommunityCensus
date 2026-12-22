"""What the steps of the smoke load ask, and when one of them holds."""

from dataclasses import replace
from itertools import pairwise
from typing import Any
from uuid import UUID

import pytest

from tools.load.steps import BATCH, HIGHER, REQUIRED, Result, Step, fault_of, report
from tools.synthetic.format1_records import Phone, Record, format1_records

GOOD = Result(REQUIRED, 120, 0, median_ms=40, p95_ms=999, slowest_ms=2500, seconds=119.1)


def test_the_required_level_is_that_of_the_plan() -> None:
    assert (REQUIRED.rate, REQUIRED.seconds, BATCH) == (20, 120, 20)
    assert REQUIRED.batches * BATCH == 2400


def test_batches_are_due_at_even_times_until_the_step_is_over() -> None:
    for step in (REQUIRED, *HIGHER):
        due = list(step.due())
        assert len(due) == step.batches == step.rate * step.seconds / BATCH
        assert due[0] == 0
        assert due[-1] < step.seconds
        between = [after - before for before, after in pairwise(due)]
        assert between == pytest.approx([BATCH / step.rate] * len(between))


def test_the_rate_rises() -> None:
    assert all(after.rate > before.rate for before, after in pairwise((REQUIRED, *HIGHER)))


@pytest.mark.parametrize(
    ("changed", "held"),
    [
        ({}, True),
        ({"p95_ms": 1000}, False),
        ({"errors": 1}, False),
        # A phone stopped with an error of its own: its batch was never answered.
        ({"answers": 119}, False),
    ],
)
def test_a_step_holds_only_when_everything_is_right(changed: dict[str, Any], held: bool) -> None:
    assert replace(GOOD, **changed).held is held


def test_what_was_reached_counts_only_stored_records_and_the_time_it_took() -> None:
    step = Step(rate=200, seconds=20)
    in_time = replace(GOOD, step=step, answers=200, seconds=19.95)
    assert in_time.reached == 200
    assert replace(in_time, seconds=40.0).reached == 100
    assert replace(in_time, errors=100).reached == 100


def test_the_report_says_whether_the_required_level_held() -> None:
    good = report([GOOD, replace(GOOD, step=HIGHER[0], answers=40), replace(GOOD, step=HIGHER[1])])
    assert "Required, 20 records a second for 120 seconds: held." in good
    assert "Highest rate that held: 40." in good
    assert good.count("| yes |") == 2
    assert good.count("| no |") == 1
    bad = report([replace(GOOD, errors=1)])
    assert "Required, 20 records a second for 120 seconds: NOT HELD." in bad
    assert "Highest rate that held: none." in bad


@pytest.fixture
def records() -> list[Record]:
    return list(format1_records(2, 1, Phone(UUID(int=1), UUID(int=2), "K7FM")))


def right_answer(records: list[Record]) -> dict[str, Any]:
    receipts = [
        {"record_id": str(one.record_id), "rev": one.rev, "payload_hash": one.payload_hash}
        for one in records
    ]
    return {"items": [{"answer": "received", "receipt": one} for one in receipts]}


def test_an_answer_is_right_only_with_a_receipt_for_each_record(records: list[Record]) -> None:
    assert fault_of(records, right_answer(records)) is None
    assert fault_of(records, {"items": right_answer(records)["items"][:1]}) is not None
    assert fault_of(records, {"items": right_answer(records)["items"][::-1]}) is not None


@pytest.mark.parametrize(
    ("answer", "reason"),
    [("try_later", "busy"), ("held", "no_live_sign_in")],
)
def test_every_answer_but_received_is_a_fault(
    records: list[Record], answer: str, reason: str
) -> None:
    given = right_answer(records)
    given["items"][1] |= {"answer": answer, "reason": reason}
    assert fault_of(records, given) == f"{answer} {reason}"
    given["items"][1] = {"answer": "already_held"}
    assert fault_of(records, given) == "already_held "


@pytest.mark.parametrize("field", ["record_id", "rev", "payload_hash"])
def test_a_receipt_of_something_else_is_a_fault(records: list[Record], field: str) -> None:
    given = right_answer(records)
    given["items"][0]["receipt"][field] = 0
    assert fault_of(records, given) == "the receipt of something else"
