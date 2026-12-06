# Plan Deployment Environments and Data Migration

Status: complete
Relates to: [../design/0002-deployment-environments.md](../design/0002-deployment-environments.md)

## Goal

Think through the full deployment gradient (`cargo run` → local NixOS
container → remote NixOS container → Docker on Kubernetes) before any
scaffolding starts, specifically: how to move between rungs and how to
migrate live production data without loss.

## Outcome

Core principle: the app is stateless and disposable; Postgres is the
only thing with state, and its lifecycle is never coupled to the app's.
Every rung is just a different way to run the same binary against
Postgres — moving between rungs is never itself a data-migration event.

Decided:
- One Nix flake produces all four rungs' artifacts (devShell, Rust
  binary, NixOS module reused for both local and remote NixOS
  containers, and a `dockerTools` image for Kubernetes) — never a
  hand-maintained Dockerfile diverging from the Nix build.
- Remote NixOS deploys use `colmena` (recommended over `deploy-rs` or
  bare `nixos-rebuild --target-host` for a single/few-host setup).
- At the Kubernetes rung, use managed Postgres rather than self-hosting
  Postgres in-cluster — the whole point of reaching k8s is simplifying
  the stateless app layer, not taking on stateful DB ops too.
- Data migration between any two Postgres instances: volume reattachment
  (free, DigitalOcean-specific, when staying on DO) > logical
  `pg_dump`/`pg_restore` (general-purpose default, brief downtime
  acceptable at this app's scale) > logical replication (near-zero-
  downtime, deferred until actual uptime requirements justify it).
- Schema migrations run as an explicit, separate step — never
  automatically on app-binary startup (avoids multi-replica migration
  races once k8s has >1 pod).
- Ongoing `pg_dump` backups to object storage from day one, independent
  of any migration event.

## Next

Diesel schema/migrations, scaffolding both projects, auth mechanism
specifics. The flake/NixOS-module work itself isn't started yet — this
task only covers the planning.
