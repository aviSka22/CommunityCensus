"""The standard error shape. It is part of the contract for the whole census: add, never change."""

from pydantic import BaseModel, Field

from app.core.errors.catalogue import CATALOGUE


class ErrorMessage(BaseModel):
    """The fallback sentence in both languages."""

    kn: str
    en: str


class ErrorField(BaseModel):
    """One bad field of a request: where it is and what is wrong, never what was sent."""

    path: str = Field(description="The place of the field in the request, joined by dots.")
    reason: str = Field(description="A reason code, such as missing or wrong_type.")


class ErrorBody(BaseModel):
    """What went wrong."""

    code: str = Field(
        description="A code from the error catalogue. New codes are added over time.",
        examples=sorted(CATALOGUE),
    )
    message: ErrorMessage
    request_id: str = Field(description="Quote this when asking for help.")
    retry_after_seconds: int | None = Field(
        default=None, description="Given only when trying again after a wait can help."
    )
    fields: list[ErrorField] | None = Field(
        default=None,
        description="The single fields that are wrong, or the readiness checks that failed.",
    )
    params: dict[str, int] | None = Field(
        default=None, description="Numbers that belong in the sentence for this code."
    )


class ErrorResponse(BaseModel):
    """The body of every answer that is not a success."""

    error: ErrorBody
