-- Deploy exercise_variations to pg
-- requires: exercises locations users

BEGIN;

CREATE TABLE exercise_variations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    location_id UUID REFERENCES locations(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE INDEX exercise_variations_user_id_idx ON exercise_variations(user_id);
CREATE INDEX exercise_variations_exercise_id_idx ON exercise_variations(exercise_id);
CREATE INDEX exercise_variations_location_id_idx ON exercise_variations(location_id);

COMMIT;
