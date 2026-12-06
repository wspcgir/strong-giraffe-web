-- Verify workout_sets on pg

SELECT id, user_id, exercise_id, variation_id, reps, weight, time, intensity, comment
FROM workout_sets
WHERE FALSE;
