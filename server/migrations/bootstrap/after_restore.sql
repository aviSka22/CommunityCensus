-- Run as census_release after a restore, which leaves everything to census_release. These two
-- functions belong to roles of their own. A test compares the result with the source.
GRANT CREATE ON SCHEMA public TO census_erasure, census_retention;
ALTER FUNCTION erase_household(uuid) OWNER TO census_erasure;
ALTER FUNCTION prune_byproducts() OWNER TO census_retention;
REVOKE CREATE ON SCHEMA public FROM census_erasure, census_retention;
