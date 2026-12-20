# S34. Backups, restore drills, monitoring and written procedures

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The register is held in five independent places, the restore is rehearsed by a repeatable drill, the technical team is alerted by monitoring, and each emergency has a one-page procedure.

**Why.** A backup that has never been restored is a hope and not a backup (Part 15). Targets: lose no more than 5 minutes of data, and be running again within 4 hours.

Requirement codes delivered here: OP1, OP4.

## In scope

- Completing OP1: the nightly copy stored write-once for 90 days in a separate account; the monthly offline encrypted copy with its key held by someone else; backups encrypted with a key kept apart from the database.
- The restore drill as a script: restore last night's copy to a fresh test server, compare household count, last ledger number and hash, verify the whole chain, apply the erasure list, record time and result for the status card.
- A point-in-time restore rehearsal and a timed full rebuild from the off-site copy.
- Monitoring: error reports from app and server with personal details stripped, an outside uptime check, sync success, queue length, response time, database health.
- The alert table of Part 20 wired to the right people (technical team, owners, leaders, the named super admin).
- Ten written procedures, one page each: server down, database failover, restore to a point in time, full rebuild from the off-site copy, both primary and latest backup unusable, admin account taken over, data breach, lost signing key or store account, OTP provider down, a bad app release.
- A checklist of what else is backed up and held by two named people: signing keys, store accounts, domain, SMS account, hosting recovery details.
- Any release that touches tables is first run against last night's backup restored on the test server.
- A documented way for the technical team to run an audit search on an owner's written request (Part 12), and nightly off-site copy of the audit trail, kept at least a year.

## Out of scope

- The outside security test and load test (S37).

## Dependencies

Earlier stages:

- [S03](S03-hosting-environments-backups.md): Hosting environments and backups from the first day
- [S33](S33-reconciliation-rebuild-status-card.md): Reconciliation, ledger check, register rebuild, the status card and Phase 4 acceptance

Needed from outside the session:

- A second technical person to run one restore alone. Two named key holders. An owner to receive the offline copy.
- Choice of error-report and uptime services (OQ-09), within the plan's "fewest moving parts".

## Areas and files touched

- `ops/backup/**`, `ops/drill/**`, `ops/monitoring/**`, `ops/procedures/**`, `server/app/core/observability/**`, `apps/mobile/src/services/crash-reports/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `backup_run` and `drill_run` fully populated. No personal data in any monitoring payload.

## Deliverables

- Backup jobs, the drill script, monitoring and alert configuration, the ten procedures, the key-holder checklist.

## Tests required

- A restore drill, a point-in-time restore, and a timed full rebuild from the off-site copy.
- Each alert in Part 20 is triggered once on the test environment and reaches the right recipient.
- A crash report and a server error report are inspected for names, numbers and record content.
- An attempt to change or remove a write-once copy is refused.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A backup is found to be unusable: fall back to the next layer; the drill failure is treated as an incident the same day.
- The server is unavailable: detected from outside within 2 minutes.
- A database change goes wrong: restore to the marked point or rebuild the register.

## Acceptance criteria

- A full rebuild from the off-site copy completes within 4 hours, timed.
- The second technical person completes a restore alone, following the written procedure.
- A point-in-time restore to a chosen minute loses no more than 5 minutes of submissions.
- Every row of the Part 20 alert table has been fired on the test environment and received (10 rows, each recorded).
- 0 personal fields found in a sample of 50 error reports from app and server.
- All ten procedures exist, each stating trigger, first fifteen minutes, steps, who decides, who is told, and how recovery is confirmed.

## Exit conditions

- The drill result appears on the owners' status card.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D14 | related | Budget and provider features (write-once storage, readable standby). |
| OQ-03 | assumption | Split of backup work with S03. |
| OQ-09 | decide here | Error-report and uptime services. |

## Master plan sections implemented

- Part 15 (where the data lives; also backed up; the monthly restore drill; written procedures; routine).
- Part 20 (what is watched, and who is told). Part 11 (monitoring). Part 9 (backups layer; breach plan).
- Part 3, OP1 and OP4. Part 16, test 13. Part 18, Stage 5.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Completing OP1
- [ ] The restore drill as a script
- [ ] A point-in-time restore rehearsal and a timed full rebuild from the off-site copy
- [ ] Monitoring
- [ ] The alert table of Part 20 wired to the right people (technical team, owners, leaders, the named super admin)
- [ ] Ten written procedures, one page each
- [ ] A checklist of what else is backed up and held by two named people
- [ ] Any release that touches tables is first run against last night's backup restored on the test server
- [ ] A documented way for the technical team to run an audit search on an owner's written request (Part 12), and nightly off-site copy of the audit trail, kept at least a year
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
