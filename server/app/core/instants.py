"""How a moment is written into something that is hashed, and what a day is in India."""

from datetime import UTC, date, datetime, timedelta, timezone

# India has one time and no summer time.
INDIAN_TIME = timezone(timedelta(hours=5, minutes=30))


def as_utc_text(moment: datetime) -> str:
    """UTC with six decimals: ``2026-01-31T18:30:00.000000Z``."""
    if moment.tzinfo is None:
        raise ValueError("a moment without a time zone says nothing")
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def indian_day(moment: datetime) -> date:
    """The day in India. A phone's clock can stand in the last hours that a date can have."""
    try:
        return moment.astimezone(INDIAN_TIME).date()
    except OverflowError:
        return date.max
