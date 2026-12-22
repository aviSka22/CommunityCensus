# ADR-0025: Server foundations

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Parts 9, 10 and 11 ("Background jobs", "Interface rules"); settles part of OQ-09, and OQ-08
- **Related:** ADR-0004; ADR-0006; ADR-0007; ADR-0008; ADR-0026; ADR-0030; [data-model.md](../architecture/data-model.md), sections 3, 9 and 10; [security.md](../architecture/security.md), sections 6, 9 and 10; [system-overview.md](../architecture/system-overview.md), section 4; S02

## Decision

- Migrations: Alembic, written by hand, forward only and additive. A downgrade raises an error. They run with the release login. Neither database login is a superuser.
- Database access: SQLAlchemy 2 with psycopg 3.
- Jobs: one `job` table read with `FOR UPDATE SKIP LOCKED` by the one worker, with a `job_schedule` table for nightly and periodic jobs.
- Ledger numbers: the next number and the previous entry's hash are taken while holding a lock on the single `ledger_head` row. Each entry stores its own hash.
- Audit tamper evidence: every 5 minutes the worker writes a ledger entry holding the hash of the new audit rows and of the previous checkpoint.
- Route registry: every route is declared with a class (`public`, `member` or `device-upload`) from the first server stage. An undeclared route fails CI.
- Adjustable numbers (limits, lifetimes, thresholds) live in one `config` table and are reviewed at each release gate.
- Erasure is one database function, the only path that blanks stored bytes, callable only with the ID of an approved erasure request (data-model.md section 3).

## Reason

- Numbers from a sequence can commit out of order. A reader, or a backup, could then see entry n+1 without entry n.
- Routes exist from the first sign-in stage, long before roles do. A registry that is closed by default covers that gap.
- Hand-written migrations keep the append-only tables and the two logins under a person's eye.

## Rejected

- A ready-made queue library kept in PostgreSQL (one audit's default). Its own tables and migrations clash with the two-login rule, and the job table is small.
- A sequence for ledger numbers. See the first reason.
- A hash chain on every audit row. Every logged read would queue behind the ledger lock.
- Working downgrades. Dropping a column or a table deletes data; the way back is a restore point and a forward fix.
- Row-level security in the database, and signing of every request. Each adds moving parts without closing a threat the plan names.

## What follows from it

- Every submission passes the ledger lock, so CI holds a smoke load of 200 records a second for 2 minutes.
- Changed 2026-12-22 (PA-49): on the shared CI machine the smoke load gates at 20 records a second; the highest rate reached is recorded and not gated; see [ADR-0053](0053-the-build-runs-unattended.md).
- A release that touches tables is first run against last night's backup on a restore target (ADR-0030).
- Every migration updates `docs/data-dictionary.md` in the same commit, and CI checks it.
- The role and area rows arrive with the permission matrix (ADR-0026). Until then a route's class is its only gate.
