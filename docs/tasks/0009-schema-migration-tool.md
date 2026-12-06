# Choose Schema Migration Tool

Status: complete
Relates to: [../design/0003-schema-migrations.md](../design/0003-schema-migrations.md), [../design/0002-deployment-environments.md](../design/0002-deployment-environments.md)

## Goal

Decide how Postgres schema migrations get managed: Diesel's own
migration CLI, or a standalone tool.

## Research

Verified rather than assumed (live facts, not training-data recall):
Sqitch is actively maintained — moved to a 5-maintainer GitHub org,
steady releases (v1.6.1, Jan 2026), packaged in nixpkgs. Surveyed
alternatives surfaced real issues with some of them: Flyway pushed more
features behind a paid Enterprise tier (May 2025); Liquibase's license
shifted to the non-OSI Functional Source License; Atlas is a strong,
fast-growing tool but declarative (desired-state diffing), a different
paradigm than Diesel's imperative migrations, risking two competing
sources of schema truth; `barrel` (Rust-native) is abandoned/archived.

Also resolved a specific question before deciding: does picking Diesel's
own migration CLI create extra lock-in to Diesel, that a standalone tool
would avoid? No — Diesel's migration runner is just an external CLI
applying plain SQL, no tighter a coupling than Sqitch's. The real Diesel
coupling is the application code's use of it as a query builder, which
is identical regardless of which tool applies schema DDL. So "avoiding
lock-in" wasn't a real argument for either side.

## Decision

Sqitch manages migrations (deploy/revert/verify scripts), not Diesel's
built-in migration CLI. Diesel CLI (`diesel print-schema`) is still used,
but only for codegen after Sqitch applies a change — a step needed
regardless of which tool ran the DDL.

## Next

Diesel schema design itself (the actual tables, from
[0001-domain-model.md](../specs/0001-domain-model.md)), then scaffolding
both projects, auth mechanism specifics. Deferred: exact repo layout for
Sqitch's plan/script files.
