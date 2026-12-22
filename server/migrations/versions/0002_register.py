"""The register: households and people. Only the projector writes it (S08)."""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A column that the row of an unreadable record does not fill is nullable (PA-51). Codes and
    # area IDs carry no foreign key: an unknown one is stored, never refused.
    op.execute("""
    CREATE TABLE household (
        id uuid PRIMARY KEY,
        reference text,
        status text NOT NULL
            CHECK (status IN ('active', 'held', 'duplicate', 'withdrawn', 'erased')),
        hold_reason text,
        version integer NOT NULL CHECK (version >= 1),
        village_id uuid,
        hobli_id uuid,
        taluk_id uuid,
        district_id uuid,
        sub_community text,
        sub_community_other text,
        head_name text,
        name_key text,
        mobile text,
        ration_card_type text,
        income_band text,
        house_tenure text,
        house_type text,
        land_band text,
        location geometry(Point, 4326),
        location_accuracy integer,
        collected_by uuid NOT NULL REFERENCES member,
        device_id uuid NOT NULL,
        organisation_id uuid,
        collected_at timestamptz,
        received_at timestamptz NOT NULL,
        consent_contact boolean,
        respondent_person_id uuid,
        form_version integer,
        added_answers jsonb,
        ledger_no bigint NOT NULL
    );
    CREATE INDEX household_district_idx ON household (district_id, status);
    CREATE INDEX household_taluk_idx ON household (taluk_id, status);
    CREATE INDEX household_village_idx ON household (village_id, status);
    CREATE INDEX household_collector_idx ON household (collected_by, collected_at);
    CREATE INDEX household_mobile_idx ON household (mobile);
    CREATE INDEX household_name_key_idx ON household (name_key);

    CREATE TABLE person (
        id uuid PRIMARY KEY,
        household_id uuid NOT NULL REFERENCES household,
        position integer NOT NULL,
        status text NOT NULL,
        version integer NOT NULL CHECK (version >= 1),
        name text,
        name_key text,
        relation text,
        gender text,
        lives_where text,
        marital_status text,
        education text,
        studying text,
        study_class text,
        work text,
        birth_date date,
        age_stated integer,
        mobile text,
        added_answers jsonb
    );
    CREATE INDEX person_household_idx ON person (household_id);
    CREATE INDEX person_name_key_idx ON person (name_key);

    GRANT UPDATE ON household, person TO census_app;
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
