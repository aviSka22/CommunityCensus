"""What phones report, what the server signs for them, the nightly reconciliation, and releases."""

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- One row for each file of a member on a phone: what it reported last (PA-32, PA-47). A report
    -- replaces it only with a higher counter, so one that comes late or twice changes nothing.
    CREATE TABLE device_report (
        file_id uuid NOT NULL,
        file_no integer NOT NULL CHECK (file_no >= 1),
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        report_counter bigint NOT NULL CHECK (report_counter >= 1),
        received_at timestamptz NOT NULL,
        counts jsonb NOT NULL CHECK (jsonb_typeof(counts) = 'object'),
        -- From here on empty in the row of a file that was set aside before it ever reported.
        auth_mode text CHECK (auth_mode IN ('session', 'credential')),
        phone_time text,
        app_version text,
        app_build integer,
        platform text CHECK (platform IN ('android', 'ios')),
        os_version text,
        model text,
        cipher_version text,
        schema_version integer,
        byte_format integer,
        form_version_in_use integer,
        rooted boolean,
        highest_receipt_epoch integer,
        highest_receipt_no bigint,
        free_space_mb integer,
        declined jsonb CHECK (jsonb_typeof(declined) = 'object'),
        markers_in jsonb CHECK (jsonb_typeof(markers_in) = 'object'),
        PRIMARY KEY (file_id, file_no)
    );
    CREATE INDEX device_report_phone_idx ON device_report (member_id, device_id);
    CREATE INDEX device_report_received_idx ON device_report (received_at);
    GRANT UPDATE ON device_report TO census_app;

    CREATE TABLE phone_event (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        received_at timestamptz NOT NULL,
        kind text NOT NULL CHECK (
            kind IN ('store_event', 'failed_receipts', 'trimmed_above_floor')
        ),
        detail jsonb NOT NULL CHECK (jsonb_typeof(detail) = 'object')
    );
    CREATE INDEX phone_event_received_idx ON phone_event (received_at);
    CREATE INDEX phone_event_device_idx ON phone_event (device_id, received_at);

    CREATE TABLE secured_marker (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ledger_epoch integer NOT NULL CHECK (ledger_epoch >= 1),
        secured_up_to bigint NOT NULL CHECK (secured_up_to >= 0),
        source text NOT NULL CHECK (source IN ('offsite', 'standin')),
        backup_run_id uuid REFERENCES backup_run,
        published_at timestamptz NOT NULL,
        key_id text NOT NULL CHECK (key_id ~ '^[0-9a-f]{16}$'),
        signature text NOT NULL,
        UNIQUE (ledger_epoch, secured_up_to, source),
        CONSTRAINT secured_marker_offsite_has_its_copy
            CHECK (source = 'standin' OR backup_run_id IS NOT NULL)
    );

    -- Epoch 1 began without a restore.
    CREATE TABLE resend_instruction (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ledger_epoch integer NOT NULL UNIQUE CHECK (ledger_epoch >= 2),
        floor bigint NOT NULL CHECK (floor >= 0),
        issued_at timestamptz NOT NULL,
        reason_code text NOT NULL CHECK (reason_code ~ '^[a-z][a-z_]*$'),
        key_id text NOT NULL CHECK (key_id ~ '^[0-9a-f]{16}$'),
        signature text NOT NULL
    );

    CREATE TABLE reconciliation_run (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        started_at timestamptz NOT NULL,
        finished_at timestamptz NOT NULL,
        result text NOT NULL CHECK (result IN ('balanced', 'difference', 'failed')),
        ledger_epoch integer NOT NULL,
        head_no bigint NOT NULL,
        totals jsonb NOT NULL DEFAULT '{}',
        device_differences jsonb NOT NULL DEFAULT '[]',
        phone_differences jsonb NOT NULL DEFAULT '[]',
        store_events jsonb NOT NULL DEFAULT '[]',
        lost_above_floor jsonb NOT NULL DEFAULT '[]',
        -- Empty for a check that a failed run did not reach.
        chain_ok boolean,
        submissions_ok boolean,
        checkpoints_ok boolean,
        chain_first_bad bigint,
        CONSTRAINT reconciliation_run_balanced_is_whole CHECK (
            result <> 'balanced' OR (chain_ok AND submissions_ok AND checkpoints_ok) IS TRUE
        )
    );
    CREATE INDEX reconciliation_run_newest_idx ON reconciliation_run (finished_at DESC);

    -- Where each household.released comes from, unless a leader decided it (PA-51). The content
    -- hash of the ledger entry is taken over this row, so a rebuild can derive it again.
    CREATE TABLE household_release (
        id uuid PRIMARY KEY,
        household_id uuid NOT NULL REFERENCES household,
        reason_code text NOT NULL CHECK (reason_code ~ '^[a-z][a-z_]*$'),
        released_by uuid REFERENCES member,
        device_id uuid REFERENCES device,
        released_at timestamptz NOT NULL,
        ledger_no bigint NOT NULL UNIQUE REFERENCES ledger_entry
    );
    CREATE INDEX household_release_household_idx ON household_release (household_id);

    -- What happened to households after they came is rare beside what came. Each check-in asks for
    -- it, from the number up to which the phone knows it.
    CREATE INDEX ledger_entry_household_event_idx ON ledger_entry (ledger_no)
        WHERE event_type LIKE 'household.%';
    """)
    op.execute("""
    CREATE TRIGGER device_report_never_deleted
        BEFORE DELETE OR TRUNCATE ON device_report
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER phone_event_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON phone_event
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER secured_marker_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON secured_marker
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER resend_instruction_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON resend_instruction
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER reconciliation_run_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON reconciliation_run
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER household_release_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON household_release
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('app.android.min_collect_build', '0', 'integer',
         'Lowest build of the Android app that may begin a new household, 0 for every build',
         'migration'),
        ('app.ios.min_collect_build', '0', 'integer',
         'Lowest build of the iPhone app that may begin a new household, 0 for every build',
         'migration'),
        ('app.android.min_collect_now', 'false', 'boolean',
         'Whether the lowest Android build holds at once, for a build that damages data',
         'migration'),
        ('app.ios.min_collect_now', 'false', 'boolean',
         'Whether the lowest iPhone build holds at once, for a build that damages data',
         'migration'),
        ('checkin.status_page', '200', 'integer',
         'Most later statuses of households in one answer to a check-in', 'migration'),
        ('checkin.trim_days', '7', 'integer',
         'Days of server time from Secured until a phone removes the details of a household',
         'migration'),
        ('checkin.trim_cap', '500', 'integer',
         'Most households due to be trimmed that one check-in may name', 'migration'),
        ('markers_paused', 'false', 'boolean',
         'Whether no secured marker is published, because phones hold receipts of lost entries',
         'migration');

    INSERT INTO job_schedule (name, kind, every_seconds, daily_at, enabled) VALUES
        ('sync.publish_marker', 'sync.publish_marker', 900, NULL, true),
        ('sync.reconcile', 'sync.reconcile', NULL, '03:00', true);
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
