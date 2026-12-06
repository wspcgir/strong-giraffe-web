# User Accounts: Rung 1

Status: decided

## Goal

Implement the first rung of the auth gradient discussed and agreed on
separately: minimal self-rolled accounts for a small, trusted set of
users, plus the admin tooling needed to run it without a self-serve
recovery flow.

## Decisions

### Password storage and sessions
- **Argon2** for password hashing (the current recommended default for
  new password-hashing code; no reason to reach for bcrypt/scrypt
  instead).
- **Server-side sessions in Postgres**, not JWT. A session is an opaque
  token in an HttpOnly, Secure cookie, backed by a `sessions` row. Chosen
  over JWT because Postgres is already the backbone and a session table
  gives instant revocation (disabling a user or logging out means
  deleting rows, not waiting out a token's expiry) with no
  refresh-token complexity. JWT's advantage — stateless validation across
  many independent services — doesn't apply at this app's scale or
  architecture.
- **No email verification, no self-serve password reset at this rung.**
  Recovery is manual: the operator (you) runs an admin command. This is
  the deliberate trade that defines Rung 1 — acceptable because every
  user is someone you know, not acceptable once a stranger could
  plausibly reach a signup page (that's the trigger for Rung 2, discussed
  separately, not part of this decision).

### Schema additions

`User` joins the entities in
[0001-domain-model.md](../specs/0001-domain-model.md) as the ownership
anchor every other table's `user_id` already scopes to:

- `id` (uuid, PK)
- `email` (string, unique)
- `password_hash` (string — Argon2 output, includes its own salt/params)
- `is_admin` (bool, default false)
- `disabled_at` (nullable timestamp) — this is a User's equivalent of the
  `archived_at` pattern already used for Location/Muscle/Exercise/
  ExerciseVariation: a disabled user's own data (their Locations,
  Muscles, Exercises, Sets) is untouched, they just can't log in or hold
  an active session. Naming it `disabled_at` rather than `archived_at`
  only because "disable a user" is the more natural verb than "archive a
  user" — same mechanism.
- `created_at` (timestamp)

`Session`:
- `id` (uuid or opaque random token, PK — this is the cookie value)
- `user_id` (FK → User, restrict delete — consistent with every other FK
  in the schema; a user with sessions isn't a "dependent" in the
  archive-trigger sense though, see below)
- `created_at`, `expires_at` (timestamps)

### Deleting/disabling a user follows the same rule as everything else

A `User` almost always has dependents (their own Locations, Muscles,
Exercises, Sets) — so it gets the same treatment already decided for
Location/Muscle/Exercise/ExerciseVariation: attempting to delete a user
with any dependent data **disables** them instead (sets `disabled_at`,
no confirmation needed, reversible), while a user with zero dependent
rows (e.g. someone who signed up and never entered anything) can be
confirmed-then-permanently-deleted. In practice, almost every real user
falls into the "gets disabled" case — that's expected and fine, it's the
same shape as every other entity in this app.

Disabling a user also **invalidates their existing sessions immediately**
(deletes their `sessions` rows) — otherwise "disabled" wouldn't take
effect until whatever session they're already holding naturally expired.

### Admin CLI (decided: CLI, not a web admin panel)

A CLI, not a web UI — no admin-authz'd web surface to build/secure for a
need that's currently just one operator (you), and it works identically
at every rung of the deployment gradient (`cargo run -- admin ...`
locally, `ssh droplet 'app admin ...'` remotely, `kubectl exec ... --
app admin ...` once there's a k8s rung) without needing network-exposed
admin endpoints at all.

Subcommands on the same binary (via `clap`, a `Commands::Admin(...)`
branch alongside `Commands::Serve`):

- `admin create-user --email <email> [--password <password>]` — if no
  password is given, generate one and print it once (there's no email
  flow to send it through yet at this rung; relay it out-of-band).
- `admin list-users` — id, email, created_at, disabled_at, is_admin.
- `admin reset-password --user <email-or-id> [--password <new>]` — same
  generate-and-print-once behavior if not given explicitly. This is the
  actual recovery mechanism at this rung.
- `admin disable-user --user <email-or-id>` — sets `disabled_at`, deletes
  their sessions.
- `admin enable-user --user <email-or-id>` — clears `disabled_at`
  (restore, matching every other entity's restore action).
- `admin delete-user --user <email-or-id>` — disables instead if the user
  has dependents, per the rule above; permanently deletes only if they
  have none.
- `admin grant-admin` / `admin revoke-admin --user <email-or-id>` — cheap
  to support now even with a single admin (you) today, in case a second
  trusted admin is ever added; no schema change needed later since
  `is_admin` already exists.

### In-app counterpart (not an admin utility, mentioned for completeness)

A basic "change my password" form for an already-logged-in user is the
natural user-side counterpart to the CLI's admin-side `reset-password` —
distinct from a *forgotten*-password flow (which needs email, deferred to
Rung 2). Small enough to build alongside login itself rather than as a
separate task.

## Deferred (explicitly, not forgotten)

- Email verification, self-serve "forgot password" (Rung 2 triggers).
- A true cascading/"forget me" hard-delete-everything tool for a user
  with data — not needed while every user is someone you know personally;
  revisit if/when an actual deletion request from a real stranger-ish
  user makes it necessary.
- Any workflow refinement for *multiple* admins (e.g. audit log of who
  ran what admin command) — fine with a single admin for now.
