-- Verify sessions on pg

SELECT id, user_id, created_at, expires_at
FROM sessions
WHERE FALSE;
