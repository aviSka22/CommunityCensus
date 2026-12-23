"""The number from which a phone asks for what changed."""

from typing import Any

from pydantic import ValidationError, ValidatorFunctionWrapHandler, WrapValidator

from app.core.errors import ApiError


def _or_bad_marker(value: Any, as_number: ValidatorFunctionWrapHandler) -> int:  # noqa: ANN401
    try:
        marker: int = as_number(value)
    except ValidationError:
        raise ApiError("bad_marker") from None
    return marker


OR_BAD_MARKER = WrapValidator(_or_bad_marker)
"""On a query parameter: one code for a number that was never given and for what is no number."""
