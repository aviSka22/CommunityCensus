"""The projector: the one way from stored bytes to rows of the register and its history.

What makes the rows is pure, so a rebuild from the stored submissions gives the same rows (S43).
``write`` alone touches the database.
"""

from app.modules.sync.format1 import UnreadableRecord
from app.modules.sync.projector.registry import (
    Named,
    Parsed,
    named_in,
    parse,
    project,
    project_unreadable,
)
from app.modules.sync.projector.rows import Arrival, Projection
from app.modules.sync.projector.write import let_in, write

__all__ = [
    "Arrival",
    "Named",
    "Parsed",
    "Projection",
    "UnreadableRecord",
    "let_in",
    "named_in",
    "parse",
    "project",
    "project_unreadable",
    "write",
]
