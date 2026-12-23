"""The server's time, and the epoch of its ledger."""

from pydantic import BaseModel, Field

from app.modules.sync.checkin.part import CheckIn, Part


class Clock(BaseModel):
    server_time: str = Field(
        description="UTC with six decimals. The signed held list of this answer has the same",
        examples=["2026-01-31T18:30:00.000000Z"],
    )
    ledger_epoch: int = Field(
        description="A phone never takes it over: only resend instructions raise its own"
    )


def _settle(check_in: CheckIn) -> Clock:
    ledger = check_in.ledger
    return Clock(server_time=ledger.server_time, ledger_epoch=ledger.head.epoch)


PART = Part(Clock, _settle, on_credential=True)
