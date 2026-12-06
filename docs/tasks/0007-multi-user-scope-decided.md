# Multi-User Data Scope — Decided

Status: complete
Relates to: [../specs/0002-user-requirements.md](../specs/0002-user-requirements.md), [../specs/0001-domain-model.md](../specs/0001-domain-model.md)

## Decision

All data is per-account; nothing is shared across accounts. Locations,
Muscles, Exercises, Variations, and Sets are all owned by one account and
invisible to every other one — no shared/global muscle taxonomy, no
cross-account anything. Each user builds their own full breakdown from
scratch, same as the native app's single-user model, just scoped by
`user_id` instead of by device.

This confirms (doesn't change) the `user_id`-scoping note already in
[0001-domain-model.md](../specs/0001-domain-model.md) — no schema change
needed as a result of this decision.

## Status of specs/requirements phase

This was the last open question across all three specs
([0001-domain-model.md](../specs/0001-domain-model.md),
[0002-user-requirements.md](../specs/0002-user-requirements.md),
[0003-functional-requirements.md](../specs/0003-functional-requirements.md)).
None remain open.

## Next

Diesel schema/migrations, scaffolding both projects (Rust/Axum backend,
Vite/React frontend), auth mechanism specifics (session vs. JWT — still
genuinely undecided, not yet raised as a question).
