"""The places that changed after the version of the list that a phone has."""

import uuid
from typing import Annotated, Literal

from fastapi import Query, Request
from pydantic import BaseModel, ConfigDict, Field

from app.core.areas.models import Changes, Cursor
from app.core.areas.service import changes_after, list_version
from app.core.errors import ApiError, ErrorResponse
from app.core.routes import OR_BAD_MARKER, Db, declare, gated_router
from app.core.settings import KEYS

router = gated_router("/reference", "reference")

_PAGE = KEYS["places_page_size"]


class Place(BaseModel):
    """A place as it is now. The four other IDs are what it lies in, and never change."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    level: Literal["state", "district", "taluk", "hobli", "village", "ward"]
    parent_id: uuid.UUID | None = Field(description="The nearest of them. None for the state")
    district_id: uuid.UUID | None
    taluk_id: uuid.UUID | None
    hobli_id: uuid.UUID | None
    name_kn: str
    name_en: str
    status: Literal["active", "retired"] = Field(
        description="A retired place is not offered any more. Its name stays, for earlier records"
    )
    changed_in: int


class PlaceAlias(BaseModel):
    """Another name by which a place is found. It is never shown."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    area_id: uuid.UUID
    alias: str
    status: Literal["active", "retired"]
    changed_in: int


class PlaceChanges(BaseModel):
    """One page of what changed. A phone puts the pages aside and applies them all at once."""

    list_id: str
    version: int = Field(
        description="What the phone has once all pages are applied. The number on the last page "
        "counts: a load between two pages raises it"
    )
    has_more: bool
    next_after: str | None = Field(description="Send it as `after` for the next page")
    areas: list[Place] = Field(
        description="In the order of their changes, so a place can come before the one it lies "
        "in. One that changed between two pages comes twice: the later one counts"
    )
    aliases: list[PlaceAlias]


@router.get(
    "/places",
    responses={
        400: {
            "model": ErrorResponse,
            "description": "The phone is ahead of this server, or its place in the pages is not "
            "one that this server gave. It keeps its list",
        },
        409: {
            "model": ErrorResponse,
            "description": "This server has another list. The phone keeps its own",
        },
        503: {"model": ErrorResponse, "description": "The database is out of reach"},
    },
)
@declare(
    "member",
    write=False,
    repeat="none",
    no_audit_reason="It changes nothing and reads no record. Every member gets the same places.",
)
def changed_places(
    request: Request,
    db: Db,
    *,
    list_id: Annotated[str, Query(description="The list that the phone has")],
    since: Annotated[
        int, Field(ge=0), OR_BAD_MARKER, Query(description="The version of it that the phone has")
    ],
    after: Annotated[
        str | None,
        Query(description="`next_after` of the page before, on every page but the first"),
    ] = None,
    limit: Annotated[
        int | None,
        Query(ge=_PAGE.least, le=_PAGE.most, description="Of places and other names together"),
    ] = None,
) -> PlaceChanges:
    """The places and other names that changed, so that a phone asks for no more than that."""
    here = list_version(db)
    if list_id != here.list_id:
        raise ApiError("list_mismatch")
    cursor = _cursor(since, after)
    if cursor.version > here.version:
        raise ApiError("bad_marker")
    page = Changes()
    if since < here.version:
        # After the version, never before it. What a load brings in between is told again the
        # next time; the other way round the phone would have the version and not the rows.
        most = limit or request.app.state.config_table.integer(_PAGE.name)
        page = changes_after(db, cursor, most)
        if page.list_id not in (None, list_id):
            # Another list was loaded in between, and retired every village that the phone has.
            raise ApiError("list_mismatch")
    return PlaceChanges(
        list_id=here.list_id,
        version=here.version,
        has_more=page.next_after is not None,
        next_after=page.next_after and str(page.next_after),
        areas=[Place.model_validate(area) for area in page.areas],
        aliases=[PlaceAlias.model_validate(alias) for alias in page.aliases],
    )


def _cursor(since: int, after: str | None) -> Cursor:
    if after is None:
        return Cursor(since)
    cursor = Cursor.read(after)
    if cursor is None or cursor.version <= since:
        raise ApiError("bad_marker")
    return cursor
