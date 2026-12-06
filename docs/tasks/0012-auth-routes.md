# Login/Session Routes and Auth Middleware

Status: complete
Relates to: [../design/0004-user-accounts.md](../design/0004-user-accounts.md), [0011-initial-scaffolding.md](./0011-initial-scaffolding.md)

## Goal

The first slice of real HTTP behavior: log in, know who's logged in, log
out. Everything after this (entity CRUD routes) needs auth in place
first, since every table is scoped by `user_id`.

## What was built

- `POST /auth/login` — verifies the password against the stored Argon2
  hash, rejects disabled users, creates a `sessions` row, sets an
  HttpOnly/Secure/SameSite=Lax cookie.
- `POST /auth/logout` — deletes that session row, clears the cookie.
- `GET /auth/me` — requires a valid session.
- `CurrentUser` extractor (`src/extractors.rs`) — resolves the session
  cookie to a non-expired session and non-disabled user; collapses every
  failure mode (missing/malformed cookie, expired session, disabled
  user) into one 401, since none of those need to be distinguishable to
  the client. This is what every future authenticated route will use.
- `AppState` (wraps the DB pool, replacing the raw pool as router state)
  and `AppError` (clean `IntoResponse` mapping to 400/401/500) — small
  bits of scaffolding the above needed.

## Verification

Actually run, not just written, against the real dev database:
- Wrong password → 401. Correct password → 200 + session cookie.
- `/auth/me` without a cookie → 401; with the cookie → 200 with the
  right user.
- Logout → 204. Re-sending the *exact same* captured session id
  afterward → 401 — confirms the session row was really deleted
  server-side, not just that a client's cookie jar dropped it.
- Login against a disabled user → 401.

## Next

Entity CRUD routes (Location, Muscle, Exercise, ExerciseVariation,
WorkoutSet) per
[0003-functional-requirements.md](../specs/0003-functional-requirements.md),
scoped to `CurrentUser`, then wiring the frontend to all of this.
