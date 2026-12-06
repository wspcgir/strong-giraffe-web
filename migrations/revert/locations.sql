-- Revert locations from pg

BEGIN;

DROP TABLE locations;

COMMIT;
