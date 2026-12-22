"""The nightly copy is taken with the application login, and a dump also reads the sequences."""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO census_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO census_app;
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
