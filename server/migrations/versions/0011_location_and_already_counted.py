"""The rule for the location reading, what the register keeps of it, and each question whether a
number is counted already.
"""

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- One rule for the state, and one for each district that has its own. A changed rule is a new
    -- row with a number of the form's changes, because a phone asks for both together.
    CREATE TABLE location_rule (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        area_id uuid NOT NULL REFERENCES area,
        rule text NOT NULL CHECK (rule IN ('off', 'try', 'required')),
        status text NOT NULL CHECK (status IN ('active', 'replaced')),
        change_seq bigint NOT NULL UNIQUE,
        source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
        set_by text NOT NULL,
        set_at timestamptz NOT NULL
    );
    CREATE UNIQUE INDEX location_rule_one_active_idx ON location_rule (area_id)
        WHERE status = 'active';
    GRANT UPDATE (status) ON location_rule TO census_app;

    -- The phone made the ID, and a repeat has the same one. The day's limit is counted from here.
    CREATE TABLE already_counted_check (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        checked_at timestamptz NOT NULL,
        number_hash text NOT NULL CHECK (number_hash ~ '^[0-9a-f]{64}$'),
        counted boolean NOT NULL
    );
    CREATE INDEX already_counted_check_member_idx ON already_counted_check (member_id, checked_at);
    -- prune_byproducts() has named this table since revision 0003.
    GRANT SELECT, DELETE ON already_counted_check TO census_retention;

    -- When the reading was taken, or why there is none. Both are empty in a row that was made
    -- before them. Its submission says it, so a rebuild of the register fills them.
    ALTER TABLE household
        ADD COLUMN location_reason text,
        ADD COLUMN location_at timestamptz;
    """)
    op.execute("""
    CREATE FUNCTION guard_location_rule() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF (OLD.status, NEW.status) <> ('active', 'replaced') THEN
            RAISE EXCEPTION 'location_rule: active, replaced, and never back'
                USING ERRCODE = 'CC004';
        END IF;
        RETURN NEW;
    END
    $$;

    -- The login that prunes takes what is past its window (PA-35), and nobody anything else.
    CREATE FUNCTION keep_recent_checks() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF current_user = 'census_retention' AND OLD.checked_at < now() - interval '7 days' THEN
            RETURN OLD;
        END IF;
        RAISE EXCEPTION 'append_only: DELETE on % is refused', TG_TABLE_NAME
            USING ERRCODE = 'CC001';
    END
    $$;

    CREATE TRIGGER location_rule_fixed_columns
        BEFORE UPDATE ON location_rule
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns('status');
    CREATE TRIGGER location_rule_moves_forwards
        BEFORE UPDATE ON location_rule
        FOR EACH ROW EXECUTE FUNCTION guard_location_rule();
    CREATE TRIGGER location_rule_never_deleted
        BEFORE DELETE OR TRUNCATE ON location_rule
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER already_counted_check_append_only
        BEFORE UPDATE OR TRUNCATE ON already_counted_check
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER already_counted_check_only_pruned
        BEFORE DELETE ON already_counted_check
        FOR EACH ROW EXECUTE FUNCTION keep_recent_checks();
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('already_counted_daily_limit', '40', 'integer',
         'Times in an Indian day that a member may ask whether a number is counted already',
         'migration'),
        ('location_try_seconds', '60', 'integer',
         'Seconds for which a phone looks for its location. The app has the number itself: no'
         ' route sends this one', 'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
