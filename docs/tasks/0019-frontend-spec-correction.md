# Corrective Pass: Match the Frontend Spec Exactly, Not an Approximation

Status: complete
Relates to: [0017-frontend-first-slice.md](./0017-frontend-first-slice.md), [0018-frontend-muscles-exercises.md](./0018-frontend-muscles-exercises.md)

## What prompted this

Mid-way through building the Sets screens, I proposed two shortcuts:
collapsing the native app's full-screen Select Exercise/Select Variation
pickers into plain `<select>` dropdowns, and routing variation
creation/editing through the already-built Edit Exercise page instead of
a standalone screen. The user rejected both explicitly ("No, do not make
simplifications or changes") and, on being asked, confirmed the fix
should apply retroactively: the first frontend slice (0017) and the
Muscles/Exercises follow-up (0018) had already taken similar shortcuts
— inline editing on list pages instead of separate Edit screens, and
plain lists instead of the spec's alphabetic-grouped unified pattern —
that needed the same correction, not just the screen in front of me at
the time.

## What was actually wrong

- **Locations and Exercises** rendered as plain `<ul>` lists with inline
  name-editing on the list page itself, instead of the alphabetic-
  grouped unified pattern + a separate Edit screen per
  [0003-functional-requirements.md](../specs/0003-functional-requirements.md)
  ("List screens").
- **Muscles** had the right bespoke card design (correctly exempt from
  the unified pattern) but also edited inline instead of navigating to
  a separate Edit Muscle screen.
- **No standalone Edit Variation screen existed at all** — variations
  were only editable inline within Edit Exercise, which is correct for
  *that* screen but doesn't cover the native app's separate
  pencil-icon-reachable Edit Variation screen (the one place the native
  app has zero delete capability — new in the web port).
- **Select Exercise/Select Variation were about to become dropdowns**
  instead of full picker screens with alphabetic grouping, select vs.
  edit as distinct actions, and a create-new path.

## What was built to fix it

- **`GroupedList`** and **`SelectionPicker`** — two shared components
  implementing the one underlying pattern the native app's `SelectionPage`
  composable already used in both of its real contexts (standalone
  lists collapse select+edit into one action; pickers keep them
  distinct). `lib/alphabeticGroups.ts` is the pure grouping function
  both sit on.
- **Locations and Exercises** rebuilt on `GroupedList`. **New
  `EditLocationPage`/`EditMusclePage`** — separate screens, explicit
  save, archive-or-confirm delete, matching `EditExercisePage`'s already-
  correct shape. **Muscles** keeps its bespoke card list but now
  navigates to `EditMusclePage` on click instead of editing inline.
- **New standalone `EditVariationPage`** — Name + Location, Location
  being a `SelectionField` that switches (in-component view-mode, not a
  route change, so the draft survives) to `SelectionPicker` scoped to
  Locations. Adds a delete action that never existed natively.
- **`SetsPage`/`EditSetPage`** built with the pickers done properly from
  the start: Select Exercise/Select Variation are in-component view-mode
  switches rendering `SelectionPicker`, not dropdowns and not separate
  routes (a route change would lose the rest of the in-progress draft;
  picking an exercise or variation has to come back to the *same* set
  being edited).
- Backend: `GET /:id` added for Locations, Muscles, and
  ExerciseVariations (Exercises already had it) — every edit page needs
  to load one record without fetching the whole list.

## Verification

Every rebuilt and new screen was re-verified through the live dev proxy
with the same rigor as the original passes — see the commits for the
full per-screen check lists (cross-user isolation, ownership validation,
the archive-or-confirm delete flow, the lookback's strictly-before
semantics, latest-prefill with and without history, etc.). `tsc -b` and
`oxlint` clean throughout, same two pre-existing non-blocking warnings,
no new issue types introduced by any of this work.

One deliberate non-fix, flagged rather than silently corrected: the
ported bar-chart gap-filling logic (`lib/barChart.ts`) replicates an
apparent quirk in the native `seriesFromPreviousSets` — a zero-height
gap bar lands on the same date as the next real bar when two sets fall
on consecutive days. Ported as-written per the "no simplifications"
directive, not silently improved.

## Current state

All five entities (Location, Muscle, Exercise, ExerciseVariation,
WorkoutSet) plus auth are fully built on both backend and frontend,
verified end-to-end, matching
[0003-functional-requirements.md](../specs/0003-functional-requirements.md)
screen-by-screen — not an approximation of it.

## Next

Visual confirmation in an actual browser is still owed (no browser tool
available this session). Backup/restore (JSON) and CSV export endpoints
from the domain model were never part of this entity-by-entity pass and
remain unbuilt.
