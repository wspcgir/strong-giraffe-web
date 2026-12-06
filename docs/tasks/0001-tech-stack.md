# Tech Stack Selection

Status: complete
Relates to: [../design/0001-tech-stack.md](../design/0001-tech-stack.md)

## Goal

Choose the tech stack for the web port before any scaffolding begins.

## Outcome

Decided (see the design doc for full rationale):

- Backend: Rust, Axum, Diesel, PostgreSQL.
- Frontend: React + TypeScript, Vite SPA (no Next.js — API already lives
  in the Rust backend).
- Auth: multi-user accounts (new scope vs. the native app, which is
  single-user/single-device).
- API style: plain REST/JSON.

## Next

Not yet started:
- Define the Postgres schema (Diesel migrations) from
  [../specs/0001-domain-model.md](../specs/0001-domain-model.md), adding
  the user-scoping column the native app doesn't have.
- Scaffold the Axum project and the Vite/React project.
- Decide session/auth mechanism specifics, frontend data-fetching/routing
  libraries, and styling approach (flagged as "not yet decided" in the
  design doc).
