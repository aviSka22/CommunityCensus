"""The numbers of the server by which the phone goes."""

from pydantic import BaseModel, Field

from app.modules.sync.checkin.part import CheckIn, Part


class Limits(BaseModel):
    trim_cap: int | None = Field(
        default=None, description="Most households that `trim_due` may name. Never below 500"
    )
    trim_days: int | None = Field(
        default=None,
        description="Days of server time from Secured until a household is due to be trimmed. "
        "Never below 7",
    )


def _settle(check_in: CheckIn) -> Limits:
    return Limits(
        trim_cap=check_in.config.integer("checkin.trim_cap"),
        trim_days=check_in.config.integer("checkin.trim_days"),
    )


PART = Part(Limits, _settle)
