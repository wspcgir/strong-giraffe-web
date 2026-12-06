# Revise Deletion, Creation, and Navigation-Gating Patterns

Status: complete
Relates to: [../specs/0002-user-requirements.md](../specs/0002-user-requirements.md), [../specs/0003-functional-requirements.md](../specs/0003-functional-requirements.md), [../specs/0001-domain-model.md](../specs/0001-domain-model.md)

## Goal

The native app's actual behavior for deletion, entity creation, and
prerequisite-gating (documented in
[0003-functional-requirements.md](../specs/0003-functional-requirements.md))
was reviewed and explicitly rejected in three places. This task records
the replacement decisions and propagates them through every affected doc.

## Decisions

1. **Deletion**: archive instead of delete when dependents exist (no
   confirmation needed, reversible); confirm then permanently delete when
   none exist. Applies to all four entities that can have dependents —
   Location, Muscle, Exercise, ExerciseVariation — not just Exercise.
   WorkoutSet can never have dependents, so it's always confirm-then-delete.
2. **Creation**: create-on-save, not create-then-edit. "+" opens an
   unsaved draft; the record is only written on Save. A new set's
   timestamp is captured when its draft editor opens, not when Save is
   pressed.
3. **Prerequisite gating**: hide the entry point (Home's Exercises/Sets
   buttons) rather than letting navigation proceed and showing an
   in-page redirect. Direct navigation to a page with unmet prerequisites
   redirects to Home.

## Propagation

- [0001-domain-model.md](../specs/0001-domain-model.md): every
  cascade-delete FK becomes `RESTRICT`; `archived_at` column added to
  Location, Muscle, Exercise (replacing the native app's separate
  `archived_exercise` join table), and ExerciseVariation.
- [0002-user-requirements.md](../specs/0002-user-requirements.md):
  "Decided" section broadened — archiving generalized beyond Exercise,
  create-on-save and navigation-gating added as new decided items.
- [0003-functional-requirements.md](../specs/0003-functional-requirements.md):
  global patterns and every affected screen's Delete/"+" description
  rewritten; resolved open questions removed, still-open ones kept
  (fractional weight, locked-mode scope, Exercise's mixed save behavior).
- New in this pass: the native app had **no delete action for
  ExerciseVariation at all** (empty drawer) — the web port adds one,
  since the generalized archive-or-confirm rule now covers it too.

## Next

Still not started: resolve the three remaining open questions (fractional
weight, locked-mode scope, Exercise's mixed save behavior), then Diesel
schema/migrations, scaffolding both projects, auth mechanism specifics.
