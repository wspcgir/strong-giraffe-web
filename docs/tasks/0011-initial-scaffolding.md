# Initial Scaffolding: Schema, Migrations, Backend, Frontend

Status: complete
Relates to: [../design/0002-deployment-environments.md](../design/0002-deployment-environments.md), [../design/0003-schema-migrations.md](../design/0003-schema-migrations.md), [../design/0004-user-accounts.md](../design/0004-user-accounts.md), [../specs/0001-domain-model.md](../specs/0001-domain-model.md)

## Goal

Turn the accumulated design docs into a real, running project: schema,
migrations, a backend that compiles and serves, a frontend that boots.

## What exists now

- `flake.nix` — devShell with Rust toolchain, `diesel-cli`, `sqitchPg`,
  `postgresql`, `nodejs_22`. Verified working.
- `scripts/dev-db-{init,start,stop}.sh` — local dev Postgres lifecycle,
  data/socket directory deliberately outside the repo (see "Fixed along
  the way" below).
- `migrations/` — Sqitch project with deploy/revert/verify scripts for
  all 7 tables (`users`, `sessions`, `locations`, `muscles`, `exercises`,
  `exercise_variations`, `workout_sets`), matching
  [0001-domain-model.md](../specs/0001-domain-model.md) exactly:
  `archived_at`/`disabled_at` columns, `RESTRICT` FKs, an intensity range
  check constraint. Deployed and verified against the local dev database.
- `backend/` — Axum + Diesel (r2d2 pool) + clap CLI. `schema.rs` generated
  via `diesel print-schema` (Diesel is codegen-only, per
  [0003-schema-migrations.md](../design/0003-schema-migrations.md) —
  Sqitch owns the actual migrations). A `GET /health` route. A full admin
  CLI (`create-user`, `list-users`, `reset-password`, `disable-user`,
  `enable-user`, `delete-user`, `grant-admin`, `revoke-admin`) per
  [0004-user-accounts.md](../design/0004-user-accounts.md) — `delete-user`
  implements the archive-or-confirm rule: disables a user with any logged
  data instead of deleting (verified against a user with a dependent
  `locations` row), otherwise requires `--yes` to permanently delete
  (verified both the dry-run-without-`--yes` and confirmed-delete paths).
- `frontend/` — Vite + React + TypeScript, default template, not yet
  customized.

Everything above was actually run, not just written: `cargo build`,
`cargo clippy`, every admin subcommand exercised against a real database,
`cargo run -- serve` + `curl /health`, and `npm run dev` + a fetch of the
served page.

## Fixed along the way (not part of any prior decision, discovered during execution)

- The dev Postgres's data/socket directory had to move outside the repo
  (now under `$XDG_STATE_HOME/strong-giraffe-web` or
  `~/.local/state/strong-giraffe-web`). Reason: this is a local flake, so
  `nix develop`/`nix build` copy the project directory into the Nix store
  to evaluate it, and a live Unix socket is a file type Nix can't
  snapshot.
- Initialized git in the repo. Without it, Nix's local-flake copying
  grabs the entire directory tree indiscriminately (slow, and the same
  class of problem once `target/`/`node_modules/` exist) rather than
  respecting `.gitignore` via tracked files only.

## Known gaps, not yet built (next task, not forgotten)

- No HTTP login/session routes yet — `Session` and `verify_password`
  exist but are unused (visible as compiler warnings, left in rather than
  suppressed, since they're near-term work, not dead code).
- No business-logic routes for Location/Muscle/Exercise/Variation/
  WorkoutSet yet — only the schema and admin-user plumbing exist so far.
- Frontend is the unmodified Vite template.

## Next

Login/session HTTP routes and auth middleware, then the actual
entity CRUD routes per
[0003-functional-requirements.md](../specs/0003-functional-requirements.md),
then wiring the frontend to them.
