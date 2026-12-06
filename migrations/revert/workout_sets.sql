-- Revert workout_sets from pg

BEGIN;

DROP TABLE workout_sets;

COMMIT;
