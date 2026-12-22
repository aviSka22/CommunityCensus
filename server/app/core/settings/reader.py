"""Reading the ``config`` table: one small query a minute, whatever the number of requests."""

import logging
import math
import threading
import time
from collections.abc import Callable

from sqlalchemy import Engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.settings.keys import KEYS, Value

_logger = logging.getLogger("app.settings")

_LIFETIME_SECONDS = 60.0
_ALL = text("SELECT key, value FROM config")


class ConfigTable:
    """The table as it stood at most 60 seconds ago."""

    def __init__(self, engine: Engine, clock: Callable[[], float] = time.monotonic) -> None:
        self._engine = engine
        self._clock = clock
        self._lock = threading.Lock()
        self._values: dict[str, Value] = {name: key.default for name, key in KEYS.items()}
        self._read_at = -math.inf

    def integer(self, name: str) -> int:
        value = self._value(name)
        if type(value) is not int:
            raise TypeError(f"the setting {name} is not an integer")
        return value

    def text(self, name: str) -> str:
        value = self._value(name)
        if not isinstance(value, str):
            raise TypeError(f"the setting {name} is not a text")
        return value

    def boolean(self, name: str) -> bool:
        value = self._value(name)
        if not isinstance(value, bool):
            raise TypeError(f"the setting {name} is not a yes or no")
        return value

    def complete(self) -> bool:
        """Whether the table holds a good value for every declared key now. For readiness."""
        return not self._bad_keys(self._read())

    def _value(self, name: str) -> Value:
        if self._clock() - self._read_at >= _LIFETIME_SECONDS:
            # One caller reads the table and the others go on with the values they know. If they
            # waited, requests that hold every connection could wait for one that needs one. Only
            # the very first read is waited for: until then nothing is known.
            nothing_known = self._read_at == -math.inf
            if self._lock.acquire(blocking=nothing_known):
                try:
                    self._refresh_if_old()
                finally:
                    self._lock.release()
        return self._values[name]

    def _refresh_if_old(self) -> None:
        now = self._clock()
        if now - self._read_at < _LIFETIME_SECONDS:
            return  # Another caller has just done it.
        self._refresh()
        self._read_at = now

    def _refresh(self) -> None:
        try:
            rows = self._read()
        except SQLAlchemyError:
            # The last known values go on. Whatever needs the database fails by itself.
            _logger.exception("settings_not_read")
            return
        bad = self._bad_keys(rows)
        for name in bad:
            _logger.error("setting_missing_or_wrong", extra={"fields": {"setting": name}})
        self._values.update(
            {name: value for name, value in rows.items() if name in KEYS and name not in bad}
        )

    def _read(self) -> dict[str, Value]:
        with self._engine.connect() as connection:
            return {row.key: row.value for row in connection.execute(_ALL)}

    @staticmethod
    def _bad_keys(rows: dict[str, Value]) -> list[str]:
        return [name for name, key in KEYS.items() if not key.accepts(rows.get(name))]
