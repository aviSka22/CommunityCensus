"""Old by-products go, once a day, and nothing else ever does (PA-35)."""

import psycopg
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions

from app.core.actor import SYSTEM, acting_as
from app.core.db import transaction
from app.core.settings import ConfigTable
from app.worker.jobs import retention
from app.worker.registry import JobRun
from tests.databases import CensusDatabase
from tests.db.test_refusals import TABLES

SEED = """
    INSERT INTO idempotency_key (caller_key, route, idem_key, request_hash, created_at)
    SELECT 'member:x', 'POST /v1/x', 'synthetic-' || days, 'x', now() - make_interval(days => days)
    FROM unnest(ARRAY[0, 1, 29, 31, 400]) AS days;

    INSERT INTO job (kind, state, created_at, run_at, finished_at)
    SELECT 'fixture', state, now() - interval '500 days', now() - interval '500 days',
        CASE WHEN state IN ('done', 'failed') THEN now() - make_interval(days => days) END
    FROM unnest(ARRAY['queued', 'running', 'done', 'failed']) AS state,
         unnest(ARRAY[1, 29, 31, 400]) AS days;
"""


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
        "audit_event": before["audit_event"] + 1,
    }
    with transaction(engine) as db:
        left = db.execute(
            text("SELECT count(*) FROM job WHERE finished_at < now() - interval '30 days'")
        ).scalar_one()
        (audited,) = db.execute(text("SELECT action, actor_type, detail FROM audit_event")).all()
    assert left == 0
    assert tuple(audited) == ("retention.pruned", "system", {"idempotency_key": 2, "job": 4})


def test_the_function_owner_may_delete_from_two_tables_only(
    engine: Engine, database: CensusDatabase
) -> None:
    with psycopg.connect(database.admin) as admin:
        rows = admin.execute(
            "SELECT t, privilege FROM unnest(%s::text[]) t,"
            " unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) privilege"
            " WHERE has_table_privilege('census_retention', t, privilege) ORDER BY 1",
            (TABLES,),
        ).fetchall()
    assert rows == [("idempotency_key", "DELETE"), ("job", "DELETE")]


def test_a_later_table_is_pruned_once_it_exists(engine: Engine, database: CensusDatabase) -> None:
    with psycopg.connect(database.release, autocommit=True) as release:
        release.execute("""
            CREATE TABLE already_counted_check AS
            SELECT now() - make_interval(days => days) AS checked_at
            FROM unnest(ARRAY[1, 6, 8, 40]) AS days
        """)
        release.execute("GRANT SELECT, DELETE ON already_counted_check TO census_retention")
    run(engine)
    with transaction(engine) as db:
        assert db.execute(text("SELECT count(*) FROM already_counted_check")).scalar_one() == 2
