# S07. Send, signed receipt and Phase 1 acceptance

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The phone sends a saved record, the server stores the exact bytes and a ledger entry in one transaction and returns a signed receipt, and the phone marks the record Received only after checking that receipt. The Stage 1 acceptance tests of the plan are run.

**Why.** A sync is proof only when the server has committed the record and the stored bytes hash to the phone's value (gap 1 in the plan). This is the riskiest path and is proven first (Part 17).

Requirement codes delivered here: SY4, SY5, SY6.

## In scope

- Server sync route: receive bytes, hash them, compare with the phone's hash, write submission and ledger entry in one transaction, then issue the receipt (record ID, hash, ledger number, server time, signature).
- Repeat of the same ID returns the same receipt; the same ID with different bytes keeps the first copy and raises an alert record.
- The server stamps its own time and keeps the phone's time too.
- Accept and flag: an authentic submission is stored even with odd values.
- Phone sender, first version: one record at a time, on app open with network and on the member's tap; verify ID, hash and signature; store the receipt and mark Received in one local transaction.
- The first fault-injection harness: switches on the test server to fail before commit, fail after commit, drop the reply, delay.
- Timings on the reference phone for app open, Add household, step change and Save.
- Line-by-line review of the receipt design, recorded.

## Out of scope

- Batches, retries with waits, background sync, Secured and trimming (S13, S14).
- The held answer for switched-off members (S21).

## Dependencies

Earlier stages:

- [S02](S02-server-data-foundations.md): Server data foundations: database, logins, submissions, ledger
- [S06](S06-encrypted-store-core-form-save.md): Encrypted store, the fixed core form and Save

Needed from outside the session:

- S03 is needed for the deployed-server and restored-backup criteria. Development and all other tests can run against a local server while S03 is blocked.
- The reference phone (Avi).

## Areas and files touched

- `server/app/modules/sync/**`, `server/app/modules/ledger/**`, `apps/mobile/src/services/sync/**`, `tools/fault-injection/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `submission` gains what the route needs (received time, phone time). A `receipt` is derivable from submission and ledger; the signing key is held outside the repository.
- API (proposed): `POST /v1/sync/submissions`, idempotent on record ID.

## Deliverables

- The sync route and the phone sender.
- The fault-injection harness and the first sync failure tests.
- A Phase 1 acceptance record with measured results and timings.

## Tests required

- Interface tests: good record, wrong hash, repeat, same ID with different bytes, unauthenticated.
- Sync failure tests: app killed during upload, network lost during upload, reply lost after commit, the same record sent twice.
- A tampered receipt (wrong signature or hash) is rejected by the phone.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- No reply or an error: the record stays Saved and is sent again.
- The server commits but the reply is lost: the resend gets the existing receipt.
- A receipt whose signature does not verify is ignored and the record stays Saved.

## Acceptance criteria

- A tester signs in by OTP on a real phone, enrols 20 households with the network off, restarts the phone and reconnects; all 20 are on the server with matching hashes and none twice.
- Killing the app during upload ten times loses nothing and doubles nothing.
- A forged or altered receipt never marks a record Received.
- One backup has been restored (from S03); if S03 is still blocked this criterion is recorded as open and the stage stays IMPLEMENTED, not TESTED.
- First timings on the reference phone are recorded against the four speed limits of Part 11.

## Exit conditions

- The receipt design has been reviewed line by line and the review is saved in the stage record.
- No known way to lose a saved record remains open.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-09 | decide here | Receipt signature scheme and how the signing key is kept and changed. |
| OQ-03 | assumption | The restore criterion depends on S03. |

## Master plan sections implemented

- Part 8 (what counts as a successful sync; how sending works; failure cases).
- Part 3, SY4 to SY6. Part 16, tests 2, 4 and 15. Part 18, Stage 1 (accepted when; before moving on).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Server sync route
- [ ] Repeat of the same ID returns the same receipt; the same ID with different bytes keeps the first copy and raises an alert record
- [ ] The server stamps its own time and keeps the phone's time too
- [ ] Accept and flag: an authentic submission is stored even with odd values
- [ ] Phone sender, first version
- [ ] The first fault-injection harness
- [ ] Timings on the reference phone for app open, Add household, step change and Save
- [ ] Line-by-line review of the receipt design, recorded
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
