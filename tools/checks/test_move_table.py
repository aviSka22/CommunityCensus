"""The check of the phone's moves against the protocol, on both as they are and with differences."""

from pathlib import Path

import pytest

from tools.checks.move_table import allowed, documented, problems

ROOT = Path(__file__).resolve().parents[2]
PROTOCOL = (ROOT / "docs/architecture/sync-protocol.md").read_text("utf-8")
CODE = (ROOT / "apps/mobile/src/services/record-store/moves.ts").read_text("utf-8")


def changed(text: str, old: str, new: str) -> str:
    assert text.count(old) == 1
    return text.replace(old, new)


def test_the_phone_allows_the_moves_of_the_protocol() -> None:
    assert problems(PROTOCOL, CODE) == []
    assert len(allowed(CODE)) == 14


def test_a_row_for_several_states_is_a_move_from_each() -> None:
    assert documented(PROTOCOL)[-3:] == [
        ("Received", "Saved"),
        ("Held", "Saved"),
        ("Secured", "Saved"),
    ]


SECURED_TO_TRIMMED = "  { from: 'secured', to: 'trimmed',"


@pytest.mark.parametrize(
    ("old", "new", "wrong"),
    [
        (
            SECURED_TO_TRIMMED,
            "  { from: 'received', to: 'trimmed',",
            [
                "the protocol has Secured to Trimmed, and moves.ts does not",
                "moves.ts has Received to Trimmed, and the protocol does not",
            ],
        ),
        (
            SECURED_TO_TRIMMED,
            "  { from: 'saved', to: 'saved',",
            [
                "moves.ts has Saved to Saved more than once",
                "the protocol has Secured to Trimmed, and moves.ts does not",
            ],
        ),
        (
            SECURED_TO_TRIMMED,
            "  { from: 'secured', to: 'erased',",
            [
                "moves.ts has a move between states that there are not: Secured to Erased",
                "the protocol has Secured to Trimmed, and moves.ts does not",
                "moves.ts has Secured to Erased, and the protocol does not",
            ],
        ),
        (
            "export const MOVES: readonly Move[] = [\n",
            "export const MOVES: readonly Move[] = [\n  ...OTHERS,\n",
            ["moves.ts has a line that is no move: ...OTHERS,"],
        ),
        ("export const MOVES", "const HIDDEN", ["moves.ts has no list of moves"]),
    ],
)
def test_a_difference_in_the_app_is_found(old: str, new: str, wrong: list[str]) -> None:
    assert problems(PROTOCOL, changed(CODE, old, new)) == wrong


@pytest.mark.parametrize(
    ("old", "new", "wrong"),
    [
        (
            "| Received, Held or Secured | Saved |",
            "| Received or Held | Saved |",
            ["moves.ts has Secured to Saved, and the protocol does not"],
        ),
        (
            "| Held | Received |",
            "| Held or Trimmed | Received |",
            ["the protocol has Trimmed to Received, and moves.ts does not"],
        ),
        (
            "| From | To | Trigger |",
            "| Begin | End | Trigger |",
            ["the protocol has 0 tables of moves, not 1"],
        ),
        (
            "| Held | Received |",
            "|Held|Received|",
            ["the protocol has a row that nobody can read"],
        ),
        (
            "| Held | Received |",
            "| Held | Sent |",
            [
                "the protocol has a move between states that there are not: Held to Sent",
                "the protocol has Held to Sent, and moves.ts does not",
                "moves.ts has Held to Received, and the protocol does not",
            ],
        ),
    ],
)
def test_a_difference_in_the_protocol_is_found(old: str, new: str, wrong: list[str]) -> None:
    found = problems(changed(PROTOCOL, old, new), CODE)
    assert len(found) == len(wrong)
    assert all(said.startswith(start) for said, start in zip(found, wrong, strict=True))


def test_the_same_moves_in_another_order_are_named() -> None:
    lines = CODE.splitlines(keepends=True)
    first = next(at for at, line in enumerate(lines) if "to: 'draft'" in line)
    lines[first], lines[first + 1] = lines[first + 1], lines[first]
    assert problems(PROTOCOL, "".join(lines)) == [
        "the moves are the same, but moves.ts has them in another order"
    ]
