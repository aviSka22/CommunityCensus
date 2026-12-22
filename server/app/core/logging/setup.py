"""One JSON object per line.

A line is built only from the event text as written in the code, the fields passed in
``extra={"fields": {...}}`` after redaction, and for an exception its type and the places it
passed through. The arguments of a message and the text of an exception are never written:
both can hold a name, a number or a row of the database.
"""

import json
import logging
import sys
import traceback
from datetime import UTC, datetime
from types import TracebackType
from typing import Any, TextIO, override

from app.core.logging.redaction import redact_fields
from app.core.request_id import current_request_id

_DEEPEST_PLACES = 20
_LONGEST_EVENT = 200


def _places(trace: TracebackType | None) -> list[str]:
    frames = traceback.extract_tb(trace)[-_DEEPEST_PLACES:]
    return [f"{frame.filename}:{frame.lineno} {frame.name}" for frame in frames]


def _event(message: object) -> str:
    """The first line of a text written in the code. An object given as a message is only named."""
    if isinstance(message, str):
        return message.partition("\n")[0][:_LONGEST_EVENT]
    return type(message).__name__


class JsonFormatter(logging.Formatter):
    """Builds the line. Nothing outside this class writes a log line."""

    @override
    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, Any] = {
            "at": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "event": _event(record.msg),
        }
        request_id = current_request_id()
        if request_id:
            line["request_id"] = request_id
        fields = getattr(record, "fields", None)
        if fields:
            line.update(redact_fields(fields))
        if record.exc_info:
            kind, _, trace = record.exc_info
            line["exception"] = "" if kind is None else f"{kind.__module__}.{kind.__qualname__}"
            line["places"] = _places(trace)
        return json.dumps(line, ensure_ascii=False, default=str)


def configure_logging(level: str, stream: TextIO | None = None) -> None:
    """Send every logger of the process, libraries included, through the one formatter.

    A command whose result goes to standard output logs to standard error.
    """
    handler = logging.StreamHandler(stream or sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)
    for name in list(logging.root.manager.loggerDict):
        logger = logging.getLogger(name)
        logger.handlers = []
        logger.propagate = True
    # The web server's own access line holds the full path and the query string.
    access = logging.getLogger("uvicorn.access")
    access.disabled = True
    logging.captureWarnings(capture=True)
