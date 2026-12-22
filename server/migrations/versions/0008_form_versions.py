"""The versions of the form, and what they define: questions, options, notices, sub-communities."""

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    -- One number for each change of a version. A phone asks for all changes after the last one it
    -- has, so publishing takes a lock and the numbers are committed in their order.
    CREATE SEQUENCE form_change_seq;
    GRANT USAGE ON SEQUENCE form_change_seq TO census_app;

    CREATE TABLE consent_notice (
        version integer PRIMARY KEY CHECK (version >= 1),
        text_kn text NOT NULL,
        text_en text NOT NULL,
        text_hash text NOT NULL,
        kn_reviewed boolean NOT NULL DEFAULT false,
        legal_reviewed boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        -- The Kannada text, a zero byte, the English text.
        CONSTRAINT consent_notice_hash_fits CHECK (text_hash = encode(sha256(
            convert_to(text_kn, 'UTF8') || '\\x00'::bytea || convert_to(text_en, 'UTF8')), 'hex'))
    );
    GRANT UPDATE (kn_reviewed, legal_reviewed) ON consent_notice TO census_app;

    CREATE TABLE form_version (
        version_no integer PRIMARY KEY CHECK (version_no >= 1),
        based_on integer REFERENCES form_version,
        status text NOT NULL CHECK (status IN ('testing', 'published', 'withdrawn')),
        definition_text text NOT NULL,
        definition_hash text NOT NULL UNIQUE,
        consent_notice_version integer NOT NULL REFERENCES consent_notice,
        changes_core boolean NOT NULL,
        added_question_count integer NOT NULL CHECK (added_question_count >= 0),
        starts_at timestamptz,
        loaded_at timestamptz NOT NULL DEFAULT now(),
        loaded_by text NOT NULL,
        published_at timestamptz,
        published_by text,
        withdrawn_at timestamptz,
        withdrawn_by text,
        created_seq bigint NOT NULL,
        change_seq bigint NOT NULL UNIQUE,
        CONSTRAINT form_version_hash_fits_text
            CHECK (definition_hash = encode(sha256(convert_to(definition_text, 'UTF8')), 'hex')),
        CONSTRAINT form_version_based_on_an_earlier_one
            CHECK ((based_on IS NULL) = (version_no = 1) AND based_on < version_no),
        CONSTRAINT form_version_published_with_a_start CHECK (
            num_nulls(starts_at, published_at, published_by) IN (0, 3)
            AND (status = 'withdrawn' OR (status = 'published') = (published_at IS NOT NULL))
        ),
        CONSTRAINT form_version_withdrawn_once CHECK (
            num_nulls(withdrawn_at, withdrawn_by) IN (0, 2)
            AND (status = 'withdrawn') = (withdrawn_at IS NOT NULL)
        ),
        CONSTRAINT form_version_changed_after_loading CHECK (change_seq >= created_seq)
    );
    GRANT UPDATE (status, starts_at, published_at, published_by, withdrawn_at, withdrawn_by,
                  change_seq) ON form_version TO census_app;

    CREATE TABLE question (
        code text PRIMARY KEY,
        scope text NOT NULL CHECK (scope IN ('household', 'member')),
        type text NOT NULL,
        core boolean NOT NULL,
        register_column text,
        first_version integer NOT NULL REFERENCES form_version,
        label_kn text NOT NULL,
        label_en text NOT NULL,
        updated_in_version integer NOT NULL REFERENCES form_version,
        CONSTRAINT question_added_has_no_column CHECK (core OR register_column IS NULL)
    );
    GRANT UPDATE (register_column, label_kn, label_en, updated_in_version) ON question
        TO census_app;

    CREATE TABLE option (
        question_code text NOT NULL REFERENCES question,
        code text NOT NULL,
        label_kn text NOT NULL,
        label_en text NOT NULL,
        first_version integer NOT NULL REFERENCES form_version,
        retired_in_version integer REFERENCES form_version,
        placeholder boolean NOT NULL,
        PRIMARY KEY (question_code, code)
    );
    GRANT UPDATE (label_kn, label_en, retired_in_version, placeholder) ON option TO census_app;

    CREATE TABLE sub_community (
        code text PRIMARY KEY,
        name_kn text NOT NULL,
        name_en text NOT NULL,
        position integer NOT NULL CHECK (position >= 1),
        is_other boolean NOT NULL,
        placeholder boolean NOT NULL,
        first_version integer NOT NULL REFERENCES form_version,
        retired_in_version integer REFERENCES form_version
    );
    CREATE UNIQUE INDEX sub_community_one_other_idx ON sub_community (is_other) WHERE is_other;
    GRANT UPDATE (name_kn, name_en, position, placeholder, retired_in_version) ON sub_community
        TO census_app;

    -- Who gets a version while it is only being tried out (OQ-19).
    ALTER TABLE member ADD COLUMN form_test_group boolean NOT NULL DEFAULT false;
    """)
    op.execute("""
    -- The trigger names the columns that may change. Every other one, and any column added later,
    -- stays as it was written.
    CREATE FUNCTION keep_fixed_columns() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF to_jsonb(NEW) - TG_ARGV IS DISTINCT FROM to_jsonb(OLD) - TG_ARGV THEN
            RAISE EXCEPTION 'append_only: UPDATE of a fixed column of % is refused', TG_TABLE_NAME
                USING ERRCODE = 'CC001';
        END IF;
        RETURN NEW;
    END
    $$;

    -- Forwards only, and what one step wrote stays.
    CREATE FUNCTION guard_form_version() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF (OLD.status, NEW.status) NOT IN (
                ('testing', 'published'), ('testing', 'withdrawn'), ('published', 'withdrawn'))
            OR NEW.change_seq <= OLD.change_seq
            OR (OLD.status = 'published'
                AND (NEW.starts_at, NEW.published_at, NEW.published_by)
                    IS DISTINCT FROM (OLD.starts_at, OLD.published_at, OLD.published_by))
        THEN
            RAISE EXCEPTION 'form_version: testing, published, withdrawn, and never back'
                USING ERRCODE = 'CC004';
        END IF;
        RETURN NEW;
    END
    $$;

    CREATE FUNCTION keep_retired() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog AS $$
    BEGIN
        IF OLD.retired_in_version IS NOT NULL
            AND NEW.retired_in_version IS DISTINCT FROM OLD.retired_in_version
        THEN
            RAISE EXCEPTION '%: what is retired stays retired', TG_TABLE_NAME
                USING ERRCODE = 'CC004';
        END IF;
        RETURN NEW;
    END
    $$;

    CREATE TRIGGER consent_notice_fixed_columns
        BEFORE UPDATE ON consent_notice
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns('kn_reviewed', 'legal_reviewed');
    CREATE TRIGGER form_version_fixed_columns
        BEFORE UPDATE ON form_version
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns(
            'status', 'starts_at', 'published_at', 'published_by', 'withdrawn_at', 'withdrawn_by',
            'change_seq');
    CREATE TRIGGER form_version_moves_forwards
        BEFORE UPDATE ON form_version
        FOR EACH ROW EXECUTE FUNCTION guard_form_version();
    CREATE TRIGGER question_fixed_columns
        BEFORE UPDATE ON question
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns(
            'register_column', 'label_kn', 'label_en', 'updated_in_version');
    CREATE TRIGGER option_fixed_columns
        BEFORE UPDATE ON option
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns(
            'label_kn', 'label_en', 'retired_in_version', 'placeholder');
    CREATE TRIGGER option_stays_retired
        BEFORE UPDATE ON option
        FOR EACH ROW EXECUTE FUNCTION keep_retired();
    CREATE TRIGGER sub_community_fixed_columns
        BEFORE UPDATE ON sub_community
        FOR EACH ROW EXECUTE FUNCTION keep_fixed_columns(
            'name_kn', 'name_en', 'position', 'placeholder', 'retired_in_version');
    CREATE TRIGGER sub_community_stays_retired
        BEFORE UPDATE ON sub_community
        FOR EACH ROW EXECUTE FUNCTION keep_retired();

    CREATE TRIGGER consent_notice_never_deleted
        BEFORE DELETE OR TRUNCATE ON consent_notice
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER form_version_never_deleted
        BEFORE DELETE OR TRUNCATE ON form_version
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER question_never_deleted
        BEFORE DELETE OR TRUNCATE ON question
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER option_never_deleted
        BEFORE DELETE OR TRUNCATE ON option
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    CREATE TRIGGER sub_community_never_deleted
        BEFORE DELETE OR TRUNCATE ON sub_community
        FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
    """)
    op.execute("""
    INSERT INTO config (key, value, value_type, description, updated_by) VALUES
        ('form_start_lead_hours', '48', 'integer',
         'Least hours between publishing a version of the form and its start', 'migration'),
        ('forms_page_size', '5', 'integer',
         'Versions of the form in one answer, unless the phone asks for another number',
         'migration');
    """)


def downgrade() -> None:
    raise RuntimeError("A revision is never taken back. Add a new one, or go to a restore point.")
