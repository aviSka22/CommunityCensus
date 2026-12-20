# S13. The full sync engine

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The sync engine sends waiting records in batches with per-record answers, retries with growing waits and random offsets, reacts to every trigger in the plan, and follows a written state machine that never discards an unsent record.

**Why.** The sync engine is one module with a written state machine and the heaviest automated tests in the project (Part 11). No scenario may lose or double a record (Part 16, test 4).

Requirement codes delivered here: SY3, SY4.

## In scope

- The written state machine: Draft, Saved, Sending, Received, Held, Secured, Trimmed, with every allowed move.
- Batches of up to 20, oldest first, one request at a time; each record gets its own answer: receipt, try later, or held.
- Retries: 30 seconds, 2 minutes, 10 minutes, then hourly while the app is open, each with a random offset; Sync now or a change of network retries at once.
- Triggers: app opened, a record saved, network returned, Sync now, and the phone's background slot when granted (a bonus, never relied on).
- Revisions before sync: a change creates a new revision; older bytes stay until the newer revision is Received.
- Sign-in expired: records stay; sending resumes after the member signs in again.
- A minimum app version can be required for new collection, never for uploading what a phone holds.
- Server batch route with per-record results.

## Out of scope

- Secured, trimming, check-ins (S14). The sync details screen (S15).

## Dependencies

Earlier stages:

- [S07](S07-send-signed-receipt-acceptance.md): Send, signed receipt and Phase 1 acceptance

## Areas and files touched

- `apps/mobile/src/services/sync/**`, `server/app/modules/sync/**`, `tools/fault-injection/**`, `docs/decisions/` (state machine).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Phone: `record.state`, `revision`, `receipt`, retry bookkeeping.
- API: the sync route accepts a batch and returns one result per record.

## Deliverables

- The engine, the batch route, the state machine document, the extended fault-injection harness.

## Tests required

- Unit tests for every state move, including every move that must be refused.
- Fault tests: network cut and switched during upload, server error after commit, the same batch twice, one bad record in a batch of 20, sign-in expired mid-batch, clock changed.
- A property-style test: random sequences of faults never produce a lost or doubled record.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- One bad record in a batch never fails the rest.
- The server is down: phones keep collecting; waits lengthen; random offsets spread the return.
- The phone restarts or the battery dies: the queue is in storage and is still there.

## Acceptance criteria

- Every row of the Part 8 failure table that concerns sending has an automated test and all pass (list attached to the stage record).
- 500 records queued offline arrive complete, none twice, over a connection that drops every 30 seconds.
- With the server stopped for 30 minutes, waits follow the stated schedule within the random offset and collection is never blocked.
- A record revised before sync arrives as its latest revision only, and the earlier bytes were kept until the receipt.
- An app below the minimum version can still upload everything it holds.

## Exit conditions

- The state machine document matches the code, checked move by move.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D12 | follows plan recommendation | Three behaviours that differ from the final draft. |

## Master plan sections implemented

- Part 8 (how sending works; changes and conflicts; failure cases). Part 11 (sync engine module; no ready-made sync framework).
- Part 3, SY3 and SY4. Part 16, test 4. Part 18, Stage 2.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] The written state machine: Draft, Saved, Sending, Received, Held, Secured, Trimmed, with every allowed move
- [ ] Batches of up to 20, oldest first, one request at a time; each record gets its own answer
- [ ] Retries
- [ ] Triggers
- [ ] Revisions before sync: a change creates a new revision; older bytes stay until the newer revision is Received
- [ ] Sign-in expired: records stay; sending resumes after the member signs in again
- [ ] A minimum app version can be required for new collection, never for uploading what a phone holds
- [ ] Server batch route with per-record results
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
