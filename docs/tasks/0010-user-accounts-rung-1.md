# User Accounts — Rung 1 + Admin CLI

Status: complete
Relates to: [../design/0004-user-accounts.md](../design/0004-user-accounts.md), [../specs/0001-domain-model.md](../specs/0001-domain-model.md)

## Goal

Pin down Rung 1 of the auth gradient (agreed on separately) concretely
enough to scaffold against: schema, session mechanism, and the admin
tooling needed to operate it without a self-serve recovery flow.

## Decisions

- Argon2 password hashing; server-side sessions in Postgres (not JWT —
  no advantage at this app's scale, and instant revocation matters more).
- No email verification or self-serve password reset at this rung —
  deliberate, not an oversight; recovery is a manual admin action.
- `User.disabled_at` extends the archive-or-confirm pattern already
  established for Location/Muscle/Exercise/ExerciseVariation to the new
  `User` entity: deleting a user with dependents (almost always true)
  disables them instead; a user with none can be permanently deleted
  after confirmation. Disabling also invalidates existing sessions
  immediately.
- Admin tooling is a **CLI** (subcommands on the same binary), not a web
  admin panel — resolved via explicit question, not assumed. Works
  identically at every rung of the deployment gradient (SSH, `cargo
  run`, later `kubectl exec`) with no admin-authz'd web surface needed.
- Commands: `create-user`, `list-users`, `reset-password`,
  `disable-user`, `enable-user`, `delete-user`, `grant-admin`/
  `revoke-admin`.

## Propagation

- [0001-domain-model.md](../specs/0001-domain-model.md): `User` entity
  added as the ownership anchor for every other table's `user_id`.
- New [0004-user-accounts.md](../design/0004-user-accounts.md) design
  doc holds the full account/session/CLI spec.

## Deferred

Email verification, self-serve password reset, a cascading "forget me"
user-deletion tool, and multi-admin workflow refinements (e.g. an audit
log) — all explicitly Rung-2-or-later, not forgotten.

## Next

Diesel schema design (now including `users`/`sessions`), scaffolding
both projects.
