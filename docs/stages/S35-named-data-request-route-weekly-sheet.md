# S35. The named data request route and the weekly totals sheet

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A named extract exists only through a written route: a super admin or owner asks in the app, a different one approves, the technical team runs one standard script that refuses more than one district and watermarks every row, and the file expires in 72 hours. A weekly sheet of totals without names goes to owners and super admins.

**Why.** Within weeks of opening leaders will ask for lists, and the informal route is the most dangerous one (Part "Where I disagree", point 4). No request, no extract, with no exceptions for rank.

Requirement codes delivered here: OP3.

## In scope

- Raising a request in the app: which district, which fields, the purpose. Approval by a different super admin or owner through the approvals mechanism.
- The standard extract script: runs only for an approved request; refuses more than one district; writes the requester's name and the request number on every row; logs the run.
- Delivery through a file-store link that expires in 72 hours; the file's checksum kept on the server.
- Every owner sees the request, the approval and the delivery in that day's digest.
- A freeze switch for extracts (used by the breach procedure).
- The weekly totals sheet: households and people by district and taluk, no names, produced automatically and delivered to the inbox of owners and super admins.

## Out of scope

- Self-service downloads of any kind (analytics application).

## Dependencies

Earlier stages:

- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full
- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview
- [S32](S32-owner-alerts-digest-freeze.md): Owner alerts, the daily digest, push and account freeze

Needed from outside the session:

- Decision D9 (how named data leaves the system); the plan's recommendation is followed.

## Areas and files touched

- `server/app/modules/reports/requests/**` (request records only), `ops/extract/**`, `server/app/worker/jobs/weekly-sheet/**`, `apps/mobile/src/screens/team/requests/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Table `download_job` (request, approval, district, fields, purpose, checksum, expiry, run log), using the job queue and file store already in place.
- API (proposed): raise a named data request; list my requests. No route returns named rows to the app.

## Deliverables

- The request flow, the extract script with tests, the weekly sheet job.

## Tests required

- The script refuses a request that is not approved, a second district, and a requester who approved their own request.
- Every row of an output file carries the requester's name and request number.
- The link stops working after 72 hours.
- The weekly sheet contains no name, mobile number or cell that identifies a family.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Pressure for a list outside the route: the script cannot run without an approved request ID.
- A named list leaks: the watermark names the request; the freeze switch stops further extracts.

## Acceptance criteria

- A rehearsal of the request route on synthetic data produces a watermarked, logged file and refuses a second district.
- A request approved by its own requester is refused.
- The delivery link returns an error after 72 hours.
- The request, approval and delivery all appear in the owners' digest for that day.
- The weekly sheet's totals equal the basic overview's totals for the same moment.

## Exit conditions

- D9 is confirmed, or recorded as following the plan's recommendation.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D9 | follows plan recommendation | Only by the request route, plus the weekly totals sheet. |
| OQ-02 | assumption | The "inbox" the sheet is delivered to is the notices list until S40. |

## Master plan sections implemented

- Part 12 (the request route for named data; totals for the committee). Part 9 (data leaving the system).
- Part 3, OP3. Part 18, Stage 5.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Raising a request in the app
- [ ] The standard extract script
- [ ] Delivery through a file-store link that expires in 72 hours; the file's checksum kept on the server
- [ ] Every owner sees the request, the approval and the delivery in that day's digest
- [ ] A freeze switch for extracts (used by the breach procedure)
- [ ] The weekly totals sheet
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
