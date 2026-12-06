# Deployment Environments and Data Migration

Status: decided

## Goal

Support a gradient of ways to run the app — `cargo run` locally, a NixOS
container locally, a remote NixOS container (e.g. a DigitalOcean
droplet), and eventually Docker on Kubernetes — without the move between
any two of them risking user data, and with a clear answer for "how do I
migrate the live database on a running deployment without losing
anything."

## The one idea that makes this tractable

**The app is stateless; the database is the only thing with state, and
its lifecycle is never coupled to the app's.**

The Rust/Axum binary holds no state of its own — it's a binary plus a set
of schema migrations plus a `DATABASE_URL`. You can kill it, rebuild it,
move it to a different host or a different *kind* of host entirely, and
nothing is at risk, because it never held anything. Every rung of the
deployment gradient below is just "a different way to run that disposable
binary, pointed at Postgres." Moving between rungs is never itself a
data-migration event — only moving *Postgres* is, and that has one
answer regardless of which rungs are on either end (see "Migrating
Postgres" below).

Corollary: never let infrastructure tooling treat the database as part of
the app's deployable unit (no bundling Postgres into the same container
image as the app, no "redeploy the pod and the DB pod together"-style
coupling). They're always provisioned, deployed, and torn down
independently.

## The gradient

| Rung | What runs the app | What runs Postgres | Notes |
|---|---|---|---|
| 1. `cargo run` | the binary directly on your NixOS machine | a local Postgres (Nix-managed) | fastest iteration loop |
| 2. NixOS container, local | a NixOS container (`containers.<name>` / `nixos-container`) on your machine | host or a sibling container, persistent path outside the container's ephemeral root | first rung where "don't lose data on redeploy" has to be real, not implicit |
| 3. NixOS container, remote (droplet) | the same NixOS container definition, deployed over SSH | same, on the droplet's persistent disk (ideally a detachable DO Volume — see below) | same Nix module as rung 2, different deploy target |
| 4. Docker on Kubernetes | an OCI image built from the *same* Nix flake | a managed Postgres instance (recommended) or a StatefulSet+PVC if self-hosting | see "Why managed Postgres at this rung" below |

Every rung runs the same binary and the same schema migrations — nothing
app-specific changes between them. What changes is only *how the binary
gets started* and *where Postgres's data directory lives*.

### One Nix flake, four outputs

Rather than maintaining a Dockerfile separately from the Nix build (two
sources of truth that can drift), one `flake.nix` should produce
everything:

- A `devShell` for rung 1: rustc, `diesel_cli`, Postgres client tools, and
  a way to spin up a scratch local Postgres (e.g. `services.postgresql`
  in a NixOS VM test, or just a `postgresql` package run via
  `process-compose`/a Procfile in the dev shell) — not the production
  data, a throwaway dev database.
- A Rust package output (via `crane` or `naersk`) building the Axum
  binary — this is what rungs 1–3 run directly.
- A NixOS module (e.g. `nixosModules.strongGiraffe`) defining: a systemd
  service for the app binary, and a `services.postgresql` definition
  with its data directory pointed at a stable, named path. This **same
  module** is used for both rung 2 (`nixos-container create` /
  declarative `containers.<name>` pointed at it, locally) and rung 3
  (deployed to the droplet).
- A `dockerTools.buildLayeredImage` output for rung 4, built from the
  *same* Rust package — so the image that ends up in Kubernetes is
  guaranteed to be the same binary as every other rung, never a
  hand-maintained Dockerfile that's quietly diverged.

### Remote deploys (rung 3)

