-- Deploy strong-giraffe-web:users_default_location to pg
-- requires: users
-- requires: locations

BEGIN;

ALTER TABLE users
    ADD COLUMN default_location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
    ADD COLUMN use_default_location BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
