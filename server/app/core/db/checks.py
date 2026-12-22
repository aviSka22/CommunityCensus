"""Whether this database and this login are fit to work with."""

from collections.abc import Callable, Sequence

from sqlalchemy import Engine, text

_LOGIN = text("""
    SELECT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser,
           to_regclass('public.submission') IS NOT NULL
               AND has_table_privilege('public.submission', 'DELETE') AS may_delete,
           current_setting('synchronous_commit') = 'off' AS commits_early
""")
_REVISION = text("SELECT version_num FROM public.alembic_version")
_HEAD_FITS = text("""
    SELECT count(*) = 1 AND bool_and(
        h.last_no = 0 AND h.last_entry_hash = repeat('0', 64)
        AND NOT EXISTS (SELECT FROM ledger_entry)
        OR EXISTS (
            SELECT FROM ledger_entry e
            WHERE e.ledger_no = h.last_no AND e.entry_hash = h.last_entry_hash
        )
        AND NOT EXISTS (SELECT FROM ledger_entry e WHERE e.ledger_no > h.last_no)
    )
    FROM ledger_head h
""")


def login_problems(engine: Engine, *, live: bool) -> list[str]:
    """Why the server may not run with this login. Empty when it may."""
    with engine.connect() as connection:
        login = connection.execute(_LOGIN).one()
    found = []
    if login.superuser:
        found.append("The database login is a superuser.")
    if login.may_delete:
        found.append("The database login may delete submissions.")
    if live and login.commits_early:
        found.append("The database answers before it has stored: synchronous_commit is off.")
    return found


def answers(engine: Engine) -> bool:
    with engine.connect() as connection:
        return bool(connection.execute(text("SELECT 1")).scalar_one())


def schema_reader(engine: Engine, known: Sequence[str]) -> Callable[[], bool]:
    """A check that fails only when the database is behind this code (PA-51).

    ``known`` holds this code's revisions, oldest first. A revision it does not know is newer,
    and because migrations only add, this code works with it.
    """

    def is_new_enough() -> bool:
        with engine.connect() as connection:
            revision = connection.execute(_REVISION).scalar_one_or_none()
        return revision is not None and (revision == known[-1] or revision not in known)

    return is_new_enough


def ledger_head_fits(engine: Engine) -> bool:
    """One head row, and it names the last entry."""
    with engine.connect() as connection:
        return bool(connection.execute(_HEAD_FITS).scalar_one())
