-- Run as census_release on a database that a dump is about to be restored into, after the two
-- bootstrap files. The dump names the rights of every table in full; without this, each table
-- would also get today's defaults. The dump brings the defaults back at its end.
ALTER DEFAULT PRIVILEGES FOR ROLE census_release IN SCHEMA public
    REVOKE ALL ON TABLES FROM census_app;
