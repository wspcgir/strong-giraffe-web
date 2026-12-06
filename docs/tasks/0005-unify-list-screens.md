# Unify List Screens Onto One Pattern

Status: complete
Relates to: [../specs/0002-user-requirements.md](../specs/0002-user-requirements.md), [../specs/0003-functional-requirements.md](../specs/0003-functional-requirements.md)

## Goal

The native app has three different list-screen layouts where one was
clearly intended for at least some of them. Record the unification —
and its scope, since Muscles and Sets turned out not to fit — as a
decision and finish documenting it, continuing another piece of
in-progress native work (alongside exercise archiving, from an earlier
task).

## Evidence this was in progress natively

Commit `2a80d06` ("Improves List Pages #50") describes "all selection
pages (exercise, variation, location, etc)" as one concept, even though
today's native `LocationListPage`/`ExerciseListPage` still use the older
`EditPageList` component and `MuscleListPage` is fully bespoke — only the
Select-Exercise/Select-Variation sub-screens (reached from Edit Set)
actually run the grouped `SelectionPage` layout. The migration to it
never reached the primary lists.

## Decision

Locations, Exercises, and the Select-Exercise/Select-Variation pickers
use one grouped layout: alphabetic-first-letter headers, a "+" to create,
and a drawer with a sort-order picker plus an archived-filter toggle
(tying into the deletion/archiving decision from the previous task). Row
icon affordances differ by context: standalone lists collapse select+edit
into one action (nothing to hand a selection back to); picker
sub-screens keep them distinct, as natively.

**Exceptions — confirmed explicitly, not folded into the pattern:**
- **Muscles list** — keeps its existing bespoke card design (name +
  weekly-overload progress bar per card). The progress bar is the whole
  point of the screen, not an incidental extra worth bending the shared
  component for; it still gains the archived-filter toggle, just in its
  own drawer.
- **Sets list** — it's a day-grouped history view (date cards containing
  exercise+variation sub-groups of pill buttons), not a flat list of
  named entities. Keeps its existing distinct design entirely.

## Additional finding

`SelectionPage`'s title is hardcoded to the literal string `"Exercise"`
in the native app regardless of what it's actually displaying (visible
today on the Select Variation screen, which still says "Exercise") — not
carried over.

## Next

Still not started: resolve the three remaining open questions (fractional
weight, locked-mode scope, Exercise's mixed save behavior), then Diesel
schema/migrations, scaffolding both projects, auth mechanism specifics.
