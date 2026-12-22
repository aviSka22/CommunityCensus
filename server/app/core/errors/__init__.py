"""The error catalogue and the one shape in which every failure is answered."""

from app.core.errors.catalogue import CATALOGUE, ErrorEntry
from app.core.errors.handlers import ApiError, error_response, install_error_handlers
from app.core.errors.shape import ErrorResponse

__all__ = [
    "CATALOGUE",
    "ApiError",
    "ErrorEntry",
    "ErrorResponse",
    "error_response",
    "install_error_handlers",
]
