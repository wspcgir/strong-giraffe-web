# Domain Model

Status: ported from native app, source of truth for logic parity

Ported from `~/projects/strong-giraffe` (`model/`, `repository/entity/`,
`repository/dao/`, `repository/AppRepository.kt`). This is the behavior the
web app's backend must reproduce exactly, modulo the multi-user addition
(every table below gains a `user_id`/owner column not present natively,
scoping all queries to the authenticated user).

**Read [0002-user-requirements.md](./0002-user-requirements.md) first.**
It identifies parts of this schema that are legacy/dead in the native app
(the `Equipment` entity, `WorkoutSet.location`/`WorkoutSet.equipment`) and
one feature that's data-layer-complete but never wired into the native
UI (exercise archiving). This doc still records their shape for
reference, but flags each one inline — don't treat their presence here as
license to build them as live features without the product decision
those get flagged for.

**Web schema departs from the native one in two deliberate ways**, per
the deletion/archiving decision in
[0003-functional-requirements.md](./0003-functional-requirements.md):
1. Every entity that can have dependents — `Location`, `Muscle`,
   `Exercise`, `ExerciseVariation` — gets its own nullable `archived_at`
   timestamp column directly on its table. (Exercise's native equivalent
   was a separate `archived_exercise` join table; that only existed as a
   Room-migration artifact, not a deliberate design choice, so the web
   schema doesn't carry it forward — one column per table instead.)
2. Every foreign key that was `ON DELETE CASCADE` natively is
   `ON DELETE RESTRICT` in the web schema. Cascading was exactly the
   silent-data-loss problem the archiving decision exists to prevent;
   application code checks for dependents and archives instead of ever
   issuing a delete that the database would need to cascade.

## Core entities

### User — new, no native equivalent
Every entity below is scoped to one of these; see
[0004-user-accounts.md](../design/0004-user-accounts.md) for the full
account/auth design (password hashing, sessions, admin CLI). Schema and
archiving behavior summarized here since it's the ownership anchor every
other table's `user_id` FK (restrict delete) points to:
- `id` (uuid, PK), `email` (unique string), `password_hash` (string),
  `is_admin` (bool), `disabled_at` (nullable timestamp — this entity's
  version of `archived_at`, see below), `created_at` (timestamp)
- Follows the same archive-or-confirm rule as every other entity: delete
  disables instead if the user has any dependent rows (which is almost
  always true, since Locations/Muscles/Exercises/Sets all belong to a
  user), confirms-then-permanently-deletes only if they have none.

### Location
- `id` (uuid, PK), `name` (string), `archived_at` (nullable timestamp,
  web schema only — see note above)
- Exists to distinguish equipment between different physical gyms/places.

### Muscle
- `id` (uuid, PK), `name` (string), `archived_at` (nullable timestamp,
  web schema only)

### Equipment — LEGACY, see requirements doc
- `id` (uuid, PK), `name` (string), `location_id` (FK → Location, cascade delete)
- **Not reachable from the native app's UI at all** (no navigation path
  reaches its list/edit screens) and superseded by `ExerciseVariation`.
  Recorded here only so the shape is documented; see
  [0002-user-requirements.md](./0002-user-requirements.md) before deciding
  whether this exists in the web app at all.

### Exercise
- `id` (uuid, PK), `name` (string), `muscle_id` (FK → Muscle, restrict
  delete), `archived_at` (nullable timestamp)
- Natively, `is_archived` was derived from a separate `archived_exercise`
  join table rather than being a column — the web schema uses a direct
  column instead (see note above). Semantics are the same either way:
  archiving sets it, restoring clears it.

### ExerciseVariation
- `id` (uuid, PK), `name` (string), `exercise_id` (FK → Exercise,
  restrict delete), `location_id` (FK → Location, restrict delete,
  **nullable**), `archived_at` (nullable timestamp, web schema only)
- A variation differentiates the same exercise performed differently (e.g.
  at a specific location/machine) without duplicating the exercise.

### WorkoutSet
- `id` (uuid, PK)
- `exercise_id` (FK → Exercise, restrict delete)
- `location_id` — LEGACY, never written by the native UI. The
  `@Deprecated` no-op `changeLocation()` in `EditSetPageViewModel`
  confirms it's vestigial; the real `submit()` path never sets it. Don't
  give web users a way to set this directly — location on a set comes
  only indirectly, through the chosen variation.
- `equipment_id` — LEGACY, same story, always null in practice. Also
  **no FK constraint** was ever declared on it in the native schema even
  while it was live.
- `variation_id` (FK → ExerciseVariation, restrict delete, nullable)
- `reps` (int)
- `weight` (float)
- `time` (stored as epoch seconds; `Time` wraps an `Instant`)
- `intensity` (int 0–4, see Intensity below)
- `comment` (string, may be empty)

