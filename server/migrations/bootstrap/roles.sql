-- The four roles. None is a superuser. Safe to run again.
-- S58 adds the two desk logins here (PA-50).
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'census_release') THEN
        CREATE ROLE census_release LOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'census_app') THEN
        CREATE ROLE census_app LOGIN;
    END IF;
    -- Will own the one function that may blank stored bytes (S39). Nobody signs in as it.
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'census_erasure') THEN
        CREATE ROLE census_erasure NOLOGIN;
    END IF;
    -- Owns the one function that prunes by-products (PA-35). Nobody signs in as it.
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'census_retention') THEN
        CREATE ROLE census_retention NOLOGIN;
    END IF;
    IF EXISTS (
        SELECT FROM pg_roles
        WHERE rolname IN ('census_release', 'census_app', 'census_erasure', 'census_retention')
          AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls)
    ) THEN
        RAISE EXCEPTION 'A census role has more rights than it may have. Take them away first.';
    END IF;
    -- A hosted admin is no superuser, so it must belong to the role whose defaults it sets. The
    -- check of a restore looks at the copy as census_app, and inherits nothing from it.
    IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
        EXECUTE format('GRANT census_release TO %I WITH INHERIT TRUE, SET TRUE', current_user);
        EXECUTE format('GRANT census_app TO %I WITH INHERIT FALSE, SET TRUE', current_user);
    END IF;
END
$$;

-- A migration hands a function to its owner. It inherits nothing from either role.
GRANT census_erasure, census_retention TO census_release WITH INHERIT FALSE, SET TRUE;
