"""A part of a request that is refused with an error code of its own."""

from pydantic import ValidationError, ValidatorFunctionWrapHandler, WrapValidator

from app.core.errors import ApiError


def _or(code: str) -> WrapValidator:
    def check(sent: object, read: ValidatorFunctionWrapHandler) -> object:
        try:
            return read(sent)
        except ValidationError:
            raise ApiError(code) from None

    return WrapValidator(check)


OR_BAD_MARKER = _or("bad_marker")
"""On the point from which a phone asks for what changed: one code for a marker that was never
given and for what is none. The phone then asks again with the lowest one.
"""
OR_BAD_LIMIT = _or("bad_limit")
"""On the length of a page."""
