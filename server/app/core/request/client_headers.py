"""The four optional headers in which the app says what it is.

They are logged and nothing is decided by them here. A value that does not look like what the
header is for is left out of the log, so that a header cannot carry a name or a mobile number
into it. A bad value never refuses a request.
"""

import re
from collections.abc import Mapping
from typing import Annotated

from fastapi import Header

_VERSION = re.compile(r"\d{1,3}(\.\d{1,5}){0,3}")

# The header, the name of its field in the log, and what a value must look like.
_CLIENT_HEADERS = (
    ("x-app-version", "app_version", _VERSION),
    ("x-app-build", "app_build", re.compile(r"\d{1,9}")),
    ("x-platform", "platform", re.compile(r"android|ios")),
    ("x-os-version", "os_version", _VERSION),
)


def declare_client_headers(
    _app_version: Annotated[
        str | None, Header(alias="X-App-Version", description="Version of the app")
    ] = None,
    _app_build: Annotated[
        str | None, Header(alias="X-App-Build", description="Build number of the app")
    ] = None,
    _platform: Annotated[
        str | None, Header(alias="X-Platform", description="android or ios")
    ] = None,
    _os_version: Annotated[
        str | None, Header(alias="X-OS-Version", description="Version of the phone's system")
    ] = None,
) -> None:
    """A dependency of every route. It puts the headers into the contract and does nothing else."""


def client_fields(headers: Mapping[str, str]) -> dict[str, str]:
    """The client headers that may be logged."""
    fields: dict[str, str] = {}
    for header, field, shape in _CLIENT_HEADERS:
        value = headers.get(header)
        if value is not None and shape.fullmatch(value):
            fields[field] = value
    return fields
