# CLAUDE.md

## What this is

Web port of `~/projects/strong-giraffe` (a Kotlin Multiplatform workout
logger). Logic must match the native app exactly; code structure does not.
See `docs/specs/` for the ported domain model/behavior and
`docs/design/` for stack decisions — both are the source of truth, not the
native app's code directly, once they exist.

## Docs layout

- `docs/design/` — architecture/stack decisions, numbered, status at top.
- `docs/specs/` — domain model and behavior specs ported from the native
  app, numbered, status at top.
- `docs/tasks/` — task breakdowns and progress tracking for ongoing work,
  numbered. Before starting work on a feature or larger change, check here
  first — it may contain context, decisions already made, or an
  incremental step plan that should be followed rather than re-derived.

When starting substantial new work (anything spanning multiple sessions or
requiring a multi-step plan), add a new numbered doc to `docs/tasks/`
rather than only keeping the plan in conversation.

## Dependencies

Dependencies (Rust toolchain, Node, Postgres/sqitch/diesel-cli, etc.) are
provided by the Nix flake's dev shell, not ambient on `PATH`. Run
commands that need them through `nix develop --command <cmd>` (e.g. `nix
develop --command bash -c "cd frontend && npx tsc --noEmit"`) rather than
invoking `npm`/`npx`/`cargo` directly.

## Committing work

When executing a plan from `docs/tasks/` that is broken into incremental
steps, commit after each step completes rather than batching multiple
steps into one commit. Each commit should leave the project in a working,
buildable state.

Never use common agent/conventional-commit prefixes in commit messages
(e.g. `chore:`, `fix:`, `feat:`, `test:`, `refactor:`, `docs:`). Write
plain, descriptive commit messages without a type prefix.
