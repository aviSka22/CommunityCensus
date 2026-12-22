"""Turn every failure into the standard error shape."""

import logging
from collections.abc import Mapping, Sequence
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as NoFreeConnectionError
from starlette.exceptions import HTTPException

from app.core.errors.catalogue import CATALOGUE
from app.core.errors.shape import ErrorBody, ErrorField, ErrorMessage, ErrorResponse
from app.core.request_id import current_request_id

_logger = logging.getLogger("app.errors")

_SERVER_ERRORS_FROM = 500
_TRY_AGAIN_SECONDS = 30
_CODE_BY_STATUS = {404: "not_found", 405: "method_not_allowed", 413: "too_large"}
# The first word of a pydantic error type that is about a limit, not about the type.
_LIMIT_ERRORS = ("greater", "less", "too_long", "too_short", "string_too", "bytes_too", "multiple")
_FORMAT_ERRORS = ("pattern", "parsing", "json_invalid", "literal", "enum", "union_tag")


class ApiError(Exception):
    """Raise this to answer with a code of the catalogue.

    What the handler wrote is taken back, as after any error. With ``keeps_work`` it stays: a
    wrong code is counted, a refusal is in the audit trail. The answer is then a finished one,
    which a repeat with the same key gets again.
    """

    def __init__(
        self,
        code: str,
        *,
        retry_after_seconds: int | None = None,
        fields: Sequence[ErrorField] | None = None,
        params: Mapping[str, int] | None = None,
        keeps_work: bool = False,
    ) -> None:
        self.entry = CATALOGUE[code]
        self.retry_after_seconds = retry_after_seconds
        self.fields = fields
        self.params = params
        self.keeps_work = keeps_work
        super().__init__(code)

    def response(self) -> JSONResponse:
        return error_response(
            self.entry.code,
            retry_after_seconds=self.retry_after_seconds,
            fields=self.fields,
            params=self.params,
        )


def error_response(
    code: str,
    *,
    retry_after_seconds: int | None = None,
    fields: Sequence[ErrorField] | None = None,
    params: Mapping[str, int] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    """The one place where an error answer is built."""
    entry = CATALOGUE[code]
    body = ErrorResponse(
        error=ErrorBody(
            code=entry.code,
            message=ErrorMessage(kn=entry.kn, en=entry.en),
            request_id=current_request_id(),
            retry_after_seconds=retry_after_seconds,
            fields=list(fields) if fields else None,
            params=dict(params) if params else None,
        )
    )
    extra = {} if retry_after_seconds is None else {"Retry-After": str(retry_after_seconds)}
    return JSONResponse(
        status_code=entry.status,
        content=body.model_dump(exclude_none=True),
        headers={**(headers or {}), **extra},
    )


def _reason(error_type: str) -> str:
    """Our own reason code, so that no name from inside a library is returned."""
    if error_type == "missing":
        return "missing"
    if error_type == "extra_forbidden":
        return "unknown_field"
    if error_type.startswith(_LIMIT_ERRORS):
        return "out_of_range"
    if any(part in error_type for part in _FORMAT_ERRORS):
        return "malformed"
    return "wrong_type"


def _path(error: Mapping[str, Any]) -> str:
    """The place of a bad field. The name of an unknown field was sent to us, so it is left out."""
    location = list(error["loc"])
    if error["type"] == "extra_forbidden":
        location = location[:-1]
    if error["type"] == "json_invalid":
        location = location[:1]
    return ".".join(str(part) for part in location)


async def _answer_api_error(_request: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, ApiError):
        raise error
    return error.response()


async def _answer_http_error(_request: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, HTTPException):
        raise error
    fallback = "internal_error" if error.status_code >= _SERVER_ERRORS_FROM else "invalid_request"
    return error_response(_CODE_BY_STATUS.get(error.status_code, fallback), headers=error.headers)


async def _answer_validation_error(_request: Request, error: Exception) -> JSONResponse:
    if not isinstance(error, RequestValidationError):
        raise error
    fields = [
        ErrorField(path=_path(detail), reason=_reason(detail["type"])) for detail in error.errors()
    ]
    return error_response("invalid_request", fields=fields)


async def _answer_database_away(_request: Request, error: Exception) -> JSONResponse:
    """The database is out of reach or has no connection free. Nothing was written."""
    _logger.error("database_out_of_reach", exc_info=error)
    return error_response("try_later", retry_after_seconds=_TRY_AGAIN_SECONDS)


def install_error_handlers(app: FastAPI) -> None:
    """An exception that none of these knows is answered by the request middleware."""
    app.add_exception_handler(ApiError, _answer_api_error)
    app.add_exception_handler(HTTPException, _answer_http_error)
    app.add_exception_handler(RequestValidationError, _answer_validation_error)
    app.add_exception_handler(OperationalError, _answer_database_away)
    app.add_exception_handler(NoFreeConnectionError, _answer_database_away)
