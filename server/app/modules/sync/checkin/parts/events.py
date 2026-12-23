"""What a phone reports once and the technical team has to look at. Never replaced (PA-32)."""

import json
import uuid

from pydantic import BaseModel, Field
from sqlalchemy import text

from app.modules.sync.checkin.part import CheckIn, Part

_ADD = text("""
    INSERT INTO phone_event (id, member_id, device_id, received_at, kind, detail)
    SELECT event_id, :member_id, :device_id, now(), kind, detail
    FROM jsonb_to_recordset(CAST(:events AS jsonb))
        AS event (event_id uuid, kind text, detail jsonb)
    ON CONFLICT (id) DO NOTHING
""")


class EventsKept(BaseModel):
    events_ack: list[uuid.UUID] = Field(
        description="Those that the server holds. The phone goes on sending any other"
    )


def _settle(check_in: CheckIn) -> EventsKept:
    events = check_in.report.events
    if events:
        check_in.db.execute(
            _ADD,
            {
                "member_id": check_in.uploader.member_id,
                "device_id": check_in.uploader.device_id,
                "events": json.dumps([event.model_dump(mode="json") for event in events]),
            },
        )
    return EventsKept(events_ack=[event.event_id for event in events])


PART = Part(EventsKept, _settle, on_credential=True)
