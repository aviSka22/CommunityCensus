"""Old by-products go, once a day, and nothing else ever does (PA-35)."""

import psycopg
from psycopg import sql
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions

from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.core.settings import ConfigTable
from app.worker.jobs import retention
from app.worker.registry import JobRun
from tests.databases import CensusDatabase
from tests.db.test_refusals import APPEND_ONLY_REFUSED, TABLES, refusal

SEED = """
    INSERT INTO idempotency_key (caller_key, route, idem_key, request_hash, created_at)
    SELECT 'member:x', 'POST /v1/x', 'synthetic-' || days, 'x', now() - make_interval(days => days)
    FROM unnest(ARRAY[0, 1, 29, 31, 400]) AS days;

    INSERT INTO job (kind, state, created_at, run_at, finished_at)
    SELECT 'fixture', state, now() - interval '500 days', now() - interval '500 days',
        CASE WHEN state IN ('done', 'failed') THEN now() - make_interval(days => days) END
    FROM unnest(ARRAY['queued', 'running', 'done', 'failed']) AS state,
         unnest(ARRAY[1, 29, 31, 400]) AS days;

    INSERT INTO already_counted_check
    SELECT gen_random_uuid(), member_id, id, now() - make_interval(hours => hours),
        repeat('0', 64), true
    FROM device, unnest(ARRAY[0, 7 * 24 - 1, 7 * 24 + 1, 1000, 10000]) AS hours;
"""
TO_PRUNE = ("already_counted_check", "idempotency_key", "job")


def counts(database: CensusDatabase) -> dict[str, int]:
    with psycopg.connect(database.admin) as admin:
        found = {}
        for table in TABLES:
            row = admin.execute(f"SELECT count(*) FROM {table}").fetchone()
            assert row is not None
            found[table] = int(row[0])
        return found


def run(engine: Engine) -> None:
    with acting_as(SYSTEM):
        retention.run(JobRun(1, "ops.retention", {}, 1, engine, ConfigTable(engine)))


def test_one_run_takes_only_old_byproducts(engine: Engine, database: CensusDatabase) -> None:
    append_submissions(engine, seed=5, count=3)
    with transaction(engine) as db:
        db.execute(text(SEED))
    before = counts(database)
    run(engine)
    assert counts(database) == {
        **before,
        "idempotency_key": before["idempotency_key"] - 2,
        "job": before["job"] - 4,
        "already_counted_check": before["already_counted_check"] - 3,
        "audit_event": before["audit_event"] + 1,
    }
    with transaction(engine) as db:
        left = db.execute(
            text("SELECT count(*) FROM job WHERE finished_at < now() - interval '30 days'")
        ).scalar_one()
        (audited,) = db.execute(text("SELECT action, actor_type, detail FROM audit_event")).all()
    assert left == 0
    assert tuple(audited) == (
        "retention.pruned",
        "system",
        {"idempotency_key": 2, "job": 4, "already_counted_check": 3},
    )


def test_the_function_owner_may_delete_from_three_tables_only(
    engine: Engine, database: CensusDatabase
) -> None:
    with psycopg.connect(database.admin) as admin:
        rows = admin.execute(
            "SELECT t, privilege FROM unnest(%s::text[]) t,"
            " unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) privilege"
            " WHERE has_table_privilege('census_retention', t, privilege) ORDER BY 1",
            (TABLES,),
        ).fetchall()
    assert rows == [(table, "DELETE") for table in TO_PRUNE]


def test_a_check_goes_after_seven_days_and_by_this_login_alone(
    engine: Engine, database: CensusDatabase
) -> None:
    """The others get the right to delete here on purpose: the trigger alone keeps them back."""
    append_submissions(engine, seed=5, count=1)
    with transaction(engine) as db:
        db.execute(text(SEED))
    old = "checked_at < now() - interval '7 days'"
    remove = f"DELETE FROM already_counted_check WHERE {old}"
    with psycopg.connect(database.admin, autocommit=True) as admin:
        admin.execute("GRANT SELECT, DELETE ON already_counted_check TO census_app, census_erasure")
        for login in ("census_app", "census_erasure", "census_release", "postgres"):
            admin.execute(sql.SQL("SET ROLE {}").format(sql.Identifier(login)))
            assert refusal(admin, remove) == APPEND_ONLY_REFUSED, login
        admin.execute("SET ROLE census_retention")
        for too_many in ("true", "checked_at < now() - interval '6 days 22 hours'"):
            attempt = f"DELETE FROM already_counted_check WHERE {too_many}"
            assert refusal(admin, attempt) == APPEND_ONLY_REFUSED, attempt
        assert admin.execute(sql.SQL(remove)).rowcount == 3
        left = admin.execute("SELECT count(*) FROM already_counted_check").fetchone()
    assert left == (2,)


def test_a_later_table_is_pruned_once_it_exists(engine: Engine, database: CensusDatabase) -> None:
    with psycopg.connect(database.release, autocommit=True) as release:
        release.execute("""
            CREATE TABLE push_send AS
            SELECT now() - make_interval(days => days) AS last_at
            FROM unnest(ARRAY[1, 29, 31, 400]) AS days
        """)
        release.execute("GRANT SELECT, DELETE ON push_send TO census_retention")
    run(engine)
    with transaction(engine) as db:
        assert db.execute(text("SELECT count(*) FROM push_send")).scalar_one() == 2
