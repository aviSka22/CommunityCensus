"""``ops status``: the state of the system in numbers, and never a stored row."""

from datetime import datetime
from typing import Any

from sqlalchemy import Engine, text

# Kept free for the migration, the nightly copy and a person at the database.
SPARE_CONNECTIONS = 5

_STATUS = text("""
    SELECT (SELECT version_num FROM public.alembic_version) AS schema_revision,
           h.epoch AS ledger_epoch, h.last_no AS ledger_head,
           (SELECT max(at) FROM audit_checkpoint) AS last_checkpoint_at,
           NOT EXISTS (
               SELECT FROM config WHERE key = 'markers_paused' AND value = 'false'
           ) AS markers_paused,
           least(
               current_setting('max_connections')::int
                   - current_setting('superuser_reserved_connections')::int
                   - current_setting('reserved_connections')::int,
               (SELECT nullif(rolconnlimit, -1) FROM pg_roles WHERE rolname = current_user)
           ) AS connection_limit
    FROM ledger_head h
""")
_LAST_RUNS = text("""
    SELECT DISTINCT ON (kind) kind, result, finished_at
    FROM backup_run ORDER BY kind, finished_at DESC
""")


def read_status(engine: Engine, *, pools: int) -> dict[str, Any]:
    """Names with a number, a time or a code. ``pools`` is what the API and the worker may open."""
    with engine.connect() as connection:
        found: dict[str, Any] = dict(connection.execute(_STATUS).mappings().one())
        for run in connection.execute(_LAST_RUNS):
            found[f"{run.kind}_result"] = run.result
            found[f"{run.kind}_at"] = run.finished_at
    found["connections_needed"] = pools + SPARE_CONNECTIONS
    found["connections_fit"] = found["connections_needed"] <= found["connection_limit"]
    return {
        name: value.isoformat(timespec="seconds") if isinstance(value, datetime) else value
        for name, value in found.items()
    }
