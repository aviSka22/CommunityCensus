# S03. Hosting environments and backups from the first day

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**BLOCKED** by decision D14: no hosting provider or budget has been chosen. Nothing in the repository can stand in for that choice.

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A test copy and a live copy of the server and database run in India, deployments are repeatable, continuous backup is on, a nightly copy goes elsewhere, and one backup has actually been restored.

**Why.** Part 18 Stage 1 requires test and live servers in India with backups from the first day and one restore. Data loss is the top risk (Part 11, hosting).

Requirement codes delivered here: OP1, OP4.

## In scope

- Managed PostgreSQL with PostGIS in India, with a standby copy and continuous backup (point-in-time restore).
- One or two small app servers and one worker host; a smaller test copy of the whole set-up.
- Three environments: development, test (mirrors live), live. Real family data only ever on live.
- Repeatable deployment from CI, with the release login used only for migrations.
- Private network for the database, encrypted disks, encrypted connections only.
- A nightly encrypted full copy to a separate account, with a checksum.
- One restore of a backup to a fresh test database, timed and recorded.
- A private file store in India (used from S19).

## Out of scope

- The 90-day write-once lock, the monthly offline copy, the drill routine and written procedures (S34).
- Full monitoring and alerts (S34). Only a basic outside uptime check is set here.

## Dependencies

Earlier stages:

- [S01](S01-repo-tooling-ci.md): Repository, tooling and CI baseline
- [S02](S02-server-data-foundations.md): Server data foundations: database, logins, submissions, ledger

Needed from outside the session:

- Decision D14 (hosting provider, monthly budget). Hosting account and payment set up by Avi.
- Whether the host offers a readable standby (Part 10 assumption; needed by S36).

## Areas and files touched

- `ops/deploy/**`, `ops/backup/**`, CI deployment configuration.
- No secrets in the repository: keys live in the host's secret store.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- No schema change. Adds a `backup_run` record (time, kind, checksum, result) for later use by the status card.

## Deliverables

- Running test and live environments, reachable by the app over an encrypted connection.
- Deployment and nightly-copy scripts in `ops/`.
- A dated record of the first restore: backup used, time taken, row counts compared.
- An ADR naming the provider and the reasons.

## Tests required

- Deploy to test from CI twice in a row with no manual step.
- Restore last night's copy to a fresh database and compare table counts and the last ledger number.
- Confirm from outside that the database port is not reachable from the internet.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A failed deployment leaves the previous version serving.
- A nightly copy that fails or has a wrong checksum is recorded as failed, not as done.
- The primary database host fails: the standby takes over (provider test or documented evidence).

## Acceptance criteria

- Test and live both answer `GET /v1/health` over an encrypted connection from a phone on mobile data.
- All servers, the database and backups are in Indian regions, shown in the provider's console and noted in the ADR.
- One backup has been restored and its last ledger number and row counts equal the source at that moment.
- The nightly copy has run on two consecutive nights with verified checksums.
- No credential appears in the repository or in CI logs.

## Exit conditions

- Deployment steps are written in `ops/` and `.claude/rules/ops.md`.
- D14 is recorded as decided in docs/OPEN-QUESTIONS.md and as an ADR.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D14 | blocks start | Hosting provider, budget. |
| OQ-03 | assumption | Split of backup work between this stage and S34. |

## Master plan sections implemented

- Part 18, Stage 1 (test and live servers in India, backups from the first day, one backup restored).
- Part 11 (hosting; file store). Part 15 (layers 1 to 3). Part 19 (environments).
- Part 9 (where data sits; database layer).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Managed PostgreSQL with PostGIS in India, with a standby copy and continuous backup (point-in-time restore)
- [ ] One or two small app servers and one worker host; a smaller test copy of the whole set-up
- [ ] Three environments: development, test (mirrors live), live. Real family data only ever on live
- [ ] Repeatable deployment from CI, with the release login used only for migrations
- [ ] Private network for the database, encrypted disks, encrypted connections only
- [ ] A nightly encrypted full copy to a separate account, with a checksum
- [ ] One restore of a backup to a fresh test database, timed and recorded
- [ ] A private file store in India (used from S19)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
