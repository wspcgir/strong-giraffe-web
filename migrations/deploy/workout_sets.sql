-- Deploy workout_sets to pg
-- requires: exercises exercise_variations users

BEGIN;

CREATE TABLE workout_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    variation_id UUID REFERENCES exercise_variations(id) ON DELETE RESTRICT,
    reps INTEGER NOT NULL,
    weight REAL NOT NULL,
    time TIMESTAMPTZ NOT NULL,
    intensity SMALLINT NOT NULL CHECK (intensity BETWEEN 0 AND 4),
    comment TEXT NOT NULL DEFAULT ''
);

CREATE INDEX workout_sets_user_id_idx ON workout_sets(user_id);
CREATE INDEX workout_sets_exercise_id_idx ON workout_sets(exercise_id);
CREATE INDEX workout_sets_variation_id_idx ON workout_sets(variation_id);
CREATE INDEX workout_sets_time_idx ON workout_sets(time);

COMMIT;
