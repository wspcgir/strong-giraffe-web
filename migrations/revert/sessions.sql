-- Revert sessions from pg

BEGIN;

DROP TABLE sessions;

COMMIT;
