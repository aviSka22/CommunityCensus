"""The form versions that a phone has not seen yet."""

from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import Query, Request
from pydantic import (
    AwareDatetime,
    BaseModel,
    Field,
    ValidationError,
    ValidatorFunctionWrapHandler,
    WrapValidator,
)

from app.core.errors import ApiError, ErrorResponse
from app.core.routes import Db, declare, gated_router
from app.core.settings import KEYS
from app.modules.forms.versions import changes_since

router = gated_router("/reference", "reference")

_PAGE = KEYS["forms_page_size"]


def _or_bad_marker(value: Any, as_number: ValidatorFunctionWrapHandler) -> int:  # noqa: ANN401
    """The phone starts again from 0 on this code, whatever was wrong with the number."""
    try:
        marker: int = as_number(value)
    except ValidationError:
        raise ApiError("bad_marker") from None
    return marker


type Marker = Annotated[
    int,
    Field(ge=0),
    WrapValidator(_or_bad_marker),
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


class FormChanges(BaseModel):
    """The versions that changed, in the order of their changes, each once."""

    marker: int = Field(description="Send it as `since` once this page is stored")
    has_more: bool
    test_group: bool = Field(
        description="Whether this member tries out versions before they are published. A phone "
        "that learns that it does begins again from 0"
    )
    versions: list[FormVersion]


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
    """The form versions that changed after a marker, so that a phone asks for no more than that."""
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
    )
