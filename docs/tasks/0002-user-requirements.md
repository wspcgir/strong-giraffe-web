# Document User Requirements

Status: complete
Relates to: [../specs/0002-user-requirements.md](../specs/0002-user-requirements.md), [../specs/0001-domain-model.md](../specs/0001-domain-model.md)

## Goal

Before writing any web code, understand the *intent* behind the native
app well enough to avoid blindly porting legacy or half-finished logic
just because it exists in the source tree.

## Approach

Traced the native app's git history and actual navigation reachability
(`MainActivity.kt` composable graph), not just its model/schema in
isolation, to separate load-bearing features from dead or dormant code.

## Findings

- **Equipment entity is dead code** — no navigation path reaches its
  list/edit screens anywhere in the app; functionally replaced by
  `ExerciseVariation` (confirmed by migration 1→2's history: variations
  were derived from historical equipment usage).
- **`WorkoutSet.location`/`WorkoutSet.equipment` are vestigial columns** —
  never written by the current UI; `EditSetPageViewModel.changeLocation()`
  is an explicit `@Deprecated` no-op.
- **Exercise archiving is data-layer-complete but never wired into any
  screen** — an intended, half-built feature, not a legacy one.

Updated [0001-domain-model.md](../specs/0001-domain-model.md) inline to
flag all three rather than describing them as live relationships.

## Decisions (see spec for full detail)

- Archive/restore exercise: **finish it** in the web port.
- Equipment: **drop it** entirely, not ported.
- Multi-user data scope (locations/muscles/exercises fully per-account,
  nothing shared): still open, deferred to when auth/schema work starts.

## Next

Still not started: Diesel schema/migrations, scaffolding both projects,
session/auth mechanism specifics (per
[0001-tech-stack.md](./0001-tech-stack.md)).
