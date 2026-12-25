"""What a part of a check-in is, and what it may look at."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from functools import cached_property

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.instants import as_utc_text
from app.core.settings import ConfigTable
from app.modules.sync.checkin.report import CheckinReport
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.resolver import Uploader
from app.modules.sync.status_events import Position

_LEDGER = text("SELECT epoch, last_no, clock_timestamp() AS now FROM ledger_head WHERE id = 1")


@dataclass(frozen=True, slots=True)
class Ledger:
    """Where the ledger stood when the answer was put together, and the server's time then."""

    head: Position
    now: datetime

    @property
    def server_time(self) -> str:
        """As the signed held list says it too."""
        return as_utc_text(self.now)


@dataclass(frozen=True)
class CheckIn:
    """One check-in, as each of its parts sees it."""

    db: Session
    uploader: Uploader
    report: CheckinReport
    config: ConfigTable
    signer: ReceiptSigner

    @cached_property
    def ledger(self) -> Ledger:
        """Read once, by the first part that asks. What writes to the ledger comes before that."""
        row = self.db.execute(_LEDGER).one()
        return Ledger(Position(row.epoch, row.last_no), row.now)


@dataclass(frozen=True, slots=True)
class Part:
    """One matter of a check-in: it takes what the phone says of it, and answers.

    fields: what it adds to the answer. In a part that is not always asked each of them is None by
        default, which says that the phone was not told.
    settle: does the work. What it does not set is left out of the answer.
    on_credential: whether a phone gets it that shows nothing but its upload credential. Such a
        phone may send and be told what to keep or send again. It may read nothing else.
    """

    fields: type[BaseModel]
    settle: Callable[[CheckIn], BaseModel]
    on_credential: bool = False
