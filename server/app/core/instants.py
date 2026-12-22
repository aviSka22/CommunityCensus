"""The one way in which a moment is written into something that is hashed."""

from datetime import UTC, datetime


def as_utc_text(moment: datetime) -> str:
    """UTC with six decimals: ``2026-01-31T18:30:00.000000Z``."""
    if moment.tzinfo is None:
        raise ValueError("a moment without a time zone says nothing")
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
