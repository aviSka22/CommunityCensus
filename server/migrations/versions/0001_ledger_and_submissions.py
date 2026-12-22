"""The ledger, the submissions as received, and the shells of member and device."""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- Alembic's own table came with the default rights. The server reads it and no more.
    REVOKE INSERT ON alembic_version FROM census_app;

    CREATE TABLE member (
        id uuid PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE device (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        created_at timestamptz NOT NULL DEFAULT now()
    );
    GRANT UPDATE ON member, device TO census_app;

    CREATE TABLE ledger_head (
        id smallint PRIMARY KEY CHECK (id = 1),
        epoch integer NOT NULL CHECK (epoch >= 1),
        last_no bigint NOT NULL CHECK (last_no >= 0),
        last_entry_hash text NOT NULL CHECK (last_entry_hash ~ '^[0-9a-f]{64}$')
    );
    INSERT INTO ledger_head VALUES (1, 1, 0, repeat('0', 64));
    GRANT UPDATE ON ledger_head TO census_app;

    CREATE TABLE ledger_entry (
        ledger_no bigint PRIMARY KEY CHECK (ledger_no >= 1),
        epoch integer NOT NULL,
        event_type text NOT NULL,
        subject_id uuid,
        content_hash text NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
        previous_hash text NOT NULL CHECK (previous_hash ~ '^[0-9a-f]{64}$'),
        entry_hash text NOT NULL UNIQUE CHECK (entry_hash ~ '^[0-9a-f]{64}$'),
        actor_type text NOT NULL CHECK (actor_type IN ('member', 'system', 'technical')),
        actor_id uuid,
        at timestamptz NOT NULL,
        CONSTRAINT ledger_entry_actor_check CHECK ((actor_type = 'member') = (actor_id IS NOT NULL))
    );
    CREATE INDEX ledger_entry_subject_idx ON ledger_entry (subject_id);

    CREATE TABLE submission (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        record_id uuid NOT NULL UNIQUE,
        rev integer NOT NULL CHECK (rev >= 1),
        payload bytea NOT NULL,
        payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
        device_id uuid NOT NULL REFERENCES device,
        member_id uuid NOT NULL REFERENCES member,
        form_version integer,
        received_at timestamptz NOT NULL,
        ledger_no bigint NOT NULL UNIQUE REFERENCES ledger_entry,
        erased boolean NOT NULL DEFAULT false,
        erased_at timestamptz,
        erasure_request_id uuid,
        CONSTRAINT submission_bytes_match_hash
            CHECK (erased OR encode(sha256(payload), 'hex') = payload_hash),
        CONSTRAINT submission_erased_has_time CHECK (erased = (erased_at IS NOT NULL))
    );
    """)
    op.execute("""
    CREATE FUNCTION refuse_change() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        RAISE EXCEPTION 'append_only: % on % is refused', TG_OP, TG_TABLE_NAME
            USING ERRCODE = 'CC001';
    END
    $$;

    CREATE TRIGGER ledger_entry_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON ledger_entry
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER submission_append_only
        BEFORE DELETE OR TRUNCATE ON submission
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    -- The one change a stored submission may ever see: the erasure function replaces its bytes
    -- with a marker. Every other column, and any column added later, must stay as it is.
    CREATE FUNCTION allow_only_erasure() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    DECLARE
        may_change CONSTANT text[] := ARRAY['payload', 'erased', 'erased_at', 'erasure_request_id'];
    BEGIN
        IF current_user = 'census_erasure'
            AND NOT OLD.erased AND NEW.erased
            AND NEW.erased_at IS NOT NULL
            AND NEW.erasure_request_id IS NOT NULL
            AND NEW.payload IS DISTINCT FROM OLD.payload
            AND to_jsonb(NEW) - may_change = to_jsonb(OLD) - may_change
        THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'append_only: UPDATE on submission is refused' USING ERRCODE = 'CC001';
    END
    $$;
    CREATE TRIGGER submission_only_erasure
        BEFORE UPDATE ON submission
        FOR EACH ROW EXECUTE FUNCTION allow_only_erasure();

    CREATE FUNCTION guard_ledger_head() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF NEW.id <> OLD.id OR NEW.last_no <> OLD.last_no + 1 OR NEW.epoch < OLD.epoch THEN
            RAISE EXCEPTION 'ledger_head: the number rises by one and the epoch never falls'
                USING ERRCODE = 'CC002';
        END IF;
        RETURN NEW;
    END
    $$;
    CREATE TRIGGER ledger_head_moves_by_one
        BEFORE UPDATE ON ledger_head
        FOR EACH ROW EXECUTE FUNCTION guard_ledger_head();
    CREATE TRIGGER ledger_head_one_row
        BEFORE INSERT OR DELETE OR TRUNCATE ON ledger_head
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    -- S39 writes the body. Until then the one path that may blank bytes refuses.
    CREATE FUNCTION erase_household(request_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
    BEGIN
        RAISE EXCEPTION 'erasure_not_available' USING ERRCODE = 'CC003';
    END
    $$;
    GRANT EXECUTE ON FUNCTION erase_household(uuid) TO census_app;

    -- A new owner must hold CREATE on the schema, for the moment of the handover only.
    GRANT CREATE ON SCHEMA public TO census_erasure;
    ALTER FUNCTION erase_household(uuid) OWNER TO census_erasure;
    REVOKE CREATE ON SCHEMA public FROM census_erasure;
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
