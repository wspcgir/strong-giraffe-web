# Resolve Remaining Screen-Behavior Open Questions

Status: complete
Relates to: [../specs/0002-user-requirements.md](../specs/0002-user-requirements.md), [../specs/0003-functional-requirements.md](../specs/0003-functional-requirements.md)

## Goal

Close out the three open questions left after the deletion/creation/
navigation and list-unification decisions.

## Decisions

1. **Fractional weights allowed.** Weight becomes a float field in the
   web app; the native app's `// TODO: Create a Float field` limitation
   isn't carried over.
2. **"Locked" on Edit Set now also disables Exercise/Variation
   selection.** Closes the native gap where a locked/view-only set could
   still have its exercise or variation changed.
3. **Unify to explicit save.** Applied broadly, not just to the specific
   case that raised the question: both Edit Exercise's nested Variations
   *and* the standalone Edit Variation page (which also auto-saved per
   field natively) now stage changes locally and commit only on an
   explicit Save/Done — matching Edit Location/Edit Muscle, which already
   worked this way natively. One consistent save model across every edit
   screen in the app.

## Propagation

- [0003-functional-requirements.md](../specs/0003-functional-requirements.md):
  Weight field, "Locked" switch, Edit Exercise, and Edit Variation
  sections rewritten; "Open questions" section replaced with a short
  "Resolved" note — no open questions remain in that doc.
- [0002-user-requirements.md](../specs/0002-user-requirements.md): items
  moved from "Open" to "Decided"; only multi-user data scope remains open.

## Next

Only one open question remains across all specs: multi-user data scope
(confirm nothing is shared across accounts). After that: Diesel
schema/migrations, scaffolding both projects, auth mechanism specifics.
