# ExerciseVariation CRUD Routes

Status: complete
Relates to: [0014-exercise-routes.md](./0014-exercise-routes.md)

## Goal

Fourth entity. The one place this round where the web port adds a
capability that never existed natively at all (a delete action for
variations — see finding in
[0003-functional-requirements.md](../specs/0003-functional-requirements.md):
the native app's Edit Variation screen has an empty drawer, no delete
option whatsoever).

## What was built

- `GET/POST /exercises/:id/variations` — scoped to a specific exercise
  (ownership-checked), list supports the usual `?archived=true` toggle.
- `PATCH/DELETE /exercise_variations/:id`, `POST
  /exercise_variations/:id/restore` — flat, not nested, since a
  variation's own id is already globally unique and user-scoped once you
  have it; no need to repeat the parent exercise id in every mutation
  path.
- Create and update both validate an optional `location_id` belongs to
  the current user — same pattern as Exercise's `muscle_id` check.
- Responses join the location's name in directly (one query, no N+1) —
  the UI needs "name (location)" display (per the Select Variation
  picker in 0003) without a round trip per row.
- Delete follows the same archive-or-confirm rule; dependents =
  `workout_sets` referencing the variation.

## Verification

16 checks, all passed: cross-user rejection on listing/creating under
another user's exercise, on pointing at another user's location (create
*and* update), on touching another user's variation directly by id; the
joined `location_name` appearing correctly in the create response; the
full confirm-required/confirm=true delete path; delete-with-a-logged-set
archiving instead; restore.

## Next

WorkoutSet — the last entity, and the one with the most business logic:
previous-sets lookback, weekly per-muscle volume counts, the
day/exercise-grouped history view, and the create-on-save
timestamp-at-open semantics already decided.
