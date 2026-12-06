-- Deploy locations to pg
-- requires: users

BEGIN;

CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE INDEX locations_user_id_idx ON locations(user_id);
CREATE INDEX locations_name_idx ON locations(name);

COMMIT;
