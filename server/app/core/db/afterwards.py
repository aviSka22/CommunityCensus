"""What stays of a request that is taken back.

An error undoes all that its request wrote, and frees its repeat key for the next try. A used-up
challenge and the audit row of a refusal have to stay all the same, so they are written after it,
in a transaction of their own.
"""

import logging
from collections.abc import Callable

from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.db.engine import transaction

type Write = Callable[[Session], object]

_logger = logging.getLogger("app.db")
_WRITES = "if_taken_back"


def if_taken_back(db: Session, write: Write) -> None:
    """Write this when the work of this session is not committed. Otherwise it is forgotten."""
    db.info.setdefault(_WRITES, []).append(write)


def take_back(engine: Engine, db: Session) -> None:
    """Undo the work of this session, then write what stays. If that fails, the error stands."""
    # Before the next transaction begins: a request never holds two connections.
    db.close()
    writes: list[Write] = db.info.pop(_WRITES, [])
    if not writes:
        return
    try:
        with transaction(engine) as own:
            for write in writes:
                write(own)
    except SQLAlchemyError:
        _logger.exception("refusal_not_recorded")
