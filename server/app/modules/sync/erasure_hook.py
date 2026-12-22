"""Records that were erased on the server, which a phone may still send."""

import uuid

from sqlalchemy.orm import Session

from app.modules.sync.receipts import Receipt


def erased_receipt(_db: Session, _record_id: uuid.UUID) -> Receipt | None:
    """The receipt of an erased record, so that its phone stops sending it and nothing is stored.

    None means not erased. S39 brings the list; until then no record is on it.
    """
    return None
