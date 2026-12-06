-- Verify exercise_variations on pg

SELECT id, user_id, exercise_id, location_id, name, archived_at
FROM exercise_variations
WHERE FALSE;
