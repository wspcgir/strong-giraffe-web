# Document Functional Requirements (Every Screen, Every Action)

Status: complete
Relates to: [../specs/0003-functional-requirements.md](../specs/0003-functional-requirements.md)

## Goal

Verify and record, screen by screen, exactly what the native app does —
as a check on understanding before any web implementation starts, and to
catch anything that slipped through the earlier, more schema-level specs.

## Approach

Read every destination/view/viewmodel file in the native app (not just
the model/repository layer) and traced actual call sites rather than
assuming behavior from naming.

## Findings that corrected earlier docs

- `isExerciseSafeToDelete` is dead code — never called by any screen.
  [0001-domain-model.md](../specs/0001-domain-model.md) previously said
  exercise deletion was blocked by it; this was wrong and has been fixed
  there and documented in
  [0003-functional-requirements.md](../specs/0003-functional-requirements.md).

## New findings (not previously documented)

- Deleting a Muscle or Location cascades (DB-level) through to every
  dependent Exercise/Variation/WorkoutSet, silently, with no UI warning.
- No delete confirmation dialog exists anywhere in the native app.
- Weight input is integer-only in the native UI despite being a float
  internally (explicit TODO in source).
- Edit Set's "locked" mode disables Reps/Weight/Intensity/Comment but not
  Exercise/Variation selection.
- Creating a new Location from within Edit Variation's location picker
  doesn't refresh that picker's list.
- `LocationEditRedirection` is dead code (defined, never called).

## Open questions raised (see spec for full framing)

1. Confirmation/warning before destructive cascading deletes?
2. Delete confirmation step generally, given none exist natively?
3. Support fractional weights in the web app (fix) or match the native
   integer-only limitation (replicate)?
4. Should "locked" also disable Exercise/Variation selection?

## Next

Still not started: resolve the four open questions above, then Diesel
schema/migrations, scaffolding both projects, auth mechanism specifics.
