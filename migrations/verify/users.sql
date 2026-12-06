-- Verify users on pg

SELECT id, email, password_hash, is_admin, disabled_at, created_at
FROM users
WHERE FALSE;
