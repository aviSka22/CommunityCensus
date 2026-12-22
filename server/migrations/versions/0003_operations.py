"""The audit trail and its checkpoints, repeat keys, settings, jobs and the retention function."""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE audit_event (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        at timestamptz NOT NULL DEFAULT clock_timestamp(),
        actor_type text NOT NULL CHECK (actor_type IN ('member', 'system', 'technical')),
        actor_id uuid,
        actor_label text,
        action text NOT NULL,
        subject_type text,
        subject_id uuid,
        device_id uuid,
        request_id text,
        outcome text NOT NULL CHECK (outcome IN ('ok', 'refused', 'failed')),
        reason_code text,
        detail jsonb,
        CONSTRAINT audit_event_member_check
            CHECK ((actor_type = 'member') = (actor_id IS NOT NULL)),
        CONSTRAINT audit_event_technical_check
            CHECK ((actor_type = 'technical') = (actor_label IS NOT NULL))
    );
    CREATE INDEX audit_event_subject_idx ON audit_event (subject_id, at);
    CREATE INDEX audit_event_actor_idx ON audit_event (actor_id, at);

    CREATE TABLE audit_checkpoint (
        ledger_no bigint PRIMARY KEY REFERENCES ledger_entry,
        first_event_id bigint NOT NULL,
        last_event_id bigint NOT NULL,
        row_count integer NOT NULL CHECK (row_count >= 1),
        rows_hash text NOT NULL CHECK (rows_hash ~ '^[0-9a-f]{64}$'),
        previous_content_hash text NOT NULL CHECK (previous_content_hash ~ '^[0-9a-f]{64}$'),
        content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
        at timestamptz NOT NULL,
        CHECK (first_event_id <= last_event_id)
    );

    CREATE TRIGGER audit_event_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_event
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER audit_checkpoint_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_checkpoint
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    CREATE TABLE idempotency_key (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        caller_key text NOT NULL,
        route text NOT NULL,
        idem_key text NOT NULL CHECK (char_length(idem_key) BETWEEN 8 AND 64),
        request_hash text NOT NULL,
        status_code integer,
        response json,
        created_at timestamptz NOT NULL DEFAULT now(),
        completed_at timestamptz,
        UNIQUE (caller_key, route, idem_key)
    );

    CREATE TABLE config (
        key text PRIMARY KEY,
        value jsonb NOT NULL,
        value_type text NOT NULL CHECK (value_type IN ('integer', 'text', 'boolean')),
        description text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        updated_by text NOT NULL
    );

    CREATE TABLE job (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        kind text NOT NULL,
        payload jsonb NOT NULL DEFAULT '{}',
        run_at timestamptz NOT NULL DEFAULT now(),
        state text NOT NULL DEFAULT 'queued'
            CHECK (state IN ('queued', 'running', 'done', 'failed')),
        attempts integer NOT NULL DEFAULT 0,
        max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
        unique_key text,
        locked_at timestamptz,
        last_error_code text,
        created_at timestamptz NOT NULL DEFAULT now(),
        finished_at timestamptz
    );
    CREATE INDEX job_due_idx ON job (state, run_at);
    CREATE UNIQUE INDEX job_unique_key_idx ON job (unique_key) WHERE state IN ('queued', 'running');

    CREATE TABLE job_schedule (
        name text PRIMARY KEY,
        kind text NOT NULL,
        every_seconds integer CHECK (every_seconds >= 1),
        daily_at time,
        enabled boolean NOT NULL,
        last_slot timestamptz,
        CONSTRAINT job_schedule_one_timing CHECK (num_nonnulls(every_seconds, daily_at) = 1)
    );

    GRANT UPDATE ON idempotency_key, config, job, job_schedule TO census_app;
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('worker.poll_seconds', '5', 'integer',
         'Seconds the worker waits when no job is due', 'migration'),
        ('worker.stale_lock_minutes', '15', 'integer',
         'Minutes after which a job left running is run again', 'migration'),
        ('audit.checkpoint_seconds', '300', 'integer',
         'Seconds between two audit checkpoints', 'migration'),
        ('repeat_key.min_length', '8', 'integer',
         'Fewest characters of an Idempotency-Key', 'migration');

    INSERT INTO job_schedule (name, kind, every_seconds, daily_at, enabled) VALUES
        ('audit.checkpoint', 'audit.checkpoint', 300, NULL, true),
        ('ops.retention', 'ops.retention', NULL, '04:00', true);
    """)
    op.execute("""
    -- The one path that deletes rows (PA-35): by-products only, by the windows of data-model
    -- section 3. The stage that creates a listed table grants DELETE on it; until then it is
    -- passed over. Never list a table that only gains rows.
    CREATE FUNCTION prune_byproducts() RETURNS TABLE (pruned_table text, pruned_rows bigint)
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    DECLARE
        old_rows text;
    BEGIN
        FOR pruned_table, old_rows IN VALUES
            ('idempotency_key', 'created_at < now() - interval ''30 days'''),
            ('job',
             'state IN (''done'', ''failed'') AND finished_at < now() - interval ''30 days'''),
            ('push_send', 'last_at < now() - interval ''30 days'''),
            ('diagnostic_event',
             'kind IN (''timing'', ''session_health'', ''measure'')'
             ' AND received_at < now() - interval ''90 days'''),
            ('already_counted_check', 'checked_at < now() - interval ''7 days''')
        LOOP
            CONTINUE WHEN to_regclass('public.' || pruned_table) IS NULL;
            EXECUTE format('DELETE FROM public.%I WHERE %s', pruned_table, old_rows);
            GET DIAGNOSTICS pruned_rows = ROW_COUNT;
            RETURN NEXT;
        END LOOP;
    END
    $$;
    GRANT EXECUTE ON FUNCTION prune_byproducts() TO census_app;
    GRANT SELECT, DELETE ON idempotency_key, job TO census_retention;

    GRANT CREATE ON SCHEMA public TO census_retention;
    ALTER FUNCTION prune_byproducts() OWNER TO census_retention;
    REVOKE CREATE ON SCHEMA public FROM census_retention;
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
