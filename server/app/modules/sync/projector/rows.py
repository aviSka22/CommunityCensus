"""What goes into the projector and what comes out of it."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, fields
from datetime import UTC, date, datetime
from uuid import UUID

from app.modules.sync.format1 import Answers

type Json = str | int | float | Sequence[Json] | Mapping[str, Json] | None

# The ledger event that every row made here belongs to.
RECEIVED = "submission.received"


@dataclass(frozen=True, slots=True)
class Arrival:
    """What the stored submission says beside its bytes."""

    record_id: UUID
    rev: int
    member_id: UUID
    device_id: UUID
    received_at: datetime
    ledger_no: int
    hold_reason: str | None


@dataclass(frozen=True, slots=True)
class Point:
    """A place in whole microdegrees."""

    lat_ud: int
    lon_ud: int


@dataclass(frozen=True, slots=True, kw_only=True)
class HouseholdRow:
    """A row of ``household``, column by column. What has no default no row may leave empty."""

    id: UUID
    reference: str | None = None
    status: str
    hold_reason: str | None = None
    version: int
    village_id: UUID | None = None
    hobli_id: UUID | None = None
    taluk_id: UUID | None = None
    district_id: UUID | None = None
    sub_community: str | None = None
    sub_community_other: str | None = None
    head_name: str | None = None
    name_key: str | None = None
    mobile: str | None = None
    ration_card_type: str | None = None
    income_band: str | None = None
    house_tenure: str | None = None
    house_type: str | None = None
    land_band: str | None = None
    location: Point | None = None
    location_accuracy: int | None = None
    location_reason: str | None = None
    location_at: datetime | None = None
    collected_by: UUID
    device_id: UUID
    organisation_id: UUID | None = None
    collected_at: datetime | None = None
    received_at: datetime
    consent_at: datetime | None = None
    consent_notice_version: int | None = None
    consent_contact: bool | None = None
    respondent_person_id: UUID | None = None
    form_version: int | None = None
    added_answers: Answers | None = None
    ledger_no: int
    flags: tuple[str, ...] = ()
    at_home: bool | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class PersonRow:
    """A row of ``person``, column by column."""

    id: UUID
    household_id: UUID
    position: int
    status: str
    version: int
    name: str | None = None
    name_key: str | None = None
    relation: str | None = None
    gender: str | None = None
    lives_where: str | None = None
    marital_status: str | None = None
    education: str | None = None
    studying: str | None = None
    study_class: str | None = None
    work: str | None = None
    birth_date: date | None = None
    age_stated: int | None = None
    mobile: str | None = None
    added_answers: Answers | None = None


@dataclass(frozen=True, slots=True)
class Projection:
    """The rows that one arrival makes. Each is also kept as it is here, as a version (``data``)."""

    household: HouseholdRow
    persons: tuple[PersonRow, ...] = ()


def as_data(row: HouseholdRow | PersonRow) -> dict[str, Json]:
    """The whole row by column, as its version keeps it. PostgreSQL reads the row back from it."""
    return {column.name: _as_json(getattr(row, column.name)) for column in fields(row)}


def _as_json(value: str | int | UUID | date | Point | tuple[str, ...] | Answers | None) -> Json:
    match value:
        case Point():
            # GeoJSON, which names the longitude first.
            return {"type": "Point", "coordinates": [value.lon_ud / 10**6, value.lat_ud / 10**6]}
        case datetime():
            return value.astimezone(UTC).isoformat()
        case date():
            return value.isoformat()
        case UUID():
            return str(value)
        case tuple():
            return list(value)
        case _:
            return value
