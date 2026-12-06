# Schema Migrations: Sqitch

Status: decided

## Decision

[Sqitch](https://sqitch.org/) manages Postgres schema migrations —
deploy/revert/verify SQL scripts tracked by its own plan file and
bookkeeping schema. Diesel's own migration CLI (`diesel migration
run`/`revert`) is **not used as the migration runner**.

## Why

- **Deploy/revert/verify is a real rigor upgrade** over Diesel's plain
  up/down pairs: a verify script asserts a migration actually produced
  the expected result, not just that it ran without erroring.
- **CI/deploy can apply schema changes without Rust or Diesel
  installed** — Sqitch talks to Postgres directly from a plain SQL plan,
  consistent with the "migrations run as an explicit, separate step"
  decision in
  [0002-deployment-environments.md](./0002-deployment-environments.md).
  That decision already meant migrations would run as an external step
  via some CLI, not embedded in the app binary — Sqitch vs. `diesel_cli`
  was which external tool, not whether to embed.
- **Confirmed current and maintained** (checked rather than assumed):
  moved to a 5-maintainer `sqitchers` GitHub org, steady releases
  (v1.6.1 as of Jan 2026), packaged in nixpkgs (`sqitchPg`). The real
  cost is a Perl runtime dependency, not abandonment risk.
- **Doesn't meaningfully increase Diesel lock-in.** This was checked
  explicitly before deciding: Diesel's migration *runner* is just an
  external CLI running plain SQL against Postgres — no tighter a
  coupling than Sqitch's. The actual Diesel coupling is the application
  code's use of Diesel as a query builder (`table!`/`Queryable` macros in
  the Axum handlers), which exists identically regardless of which tool
  applies schema DDL. Migration-tool choice doesn't change that.

## What this means in practice

- **Sqitch owns the migration history**: a plan file plus
  deploy/revert/verify `.sql` scripts per change, applied via `sqitch
  deploy`/`sqitch revert` as the explicit migration step in every
  deployment rung from [0002-deployment-environments.md](./0002-deployment-environments.md).
- **Diesel CLI is still used, but only for codegen, never for running
  migrations.** After Sqitch applies a schema change, `diesel
  print-schema` regenerates `schema.rs` so Diesel's compile-time query
  checking stays in sync with the actual database. This step is required
  no matter which tool applied the DDL — it isn't an extra cost specific
  to choosing Sqitch over `diesel migration run`.
- **Nix**: `sqitch` (Postgres variant) needs to be added to the flake's
  `devShell` and to whatever environment runs the explicit migration step
  in deploy (the droplet/container's deploy tooling, and/or CI) — a Perl
  runtime dependency alongside the Rust toolchain, acceptable given it's
  a dev/deploy-time tool, never shipped in the app's runtime image.

## Open

- Exact repo layout for Sqitch's plan file and deploy/revert/verify
  scripts (e.g. a top-level `migrations/` vs. `sqitch/` directory) —
  deferred to actual project scaffolding, not a decision needed yet.
