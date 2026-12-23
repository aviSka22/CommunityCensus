"""When a family was asked whether it agrees, and which notice was read to it."""

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- Empty in a row that was made before these two. Its submission says both, so a rebuild of the
    -- register fills them.
    ALTER TABLE household
        ADD COLUMN consent_at timestamptz,
        ADD COLUMN consent_notice_version integer;
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