### Archiving (Location, Muscle, Exercise, ExerciseVariation)
Natively this only existed, half-built, for Exercise (a separate
`archived_exercise` join table, never read or written by any screen —
see [0002-user-requirements.md](./0002-user-requirements.md)). The web
port generalizes it to all four entities that can have dependents, as a
plain `archived_at` column on each one (see the note at the top of this
doc), and actually wires it up:
- Archiving = set `archived_at = now()`. Idempotent — archiving an
  already-archived row is a no-op.
- Restoring = set `archived_at = NULL`.
- "Active" = `archived_at IS NULL`; "archived" = `archived_at IS NOT NULL`.
- List endpoints default to active-only, with a flag/filter to include
  archived rows (needed for the restore UI).
- Selection pickers (e.g. "pick a Location for this Variation") only ever
  offer active rows.
- See [0003-functional-requirements.md](./0003-functional-requirements.md)
  ("Deletion: archive when something depends on it...") for exactly when
  this fires: any time a delete is attempted on an entity that currently
  has dependents, archiving happens automatically in place of the delete.

## Value types

| Type | Shape | Notes |
|---|---|---|
| `Reps` | int | |
| `Weight` | float | |
| `Time` | epoch seconds (UTC instant) | Display formatting (date, time-of-day) is presentation-only, done against the viewer's local timezone. |
| `Comment` | string | May be empty, never null in `WorkoutSet`. |
| `Intensity` | int enum, 0–4 | See below. |

### Intensity (enum, exact values matter — stored as int)

| Int | Name | Meaning |
|---|---|---|
| 0 | No Activation | Might as well have been moving your arms through the air. |
| 1 | Easy | Didn't feel close to failure at all the whole set. |
| 2 | Normal | Failed near end of set, or had very few reps in reserve. |
| 3 | Early Failure | A very hard set — e.g. set out to do 12, failed at 5. |
| 4 | Pain | The movement felt painful at any point during the set. |

Only intensities **2 and 3** ("Normal" and "Early Failure") count as a
productive set for weekly muscle-volume tracking (see below) — this is a
`1 < intensity < 4` check in the native SQL, i.e. strictly between Easy and
Pain.

## Business logic to replicate exactly

### Week range
A "week" runs **Sunday through Saturday** (not ISO Monday-start), computed
in the viewer's current timezone:
```
daysSinceSunday = isoDayNumber(date.dayOfWeek) % 7   // Sunday -> 0
startOfWeek = startOfDay(date - daysSinceSunday)
endOfWeek   = startOfWeek + 7 days
```

### Weekly muscle set counts (`setsForMusclesInWeek`)
For "this week" and "last week" (the 7-day window immediately prior),
count sets per muscle where `1 < intensity < 4` (Normal or Early Failure
only), joining `workout_set → exercise → muscle`. Every muscle appears in
the result (left join), with count 0 if no qualifying sets. Result:
`{ range, perMuscle: { muscleId → { name, thisWeek, lastWeek } } }`.

### Grouping set history for display (`SetSummary.groupSetsByDateAndExercise`)
Sort sets newest-first, group by calendar date, then within each date
group by `exerciseId + (variationId ?? "")`. Produces nested groups:
date → (exercise+variation) → sets. Used to render a workout history feed
grouped by day, then by exercise.

### "Latest set" lookups
Several queries fetch the most recent set under various filters — overall,
excluding a given set id, or for a specific exercise at a specific
location excluding a given set id — ordered by `time DESC LIMIT 1`. Used
to pre-fill a new set's reps/weight/intensity from the last time the same
exercise was logged.

### Deletion safety — native had the idea but never wired it up; web port generalizes and finishes it
`AppRepository.isExerciseSafeToDelete` checks whether an exercise has any
variations or workout sets referencing it. **Correction from an earlier
version of this doc: nothing in the native UI calls this.**
`EditExercisePageViewModelImpl.delete()` calls `repo.deleteExercise(id)`
directly with no check at all — confirmed by grepping every source file
for `isExerciseSafeToDelete`; the only hits are its own definition in
`AppRepository`/`ArchivedExercise.kt`. Deleting an exercise in the native
app silently cascaded (DB `ON DELETE CASCADE`) through its variations and
every workout set logged against it, with no warning and no confirmation
dialog — and the same was true of Muscle and Location, transitively.

The web port properly realizes the "safe to delete" check this was
clearly gesturing at, and extends it to every entity that can have
dependents (not just Exercise): see "Deletion: archive when something
depends on it, confirm when nothing does" in
[0003-functional-requirements.md](./0003-functional-requirements.md).

