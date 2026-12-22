# ADR-0030: Deployment packaging, the backup format and the restore target

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 11 ("Hosting", "Deliberately left out"), Part 15, and Parts 16 and 19 (test servers never hold real family data); PA-04, PA-13, PA-16
- **Related:** ADR-0004; ADR-0006; ADR-0015; ADR-0019; ADR-0022; ADR-0025; ADR-0035; [release-and-operations.md](../architecture/release-and-operations.md), sections 6 and 7; [sync-protocol.md](../architecture/sync-protocol.md), section 10; S03; S44

## Decision

- The server is packaged as one container image, run three ways: the API, the worker and the migration job. No orchestrator is used (PA-16).
- A compose file is for local work and CI only: PostgreSQL with PostGIS, and an S3-compatible store with object lock standing in for the file store and the off-site copy.
- Changed 2026-12-22 (PA-50): the compose file is no longer for local work and CI only: a second, live compose file runs the image on a plain Linux server; see [ADR-0054](0054-one-plain-server-per-environment-and-the-handover-package.md).
- Configuration is typed and read from the environment. The server refuses to start when a required name is missing or a development-only option is set on live.
- Backup, restore and verification scripts belong to the first phase. The full backup duties (OP1) are completed in the hardening phase (PA-04).
- The nightly off-site copy is a logical dump taken from an exported snapshot. It is encrypted to a public key whose private half the two key holders keep, off the database host, and it is held write-once for 90 days.
- A restore of live data goes to a restore target: a short-lived, isolated database inside the live account, unreachable by test builds, destroyed after the run with the destruction logged (PA-13).
- An automated restore-and-verify runs weekly. The full drill runs monthly.

- Changed 2026-12-22 (PA-50; engineering defaults chosen in S03): the copy is encrypted with age 1.4.0 to an X25519 key; both stores are reached with boto3; the stand-in store is Versity's S3 gateway 1.12.0, pinned by digest, because MinIO no longer publishes an image that can be pulled; the certificate comes by certbot from Ubuntu's own packages, and pebble stands in for the authority.

## Reason

- Packaging is not orchestration. One image keeps CI and live identical and makes roll-back the previous image.
- A logical dump restores on any PostgreSQL host, so the copy does not depend on the hosting provider.
- The plan restores live backups to "a test server" and also says test servers never hold real family data. Both cannot hold.
- Phones trim records on the strength of the backup, so the scripts must work before the first record syncs.

## Rejected

- Kubernetes, Swarm or any other orchestrator. The plan leaves it out, and nothing at this size needs it.
- Installing the server onto hosts with no image. CI and live would drift, and roll-back would mean a rebuild.
- The provider's own snapshots as the off-site copy. They cannot be restored anywhere else.
- Restoring live data to the test environment, as the plan's wording says. Test builds and synthetic sign-ins could then reach real families.
- A provisioning stage that blocks the stages after it. Provisioning is a runbook step and an [X] row for gate G1 (ADR-0019).
- Encrypting the copy with a key kept on the database host. One stolen host would give both.

## What follows from it

- A release that touches tables is first run against last night's backup on a restore target.
- The erasure list is applied again after any restore.
- `ops/provider-checklist.md` lists what a host must offer. Nothing in the design names a provider.
