# ADR-0054: One plain Linux server per environment, set up by script; one handover package

- **Status:** Engineering default (PA-50), 2026-12-22, adopted in the final sign-off review; open to the owner's review
- **Source:** Master plan Part 11 ("Hosting": a managed PostgreSQL with a standby, one or two small app servers, one worker, a smaller test copy, all in India); Part 15; Part 19; the owner's directive of 2026-12-22 ("at the end of stage 70 everything should be deployable")
- **Related:** [ADR-0030](0030-deployment-packaging-backups-format-and-the-restore-target.md) (its image, backup and restore decisions stand); ADR-0019; ADR-0022; PA-16; [release-and-operations.md](../architecture/release-and-operations.md), section 6; S03; S44; S45; S46; S58; S70

## Decision

- An app server is a plain Linux virtual server. It runs the one image as the API and the worker from a live compose file, with system timers for the scheduled jobs. The database is the provider's managed PostgreSQL with PostGIS. Files and the off-site copy use the provider's object storage.
- No provider is named. D14 stays open until gate G1. Any provider that passes `ops/provider-checklist.md` fits.
- `ops/deploy/provision` takes a blank server to a running system: runtime installed, service user, timers, configuration from an environment file, migrate, deploy, smoke test. It can be run again safely.
- CI proves it on a blank Linux machine in S03. S70 proves it again at the end, for every process, the desk process included.
- What a person must still do by hand (create the account, the database, the storage, the DNS record, paste the secrets) is a short numbered checklist in `ops/runbooks/first-deploy.md`.
- The TLS certificate is renewed by a timer, on the same key, so the pinned hashes do not change. The renewal is tested against a local test authority.
- Alerts for server down, certificate expiry and spending also go to a named contact in the organisation. The SMS provider's own low-balance alert is switched on at first deployment.
- **The handover package** is one page, `docs/handover.md`, begun in S46 and closed in S70. It links the deployment procedure, the accounts and secrets and who holds them, the administrator and user guides, the known limitations, what still needs a technical person, and every field check still open, by gate.

## Reason

- One person must be able to deploy it on an ordinary evening. A script and a short checklist are what that takes.
- The plan's hosting line already says small app servers and a managed database. This only says what "an app server" is.
- A pinned connection stops all sync when a certificate lapses, so renewal cannot depend on someone remembering.
- After handover the developer is gone. An alert must reach someone who is still there.

## Rejected

- A platform service that builds and runs the image for us. It differs by provider, and D14 is still open.
- Running PostgreSQL on the app server. Data loss is the top risk; the plan asks for a managed database with a standby.
- A separate deployment stage at the end. Deployment is proven early in S03 and again in S70.

## What follows from it

- The compose file of S03 stays for local work and CI. The live compose file has no database and no store in it.
- Things the organisation cannot do without a technical person are written down honestly in the handover page: releases of the app, library updates, new place lists, store rule changes, restore drills.
