"""The one place that writes an audit row."""

import json
import uuid
from collections.abc import Mapping
from typing import Literal

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import current_actor
from app.core.audit.actions import ACTIONS, is_code
from app.core.db import share_audit_lock
from app.core.request_id import current_request_id

type Outcome = Literal["ok", "refused", "failed"]
type Subject = tuple[str, uuid.UUID]

_INSERT = text("""
    INSERT INTO audit_event
        (actor_type, actor_id, actor_label, action, subject_type, subject_id,
         device_id, request_id, outcome, reason_code, detail)
    VALUES
        (:actor_type, :actor_id, :actor_label, :action, :subject_type, :subject_id,
         :device_id, :request_id, :outcome, :reason_code, CAST(:detail AS jsonb))
""")


def write(
    db: Session,
    action: str,
    *,
    subject: Subject | None = None,
    outcome: Outcome = "ok",
    reason_code: str | None = None,
    detail: Mapping[str, object] | None = None,
) -> None:
    """Write one row in the caller's transaction, for the current actor.

    Raises for an undeclared action or detail key and for a value of another kind than the one
    declared. The message names the key and never holds the value.
    """
    given = dict(detail or {})
    declared = ACTIONS[action].detail
    for key, value in given.items():
        if key not in declared:
            raise ValueError(f"the audit action {action} declares no detail key {key}")
        if not declared[key].fits(value):
            raise ValueError(f"the audit detail {action} {key} is not a {declared[key].value}")
    if reason_code is not None and not is_code(reason_code):
        raise ValueError(f"the reason of the audit action {action} is not a code")
    subject_type, subject_id = subject or (None, None)
    if subject_type is not None and not is_code(subject_type):
        raise ValueError(f"the subject type of the audit action {action} is not a code")

    actor = current_actor()
    share_audit_lock(db)
    db.execute(
        _INSERT,
        {
            "actor_type": actor.type,
            "actor_id": actor.id,
            "actor_label": actor.label,
            "action": action,
            "subject_type": subject_type,
            "subject_id": subject_id,
            "device_id": actor.device_id,
            "request_id": current_request_id() or None,
            "outcome": outcome,
            "reason_code": reason_code,
            "detail": json.dumps(given, default=str) if given else None,
        },
    )
