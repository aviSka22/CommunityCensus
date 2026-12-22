"""The steps of the smoke load, and what their numbers mean. Nothing here needs Locust."""

from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from typing import Any

from tools.synthetic.format1_records import Record

PHONES = 50
BATCH = 20
LIMIT_MS = 1000


@dataclass(frozen=True, slots=True)
class Step:
    """So many records a second for so long, in batches that are due at even times."""

    rate: int
    seconds: int

    @property
    def name(self) -> str:
        return f"{self.rate} records a second"

    @property
    def batches(self) -> int:
        return self.rate * self.seconds // BATCH

    def due(self) -> Iterator[float]:
        """The moment of each batch, in seconds from the beginning of the step."""
        return (number * BATCH / self.rate for number in range(self.batches))


# The level that must hold (PA-49), and what is tried after it until a step does not hold.
REQUIRED = Step(rate=20, seconds=120)
HIGHER = tuple(Step(rate, seconds=20) for rate in (40, 80, 160, 320, 640, 1280, 2560))


@dataclass(frozen=True, slots=True)
class Result:
    """What came of a step. The time of an answer counts from the moment its batch was due."""

    step: Step
    answers: int
    errors: int
    median_ms: float
    p95_ms: float
    slowest_ms: float
    # From the beginning of the step to its last answer.
    seconds: float

    @property
    def held(self) -> bool:
        """Every batch was answered well, and 95 in 100 of them within the second."""
        return self.answers == self.step.batches and not self.errors and self.p95_ms < LIMIT_MS

    @property
    def reached(self) -> float:
        """Records stored a second. Below the step's rate when the server could not keep up."""
        return (self.answers - self.errors) * BATCH / max(self.seconds, self.step.seconds)


def fault_of(records: Sequence[Record], answer: dict[str, Any]) -> str | None:
    """What is wrong with the answer to a batch, or nothing. In codes, never with a value."""
    items = answer["items"]
    if len(items) != len(records):
        return "not one answer for each record"
    for record, item in zip(records, items, strict=True):
        if item["answer"] != "received":
            return f"{item['answer']} {item.get('reason', '')}"
        receipt = item["receipt"]
        given = receipt["record_id"], receipt["rev"], receipt["payload_hash"]
        if given != (str(record.record_id), record.rev, record.payload_hash):
            return "the receipt of something else"
    return None


def report(results: Sequence[Result]) -> str:
    """The results in Markdown, for the summary of a CI run."""
    required = results[0]
    held = [result.step.rate for result in results if result.held]
    reached = max(result.reached for result in results)
    return f"""### Smoke load

{PHONES} synthetic phones, batches of {BATCH}, one server process. The time of an answer counts
from the moment its batch was due.

| Records a second | For | Batches | Errors | Median | 95 in 100 | Slowest | Reached | Held |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
{"\n".join(_row(result) for result in results)}

- Required, {required.step.name} for {required.step.seconds} seconds: \
{"held" if required.held else "NOT HELD"}.
- Highest rate that held: {held[-1] if held else "none"}. Highest reached: {reached:.0f}. \
Recorded, not required.
"""


def _row(result: Result) -> str:
    return (
        f"| {result.step.rate} | {result.step.seconds} s | {result.answers} | {result.errors} "
        f"| {result.median_ms:.0f} ms | {result.p95_ms:.0f} ms | {result.slowest_ms:.0f} ms "
        f"| {result.reached:.0f} | {'yes' if result.held else 'no'} |"
    )
