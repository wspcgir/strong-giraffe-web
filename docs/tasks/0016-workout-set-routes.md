# WorkoutSet CRUD Routes and Weekly Volume Endpoint

Status: complete
Relates to: [0015-exercise-variation-routes.md](./0015-exercise-variation-routes.md)

## Goal

Fifth and last entity. All backend routes for the ported domain model are
now in place.

## What was built

- `POST/PATCH /workout_sets` — validates `exercise_id` ownership, and
  that an optional `variation_id` belongs to both the current user *and*
  that specific exercise (new check beyond what any other entity needed —
  a variation from a different exercise shouldn't be attachable even if
  you own it). Intensity validated to 0–4 before the DB ever sees it, so
  out-of-range is a 400, not a constraint-violation 500.
- `GET /workout_sets/:id` and the list endpoint both join exercise and
  variation names in directly. The list endpoint does double duty: it's
  both the unscoped history view (no `exercise_id`) and the
  previous-sets lookback (`exercise_id` present, `variation_id` matched
  exactly-or-NULL) — one endpoint, distinguished by whether `exercise_id`
  is given, rather than two near-identical ones.
- `GET /workout_sets/latest?exclude_id=` for the new-set pre-fill lookup.
- Delete never archives — nothing references a `WorkoutSet`, so it's
  always confirm-required/confirm=true, the simplest possible case of
  the shared rule.
- `GET /muscles/weekly-volume?now=<rfc3339>` — Sunday–Saturday week
  boundary computed in the *client's* offset (parsed from `now` as
  `DateTime<FixedOffset>`), matching the native app's on-device
  `TimeZone.currentSystemDefault()` rather than assuming the server's
  zone means anything. Counts intensity-2-or-3 sets for this week and
  last week, joined through exercise → muscle, every muscle included at
  zero.

## Verification

Full lifecycle plus the business logic: ownership/cross-exercise
rejection, intensity-range rejection, joined response shapes, cross-user
isolation, lookback-vs-full-history list semantics, latest-excluding-
self, the always-confirm delete path. For weekly volume specifically:
constructed test sets at the exact week-start boundary, one week prior,
two weeks prior, the next week's boundary, and with a non-qualifying
intensity — confirmed only the two in-range qualifying sets counted
toward `this_week` and the one in-range set counted toward `last_week`,
everything else correctly excluded. (One round-trip here: the test's
first expected count was wrong, not the implementation — it forgot an
earlier test set also fell inside the same week.)

## Status

All five entities now have complete CRUD routes: Location, Muscle,
Exercise, ExerciseVariation, WorkoutSet. Backend business logic from
docs/specs/0001-domain-model.md and 0003-functional-requirements.md is
fully implemented and verified.

## Next

Wiring the frontend to all of this — the Vite/React skeleton still has
no real UI. Also still open: backup/restore (JSON) and CSV export
endpoints, which exist in the domain model but weren't part of this
entity-by-entity pass.
