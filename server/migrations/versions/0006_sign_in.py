"""Signing in: the rest of member and device, one-time codes, sessions and their numbers."""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- A row that a shell already holds stays as it is: nothing true could be filled in. The two
    -- NOT VALID constraints ask every new or changed row for what it must have.
    ALTER TABLE member
        ADD COLUMN mobile text UNIQUE CHECK (mobile ~ '^[0-9]{10}$'),
        ADD COLUMN name text CHECK (char_length(name) BETWEEN 1 AND 100),
        ADD COLUMN language text NOT NULL DEFAULT 'kn' CHECK (language IN ('kn', 'en')),
        ADD COLUMN state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'switched_off')),
        ADD COLUMN frozen boolean NOT NULL DEFAULT false,
        ADD COLUMN former_ids uuid[] NOT NULL DEFAULT '{}',
        ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
        ADD CONSTRAINT member_has_a_number CHECK (mobile IS NOT NULL) NOT VALID;

    ALTER TABLE device
        ADD COLUMN install_id uuid,
        -- No I, L, O or U, and no 0 or 1: they are misread when a reference is read out.
        ADD COLUMN device_code text UNIQUE
            CHECK (device_code ~ '^[2-9A-HJKMNP-TV-Z]{4}$'),
        ADD COLUMN upload_credential_hash text UNIQUE
            CHECK (upload_credential_hash ~ '^[0-9a-f]{64}$'),
        ADD COLUMN credential_issued_at timestamptz,
        ADD COLUMN binding_state text NOT NULL DEFAULT 'replaced'
            CHECK (binding_state IN ('bound', 'replaced', 'lost')),
        ADD COLUMN platform text CHECK (platform IN ('android', 'ios')),
        ADD COLUMN os_version text,
        ADD COLUMN model text,
        ADD COLUMN app_version text,
        ADD CONSTRAINT device_install_key UNIQUE (member_id, install_id),
        ADD CONSTRAINT device_is_complete
            CHECK (install_id IS NOT NULL AND device_code IS NOT NULL) NOT VALID;
    -- Several old rows of one member cannot all be bound. From here on a new phone is.
    ALTER TABLE device ALTER COLUMN binding_state SET DEFAULT 'bound';
    CREATE UNIQUE INDEX device_one_bound_idx ON device (member_id)
        WHERE binding_state = 'bound';

    CREATE TABLE otp_code (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        mobile_key text NOT NULL CHECK (mobile_key ~ '^[0-9a-f]{64}$'),
        code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        tries_used integer NOT NULL DEFAULT 0,
        state text NOT NULL DEFAULT 'live'
            CHECK (state IN ('live', 'used', 'cancelled', 'exhausted')),
        provider text NOT NULL,
        install_id uuid,
        address_key text NOT NULL CHECK (address_key ~ '^[0-9a-f]{64}$'),
        verify_key text,
        CONSTRAINT otp_code_used_has_its_key CHECK ((state = 'used') = (verify_key IS NOT NULL))
    );
    CREATE INDEX otp_code_number_idx ON otp_code (mobile_key, created_at);
    CREATE INDEX otp_code_phone_idx ON otp_code (install_id, created_at);
    CREATE INDEX otp_code_address_idx ON otp_code (address_key, created_at);
    GRANT UPDATE (state, tries_used, verify_key) ON otp_code TO census_app;

    CREATE TABLE session (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        client_kind text NOT NULL DEFAULT 'phone',
        access_hash text NOT NULL UNIQUE,
        access_expires_at timestamptz NOT NULL,
        refresh_used_hash text UNIQUE,
        refresh_pending text[] NOT NULL,
        refresh_retired text[] NOT NULL DEFAULT '{}',
        refresh_last_used_at timestamptz NOT NULL DEFAULT now(),
        absolute_expires_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        ended_at timestamptz,
        end_reason text,
        CONSTRAINT session_end_has_its_reason CHECK ((ended_at IS NULL) = (end_reason IS NULL))
    );
    CREATE UNIQUE INDEX session_one_live_idx ON session (member_id) WHERE ended_at IS NULL;
    CREATE INDEX session_pending_idx ON session USING gin (refresh_pending);
    CREATE INDEX session_retired_idx ON session USING gin (refresh_retired);
    GRANT UPDATE ON session TO census_app;
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('otp_resend_wait_seconds', '30', 'integer',
         'Seconds from the first code to the next one for the same number', 'migration'),
        ('otp_resend_wait_later_seconds', '60', 'integer',
         'Seconds from the second and every later code to the next one', 'migration'),
        ('otp_sends_per_number_15min', '3', 'integer',
         'Codes sent to one number in 15 minutes', 'migration'),
        ('otp_sends_per_number_day', '6', 'integer',
         'Codes sent to one number in a day', 'migration'),
        ('otp_sends_per_phone_hour', '10', 'integer',
         'Codes asked for by one phone in an hour', 'migration'),
        ('otp_numbers_per_phone_day', '5', 'integer',
         'Different numbers that one phone asks a code for in a day', 'migration'),
        ('otp_sends_per_address_hour', '60', 'integer',
         'Codes asked for from one network address in an hour and not used', 'migration'),
        ('otp_numbers_per_address_hour', '30', 'integer',
         'Different numbers from one network address in an hour whose code was not used',
         'migration'),
        ('otp_answer_floor_ms', '800', 'integer',
         'Least time of every answer to a request for a code, in milliseconds', 'migration'),
        ('access_token_minutes_field', '720', 'integer',
         'Life of an access token of sanchalakas and hobli leaders, in minutes', 'migration'),
        ('access_token_minutes_senior', '60', 'integer',
         'Life of an access token of everyone else, in minutes', 'migration'),
        ('refresh_pending_max', '10', 'integer',
         'Refresh tokens whose replies may be lost in a row', 'migration'),
        ('refresh_idle_days', '30', 'integer',
         'Days without use after which a session is over', 'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
