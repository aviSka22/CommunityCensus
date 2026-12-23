"""What members change about themselves."""

from typing import Literal

from fastapi import Request
from pydantic import (
    BaseModel,
    ConfigDict,
    ModelWrapValidatorHandler,
    ValidationError,
    model_validator,
)
from sqlalchemy import text

from app.core import audit
from app.core.errors import ApiError
from app.core.routes import Db, declare, gated_router

router = gated_router("/me", "me")

_SET_LANGUAGE = text("""
    UPDATE member SET language = :language, updated_at = now()
    FROM (SELECT id, language FROM member WHERE id = :id FOR UPDATE) AS earlier
    WHERE member.id = earlier.id AND earlier.language <> :language
    RETURNING earlier.language AS was
""")


class LanguageChoice(BaseModel):
    """Of the app, and of every message to this member."""

    model_config = ConfigDict(extra="forbid")

    language: Literal["kn", "en"]

    @model_validator(mode="wrap")
    @classmethod
    def _or_bad_language(
        cls, sent: object, read: ModelWrapValidatorHandler["LanguageChoice"]
    ) -> "LanguageChoice":
        try:
            return read(sent)
        except ValidationError as error:
            if any(fault["loc"] == ("language",) for fault in error.errors()):
                raise ApiError("bad_language") from None
            raise


@router.put("/language")
@declare("member", write=True, repeat="key", audit="member.language_changed")
def change_language(request: Request, db: Db, chosen: LanguageChoice) -> LanguageChoice:
    """Choose a language. The one that the member has already changes nothing."""
    member_id = request.state.caller.member_id
    was = db.execute(
        _SET_LANGUAGE, {"id": member_id, "language": chosen.language}
    ).scalar_one_or_none()
    if was is not None:
        audit.write(
            db,
            "member.language_changed",
            subject=("member", member_id),
            detail={"from": was, "to": chosen.language},
        )
    return chosen
