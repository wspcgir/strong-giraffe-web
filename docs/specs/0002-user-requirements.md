# User Requirements

Status: captures product intent — read this before 0001-domain-model.md,
not instead of it

[0001-domain-model.md](./0001-domain-model.md) is a mechanical port of
what the native app's code currently does. This doc is about *why*, and
exists specifically to call out places where the native code is carrying
legacy or half-finished behavior that should not be ported as if it were
a deliberate, current feature. Findings below come from git history and
tracing actual navigation reachability in `MainActivity.kt`, not just
reading the model/schema in isolation.

## Core purpose (from the native README)

A workout logger that prioritizes entering *meaningful, comparable* data
so progressive-overload decisions (is this week harder than last week?)
are based on something real. The central problem it solves: the same
exercise name can mean very different difficulty depending on what
equipment/location you used, so logging needs enough specificity to keep
history comparable without forcing a combinatorial explosion of custom
exercises.

## Current mental model of "what differentiates a set" (confirmed live)

As actually wired up today:
- **Exercise** (the movement), tied to a **Muscle** for volume tracking.
- **ExerciseVariation** (optional) — distinguishes how the exercise was
  actually performed (e.g. a specific machine/cable at a specific
  location) without creating a duplicate exercise. A variation may
  optionally pin a **Location**.
- **Reps**, **Weight**, **Intensity** (5-level qualitative scale),
  **Comment**, **Time**.

