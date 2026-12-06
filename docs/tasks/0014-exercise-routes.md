# Exercise CRUD Routes

Status: complete
Relates to: [0013-location-muscle-routes.md](./0013-location-muscle-routes.md)

## Goal

Third entity, same shape as Location/Muscle plus a required parent
(`muscle_id`).

## What was built

Same list/create/update/delete/restore shape as Location and Muscle.
Two things specific to Exercise:
- Create and update both verify the referenced `muscle_id` belongs to
  the current user before touching the database — the FK only
  guarantees the muscle exists, not that it's this user's.
- Delete's dependents check sums `exercise_variations` and
  `workout_sets` — either one present means archive instead of delete.

No separate "archive" endpoint: confirmed by re-reading
[0003-functional-requirements.md](../specs/0003-functional-requirements.md)
that the original "finish archiving" framing for Exercise (from
[0002-user-requirements.md](../specs/0002-user-requirements.md), before
the rule generalized to every entity) resolved into the same
delete-triggers-archive mechanism as Location/Muscle — not a standalone
button. Archiving is always the automatic consequence of attempting
delete with dependents present, uniformly.

## Verification

13 checks, all passed: cross-user muscle-ownership rejected on both
create and update (A can't create or re-point an exercise at B's muscle
id), cross-user isolation on list/update, the confirm-required/
confirm=true delete path, delete-with-a-logged-workout-set archiving
instead of deleting, and restore.

## Next

ExerciseVariation, then WorkoutSet. ExerciseVariation is the one with
the "native app had no delete action for variations at all" gap
(see 0003) — the web port adds one, same rule as everything else.
