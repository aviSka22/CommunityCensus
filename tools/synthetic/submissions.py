"""Store synthetic households as submissions, each through the ledger service.

They stand in for what a phone sends until the sync route exists (S08).
"""

import hashlib
import uuid

from sqlalchemy import Engine, text

from app.core.actor import Actor
from app.core.db import transaction
from app.modules.ledger import append
from tools.synthetic.generator import as_line, make_household

_PHONE = text("""
    WITH known AS (INSERT INTO member (id) VALUES (:member_id) ON CONFLICT DO NOTHING)
    INSERT INTO device (id, member_id) VALUES (:device_id, :member_id) ON CONFLICT DO NOTHING
""")
_SUBMISSION = text("""
    INSERT INTO submission
        (record_id, rev, payload, payload_hash, device_id, member_id, received_at, ledger_no)
    VALUES
        (:record_id, 1, :payload, :payload_hash, :device_id, :member_id, :received_at, :ledger_no)
""")


def phone_of(seed: int) -> Actor:
    """The one synthetic member, with one phone, who collected every household of a seed."""
    member, device = (uuid.uuid5(uuid.NAMESPACE_OID, f"{seed}:{kind}") for kind in ("m", "d"))
    return Actor("member", id=member, device_id=device)


def append_submissions(engine: Engine, seed: int, count: int, start: int = 0) -> list[int]:
    """One transaction for each household, as the sync route will do it. Gives the numbers."""
    phone = phone_of(seed)
    with transaction(engine) as db:
        db.execute(_PHONE, {"member_id": phone.id, "device_id": phone.device_id})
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
                _SUBMISSION,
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