This replaced an earlier model where a set directly referenced a
**Location** and a piece of **Equipment**. See "Legacy" below — this
isn't a guess, it's confirmed by git history (migration 1→2: "Manually
derive variations from existing equipment") and by dead code still in the
tree.

## Legacy — do not port as live features

- **Equipment entity and its CRUD screens** (`Equipment` model/entity/dao,
  `EquipmentListPage`, `EditEquipmentPage`, `EquipmentEditRedirection`).
  No navigation path reaches these screens: grepping the entire app for
  `navigate(EquipmentList...)` returns zero hits, and `HomePage` only
  exposes Locations/Muscles/Exercises/Sets. The concept was superseded by
  `ExerciseVariation`. **This is dead code in the source app, not a
  working feature** — don't build an Equipment CRUD feature into the web
  app unless you decide you want it back for its own sake.
- **`WorkoutSet.location` / `WorkoutSet.equipment`**: still columns in the
  schema, but never written by the current UI. `newWorkoutSet` never sets
  either; the real `updateWorkoutSet` call site in
  `EditSetPageViewModel.submit()` doesn't pass `location` at all; and
  `EditSetPageViewModel.changeLocation()` is explicitly annotated
  `@Deprecated("Changing location shouldn't do anything now")` and is a
  no-op. These are dead columns kept only so old migrated rows still
  parse. **The web schema should not give users a way to set a set's
  location/equipment directly.** Location still matters to a set, but
  only indirectly, through whichever `ExerciseVariation` was chosen.

`docs/specs/0001-domain-model.md` has been updated to flag these
explicitly rather than describing them as live relationships.

## In progress in the native app — finishing it here

- **Archive/restore exercise.** Full data-layer support exists in the
  native app: the `archived_exercise` table, DAO queries
  (`archiveExercise`, `restoreExercise`, `getArchivedExercise`,
  `getActiveExercises`), and `Exercise.isArchived` is computed and
  returned by `AppRepository.getExercises()`. But **no ViewModel or
  screen reads or writes it there** — `ExerciseListPageViewModel` doesn't
  even expose `isArchived` as a field. This read as an intended,
  half-built feature (hide exercises you've stopped doing without losing
  their logged history) rather than a legacy one — it fits the app's
  stated purpose of keeping history meaningful over time. **Decision: the
  web port finishes it** — archive/restore actions plus an
  active/archived filter on the exercise list, see "Decided" below.

## Confirmed live feature set (actual Home-screen entry points)

- **Locations** — list/create/edit/delete.
- **Muscles** — list/create/edit/delete.
- **Exercises** — list/create/edit/delete, each tied to a muscle.
  - **Exercise Variations** — list/create/edit/delete under an exercise,
    each optionally tied to a location.
- **Sets** — log (exercise + optional variation + reps + weight +
  intensity + comment + time), edit, delete; browse history grouped by
  day then exercise+variation; a progressive-overload-oriented lookback
  of previous sets for the same exercise/variation; weekly per-muscle set
  counts (Normal/Early-Failure intensity only, Sunday–Saturday week).
- **Data portability** — full JSON backup/restore (locations, muscles,
  exercises, variations, sets — notably *not* equipment, which reinforces
  that it's abandoned) and CSV export of set history.

## Decided

1. **Archive/restore exercise — finish it, and generalize it.** The web
   port builds the UI side the native app never got around to for
   Exercise, and extends the same archive-instead-of-delete concept to
   Location, Muscle, and ExerciseVariation too — any entity that can have
   dependents. This was prompted by auditing deletion behavior (see
   [0003-functional-requirements.md](./0003-functional-requirements.md)):
   deleting something with dependents archives it instead (reversible, no
   confirmation needed); deleting something with none shows a
   confirmation dialog first, then permanently deletes it. A `WorkoutSet`
   can never have dependents, so it's always in the second case.
2. **Equipment — dropped.** Not ported at all: no `equipment` table, no
   CRUD screens. `ExerciseVariation` (+ its optional `Location`) is the
   one mechanism for distinguishing how an exercise was performed.
3. **Creation is create-on-save, not create-then-edit.** Tapping "+"
   anywhere opens an unsaved draft; nothing is written until Save. A new
   set's timestamp is captured when its draft editor opens, not when
   Save is pressed — matching the real intent of logging a set right
   after performing it. Full mechanics in
   [0003-functional-requirements.md](./0003-functional-requirements.md).
4. **Prerequisite pages are unreachable, not gated.** Rather than letting
   you navigate to Exercises/Sets and then telling you what's missing,
   the entry points to them (Home's buttons) are hidden until their
   prerequisites exist. Direct navigation to a page whose prerequisites
   aren't met redirects to Home.
5. **Unify list screens onto one pattern — finishing another in-progress
   native direction, for the screens it actually fits.** The native app
   has three different list layouts (Locations/Exercises: a plain button
   per row; Muscles: a bespoke card with a progress bar; the
   Select-Exercise/Select-Variation sub-screens: alphabetically-grouped
   rows with separate Select/Edit icon affordances and a sort-order
   drawer). Commit history (`2a80d06`, "Improves List Pages") shows the
   alphabetically-grouped pattern was already being generalized across
   "exercise, variation, location, etc." before work moved on to other
   things. The web port finishes that unification for **Locations and
   Exercises**, which join the Select-Exercise/Select-Variation pickers
   on the same grouped layout, sort-order drawer, and create action. See
   [0003-functional-requirements.md](./0003-functional-requirements.md)
   for the mechanics. **Muscles and Sets are both exempt** — Muscles
   keeps its bespoke progress-bar card design (that's the point of the
   screen, not an incidental extra), and Sets keeps its day-grouped
   history view (it isn't a flat list of entities at all).
6. **Exercise's (and Variation's) mixed save behavior — unified to
   explicit save.** Every edit screen now stages changes locally and
   commits them only on an explicit Save/Done, including Edit Exercise's
   nested Variations and the standalone Edit Variation page, both of
   which auto-saved per field natively. This matches Edit Location/Edit
   Muscle, which already used explicit save. See
   [0003-functional-requirements.md](./0003-functional-requirements.md).
7. **Fractional weights are allowed.** Fixes the native app's
   integer-only weight input (it stored a float internally but the UI
   never let you enter one).
8. **"Locked" on Edit Set also disables Exercise/Variation selection.**
   Closes the native gap where a "locked"/view-only set could still have
   its exercise or variation changed.
9. **Multi-user scope: everything is per-account, nothing shared.**
   Locations, Muscles, Exercises, Variations, and Sets are all owned by
   one account and invisible to every other account — no shared/global
   muscle taxonomy, no cross-account anything. Each user builds their own
   full breakdown from scratch (their own Locations, their own Muscles,
   etc.), exactly like the native app's single-user model, just scoped by
   `user_id` instead of by device. This confirms the `user_id`-scoping
   note already in
   [0001-domain-model.md](./0001-domain-model.md).

## Open

None remaining — every question raised while documenting specs/requirements
is resolved. Next: Diesel schema/migrations, scaffolding both projects,
auth mechanism specifics (see `docs/tasks/`).
