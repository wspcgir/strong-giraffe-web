# Frontend: Muscles and Exercises Screens

Status: complete
Relates to: [0017-frontend-first-slice.md](./0017-frontend-first-slice.md)

## Goal

Extend the frontend from the Locations-only first slice to cover Muscles
and Exercises (with nested Variations), continuing the same pattern.

## What was built

- **Muscles** — list sourced from `GET /api/muscles/weekly-volume`
  (already returns every active muscle at zero), rendering the ported
  `overloadIndicator` color/percent logic (`lib/muscleVolume.ts`) as a
  progress bar per muscle. Archived-filter toggle, inline create/edit,
  archive-or-confirm delete — same shape as Locations.
- **`lib/time.ts`** — `nowWithLocalOffset()`, since
  `Date.prototype.toISOString()` always normalizes to UTC, which would
  silently compute the wrong week boundary at the edges of a day. The
  weekly-volume endpoint (and later, a new set's create-on-save
  timestamp) needs the viewer's actual local offset.
- **Home** — now fetches muscle/exercise counts and hides the
  Exercises/Sets nav links entirely when their prerequisites don't
  exist, rather than showing them and letting the destination page
  display a message — closing a gap from the first slice, which hadn't
  implemented this yet. Exercises/EditExercise both redirect to Home
  defensively on direct navigation with zero muscles.
- **Exercises** — list, and `GET /exercises/:id` added to the backend
  (needed to load an existing exercise for editing; mirrors the native
  app's `getExerciseFromId`, already documented but not yet a route).
- **Edit Exercise** — handles both `/exercises/new` (draft, no
  Variations section) and `/exercises/:id` (existing). Create-on-save:
  nothing written until Save. Explicit-save-everywhere: Save commits the
  exercise's name/muscle and every variation (new ones via POST,
  existing ones via PATCH) together in one action.

## Verification

tsc -b and oxlint clean (same two pre-existing non-blocking warnings, no
new ones). Full flow verified through the live dev proxy: zero-muscles
state and its effect on Home's visible links, the new-exercise Save
path, loading an existing exercise, adding a variation with its joined
location name, committing an exercise-plus-variation edit together, and
delete-with-a-variation-present archiving instead of deleting.

## Next

Sets — the largest remaining screen: day-grouped history view, the
previous-sets lookback panel (bar chart), Select Exercise/Select
Variation sub-pages, the standalone Edit Variation page (reached from
those pickers), locked/unlocked semantics, and the create-on-save
timestamp-at-draft-open behavior. All backend routes for this already
exist and are verified (0016).
