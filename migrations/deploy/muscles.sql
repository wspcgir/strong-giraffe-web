-- Deploy muscles to pg
-- requires: users

BEGIN;

CREATE TABLE muscles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE INDEX muscles_user_id_idx ON muscles(user_id);
CREATE INDEX muscles_name_idx ON muscles(name);

COMMIT;
