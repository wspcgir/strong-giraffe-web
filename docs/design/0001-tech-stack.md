# Tech Stack

Status: decided

## Goal

Build a web version of [Strong Giraffe](https://github.com/wspcgir/strong-giraffe)
(a Kotlin Multiplatform / Jetpack Compose workout logger). The domain logic
and data model must stay identical to the native app — only the
implementation/code structure changes. See
[../specs/0001-domain-model.md](../specs/0001-domain-model.md) for the
ported model.

## Decisions

### Architecture: full-stack, client-server

Unlike the native app (which stores everything locally in Room/SQLite,
single device), the web app has a backend and a shared database. This is a
deliberate scope increase over a pure port, taken on because the app is
moving to multi-user accounts (see below) — local-only storage doesn't
support that.

### Backend: Rust + Axum + Diesel + PostgreSQL

- **Axum** — async web framework (Tokio-based) for the HTTP API.
- **Diesel** — ORM/query builder for Postgres, compile-time checked queries.
  Diesel is synchronous; handlers bridge into it via a blocking task pool
  (e.g. `tokio::task::spawn_blocking` or a connection-pool crate that
  supports this, such as `diesel-async` if we revisit this later).
- **PostgreSQL** — relational database. Matches the relational shape of the
  existing Room schema (locations, equipment, exercises, exercise
  variations, muscles, workout sets, all linked by foreign keys).

### Frontend: React + TypeScript, built with Vite, plain SPA

- No server-rendering framework (Next.js) — the Rust/Axum backend already
  owns the API, so a Next.js server would be redundant. A Vite-built SPA is
  the simplest thing that talks to that API over HTTP/JSON and deploys as
  static files.
- API calls are plain REST/JSON (no GraphQL/tRPC — tRPC's type-sharing
  benefit doesn't apply across a Rust/TypeScript boundary).

### Auth: multi-user accounts

Unlike the native app (implicitly single-user, per-device), the web app
supports multiple accounts, each with their own isolated set of locations,
equipment, exercises, and workout sets. This means:

- Password hashing (e.g. `argon2` crate) and session/token-based auth on
  the backend.
- Every query scoped by the authenticated user's id — no cross-account data
  leakage.
- This is new scope not present in the native app's logic and will need its
  own spec (see [../specs/](../specs/)).

## Mapping from the native app

| Native app (Kotlin/Compose) | Web app |
|---|---|
| `model/` (plain types + value-class IDs) | Shared TypeScript types (frontend) + Rust structs (backend) — see domain model spec |
| `repository/` (Room DAO + `AppRepository` facade) | Axum handlers + Diesel queries, same operations |
| `destinations/*ViewModel.kt` | React state/hooks per page |
| `views/` (dumb Compose components) | React components |
| Room SQLite database | PostgreSQL database |
| Single device, no auth | Multi-user accounts, session auth |

## Not yet decided

Deferred until relevant tasks come up:

- Session mechanism specifics (JWT vs. server-side session store).
- Frontend state/data-fetching library (e.g. React Query) and routing
  library.
- UI component/styling approach.
- Deployment target.
