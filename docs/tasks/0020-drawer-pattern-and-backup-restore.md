# Drawer Pattern Retrofit + Backup/Restore/CSV Export

Status: complete
Relates to: [0019-frontend-spec-correction.md](./0019-frontend-spec-correction.md)

## What prompted this

0019's "Next" section flagged two remaining gaps: visual browser
confirmation (still blocked, no browser tool available), and the
backup/restore (JSON) + CSV export endpoints, never built in any
entity-by-entity pass. While scoping the backup/restore work, re-reading
[0003-functional-requirements.md](../specs/0003-functional-requirements.md)
surfaced a second, broader gap: "Drawer = screen-specific actions, not
global nav" describes a hamburger-icon bottom bar opening a side drawer
on every grouped-list and edit screen (archived-filter toggle, Delete,
the Set's Locked switch, and Home's Backup/Restore/CSV-export). Every
screen built so far renders these as plain inline buttons/checkboxes —
never an actual drawer. Asked the user how to scope this; decided: build
the real drawer pattern everywhere now, not just for the new backup
feature.

## Investigation: what's actually in the drawer

Checked the native source (`~/projects/strong-giraffe`) rather than
inferring from the functional-requirements prose alone:

- `ModalDrawerScaffold` (views/ModalDrawerScaffold.kt) is the shared
  shape: a top bar (title), a bottom app bar with a hamburger icon
  (opens the drawer) and a right-aligned action button, and a modal side
  drawer for screen-specific content.
- **Locations and Exercises lists use `EditPageList`, not
  `ModalDrawerScaffold`** — confirmed by reading `EditPageList.kt`: plain
  `Scaffold` with just a FAB, no drawer at all. The archived-filter
  toggle for these two screens is a **new web-port decision**, not a
  native port — Location has no archiving concept natively at all, and
  neither list's native page has anywhere to put a toggle.
- **MuscleListPage uses `ModalDrawerScaffold` with `drawerContent = {}`**
  — empty, same reason (muscle archiving is also new to the web port).
- **`SelectionPage`'s drawer (sort-order picker) is dead code in
  production.** `SelectionPage` takes an `orderings` map defaulting to
  `emptyMap()`; checked every real call site (`edit_set/Navigation.kt`,
  `edit_variation/Navigation.kt`, `set/Navigation.kt`) — none pass a
  non-empty `orderings` map. The only place a non-trivial `orderings` map
  appears is the file's own `@Preview` function with fake data. In real
  use, `OrderingDropdown` always renders "No Sorting Available" and
  grouping always falls back to alphabetic. **Decided: don't port the
  sort-order picker at all** — same category of finding as
  `isExerciseSafeToDelete` and `LocationEditRedirection`, already
  documented as dead code in the functional-requirements doc's
  "Cross-cutting findings" section. This also resolves a inconsistency in
  that doc: the global "List screens" pattern says the drawer holds both
  a sort picker and an archived-filter toggle, but every concrete
  per-screen listing for the three picker sub-screens (Select Exercise/
  Variation/Location) says "active-only" with no archived toggle
  mentioned at all. Treating the archived-filter toggle as
  standalone-list-only (not picker screens) matches those concrete
  per-screen specs; the sort picker not existing anywhere resolves the
  rest.
- **`SetListPage` (Sets list) uses a plain `Scaffold` with just a FAB —
  no drawer, no hamburger**, confirming the functional-requirements doc's
  own per-screen "Sets list" section (no "Drawer" bullet listed there).
  Left as-is; no drawer added for this screen.
- Confirmed `EditLocationPage`/`EditMusclePage`/`EditExercisePage`/
  `EditVariationPage`/`EditSetPage` all use `ModalDrawerScaffold` with
  real drawer content (Delete, or Delete + Locked for Set).

## What's being built

- **`Drawer` component** (frontend) — the React equivalent of
  `ModalDrawerScaffold`: title top bar, bottom bar with an optional
  hamburger (hidden entirely when there's no drawer content — the
  sort-picker-is-dead decision above means picker sub-screens have
  nothing to put in one) and a right-aligned action-button slot, plus
  the sliding drawer panel itself.
- Retrofitted onto: Home (Backup/Restore/Export CSV), `GroupedList`
  (archived-filter toggle in the drawer, "+" as the action button),
  `SelectionPicker` ("+" as the action button, no drawer), Muscles list
  (archived-filter toggle, own bespoke card list otherwise unchanged),
  and every Edit screen (Delete in the drawer, Save/Done as the action
  button; Edit Set additionally gets the Locked switch in the drawer).
  Sets list is untouched (confirmed above: no drawer natively).
- **Backend `GET /api/backup`, `POST /api/backup/restore`,
  `GET /api/export/csv`** — ported from `AppRepository.createBackup`/
  `restoreFromBackup`/`createCSV`. Backup captures all rows (active and
  archived) for the current user across the five backed-up entities, no
  `archived_at` field (mirrors the native gap already documented in
  [0001-domain-model.md](../specs/0001-domain-model.md): a restored
  exercise always comes back active, native drops `isArchived` on
  restore too — generalized here to all four archivable entities, not
  just Exercise). Restore forces `user_id` to the caller on every row
  regardless of what the file contains, filters out any row whose
  foreign key doesn't resolve to something the caller owns (closing a
  cross-user injection path the native app's bulk-insert-and-trust
  approach doesn't need to care about, since it has no multi-user
  concept), and inserts ignore-on-conflict by id, same idempotent-replay
  semantics as native.
- **CSV export**: two deliberate deviations from the literal native
  output, both flagged rather than silently decided:
  - **Fixed:** proper CSV quoting for exercise/variation names
    containing commas/quotes/newlines. Native string-interpolates the
    columns with zero escaping, corrupting column alignment for any
    name containing a comma — a real correctness bug, not a quirk worth
    preserving (unlike the bar-chart gap-bar quirk in 0019).
  - **Kept as-is:** Kotlin string interpolation on a null
    `variationName`/`variationId` literally writes the four characters
    `null`, not an empty string (`"${it.variationName}"` with a null
    `String?` produces `"null"`). Ported verbatim — cosmetic, doesn't
    corrupt structure, and matches the project's established precedent
    of preserving authentic native quirks that don't affect correctness.

## Verification

Backend: live-tested through the dev proxy (not just unit-level) —
backup/CSV round-trip, idempotent double-restore (no duplicate rows), a
crafted backup referencing an unowned muscle_id silently dropped rather
than inserted, invalid intensity rejecting the whole restore, and a
comma-containing exercise name surviving the CSV round-trip correctly
quoted. `cargo build`/`clippy` clean.

Frontend: `tsc -b`, `oxlint`, and `vite build` all clean across every
commit in this pass — same five pre-existing warnings throughout, no
new ones introduced.

**Not done this pass:** actual browser visual confirmation — no browser
tool was available this session, same gap 0019 left open. Everything
above was verified via the backend's HTTP API directly and static
analysis of the frontend build; the Drawer's actual rendered appearance
(sliding panel, bottom bar placement, hamburger visibility logic) has
not been eyeballed in a real browser.

## Next

Visual browser confirmation of the new Drawer UI (and re-confirmation of
every screen it touched) is the one remaining carryover from 0019,
still blocked on tooling, not scope. Nothing else outstanding from
either this doc or 0019's backlog.
