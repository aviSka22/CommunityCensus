"""The record of every backup run, and what the file store and the nightly copy need."""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- One row at the end of each run. S44 adds kinds, so the kind is not checked against a list.
    CREATE TABLE backup_run (
        id uuid PRIMARY KEY,
        kind text NOT NULL CHECK (kind ~ '^[a-z][a-z_]*$'),
        environment text NOT NULL,
        started_at timestamptz NOT NULL,
        finished_at timestamptz NOT NULL,
        result text NOT NULL CHECK (result IN ('verified', 'failed')),
        checksum text CHECK (checksum ~ '^[0-9a-f]{64}$'),
        manifest_key text,
        detail jsonb NOT NULL DEFAULT '{}',
        -- The secured marker (S17) trusts these rows: a copy is verified only with its manifest.
        CONSTRAINT backup_run_verified_copy CHECK (
            kind <> 'nightly_copy' OR result <> 'verified'
            OR (checksum IS NOT NULL AND manifest_key IS NOT NULL)
        )
    );
    CREATE INDEX backup_run_newest_idx ON backup_run (kind, finished_at DESC);
    CREATE TRIGGER backup_run_append_only
        BEFORE UPDATE OR DELETE OR TRUNCATE ON backup_run
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('files.link_seconds', '300', 'integer',
         'Seconds for which a link to a stored file works', 'migration'),
        ('backup.scratch_factor', '2', 'integer',
         'Free space the nightly copy needs, as a multiple of the last copy', 'migration');

    -- The worker switches it on where an off-site store is named in the settings.
    INSERT INTO job_schedule (name, kind, every_seconds, daily_at, enabled) VALUES
        ('backup.nightly_copy', 'backup.nightly_copy', NULL, '01:30', false);
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
