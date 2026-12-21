-- Revert strong-giraffe-web:users_default_location from pg

BEGIN;

ALTER TABLE users
    DROP COLUMN default_location_id,
    DROP COLUMN use_default_location;

COMMIT;
