# Location and Muscle CRUD Routes

Status: complete
Relates to: [0012-auth-routes.md](./0012-auth-routes.md), [../specs/0003-functional-requirements.md](../specs/0003-functional-requirements.md)

## Goal

First two entities of real business logic, chosen because they're the
simplest (name-only, no required parent) and establish the pattern the
remaining three (Exercise, ExerciseVariation, WorkoutSet) will follow.

## What was built

- `GET/POST /locations`, `GET/POST /muscles` — list (active by default,
  `?archived=true` for the archived set) and create.
- `PATCH/DELETE /locations/:id`, same for `/muscles/:id` — update, and
  delete following the shared archive-or-confirm rule (new
  `DeleteResult`/`DeleteStatus` type in `routes/delete_result.rs`,
  mirroring `admin::delete_user`'s logic exactly): archives automatically
  if anything depends on it, otherwise requires `?confirm=true`.
- `POST /:id/restore` for both.
- Every single query — list, create, update, delete, restore, the
  dependents count — filtered by `CurrentUser`'s id. No route trusts a
  path parameter alone.

## Verification

A full end-to-end script (two real user accounts, a running server, real
HTTP requests) checked:
- Create, list, rename.
- **Cross-user isolation**: user B gets a 404 — not a different error,
  not silent success — trying to read/update/delete user A's location by
  guessing its id.
- Delete-without-dependents: dry run (no `?confirm`) returns
  `confirm_required` and changes nothing; `?confirm=true` actually
  deletes.
- Delete-with-dependents: auto-archives regardless of `?confirm`,
  confirmed the row disappears from the active list and appears in
  `?archived=true`.
- Restore clears `archived_at`.
- Same full lifecycle repeated for Muscle (dependents table is
  `exercises` instead of `exercise_variations`).

## Fixed along the way

`diesel::r2d2::Error` (which compiles — it's a real type) is **not** the
error type `Pool::get()` actually returns; that's the plain `r2d2` crate's
own `Error`, re-exported but under a different path than expected. Added
`r2d2` as a direct dependency to name it correctly.

## Next

Exercise, ExerciseVariation, WorkoutSet — in that dependency order.
Exercise is the one that needs the archive/restore *list* UI pattern
(not just delete-triggered archiving) since that's the entity Rung 1's
"finish archiving" decision was about.
