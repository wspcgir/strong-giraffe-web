# NixOS Module for the Web Service

Status: complete
Relates to: [../design/0002-deployment-environments.md](../design/0002-deployment-environments.md)

## What prompted this

0008 planned the deployment gradient but left "the flake/NixOS-module
work itself" unstarted. Picked this up now: a module for rung 2/3 (NixOS
container, local or remote) that runs the app binary, explicitly scoped
to the web service only — Postgres is provisioned and run separately by
the host, per 0002's "Postgres's lifecycle is never coupled to the app's."
The module's job is just: run the binary, and get it a `DATABASE_URL`
that the host handed it through a secrets folder mounted into the
container.

## Decisions

- **Secrets format: a single file holding the full `postgres://...`
  URL**, not separate host/user/password/etc. files. Diesel/r2d2
  (`backend/src/db.rs`) only ever consumes one connection string — having
  the module assemble one from parts would mean writing (and
  URL-encoding) code for a shape nothing downstream needs.
- **Loaded via systemd's `LoadCredential=`**, not a plain `EnvironmentFile`
  or chmod'd secrets directory. This is what delivers "only the service
  has read access": systemd copies the source file (host only needs it
  root-readable) into a per-unit credential store at start time, exposed
  to that service alone regardless of the unit's `User=`. Paired with
  `DynamicUser = true` since the app holds no state of its own to persist
  under a fixed uid.
- **Packaging via `pkgs.rustPlatform.buildRustPackage`** (`nix/package.nix`),
  not crane or naersk as 0002 floated — the backend is a single crate
  with a committed `Cargo.lock` and no workspace, so the stock
  nixpkgs builder is the lower-ceremony fit; nothing here needs crane's
  incremental/layered caching. Shared as one derivation file so both the
  flake's `packages.<system>.default` and the module's `package` option
  default build the exact same thing.
- **The binary's bind address became configurable** via
  `STRONG_GIRAFFE_WEB_HOST`/`STRONG_GIRAFFE_WEB_PORT` env vars (defaulting
  to the prior hardcoded `127.0.0.1:3000`, so `cargo run` is unaffected).
  Needed because `containers.<name>.forwardPorts` delivers packets to the
  container's veth address, not its loopback — the module sets
  `STRONG_GIRAFFE_WEB_HOST=0.0.0.0` so forwarded connections actually
  reach the service.
- Module intentionally does **not** define `services.postgresql`,
  narrower than 0002's original phrasing ("a NixOS module defining... a
  systemd service for the app binary, and a `services.postgresql`
  definition"). Decided with the user: keep this module to the app only;
  Postgres provisioning stays the host's job, consistent with the
  stateless-app/stateful-db split 0002 already argued for.

## What exists now

- `nix/package.nix` — the `strong-giraffe-web` derivation.
- `nix/module.nix` — `services.strong-giraffe-web` (`enable`, `package`,
  `port`, `databaseUrlFile`), plus an example host-side `containers.*`
  block in a comment showing the bind-mount + `forwardPorts` wiring.
- `flake.nix` — exposes `packages.<system>.default` and
  `nixosModules.strong-giraffe-web`.

## Next

Nothing queued — rung 3 (remote droplet deploy via colmena) and the
`dockerTools` image for rung 4 are still unstarted, per 0002.
