"""How each submission came, the receipt it got, and the history of the register."""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- With these two the projector's input is complete, so a rebuild gives the same rows. Nothing
    -- true could be filled in for a row stored before them.
    ALTER TABLE submission
        ADD COLUMN auth_mode text CHECK (auth_mode IN ('session', 'credential')),
        ADD COLUMN arrival_hold_reason text CHECK (
            arrival_hold_reason IN (
                'not_bound_phone', 'member_inactive', 'no_live_sign_in', 'after_close'
            )
        ),
        ADD CONSTRAINT submission_says_how_it_came CHECK (auth_mode IS NOT NULL) NOT VALID;

    ALTER TABLE household
        ADD COLUMN flags text[] NOT NULL DEFAULT '{}',
        ADD COLUMN at_home boolean;

    CREATE TABLE receipt_log (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        record_id uuid NOT NULL UNIQUE REFERENCES submission (record_id),
        rev integer NOT NULL CHECK (rev >= 1),
        payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
        ledger_no bigint NOT NULL UNIQUE REFERENCES ledger_entry,
        ledger_epoch integer NOT NULL CHECK (ledger_epoch >= 1),
        server_time timestamptz NOT NULL,
        key_id text NOT NULL CHECK (key_id ~ '^[0-9a-f]{16}$'),
        signature text NOT NULL,
        answer text NOT NULL CHECK (answer IN ('received', 'held')),
        hold_reason text,
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT receipt_log_held_has_its_reason
            CHECK ((answer = 'held') = (hold_reason IS NOT NULL))
    );
    CREATE INDEX receipt_log_device_idx ON receipt_log (device_id, issued_at);

    CREATE TABLE household_version (
        household_id uuid NOT NULL REFERENCES household,
        version integer NOT NULL CHECK (version >= 1),
        ledger_no bigint NOT NULL REFERENCES ledger_entry,
        event_type text NOT NULL,
        at timestamptz NOT NULL,
        data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
        PRIMARY KEY (household_id, version)
    );
    CREATE INDEX household_version_ledger_idx ON household_version (ledger_no);

    CREATE TABLE person_version (
        person_id uuid NOT NULL REFERENCES person,
        version integer NOT NULL CHECK (version >= 1),
        household_id uuid NOT NULL REFERENCES household,
        ledger_no bigint NOT NULL REFERENCES ledger_entry,
        event_type text NOT NULL,
        at timestamptz NOT NULL,
        data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
        PRIMARY KEY (person_id, version)
    );
    CREATE INDEX person_version_household_idx ON person_version (household_id);
    """)
    op.execute("""
    CREATE TRIGGER receipt_log_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON receipt_log
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER household_version_append_only
        BEFORE DELETE OR TRUNCATE ON household_version
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER person_version_append_only
        BEFORE DELETE OR TRUNCATE ON person_version
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    -- The one change a version row may ever see: the erasure function blanks values inside
    -- ``data``. Every key stays, and each value stays as it was or becomes null.
    CREATE FUNCTION allow_only_blanking() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF current_user = 'census_erasure'
            AND to_jsonb(NEW) - 'data' = to_jsonb(OLD) - 'data'
            AND NOT EXISTS (
                SELECT FROM jsonb_each(OLD.data) was
                FULL JOIN jsonb_each(NEW.data) becomes USING (key)
                WHERE was.value IS NULL OR becomes.value IS NULL
                    OR becomes.value NOT IN (was.value, 'null')
            )
        THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'append_only: UPDATE on % is refused', TG_TABLE_NAME
            USING ERRCODE = 'CC001';
    END
    $$;
    CREATE TRIGGER household_version_only_blanking
        BEFORE UPDATE ON household_version
        FOR EACH ROW EXECUTE FUNCTION allow_only_blanking();
    CREATE TRIGGER person_version_only_blanking
        BEFORE UPDATE ON person_version
        FOR EACH ROW EXECUTE FUNCTION allow_only_blanking();
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('sync_max_items', '20', 'integer',
         'Most records that a phone sends in one request', 'migration'),
        ('sync_max_item_bytes', '262144', 'integer',
         'Most bytes of one record', 'migration'),
        ('sync_lock_wait_ms', '5000', 'integer',
         'Longest wait for the ledger before a record is answered busy, in milliseconds',
         'migration'),
        ('sync_busy_retry_seconds', '30', 'integer',
         'Seconds that a phone waits after a busy answer', 'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
