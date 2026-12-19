# S14. Secured, trimming, check-ins and the worker

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The server publishes "secured up to ledger number N" after a verified off-site backup, phones mark records Secured and trim them 7 days later, every contact carries a check-in, and the server can ask phones to send again. The job queue and worker start here.

**Why.** A phone may let go of a record only when the server confirms it is inside a verified off-site backup, and then waits 7 days (gap 7). Until then phones are the fifth backup layer (Part 15).

## In scope

- A job queue kept in PostgreSQL and one worker process (Part 11). No separate queue server.
- Nightly job: after the off-site copy is written and its checksum confirmed, publish the secured ledger number.
- Phone: mark records up to N as Secured at the next contact; 7 days later trim to the head's name, the village, the reference and the receipt.
- Check-in at every contact: how many records the phone holds in each state and its newest receipt.
- Send-again request: the server asks phones to resend everything after a given ledger number; phones still holding the bytes do so.
- Phones fetch only what changed: forms, place lists, the secured number.

## Out of scope

- Nightly reconciliation across receipts, submissions and ledger, and its alerts (S33). Daily totals (S26).

## Dependencies

Earlier stages:

- [S13](S13-full-sync-engine.md): The full sync engine

Needed from outside the session:

- A verified nightly off-site copy (S03). Until S03 exists, the job is tested with a stand-in "backup verified" signal on the test server.

## Areas and files touched

- `server/app/worker/**`, `server/app/modules/sync/**`, `apps/mobile/src/services/sync/**`, `apps/mobile/src/services/record-store/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `job`, `phone_checkin`, `secured_marker`; uses `backup_run` from S03.
- API (proposed): check-in and "what changed" in one contact route.

## Deliverables

- The queue and worker, the secured job, phone Secured and trim logic, check-ins, the send-again mechanism.

## Tests required

- A record is never trimmed before Secured plus 7 days (clock-controlled test).
- Send-again: restore the test database to an earlier point, request resend, and every missing record returns.
- A failed or unverified backup publishes no new secured number.
- Queue tests: a job that crashes is retried and never runs twice at once.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The database is restored to an earlier point: phones still hold everything not yet Secured and send it again.
- The phone's clock is set forward: trimming still requires the server's secured confirmation.
- The worker is down: sync is unaffected; jobs run when it returns.

## Acceptance criteria

- After a simulated restore that drops the last 100 submissions, a send-again request brings back all 100 with matching hashes.
- No record is trimmed on a phone unless its ledger number is at or below the published secured number and 7 days have passed; proven by a test that tries to trim early.
- A trimmed record still shows the head's name, village, reference and receipt.
- Check-in data for a phone on the server equals what the phone shows on its own sync details (compared on 3 phones).

## Exit conditions

- The real nightly backup signal is wired in, or the stand-in is recorded as an open item tied to S03.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D12 | follows plan recommendation | Phones trim only after Secured. |
| OQ-03 | assumption | Dependence on the nightly off-site copy. |
| OQ-09 | decide here | Job queue implementation. |

## Master plan sections implemented

- Part 8 (when the phone may let go of a record; daily reconciliation, first bullet). Part 11 (background jobs; interface rules).
- Part 15 (layer 5, phones). Part 18, Stage 2 (Secured, trimming, check-ins).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] A job queue kept in PostgreSQL and one worker process (Part 11). No separate queue server
- [ ] Nightly job: after the off-site copy is written and its checksum confirmed, publish the secured ledger number
- [ ] Phone
- [ ] Check-in at every contact: how many records the phone holds in each state and its newest receipt
- [ ] Send-again request
- [ ] Phones fetch only what changed: forms, place lists, the secured number
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