You already have `nix` and `nixos-rebuild` on this machine but not a
multi-host deploy tool yet. Recommend adding **colmena** (simple,
single-binary, good "just SSH in and switch the system" story for one or
a few hosts) as a flake input, over `deploy-rs` (comparable, slightly
more config surface) or plain `nixos-rebuild --target-host` (works, but
no rollback/health-check ergonomics once you're doing this often). Either
works; colmena is the lower-ceremony default for "one droplet."

### Why managed Postgres once you reach Kubernetes

By the time Kubernetes is the reason you're deploying this way, it's
almost always to simplify the *app* layer (easy horizontal scaling,
rolling deploys, etc.) — self-hosting stateful Postgres in the same
cluster (StatefulSet + PVC + your own backup/failover story) reintroduces
exactly the operational weight k8s was supposed to remove, for no benefit
specific to this app. Recommendation: point the Kubernetes deployment at
a managed Postgres (DigitalOcean Managed Databases, RDS, etc.) rather than
running Postgres in-cluster. This also makes the rung-3→rung-4 migration
a pure "move the database" problem with a well-supported target, not a
"stand up HA Postgres in k8s" project.

## Migrating Postgres itself

This is the actual question "how do I migrate live user data without
losing anything" reduces to, regardless of which two rungs you're moving
between. Three techniques, in order of operational weight — pick the
lightest one that fits:

### 1. Volume reattachment (cheapest, when staying on DigitalOcean)

If you provisioned Postgres's data directory on a **DigitalOcean Volume**
(a detachable block device) rather than the droplet's local disk, moving
to a bigger/different droplet needs no dump/restore at all: stop
Postgres, detach the volume, destroy or resize the droplet, attach the
volume to the new droplet, mount it at the same path, start Postgres.
The data never moves — only which VM has the disk attached changes. This
is the reason to provision this way from the start on rung 3, even before
you need it: it costs nothing now and removes an entire migration
technique's worth of risk later.

### 2. Logical dump/restore (the general-purpose default)

Works between any two Postgres instances, any hosts, any rungs — this is
the right default for "migrate from the droplet to a new droplet / to a
managed instance / to a k8s-adjacent database."

```bash
# On the source:
pg_dump --format=custom --no-owner --no-acl \
  -h <source-host> -U <user> <dbname> > backup.dump
# or stream it directly without an intermediate file:
pg_dump --format=custom --no-owner --no-acl -h <source-host> -U <user> <dbname> \
  | ssh <new-host> pg_restore --clean --if-exists -d <dbname>
```

Procedure:
1. Provision the new Postgres (schema doesn't need pre-migrating — the
   restore brings the schema with it).
2. Stop the app (it's stateless — stopping it just briefly refuses
   writes, nothing is lost). This is the only "downtime" in this
   approach: the gap between your last write and the dump being taken.
3. `pg_dump` the source, `pg_restore` into the destination (directly over
   SSH, or via a copied file).
4. Sanity-check row counts on a few key tables between old and new before
   switching anything over.
5. Point the app's `DATABASE_URL` at the new Postgres, start it there.
6. Flip DNS/load balancer to the new deployment.
7. Keep the old database (or its volume/snapshot) around for a safety
   window — a week is plenty for a personal-scale app — before tearing it
   down.

Good enough any time a few minutes of write-downtime during a
maintenance window is acceptable, which is the right default for this
app's actual scale. Don't reach for technique 3 until there's a concrete
reason downtime is unacceptable.

### 3. Logical replication (near-zero-downtime, for later)

Postgres's built-in logical replication (`CREATE PUBLICATION` on the
source, `CREATE SUBSCRIPTION` on the destination) lets the new database
catch up to the old one *while both are running and the old one is still
taking writes*. Cutover becomes: stop writes on the source, wait for
replication lag to hit zero, point the app at the new database, resume
writes — a few seconds of downtime instead of the dump/restore window.
Worth knowing as the next rung up in rigor, not worth building until
there's an actual multi-user uptime expectation to protect.

## Backups (ongoing, not just at migration time)

Independent of any migration: once there's real user data, back it up on
a schedule — nightly `pg_dump` to object storage (DigitalOcean Spaces or
any S3-compatible target) is a fine starting point; DigitalOcean Managed
Databases' built-in automatic backups cover this for free once you've
moved to a managed instance. "Don't lose anything" during a migration
and "don't lose anything" if a droplet dies unexpectedly are both solved
by the same habit — treat `pg_dump` as a cron job from day one, not just
a migration tool.

## Migrations (schema, not data)

Schema migrations are plain SQL and don't care which rung is running the
app — the same migration set applies everywhere. Decided: migrations run
as an **explicit, separate step** (`sqitch deploy`, invoked by the deploy
process, or a one-shot job — see
[0003-schema-migrations.md](./0003-schema-migrations.md) for the tool
choice and why), never automatically on every app-binary startup. This
avoids a multi-replica deployment (relevant once rung 4 has more than one
pod) racing to apply the same migration concurrently, and means a schema
change is always a reviewed, deliberate action rather than a side effect
of restarting the app.

## Open

None currently — this is the default path for all four rungs. Revisit
if/when actual multi-user concurrent load makes technique 3 (logical
replication) worth building before it's strictly needed.
