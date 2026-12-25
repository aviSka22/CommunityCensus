"""The step-up confirmation: the secret of a phone, and the challenges that it answers."""

from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- The server makes the proof again to compare it, so it needs the secret and not its hash.
    ALTER TABLE device
        ADD COLUMN step_up_secret bytea CHECK (octet_length(step_up_secret) = 32),
        ADD COLUMN step_up_registered_at timestamptz,
        ADD CONSTRAINT device_step_up_is_whole
            CHECK ((step_up_secret IS NULL) = (step_up_registered_at IS NULL));

    CREATE TABLE step_up_challenge (
        id uuid PRIMARY KEY,
        member_id uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL REFERENCES device,
        nonce bytea NOT NULL CHECK (octet_length(nonce) = 32),
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        result text CHECK (result IN ('accepted', 'invalid', 'expired')),
        CONSTRAINT step_up_challenge_has_a_life CHECK (expires_at > created_at),
        CONSTRAINT step_up_challenge_use_has_its_result
            CHECK ((used_at IS NULL) = (result IS NULL))
    );
    CREATE INDEX step_up_challenge_phone_idx ON step_up_challenge (device_id, created_at);
    GRANT UPDATE (used_at, result) ON step_up_challenge TO census_app;

    CREATE FUNCTION refuse_second_use() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        RAISE EXCEPTION '%: what was used once stays used', TG_TABLE_NAME
            USING ERRCODE = 'CC004';
    END
    $$;

    CREATE TRIGGER step_up_challenge_fixed_columns
        BEFORE UPDATE ON step_up_challenge
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns('used_at', 'result');
    CREATE TRIGGER step_up_challenge_used_once
        BEFORE UPDATE ON step_up_challenge
        FOR EACH ROW WHEN (OLD.used_at IS NOT NULL) EXECUTE FUNCTION refuse_second_use();
    CREATE TRIGGER step_up_challenge_never_deleted
        BEFORE DELETE OR TRUNCATE ON step_up_challenge
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('step_up_challenge_seconds', '120', 'integer',
         'Seconds for which a phone can answer a challenge', 'migration'),
        ('step_up_challenges_per_hour', '20', 'integer',
         'Challenges that one phone gets in an hour', 'migration'),
        ('step_up_reregister_minutes', '10', 'integer',
         'Minutes after a sign-in with a code in which a phone may register its secret',
         'migration'),
        ('unlock_open_minutes', '15', 'integer',
         'Minutes for which what a member has unlocked stays open on the phone', 'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