### Backup / restore
`Backup` = `{ locations, muscles, exercises, variations, sets }` (plain
list-of-lists, no archived-exercise state, no equipment — equipment is
**not** included in backup/restore today, carry that gap over as-is).
The wire format matches the native app's actual kotlinx.serialization
output exactly, not a cleaner shape of the web port's own invention —
ids and `Reps`/`Weight`/`Comment`-typed fields serialize as `{"value":
...}`, not bare scalars (verified against a real native export, not
inferred from the Kotlin `data class` shapes alone).

**Decided (web port only, supersedes native): Restore wipes every
existing row the caller owns, then bulk-inserts the file —
ignore-on-conflict by id, same as native, but only as a last-resort
safety net against an id collision with a *different* user's rows, not
the primary merge strategy.** Native `restoreFromBackup` only ever
merges (ignore-on-conflict, never deletes first), which is fine for a
single-user app but produces a silently-confusing result in a
multi-user one: a backup's ids are fixed at creation by whichever
client first made the record, so restoring the same file into a
*different* account than whatever last claimed those ids does nothing
at all, no error — exactly what happened once in practice and prompted
this decision. Wipe-then-restore makes Restore an unambiguous "this
file is now my data" operation instead. Validation (intensity range,
valid epoch-seconds time) happens before the wipe, in the same
transaction as the wipe+insert, so a malformed file never touches
existing data.

### CSV export (`createCSV`)
Columns, in order:
```
id,exerciseName,exerciseId,variationName,variationId,reps,weight,time,intensity
```
One row per `SetSummary` (i.e. the enriched view with exercise/variation
names joined in, not raw `workout_set` rows). `time` is serialized via
`SetSummary.time.toString()` (a `LocalDateTime`), `intensity` as its int
code.

## Repository operations to port 1:1

Grouped by entity, these are `AppRepository`'s public methods — the web
backend's API/handlers should offer the same operations with the same
semantics (new-entity defaults, cascade behavior, ordering):

Delete is written below as "delete (→ archive if dependents exist)" for
every entity that can have dependents — see
[0003-functional-requirements.md](./0003-functional-requirements.md) for
the exact rule (archive if dependents exist and no confirmation needed;
otherwise confirm, then hard-delete). This replaces the native app's
unconditional cascade-delete for every entity below marked this way.

- **Location**: create (default name "New Location", not persisted until
  save — see "Entity creation" in the functional-requirements doc),
  update name, list active (with an archived-filter option), delete (→
  archive if dependents exist).
- **Muscle**: create (default name "New Muscle", create-on-save), update
  name, list active (with an archived-filter option), delete (→ archive
  if dependents exist).
- **Equipment** — LEGACY, see requirements doc: create under a location
  (default name "New Equipment"), update name+location, list (ordered by
  location then name), delete. Exists in `AppRepository` but has no
  reachable UI call site, and isn't ported at all.
- **Exercise**: create under a muscle (default name "New Exercise",
  create-on-save), update name+muscle, get by id, list active (with an
  archived-filter option), archive/restore, delete (→ archive if
  dependents exist).
- **ExerciseVariation**: create under an exercise (default name "New
  Variation", no location, create-on-save), update name+location, list
  for an exercise (plain, and a variant joined with location name,
  active-only with an archived-filter option), list all, get by id
  (joined with location name), delete (→ archive if dependents exist —
  new in the web port, the native app had no delete path for variations
  at all).
- **WorkoutSet**: create under an exercise (defaults: 10 reps, 0 weight,
  Normal intensity, empty comment, time = the moment the draft editor was
  opened, not the moment Save is pressed — create-on-save, see the
  functional-requirements doc), update (full field set, or a convenience
  overload that only overrides specified fields from an existing set),
  get by id (plain and "content" form joined with exercise/variation
  names), list all, delete (always confirm, never archived — a set can't
  have dependents), "latest not this id", "set summaries for
  exercise+variation before a cutoff time, limited N" (used for
  progressive-overload lookback).
- **Cross-cutting**: `createBackup`/`restoreFromBackup`, `createCSV`,
  `dropDb` (deletes all rows from every table — used for a full local
  reset, semantics TBD for multi-user: must only ever affect the calling
  user's rows, never a global wipe).

## Known gaps/inconsistencies in the native app

The legacy/dormant items (`Equipment`, `WorkoutSet.location`/`equipment_id`,
exercise archiving) are covered in
[0002-user-requirements.md](./0002-user-requirements.md), not repeated
here. One remaining operational gap, not a logic/legacy issue:

- `dropDb` is a full-table wipe with no scoping — in the native app this is
  fine (single user, single device). The web port must scope this to the
  calling user; flag this explicitly when implementing rather than
  replicating the native "wipe everything" behavior verbatim.
