# Functional Requirements — Every Screen, Every Action

Status: verified against the native app's source (not inferred from the
model/schema alone) — read [0001-domain-model.md](./0001-domain-model.md)
and [0002-user-requirements.md](./0002-user-requirements.md) first for
the data shapes and the legacy/in-progress calls already made (Equipment
dropped, exercise archiving to be finished).

This is the interaction contract the web frontend needs to reproduce:
every screen, what it shows, every button/field and exactly what happens
when you use it, including the non-obvious parts (auto-save vs.
explicit-save fields, what "locked" actually disables, what cascades on
delete). Corrections to earlier docs are called out inline where tracing
the actual UI code contradicted an earlier assumption. Four cross-cutting
decisions, each replacing native-app behavior rather than porting it, are
in "Global patterns" below: deletion (archive-or-confirm), creation
(create-on-save), navigation (hide the entry point), and list screens
(one unified layout instead of three).

## Global patterns (apply across screens)

The three patterns below were decided explicitly for the web port and
**replace** the native-app behavior described in each one's "Native app
did" line — none of that native behavior is being ported as-is. It's kept
as context for why the decision was needed.

### Deletion: archive when something depends on it, confirm when nothing does

*Native app did: nothing. Every delete was immediate, no confirmation,
and cascaded through dependents silently (see "Cross-cutting findings
(native app, superseded)" below for the exact blast radius this caused).*

**Decided:** every entity's "Delete" action first checks for dependents:

- **Has dependents** (any, including already-archived ones) → archived
  instead of deleted, no confirmation needed (archiving is reversible).
  Applies to all four entities that can have dependents: **Location**
  (blocks on: ExerciseVariation), **Muscle** (blocks on: Exercise),
  **Exercise** (blocks on: ExerciseVariation, WorkoutSet), and
  **ExerciseVariation** (blocks on: WorkoutSet).
- **No dependents** → a confirmation dialog ("Delete {name}? This cannot
  be undone." / Cancel / Delete) must be confirmed before the record is
  permanently deleted.
- **WorkoutSet** has no possible dependents (nothing references a set) —
  it always goes through the safe-delete confirmation path, never
  archived.

Archived entities are hidden from their normal list view and from
selection pickers when creating new children (e.g. an archived Location
can't be picked for a new Variation), but still resolve correctly
wherever existing data already references them (an old Set still shows
its exercise's name even if that exercise is later archived). Each
entity type gets the same archive/restore UI already decided for
Exercise in [0002-user-requirements.md](./0002-user-requirements.md) — a
filter toggle plus a restore action — extended to Location, Muscle, and
ExerciseVariation too.

### Entity creation: create-on-save, not create-then-edit

*Native app did: tapping "+" immediately inserted a default-named row
("New Location", "New Exercise", etc.) into the database and navigated to
its edit screen, before you'd typed anything.*

**Decided:** tapping "+" opens a **draft** editor with no corresponding
database row yet. Field edits stay local to that draft. The record is
only created when you press Save, in one request, with whatever values
the draft holds at that point.

Consequences that follow directly from this:
- **New Exercise** — the Variations section isn't available on the draft
  screen at all; variations need a persisted exercise id to attach to.
  Once you Save, the exercise exists and the screen transitions into
  normal edit mode, where Variations become available.
- **New Set** — reps/weight/intensity/comment/exercise/variation are all
  staged locally; nothing is written until Save. The
  pre-fill-from-most-recent-set behavior (copying exercise/variation/
  reps/weight from whatever you logged last) still happens, computed
  against existing data without needing the draft itself to be saved.
  The previous-sets lookback panel (bar chart + history feed) still works
  against a draft too, since it only reads already-existing sets for the
  currently-selected exercise/variation.
- **New set's timestamp** is captured **when the draft editor is
  opened**, not when Save is pressed — matching the real intent of
  logging a set right after you perform it, even if filling in the
  fields takes a minute.
- **New Location / Muscle / ExerciseVariation** — a single Name (+
  Location, for variations) field staged locally, created in one request
  on Save.

This only governs *creation*. It doesn't change how *editing an
already-existing* record works — the mixed auto-save-vs-explicit-save
behavior flagged below for Exercise's Name/Muscle vs. its nested
Variations is still unresolved and separate from this decision.

### Required prerequisites: hide the entry point, don't gate the destination

*Native app did: let you navigate straight to Exercises (needs ≥1 Muscle)
or Sets (needs ≥1 Muscle and ≥1 Exercise) regardless, then showed a
full-screen "At least one Muscle is required before proceeding" message
with a button that created one for you.*

**Decided:** the entry points themselves are conditional instead. On
Home:
- "Exercises" link is hidden unless ≥1 Muscle exists.
- "Sets" content is hidden unless ≥1 Muscle **and** ≥1 Exercise exist.
- "Locations" and "Muscles" are always visible (nothing is a prerequisite
  for them).

Pages are also guarded against direct navigation (typed/bookmarked URL,
browser back/forward) when their prerequisites aren't met — visiting the
Exercises page with zero muscles redirects to Home rather than rendering
anything. There's no more in-page "you're missing X, here's a button to
fix it" screen; the only way to satisfy a prerequisite is to go create it
through its own list screen, which is always reachable.

**Web-only follow-up decision:** Home and Sets list are merged into one
screen at `/` (see "Home" below) — there's no longer a separate page for
the hidden-entry-point redirect to land on. The prerequisite gating now
hides *content on that same screen* instead of hiding navigation to a
different one: with 0 Muscles, the page shows "Create a Muscle to get
started" in place of the calendar/history; with ≥1 Muscle but 0
Exercises, "Create an Exercise to start logging sets." The "+ New Set"
action button is likewise hidden until both exist. Locations/Muscles/
Exercises navigation — along with the signed-in email and
Backup/Restore/Export CSV — moved from the main screen into the drawer,
since the main screen's content is now the Sets history itself.

### List screens: one unified layout for the plain ones

*Native app did: three different layouts for what's conceptually similar
screens. Locations and Exercises use `EditPageList` — each row is a
single full-width button, tapping anywhere on it navigates to edit.
Muscles uses a bespoke card list with its own click handling. The
Select-Exercise/Select-Variation sub-screens (reached from Edit Set) use
a third component, `SelectionPage` — rows grouped under alphabetic
headers by first letter, each row with two separate icon affordances
(checkmark = "select this for the thing I'm doing", pencil = "go edit
this record's own page"), a "+" to create, and a drawer with a sort-order
picker. This third pattern was already being generalized to "exercise,
variation, location, etc." (commit `2a80d06`, "Improves List Pages") but
the migration never reached the primary Locations/Muscles/Exercises
lists — they still run the older layouts today.*

**Decided:** Locations, Exercises, and the Select-Exercise/
Select-Variation pickers all use the one grouped layout: alphabetic-
first-letter section headers, a "+" to create (opening a draft per
"Entity creation" above), and a drawer holding both the sort-order
picker and (new, tying into the archiving decision above) an
active/archived filter toggle.

What differs between those is only what each row's icon affordances *do*,
since that's inherently context-dependent:
- On a **standalone management list** (Locations, Exercises): there's no
  parent flow to hand a selection back to, so tapping a row (or either
  icon) just opens that record's edit screen. Select and Edit collapse
  into the same action here.
- On a **picker sub-screen** (Select Exercise, Select Variation, reached
  from inside Edit Set): the checkmark means "use this one for the set
  I'm editing" and the pencil means "go edit this exercise/variation's
  own record, leaving the set I was editing on the back stack" — these
  stay two distinct actions, as they are natively.

**Exceptions — two screens keep their own distinct design, not this
pattern:**
- **Muscles list** — its row needs to show the weekly-overload progress
  bar (name + colored bar, see "Muscles list" below), which is the whole
  point of that screen, not an incidental extra. Rather than bending the
  shared component to accommodate it, Muscles keeps its existing bespoke
  card-list design as-is (whole-card-tap to edit). It still gains the
  archived-filter toggle from the archiving decision, just in its own
  drawer rather than the shared component's.
- **Sets list** — it isn't a flat list of entities to pick or edit at
  all, it's a day-grouped history view (date cards, each containing
  exercise+variation sub-groups of pill buttons, see "Sets list" below).
  That shape doesn't fit "alphabetic groups of named rows," so it keeps
  its own distinct design. Nothing about it changes here.

One native bug not to carry over: `SelectionPage`'s title is hardcoded to
the literal string `"Exercise"` regardless of what it's displaying —
visible today if you open Select Variation and notice the title still
says "Exercise". The web version's title reflects whatever the screen
actually shows.

### Entity selection is always the picker pattern, never a bare dropdown

*Native app did: a third thing, not covered above — wherever a set
needs picking *for another record* rather than for itself (Exercise's
own Muscle field, and each Variation's Location field, both inside Edit
Exercise), it used `LargeDropDownMenu`: a modal with a search box and a
scrollable list, select-only, no edit or create-new affordance. This is
a real third widget, distinct from both `EditPageList` and
`SelectionPage` — simpler than the picker pattern above, but still
richer than a bare HTML `<select>`.*

**Decided (superseding the above): every place that picks an existing
entity uses the same picker pattern described above — alphabetic
grouping, checkmark to select, pencil to edit, "+" to create — with no
simpler-dropdown variant carried over.** This means Exercise's Muscle
field and each Variation's Location field (both inside Edit Exercise)
work the same way Select Exercise/Select Variation do: an in-component
view-mode switch rendering the picker in place of the form, not a route
change (so picking one never discards the rest of the draft being
edited) and not a bare `<select>` either. One consistent interaction for
"pick an existing X," full stop — the native app's native/legacy
distinction between "this needs a rich modal" and "this needs a full
picker" doesn't carry forward.

**Web-only addition — clearing an optional selection:** for any field
the picker is selecting *for* that's genuinely optional (a Variation's
Location, a Set's Variation, the Default Location setting) — never for
a required field like Exercise's Muscle or a Set's Exercise — the picker
shows a "No selection" row above the alphabetic groups, separated from
them by a divider. Tapping it clears the field back to unset instead of
picking a value. This was missing entirely at first (the only way to
unset a Variation's Location, once set, was to edit the database
directly), so every picker call site now opts in by passing a callback
for it when, and only when, unset is a valid state for that field.

### Drawer = screen-specific actions, not global nav (unchanged)
The hamburger icon in the bottom bar opens a side drawer, but its
contents differ per screen (Home's drawer has Backup/Restore/CSV-export;
edit screens' drawers have just a Delete button, or nothing).

## Screens

### Home
**Purpose:** top-level navigation hub.

**Web-only deviation:** the native app has Home and Sets list as two
separate screens. The web port merges them — `/` *is* the Sets list (see
"Sets list" below), with Locations/Muscles/Exercises navigation, the
signed-in email, and Backup/Restore/Export CSV all moved into the
drawer instead of Home's main content. There's no longer a screen whose
sole purpose is "top-level navigation hub"; this section now describes
where that content lives, not a distinct page.

**Actions:**
- Drawer → "Locations" / "Muscles" / "Exercises" → navigate to that list
  screen (Exercises hidden unless ≥1 Muscle exists, per "Required
  prerequisites" above).
- Drawer → "Backup": opens the OS file-save dialog, writes a JSON
  snapshot (locations, muscles, exercises, variations, sets — **not**
  equipment) to the chosen file, named
  `strong-giraffe-backup-{yyyy-MM-dd_HH-mm-ss}`. Shows a toast
  ("Backup created!" or an error message).
- Drawer → "Restore": opens the OS file-pick dialog (JSON), parses the
  selected file as a `Backup`, and bulk-inserts every row
  (ignore-on-conflict, so re-importing the same backup twice is safe).
  Malformed JSON shows a toast ("Backup was malformed: …") and restores
  nothing.
- Drawer → "Export CSV": opens the OS file-save dialog, writes
  `id,exerciseName,exerciseId,variationName,variationId,reps,weight,time,intensity`
  (one row per logged set) to the chosen file, confusingly also named
  with the `strong-giraffe-backup-{timestamp}` prefix (not `-export-`;
  native naming quirk, not a requirement to replicate). Shows a toast
  ("Export created!" or an error).
- Drawer → "Log out".

**Default Location (web-only addition, no native equivalent):** a
per-user setting, also in the drawer:
- A "Default Location" field (the same `SelectionField` → picker pattern
  used everywhere else, see "List screens" above) sets
  `users.default_location_id`. The picker's "No selection" row (see
  "Entity selection" below) clears it back to unset and, since there's
  no longer a location to filter by, turns `use_default_location` off
  too in the same request.
- A "Filter new sets by default location" checkbox, disabled whenever no
  default location is chosen, toggles `users.use_default_location`.
- Persisted server-side (`GET`/`PATCH /settings`), not per-device —
  consistent with the project's server-state-over-client-tokens house
  style (see `docs/design/0004-user-accounts.md`). Effect: see "Select
  Variation sub-screen" under "Edit Set" below.

### Locations list
**Purpose:** manage the list of physical places you train at.
**Layout:** the unified list pattern (see "List screens" above) —
alphabetic-grouped rows, name only, tap-to-edit.
**Actions:**
- Tap a row → Edit Location for that row.
- Tap "+" → opens a draft new-Location editor (Name field, staged
  locally); nothing is created until Save.
- Drawer → archived-filter toggle shows archived locations, each
  restorable from there.
- Empty state: "There's nothing here yet" — Locations have no
  prerequisite, so this is always reachable.

### Edit Location
**Fields/actions:**
- Name (text field, free text).
- "Done" (check icon) FAB → saves the name, goes back.
- Drawer → "Delete" → if any ExerciseVariation is pinned to this
  location, the location is **archived** instead of deleted, no
  confirmation needed. Otherwise a confirmation dialog appears before
  permanently deleting it.

### Muscles list
**Purpose:** the core weekly-progress view — not just a CRUD list.
**Layout:** exempt from the unified list pattern above (see "List
screens") — keeps its own bespoke card-list design, not the
alphabetic-grouped one. Each card shows the muscle's name and a
horizontal progress bar comparing this week's qualifying set count to
last week's. The bar's fill width is `thisWeek / lastWeek` (capped at
full when `thisWeek >= lastWeek`), labeled "`thisWeek`/`lastWeek`", and
colored by `overloadIndicator`:

| Condition | Color | Meaning |
|---|---|---|
| `thisWeek < lastWeek / 2` | Grey | significantly behind last week |
| `lastWeek/2 <= thisWeek < lastWeek` | Blue | somewhat behind |
| `thisWeek == lastWeek` | Green | holding steady |
| `thisWeek > lastWeek` | Orange | progressing / overloading |

"Qualifying set" = intensity Normal or Early Failure only (see
[0001-domain-model.md](./0001-domain-model.md)'s weekly-count logic);
Easy/No-Activation/Pain sets don't count toward either week's number.
**Actions:**
- Tap a row → Edit Muscle for that muscle.
- Tap "+" → opens a draft new-Muscle editor (Name field, staged
  locally); nothing is created until Save.
- Drawer → archived-filter toggle shows archived muscles, each
  restorable from there (archived muscles don't need weekly bars shown).
- Empty state: "There's nothing here yet".

### Edit Muscle
Same shape as Edit Location: Name field, "Done" FAB saves+goes back.
Drawer "Delete" → if any Exercise is tied to this muscle, the muscle is
**archived** instead of deleted, no confirmation needed. Otherwise a
confirmation dialog appears before permanently deleting it.

### Exercises list
**Reachability:** only reachable if ≥1 Muscle exists (Home's "Exercises"
button is hidden otherwise; see "Required prerequisites" above).
**Layout:** the unified list pattern (see "List screens" above) —
alphabetic-grouped rows, name only, tap-to-edit, drawer archived-filter
toggle.
**Actions:**
- Tap a row → Edit Exercise for that exercise.
- Tap "+" → opens a draft new-Exercise editor: Name + Muscle (picker,
  defaulting to the alphabetically-first muscle) staged locally. Nothing
  is created until Save.
- Empty state (with ≥1 muscle but 0 active exercises): "There's nothing
  here yet".

### Edit Exercise
**Decided: unified to explicit save.** The native app's inconsistency
(Name/Muscle needed an explicit save, nested Variations auto-saved
per-field) is resolved in favor of explicit save, everywhere on this
page:
- **Name** — text field. Staged locally; committed on "Done".
- **Muscle** — the picker pattern (per "Entity selection is always the
  picker pattern" above), not a bare dropdown. Staged locally; committed
  on "Done".
- **Variations** — only shown once the exercise itself has been saved at
  least once (see "Entity creation" above — a draft, unsaved exercise has
  no id to attach variations to). Once available, a list of cards, one
  per `ExerciseVariation` on this exercise, each with:
  - Name (text field) — staged locally, same as every other field on
    this page.
  - Location (the picker pattern, nullable — "None" is a valid choice,
    archived locations excluded) — staged locally.
  - None of this is written until "Done" is tapped.
- "Add Variation" (+ icon, top action row, only visible once the exercise
  is saved) → adds a new, locally-staged draft variation card (name
  defaulting to "New Variation", no location) to the list. No navigation
  away from the page, and — per the explicit-save decision above — no
  database write yet either.
- "Done" FAB → commits everything staged on the page in one request: the
  exercise's Name/Muscle, every edit to an existing variation's
  Name/Location, and every newly-added variation card (actually created
  now, for the first time).
- Drawer → "Delete" → if this exercise has any ExerciseVariation or
  WorkoutSet, it's **archived** instead of deleted, no confirmation
  needed. Otherwise a confirmation dialog appears before permanently
  deleting it.

### Edit Variation
Reached from: a variation's "edit" (pencil) icon wherever variations are
selectable (Edit Set's variation picker, Edit Exercise doesn't use this
screen — it edits variations inline on its own page, see above).
**Decided: explicit save, same as everywhere else** (the native app
auto-saved this screen per field; superseded for consistency with the
Edit Exercise decision above and with Edit Location/Edit Muscle, which
already used explicit save natively).
**Fields/actions:**
- Name (text field) — staged locally.
- Location (`SelectionField`, tap to open a location picker) — staged
  locally.
- "Check" FAB — commits the staged Name/Location together, then goes
  back.
- **Delete/Archive** — the native app has **no delete action for
  variations at all** (its drawer is empty). The web port adds one,
  following the same rule as everything else: if any WorkoutSet
  references this variation, archive it instead of deleting; otherwise
  confirm then permanently delete.
- **Select Location sub-screen:** the unified list pattern in its
  "picker" form (see "List screens" above), active (non-archived)
  Locations only. Tap (checkmark) → stages this variation's location +
  name locally and pops back (not written until this page's "Check" FAB
  is tapped). Pencil → go edit that Location. "+" → opens a draft
  new-Location editor (per the create-on-save decision above); once
  saved, it becomes selectable without needing to leave and re-enter this
  screen (fixing the native app's stale-list gap here).

### Sets list
**Layout:** exempt from the unified list pattern above — keeps its own
distinct day-grouped design, not the alphabetic-grouped one. This is the
screen at `/` — see "Home" above for the web-only merge.
**Reachability:** always reachable (it's the landing page), but its
content — the Overview/History pager and the "+ New Set" action button —
is replaced with a prompt to create a Muscle or Exercise first when ≥1
Muscle and ≥1 Exercise don't both exist yet; see "Required prerequisites"
above.

**Web-only addition — the whole screen is a two-tab pager below 901px,
side-by-side at or above it:** not just the calendar — the entire body
of the screen is one of two tabs, **History** (default/first) and
**Overview**. Below a 901px viewport width, exactly one tab is visible
at a time — swipe left/right, or tap a page-indicator dot, to switch
(the dots sit centered in the bottom bar, not inline in the scrolling
content, so they're always on screen regardless of which tab is active
or how far it's scrolled — see `bottomBarCenter` on
`components/Drawer.tsx`). Each tab's height is independent — nothing
forces them to match — so, in particular, the muscle list on the
Overview tab is free to take up as much space as it needs. At or above
901px (the same breakpoint the floating action buttons use, per
"Drawer = screen-specific actions, not global nav" above — there's
enough room beside the centered content column for both at that width),
paging is disabled entirely: History is simply the page's normal
content and Overview floats as a fixed panel to its right, same
positioning trick as the floating FABs; the page-indicator dots are
hidden, since there's nothing to page between.
- **Overview tab:** the training calendar (5-week grid, see
  `components/TrainingCalendar.tsx`) followed by every (non-archived)
  Muscle in a `repeat(auto-fill, minmax(140px, 1fr))` grid — however many
  columns fit the available width (2 on a narrow phone, more on a wider
  one) rather than a fixed column count — each cell reading
  "`MuscleName` `this_week`/`last_week`" — e.g. "Calves 4/10" (4
  qualifying sets this calendar week so far, 10 in the completed week
  before it). Same `this_week`/`last_week` figures, and the same
  Normal/Early-Failure-only "qualifying" rule, as the Muscles list's
  weekly-overload bars (`GET /muscles/weekly-volume`). Not split by
  intensity color or day — just those two weekly totals per muscle,
  alphabetical by muscle name. A muscle whose `this_week` is nonzero and
  has caught up to or passed its `last_week` is rendered bold (name and
  count both), as a lighter-weight cue than the Muscles list's colored
  overload bars — a muscle with zero sets both weeks (`0/0`) doesn't
  count as "caught up" and stays unbold. Each muscle cell is also a
  toggle: clicking one highlights its background and dims every other
  muscle's text, and filters the calendar above to only the sets
  worked for that muscle; clicking the already-selected muscle again
  clears the filter and restores the calendar to all sets.
- **History tab:** the day-grouped set history described under
  "Displayed" below — unchanged from before this screen became a pager,
  just on its own tab instead of always showing beneath the calendar.

**Displayed:** every logged set, grouped by calendar date (newest first),
then within each date grouped by exercise+variation. Each date is a card
headed by its formatted date; under it, one row per exercise+variation
showing the exercise name (and, if there's a variation, a chevron you can
tap to expand/collapse the variation name inline) followed by a
horizontal wrap of pill buttons, one per set that day for that
exercise+variation, each pill reading "`reps` | `weight`" and colored by
that set's intensity (same 5-color mapping as muscle-overload, but keyed
to Intensity directly: Grey/Blue/Green/Orange/Red for
NoActivation/Easy/Normal/EarlyFailure/Pain).

**Web-only addition — per-day muscle counts:** above the exercise rows,
each date card also lists every muscle worked that day with its non-grey
(non-NoActivation) set count — e.g. "Chest 10" — in the same wrapping
auto-fill grid as the Overview tab's weekly muscle counts (see
`.muscle-count-row`/`.muscle-count-item`), so the two read as one shared
layout rather than two bespoke ones. The total is colored by the same
red/orange/green/blue/grey rule as the training calendar (applied to
that muscle's sets for the day). Grey sets never count toward the total;
a muscle worked only with grey sets that day doesn't get an entry at
all, rather than showing "Muscle 0". The muscle name itself (separately
from the total's color) is colored red if any of that day's sets for it
were Pain, otherwise the default text color.

**Actions:**
- Tap "+" → opens a draft new-Set editor, unlocked. The draft is
  pre-filled from the most recent other set (exercise, variation, reps,
  weight — not intensity/comment) the same way the native app did, and
  its timestamp is captured right now, at open time (see "Entity
  creation" above). Nothing is written to the backend until Save.
- Tap a set pill → opens that (already-existing) set in Edit Set,
  **unlocked** (this is the main list — locked-by-default only happens
  when navigating from *inside* Edit Set's own history feed, see below).
- Empty state: "There's nothing here yet".

### Edit Set
Title reads "Edit Set" when unlocked, "View Set" when locked.
**Fields/actions:**
- Date/time — **display only.** There is no way to change a set's
  logged time through the UI at all, locked or not, even though the
  backend `updateWorkoutSet` call accepts a `time` parameter. For a new
  set, it's fixed the moment the draft editor was opened (see "Entity
  creation" above); for an existing set, it's fixed at whatever moment it
  was originally created.
- Exercise (`SelectionField`, tap → Select Exercise sub-screen) —
  changing it resets the Variation to none and reloads the lookback
  history below for the new exercise.
- Variation (`SelectionField`, tap → Select Variation sub-screen, scoped
  to the current exercise) — changing it reloads the lookback history
  filtered to that exercise+variation.
- Reps — integer field. Invalid/empty input shows an inline error state
  and flips the FAB to a warning icon, but **never blocks saving** — it
  just means the last valid value you typed is what gets saved (invalid
  keystrokes are never committed to the in-progress value in the first
  place).
- Weight — **decided: a float field**, fixing the native app's
  integer-only limitation (an explicit `// TODO: Create a Float field` in
  the native source meant fractional weights, e.g. 2.5 lb plates, could
  never be entered there). Same non-blocking validation behavior as Reps.
- Intensity — a 5-step slider (0–4), labeled with the current intensity's
  name, colored to match. Commits on release, not while dragging.
- Comment — free-text field, updates the in-progress value on every
  keystroke (not committed to the DB until you save the set).
- **"Locked" switch** (in the drawer) — when on, disables Reps, Weight,
  Intensity, Comment, **and (decided: closing the native gap) Exercise
  and Variation selection too.** Locked now means fully view-only, not
  "most fields view-only."
- Save FAB — always does the same thing (submit then go back) regardless
  of lock state; only the icon changes (back-arrow when locked, checkmark
  when valid and unlocked, warning when invalid and unlocked).
- Drawer → "Delete" → a set can never have dependents, so this always
  shows a confirmation dialog before permanently deleting it (never
  archived — see "Deletion" under Global patterns above).
- **Previous-sets panel** (lower half of the page): a bar chart (toggle
  between "Weight" and "Volume" = weight × reps) plus a day-grouped
  history feed, both scoped to sets for the *same exercise+variation*,
  strictly before this set's time, most-recent-100. The chart inserts
  zero-height gap bars for any calendar day with no set in that window, so
  gaps in training read visually as flat stretches. Tapping a set in this
  feed **saves your current in-progress edits first, then opens that
  older set locked** — a deliberate "glance back without losing your
  current edit" interaction, distinct from tapping a set from the main
  Sets list (which opens unlocked).
- **Select Exercise sub-screen:** the unified list pattern in its
  "picker" form (see "List screens" above) — alphabetic-grouped, active
  (non-archived) exercises only, checkmark to select for this set,
  pencil icon to go edit that exercise globally, "+" to open a draft
  new-exercise editor (per "Entity creation" above) defaulting to the
  first muscle. Titled "Select Exercise" (fixing the native app's
  hardcoded-"Exercise"-title bug, which otherwise wouldn't even be wrong
  here by coincidence).
- **Select Variation sub-screen:** same picker pattern, active variations
  for the current exercise only, each labeled "`name` (`locationName`)"
  if it has a location. Titled "Select Variation" (the native app's title
  bug means this screen natively and incorrectly says "Exercise" too).
  **Web-only addition:** for a brand-new (not-yet-saved) set, if the
  drawer's "Filter new sets by default location" toggle is on, this list
  is narrowed to variations at the chosen default location **plus any
  variation with no location set at all** — a variation never tied to a
  specific place is assumed to apply everywhere, so the filter never
  hides it. See "Default Location" under "Home" below. An existing set
  being edited always sees its full, unfiltered variation list, so its
  already-chosen variation (possibly logged at a different location)
  still resolves to
  a name.

## Legacy screens (not ported — see 0002-user-requirements.md)

- **Equipment list / Edit Equipment** — exist in the native source, fully
  functional in isolation, but **unreachable**: no navigation path leads
  to them (confirmed by grepping for every `navigate(EquipmentList...)`
  call). Not included in this spec's screen count and not part of the web
  port.

## Cross-cutting findings (native app, superseded)

These are why the deletion/archiving decision above exists — kept for
context, fully resolved by that decision, not left open:

1. **Deleting a Muscle or Location could silently delete logged workout
   history**, with zero warning and zero confirmation. Muscle → Exercise →
   ExerciseVariation → WorkoutSet, and Location → ExerciseVariation →
   WorkoutSet, were both live `ON DELETE CASCADE` chains in the native
   schema. The web schema uses `ON DELETE RESTRICT` instead, with the
   archive-or-confirm application logic as the actual safety mechanism
   (see [0001-domain-model.md](./0001-domain-model.md)).
2. **`isExerciseSafeToDelete` was dead code** in the native app — defined
   in the repository, never called anywhere in the UI. An earlier
   version of [0001-domain-model.md](./0001-domain-model.md) incorrectly
   stated exercise deletion was blocked by it; corrected there and here.
   Its *intent* is now realized properly by the dependents-check described
   above.
3. `LocationEditRedirection` (a "create a location if none exist" helper,
   mirroring the Muscle/Exercise ones that *are* used) was defined but
   never called in the native app — consistent with Locations never
   having a required-data gate; moot now that the gate pattern itself is
   gone (see "Required prerequisites" above).
4. Three different list layouts existed natively (plain-button rows,
   Muscle's bespoke cards, and `SelectionPage`'s grouped-rows-with-icons)
   where one was clearly intended, per commit `2a80d06` — see "List
   screens" above. `SelectionPage` itself also has a hardcoded title bug
   (`"Exercise"` always, regardless of what it's showing), fixed in the
   web port.

## Resolved (previously open)

All three questions raised in an earlier version of this doc are now
decided:

1. **Fractional weights are allowed** — Weight is a float field in the
   web app, fixing the native app's integer-only limitation.
2. **"Locked" also disables Exercise/Variation selection** — closing the
   native gap; locked now means fully view-only.
3. **Exercise's mixed save behavior is unified to explicit save** —
   applied not just to Edit Exercise's nested Variations, but to the
   standalone Edit Variation page too, for consistency with Edit
   Location/Edit Muscle (which already used explicit save natively).

No open questions remain in this doc. See
[0002-user-requirements.md](./0002-user-requirements.md) for the one
still-open item at the product-intent level (multi-user data scope).
