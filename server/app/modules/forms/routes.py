"""The form versions and location rules that a phone has not seen yet."""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import Query, Request
from pydantic import AwareDatetime, BaseModel, Field

from app.core.errors import ErrorResponse
from app.core.routes import OR_BAD_MARKER, Db, declare, gated_router
from app.core.settings import KEYS
from app.modules.forms.versions import changes_since

router = gated_router("/reference", "reference")

_PAGE = KEYS["forms_page_size"]


type Marker = Annotated[
    int,
    Field(ge=0),
    OR_BAD_MARKER,
    Query(description="The marker of the last answer that the phone has stored whole"),
]


class FormVersion(BaseModel):
    """One version of the form, as it stands now."""

    version_no: int
    status: Literal["testing", "published", "withdrawn"]
    starts_at: AwareDatetime | None = Field(
        description="From then on new forms use it. Empty when it was never published"
    )
    definition_hash: str = Field(
        description="SHA-256 of the text in UTF-8, in lower-case hexadecimal"
    )
    change_seq: int
    definition_text: str = Field(description="The file, byte for byte")


class LocationRule(BaseModel):
    """Whether phones look for their location while a form is open, as it stands now."""

    area_id: uuid.UUID = Field(
        description="A district, or the state: its rule is that of every district without one"
    )
    rule: Literal["off", "try", "required"]
    change_seq: int


class FormChanges(BaseModel):
    """What changed, in the order of the changes, each once."""

    marker: int = Field(description="Send it as `since` once this page is stored")
    has_more: bool
    test_group: bool = Field(
        description="Whether this member tries out versions before they are published. A phone "
        "that learns that it does begins again from 0"
    )
    versions: list[FormVersion]
    location_rules: list[LocationRule]


def _whole_second(moment: datetime) -> datetime:
    """In UTC. JavaScript need not read a time with the six decimals that the database keeps."""
    return moment.astimezone(UTC).replace(microsecond=0)


@router.get(
    "/forms",
    responses={
        400: {"model": ErrorResponse, "description": "No such marker: begin again from 0"},
        503: {"model": ErrorResponse, "description": "The database is out of reach"},
    },
)
@declare(
    "member",
    write=False,
    repeat="none",
    no_audit_reason="It changes nothing and reads no record. Every member gets the same form.",
)
def form_versions(
    request: Request,
    db: Db,
    since: Marker = 0,
    limit: Annotated[int | None, Query(ge=_PAGE.least, le=_PAGE.most)] = None,
) -> FormChanges:
    """The form versions and location rules that changed after a marker."""
    most = limit or request.app.state.config_table.integer(_PAGE.name)
    changes = changes_since(db, request.state.caller.member_id, since, most)
    return FormChanges(
        marker=changes.marker,
        has_more=changes.has_more,
        test_group=changes.in_group,
        versions=[
            FormVersion(
                version_no=version.version_no,
                status=version.status,
                starts_at=version.starts_at and _whole_second(version.starts_at),
                definition_hash=version.definition_hash,
                change_seq=version.change_seq,
                definition_text=version.definition_text,
            )
            for version in changes.versions
        ],
        location_rules=[
            LocationRule(area_id=rule.area_id, rule=rule.rule, change_seq=rule.change_seq)
            for rule in changes.location_rules
        ],
    )
