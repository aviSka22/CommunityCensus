"""A member's own households, as the server has them: for a phone that no longer does (S18)."""

import uuid
from dataclasses import asdict, dataclass
from datetime import UTC, date, datetime
from typing import Annotated, Literal, Self

from fastapi import Query, Request
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import text

from app.core.errors import ApiError, ErrorResponse
from app.core.instants import INDIAN_TIME, as_utc_text
from app.core.routes import OR_BAD_LIMIT, Db, declare, gated_router

router = gated_router("/me", "me")

_TOTAL = text("SELECT count(*) FROM household WHERE collected_by = :member_id")
# Of a household that could not be read nobody knows when it was collected. It stands where it came
# in. The rows of one member are few, and an index finds them.
_PAGE = text("""
    SELECT * FROM (
        SELECT id, reference, village_id, status, collected_at,
            coalesce(collected_at, received_at) AS at
        FROM household WHERE collected_by = :member_id
    ) AS own
    WHERE CAST(:at AS timestamptz) IS NULL OR (at, id) < (:at, CAST(:id AS uuid))
    ORDER BY at DESC, id DESC LIMIT :most
""")


@dataclass(frozen=True, slots=True)
class _Cursor:
    """The last household of a page. Several can have one time, so the time alone is no place."""

    at: datetime
    id: uuid.UUID

    @classmethod
    def read(cls, given: str) -> Self:
        time, _, household_id = given.partition("_")
        try:
            cursor = cls(datetime.fromisoformat(time), uuid.UUID(household_id))
            # Both of them read more than what this server ever gives.
            if str(cursor) == given:
                return cursor
        except (ValueError, OverflowError):
            pass
        raise ApiError("bad_cursor")

    def __str__(self) -> str:
        return f"{as_utc_text(self.at)}_{self.id}"


class OwnEntry(BaseModel):
    """One household. Never a name, a number or an answer of the family."""

    record_id: uuid.UUID
    reference: str | None = Field(description="Empty when the household could not be read")
    village_id: uuid.UUID | None
    collected_on: date | None = Field(description="By the phone's clock, in Indian time")
    status: Literal["active", "held", "duplicate", "withdrawn", "erased"]


class OwnEntries(BaseModel):
    items: list[OwnEntry] = Field(description="The newest first")
    next_cursor: str | None = Field(description="Send it as `cursor` for the next page")
    total: int = Field(description="Of all pages together")
    server_time: AwareDatetime


@router.get(
    "/entries",
    responses={422: {"model": ErrorResponse, "description": "The cursor or the limit is none"}},
)
@declare(
    "member",
    write=False,
    repeat="none",
    no_audit_reason="It changes nothing, and names nobody: members read of their own households "
    "the reference, the village, the date and the status.",
)
def own_entries(
    request: Request,
    db: Db,
    cursor: Annotated[
        str | None, Query(description="`next_cursor` of the page before; without it the first")
    ] = None,
    limit: Annotated[int, Field(ge=1, le=100), OR_BAD_LIMIT, Query()] = 50,
) -> OwnEntries:
    """The households that this member collected, whichever phone they came from."""
    whose = {"member_id": request.state.caller.member_id}
    after = None if cursor is None else _Cursor.read(cursor)
    where = {"at": None, "id": None} if after is None else asdict(after)
    found = db.execute(_PAGE, whose | where | {"most": limit + 1}).all()
    page = found[:limit]
    return OwnEntries(
        items=[
            OwnEntry(
                record_id=row.id,
                reference=row.reference,
                village_id=row.village_id,
                collected_on=row.collected_at and row.collected_at.astimezone(INDIAN_TIME).date(),
                status=row.status,
            )
            for row in page
        ],
        next_cursor=str(_Cursor(page[-1].at, page[-1].id)) if len(found) > limit else None,
        total=db.execute(_TOTAL, whose).scalar_one(),
        server_time=datetime.now(UTC),
    )
