"""Change one adjustable value: ``tools/ops/config-set``. For the technical team only."""

import argparse
import json
import os
import sys

from sqlalchemy import Engine, text

from app.core import audit
from app.core.actor import Actor, acting_as, current_actor
from app.core.config import ConfigurationError, OperatorSettings, load
from app.core.db import make_engine, transaction
from app.core.settings.keys import KEYS, Value

_REFUSED = 2


class RefusedValueError(Exception):
    """The key is not declared or the value is outside its bounds. Nothing was changed."""


def change(engine: Engine, name: str, value: Value) -> Value:
    """Set the value, its schedule row if it has one, and the audit row. Gives the old value."""
    key = KEYS.get(name)
    if key is None:
        raise RefusedValueError(f"There is no setting {name}.")
    if key.taken_back_by is not None:
        raise RefusedValueError(
            f"{name} is not set by hand. Only {key.taken_back_by} takes it back."
        )
    if not key.accepts(value):
        bounds = "" if key.value_type == "boolean" else f" from {key.least} to {key.most}"
        raise RefusedValueError(f"{name} takes a value of type {key.value_type}{bounds}.")
    with transaction(engine) as db:
        before: Value = db.execute(
            text("SELECT value FROM config WHERE key = :key FOR UPDATE"), {"key": name}
        ).scalar_one()
        if before == value:
            return before
        db.execute(
            text("""
                UPDATE config
                SET value = CAST(:value AS jsonb), updated_at = now(), updated_by = :by
                WHERE key = :key
            """),
            {"key": name, "value": json.dumps(value), "by": current_actor().label},
        )
        if key.schedule is not None:
            db.execute(
                text("UPDATE job_schedule SET every_seconds = :seconds WHERE name = :name"),
                {"seconds": value, "name": key.schedule},
            )
        # A text could hold anything, so the audit row says only that it changed.
        numbers = (
            {}
            if isinstance(value, str) or isinstance(before, str)
            else {"before": int(before), "after": int(value)}
        )
        audit.write(db, "config.changed", detail={"key": name, **numbers})
        return before


def _value(given: str) -> Value:
    """``true``, ``false`` and whole numbers as such; anything else is a text."""
    if given in ("true", "false"):
        return given == "true"
    return int(given) if given.removeprefix("-").isdecimal() else given


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/ops/config-set")
    options.add_argument("key", help=f"one of: {', '.join(KEYS)}")
    options.add_argument("value")
    asked = options.parse_args()
    value = _value(asked.value)
    try:
        settings = load(OperatorSettings, os.environ)
        engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
        with acting_as(Actor("technical", label=settings.operator_id)):
            before = change(engine, asked.key, value)
    except (ConfigurationError, RefusedValueError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    sys.stdout.write(f"{asked.key}: was {before}, is {value}. In use within 60 seconds.\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
