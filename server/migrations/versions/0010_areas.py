"""The places, from the state down to each village and ward, and the other names of a place."""

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    CREATE TABLE area (
        id uuid PRIMARY KEY,
        level text NOT NULL
            CHECK (level IN ('state', 'district', 'taluk', 'hobli', 'village', 'ward')),
        parent_id uuid REFERENCES area,
        district_id uuid REFERENCES area,
        taluk_id uuid REFERENCES area,
        hobli_id uuid REFERENCES area,
        name_kn text NOT NULL,
        name_en text NOT NULL,
        key_kn text NOT NULL,
        key_en text NOT NULL,
        kn_review text NOT NULL CHECK (kn_review IN ('awaiting', 'reviewed')),
        source_code text,
        lgd_code text,
        kgis_code text,
        shape geometry(MultiPolygon, 4326),
        assembly_id uuid,
        lok_sabha_id uuid,
        status text NOT NULL CHECK (status IN ('active', 'retired')),
        retired_at timestamptz,
        synthetic boolean NOT NULL,
        list_id text NOT NULL,
        changed_in integer NOT NULL CHECK (changed_in >= 1),
        CONSTRAINT area_retired_has_its_time
            CHECK ((status = 'retired') = (retired_at IS NOT NULL)),
        -- Each place names all that it lies in, and not itself. A record holds these four, so a
        -- family in a village without a hobli could not be saved.
        CONSTRAINT area_names_what_it_lies_in CHECK (
            (parent_id IS NULL) = (level = 'state')
            AND (district_id IS NULL) = (level IN ('state', 'district'))
            AND (taluk_id IS NULL) = (level IN ('state', 'district', 'taluk'))
            AND (hobli_id IS NULL) = (level NOT IN ('village', 'ward'))
            AND (level IN ('state', 'district')
                OR parent_id = coalesce(hobli_id, taluk_id, district_id))
        )
    );
    CREATE INDEX area_parent_idx ON area (parent_id);
    CREATE INDEX area_level_idx ON area (level, status);
    CREATE INDEX area_taluk_idx ON area (taluk_id, level);
    -- With the ID, a page of what changed is read from here as it stands, without sorting.
    CREATE INDEX area_changed_idx ON area (changed_in, id);
    GRANT UPDATE (name_kn, name_en, key_kn, key_en, kn_review, source_code, status, retired_at,
                  changed_in) ON area TO census_app;

    CREATE TABLE area_alias (
        id uuid PRIMARY KEY,
        area_id uuid NOT NULL REFERENCES area,
        alias text NOT NULL,
        alias_key text NOT NULL,
        kind text NOT NULL
            CHECK (kind IN ('former_name', 'older_spelling', 'short_form', 'kn_variant')),
        status text NOT NULL CHECK (status IN ('active', 'retired')),
        changed_in integer NOT NULL CHECK (changed_in >= 1),
        UNIQUE (area_id, alias_key)
    );
    CREATE INDEX area_alias_key_idx ON area_alias (alias_key);
    CREATE INDEX area_alias_changed_idx ON area_alias (changed_in, id);
    GRANT UPDATE (status, changed_in) ON area_alias TO census_app;

    -- The last five of an area are written by the release login alone, in later stages.
    CREATE TRIGGER area_fixed_columns
        BEFORE UPDATE ON area
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns(
            'name_kn', 'name_en', 'key_kn', 'key_en', 'kn_review', 'source_code', 'status',
            'retired_at', 'changed_in', 'lgd_code', 'kgis_code', 'shape', 'assembly_id',
            'lok_sabha_id');
    CREATE TRIGGER area_alias_fixed_columns
        BEFORE UPDATE ON area_alias
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns('status', 'changed_in');
    CREATE TRIGGER area_never_deleted
        BEFORE DELETE OR TRUNCATE ON area
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER area_alias_never_deleted
        BEFORE DELETE OR TRUNCATE ON area_alias
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('places_list_id', '"base"', 'text',
         'The list of places that is loaded. Only its loader changes this', 'migration'),
        ('places_page_size', '500', 'integer',
         'Places and other names in one answer, unless the phone asks for another number',
         'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
