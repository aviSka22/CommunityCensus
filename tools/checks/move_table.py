"""Whether the moves that the phone allows are those of the protocol's table."""

import re

STATES = ("Draft", "Saved", "Sending", "Received", "Held", "Secured", "Trimmed")
NOWHERE = "(none)"

type Move = tuple[str, str]

# In the document: the header of the one table of moves, and a row of it.
HEADER = re.compile(r"^\| From \| To \| Trigger \|", re.MULTILINE)
CELLS = re.compile(r"^\| ([^|]+) \| ([^|]+) \|")
# In the code: the whole list, and a move of it.
LIST = re.compile(
    r"^export const MOVES: readonly Move\[\] = \[\n(.*?)^\];$", re.MULTILINE | re.DOTALL
)
ROW = re.compile(r"  \{ from: (?:null|'([a-z]+)'), to: '([a-z]+)', by: \[.*\], trigger: '.*' \},")


class UnreadableError(Exception):
    """The document or the code is not written as this check knows it."""


def documented(protocol: str) -> list[Move]:
    """The moves of the table, with one of its own for each state that a row begins from."""
    _, *tables = HEADER.split(protocol)
    if len(tables) != 1:
        raise UnreadableError(f"the protocol has {len(tables)} tables of moves, not 1")
    # The first two lines are the rest of the header and the line under it.
    rows = tables[0].splitlines()[2:]
    moves = []
    for row in rows:
        if not row.startswith("|"):
            break
        cells = CELLS.match(row)
        if cells is None:
            raise UnreadableError(f"the protocol has a row that nobody can read: {row}")
        begins = re.split(r", | or ", cells[1])
        moves += [(begin, cells[2]) for begin in begins]
    return moves


def allowed(code: str) -> list[Move]:
    """The moves of the list in the app, in the words of the document."""
    found = LIST.search(code)
    if found is None:
        raise UnreadableError("moves.ts has no list of moves")
    moves = []
    for line in found[1].splitlines():
        row = ROW.fullmatch(line)
        if row is None:
            raise UnreadableError(f"moves.ts has a line that is no move: {line.strip()}")
        moves.append((row[1].capitalize() if row[1] else NOWHERE, row[2].capitalize()))
    return moves


def problems(protocol: str, code: str) -> list[str]:
    """What is wrong. Every difference is named, in the direction that it goes."""
    try:
        sides = {"the protocol": documented(protocol), "moves.ts": allowed(code)}
    except UnreadableError as error:
        return [str(error)]
    found = []
    for name, moves in sides.items():
        known = {(begin, end) for begin in (NOWHERE, *STATES) for end in STATES}
        found += [
            f"{name} has a move between states that there are not: {begin} to {end}"
            for begin, end in moves
            if (begin, end) not in known
        ]
        found += [
            f"{name} has {begin} to {end} more than once"
            for begin, end in dict.fromkeys(moves)
            if moves.count((begin, end)) > 1
        ]
    (plan, planned), (app, made) = sides.items()
    for name, moves, other, others in ((plan, planned, app, made), (app, made, plan, planned)):
        found += [
            f"{name} has {begin} to {end}, and {other} does not"
            for begin, end in moves
            if (begin, end) not in others
        ]
    if not found and planned != made:
        found.append("the moves are the same, but moves.ts has them in another order")
    return found
