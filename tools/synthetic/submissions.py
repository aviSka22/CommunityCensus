"""Store synthetic households as submissions, each through the ledger service and nothing else.

For the tests of the ledger, the audit trail and the backups, which need many entries and no
register. What a phone sends goes through the sync route instead (``tests/sync``).
"""

import hashlib
import uuid

from sqlalchemy import Engine, TextClause, text

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.ledger import append
from tools.synthetic.generator import as_line, make_household
from tools.synthetic.members import add_member

SUBMISSION = text("""
    INSERT INTO submission
        (record_id, rev, payload, payload_hash, device_id, member_id, received_at, ledger_no,
         auth_mode)
    VALUES
        (:record_id, 1, :payload, :payload_hash, :device_id, :member_id, :received_at, :ledger_no,
         'session')
""")


def phone_of(seed: int) -> Actor:
    """The one synthetic member, with one phone, who collected every household of a seed."""
    member, device = _ids_of(seed)
    return Actor("member", id=member, device_id=device)


def _ids_of(seed: int) -> tuple[uuid.UUID, uuid.UUID]:
    return (
        uuid.uuid5(uuid.NAMESPACE_OID, f"{seed}:m"),
        uuid.uuid5(uuid.NAMESPACE_OID, f"{seed}:d"),
    )


def append_submissions(
    engine: Engine, seed: int, count: int, start: int = 0, statement: TextClause = SUBMISSION
) -> list[int]:
    """One transaction for each household, as the sync route does it. Gives the numbers.

    ``statement`` is for a database at an older revision, whose table has fewer columns.
    """
    member, device = _ids_of(seed)
    phone = Actor("member", id=member, device_id=device)
    with transaction(engine) as db:
        add_member(db, member, phone=device)
    numbers = []
    for number in range(start, start + count):
        household = make_household(seed, number)
        payload = as_line(household).rstrip(b"\n")
        payload_hash = hashlib.sha256(payload).hexdigest()
        record_id = uuid.UUID(household.household_id)
        with transaction(engine) as db:
            entry = append(
                db,
                "submission.received",
                subject_id=record_id,
                content_hash=payload_hash,
                actor=phone,
            )
            db.execute(
                statement,
                {
                    "record_id": record_id,
                    "payload": payload,
                    "payload_hash": payload_hash,
                    "device_id": phone.device_id,
                    "member_id": phone.id,
                    "received_at": entry.at,
                    "ledger_no": entry.ledger_no,
                },
            )
        numbers.append(entry.ledger_no)
    return numbers
