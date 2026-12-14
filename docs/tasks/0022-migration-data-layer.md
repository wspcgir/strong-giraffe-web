# Migration Execution: Move Deploy Into the Data Layer

Status: in progress
Relates to: [../design/0002-deployment-environments.md](../design/0002-deployment-environments.md),
[../design/0003-schema-migrations.md](../design/0003-schema-migrations.md)

## What prompted this

0021 stood up the NixOS module for the backend service but never wired
up schema deployment — the deployed container had a `users` table that
didn't exist because nothing ever ran `sqitch deploy` against it. The
first fix considered was running `sqitch deploy` from inside the
`strong-giraffe-web` service itself (either embedded in its `ExecStart`
or a sibling oneshot unit gated by `Requires=`/`After=` in the same
container). Discarded both:

- Embedding it in the app's own startup, or gating the app's start on a
  sibling unit via `Requires=`/`After=`, re-couples the app's lifecycle to
  schema deployment — exactly what 0002 already decided against ("the
  database is the only thing with state, and its lifecycle is never
  coupled to the app's").
- A `Requires=`/`After=` dependency between two separate systemd units
  has a real gotcha: if the migrate unit's first attempt fails and only
  recovers via its own `Restart=on-failure`, the dependent unit's start
  job already failed in that transaction and has no reason to retry on
  its own. Working around that inside one container just reintroduces
  complexity 0002 was trying to avoid.
- The cross-container network race ("is the `postgres` container's
  Postgres daemon actually accepting connections yet") was the thing
  pushing toward retry-loop workarounds in the first place — a symptom
  of running the migration step from the *wrong* container.

## Decision: a data layer that owns migration deploy, an app layer that only verifies

Reframe the boundary: the **data layer** (the `postgres` container,
owned in `giraffic-jams`, outside this project) is responsible for
deploying every registered service's schema migrations. Each service
"registers" with it — in practice, a static Nix attrset mapping service
name to its migrations path and target database, not a runtime
protocol; a dynamic registry is more machinery than one app's worth of
services justifies right now. The **app layer**
(`strong-giraffe-web`'s own NixOS module) never applies migrations —
it only runs `sqitch verify` before starting, to confirm the schema
it depends on is actually in place.

This fixes the cross-container race for free: the data layer's migrate
step lives in the *same* container as `services.postgresql`, so it
orders after `postgresql.service` directly — a normal, reliable
same-host systemd dependency, not a network call across containers at
boot. The retry-loop problem mostly dissolves because there's no longer
a connection-readiness race to work around.

**Failure handling is asymmetric, matching each operation's risk:**
- **Deploy (a mutation):** on failure, revert to the last known-good
  change and stop — no retry loop. Retrying a failed migration blindly
  risks compounding bad state or masking a real bug in the migration
  itself; a human (or a corrected migration) needs to look at it.
- **Verify (read-only):** safe to retry indefinitely. The app's
  existing `Restart=on-failure`/`RestartSec=5` already does this —
  `sqitch verify` just becomes what it's checking before `exec serve`.

## Plan

Each step should leave both repos buildable; commit after each.

1. **`strong-giraffe-web`: expose the migrations directory + verify-only
   startup check.**
   - Add `services.strong-giraffe-web.migrations` option (path, default
     `../migrations`) to `nix/module.nix`.
   - Add `ExecStartPre` running `sqitch verify` against the
     `LoadCredential`-sourced `DATABASE_URL`, before the existing
     `exec ... serve`. Needs `sqitchPg` in the module's build inputs.
   - No deploy logic in this module at all after this step — confirms
     the app layer only ever reads migration state, never writes it.

2. **`giraffic-jams`: a reusable per-service migrate-unit generator in
   the data layer.**
   - In the `postgres` container's config, add a small helper that takes
     a registry attrset (`{ <service> = { migrations = <path>; dbName =
     <string>; }; }`) and produces one `migrate-<service>.service`
     oneshot per entry.
   - Each generated unit: `after`/`requires` `postgresql.service`,
     `wantedBy = [ "multi-user.target" ]`, `Type = "oneshot"`,
     `RemainAfterExit = true`, default `Restart` (none — failure is
     terminal by design).
   - `ExecStart` script: capture the last deployed change (`sqitch log
     --event deploy -n1`), run `sqitch deploy`; on failure, `sqitch
     revert --to <that change>` (or a full revert if nothing was
     deployed yet), then exit 1.
   - Add `sqitchPg` (and `postgresql` client tooling, for anything the
     script needs) to the `postgres` container's
     `environment.systemPackages`.

3. **Register `strong-giraffe-web` in the data layer's registry**, with
   `migrations = "${inputs.strong-giraffe}/migrations"` — the flake
   input's source tree already has the directory, no new flake output
   needed for this.

4. **Validate end-to-end on the real host**: `nixos-rebuild switch`,
   confirm `migrate-strong-giraffe-web.service` deploys cleanly inside
   `postgres`, confirm `strong-giraffe-web.service` starts (verify
   passes), then retest `admin create-user`.

## Open

- Narrowing the app's Postgres role to no-DDL privileges now that it
  never deploys schema — not required for this to work (Postgres
  doesn't enforce it either way yet), but a natural follow-up now that
  the app layer is verify-only.
- If a second service ever needs this, revisit whether the registry
  should generalize beyond a static Nix attrset — deferred, per 0002/0003's
  own pattern of not building for a future rung before it's needed.
