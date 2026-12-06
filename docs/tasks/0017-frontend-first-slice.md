# Frontend First Slice: Auth + Home + Locations

Status: complete
Relates to: [0016-workout-set-routes.md](./0016-workout-set-routes.md)

## Goal

A real, running dev version the user can hit in a browser locally —
replacing the Vite template with actual auth and one fully working CRUD
screen, establishing the pattern for the remaining four.

## What was built

- `/api` prefix added to all backend data/auth routes (prerequisite,
  done first) — avoids collision with the frontend's own client-side
  routes of the same name.
- Vite dev server proxies `/api` to the backend — same-origin in dev, no
  CORS config needed, mirrors the production reverse-proxy topology.
- `src/lib/api.ts` — minimal fetch wrapper. `AuthContext`/`RequireAuth` —
  session check on load, login/logout, route gating.
- Login, Home (nav to all four entity screens — Muscles/Exercises/Sets
  are placeholder pages so links go somewhere coherent rather than
  404ing), and Locations (list/create/inline-edit/delete) — the first
  full CRUD screen, implementing the archive-or-confirm delete flow
  against the backend's `DeleteResult` response shape.

## Verification

No browser available this session (declined this session; can revisit
with `/chrome`). Verified the full mechanical chain instead, through the
actual Vite dev server and proxy — the same request path a browser's
`fetch` calls would take: login sets a session cookie, `/auth/me`
authenticates with it, and a location can be created/listed/deleted
through the proxy. `tsc -b` and `oxlint` both pass. **Visual
confirmation that it renders correctly is still owed** — ask the user to
open `http://localhost:5173` themselves.

Two non-blocking lint warnings noted, not fixed: `AuthContext.tsx`
co-locating a component export and a hook export (Fast Refresh
friction only), and a fetch-on-mount effect pattern in `LocationsPage`
that a newer lint rule flags (standard, correct pattern, just not this
rule's preferred style).

## How to run it

```
# backend
cd backend && nix develop .. -c ./target/debug/strong-giraffe-web serve

# frontend
cd frontend && nix develop .. -c npm run dev
```

Then open `http://localhost:5173`. A demo user exists:
`demo@example.com` / `demopass123` (created via the admin CLI for this
verification — rotate or delete it before this ever goes anywhere
public).

## Next

Muscles, Exercises, ExerciseVariation (nested in Exercise's edit
screen), and Sets screens — same CRUD pattern as Locations, but Sets in
particular needs the day-grouped history view, the previous-sets
lookback panel, and the weekly-volume display on Muscles — all backend
endpoints for these already exist and are verified (see
0013–0016), only the UI is missing.
