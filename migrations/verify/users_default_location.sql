-- Verify strong-giraffe-web:users_default_location on pg

BEGIN;

SELECT default_location_id, use_default_location
FROM users
WHERE FALSE;

ROLLBACK;
