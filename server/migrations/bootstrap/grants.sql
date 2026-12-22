-- What the roles may do in this database, and what every later table grants by default.
-- Safe to run again.
CREATE EXTENSION IF NOT EXISTS postgis;

DO $$
BEGIN
    EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format(
        'GRANT CONNECT ON DATABASE %I TO census_release, census_app', current_database()
    );
END
$$;

ALTER SCHEMA public OWNER TO census_release;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO census_app, census_erasure, census_retention;

-- A later migration must name every right beyond these two.
ALTER DEFAULT PRIVILEGES FOR ROLE census_release IN SCHEMA public
    GRANT SELECT, INSERT ON TABLES TO census_app;
ALTER DEFAULT PRIVILEGES FOR ROLE census_release
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
