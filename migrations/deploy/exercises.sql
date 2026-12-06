-- Deploy exercises to pg
-- requires: muscles users

BEGIN;

CREATE TABLE exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    muscle_id UUID NOT NULL REFERENCES muscles(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE INDEX exercises_user_id_idx ON exercises(user_id);
CREATE INDEX exercises_muscle_id_idx ON exercises(muscle_id);
CREATE INDEX exercises_name_idx ON exercises(name);

COMMIT;
