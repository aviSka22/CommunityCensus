# S30. Withdrawals, erasure and families' requests

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A made-up record is withdrawn with a reason by two people. A family's details are erased at its own request by two people, in a way that survives a restore. Families' requests are logged with a due date and tracked to closure.

**Why.** No role can delete a record, so setting aside and erasure are the only exits and both need two people (Parts 3 and 9). Requests from people about their data have a legal time limit (Part 9).

Requirement codes delivered here: QL3, QL4.

## In scope

- Withdrawal: proposed and confirmed per the matrix through approvals; status Withdrawn; outside the counts; reason kept.
- Erasure: personal fields blanked in the register and its history; the stored submission replaced by a marker that keeps its hash, so the ledger chain still verifies; status Erased; an empty numbered entry remains.
- The erasure list: IDs applied again after any restore.
- Families' requests: a leader logs a request (correction, erasure, question) with a due date; target 15 days, limit 90; tracked to closure.
- Alerts to owners on erasure are raised as events (delivered by S32).

## Out of scope

- The breach procedure and retention at closure (S34 and the closure tools).

## Dependencies

Earlier stages:

- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full
- [S29](S29-held-records-corrections.md): Held records and corrections

Needed from outside the session:

- Lawyer's view on erasure by blanking (D3).

## Areas and files touched

- `server/app/modules/quality/withdrawals/**`, `server/app/modules/ledger/erasure/**`, `server/app/modules/quality/privacy-requests/**`, `apps/mobile/src/screens/team/requests/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `privacy_request` (kind, due date, state), `erasure_list`. `submission` supports the erased marker without breaking the append-only rule (design recorded as an ADR).
- API (proposed): propose withdrawal, request erasure, log and close a family's request.

## Deliverables

- The three flows, the erasure re-apply job, the ADR on how the erased marker fits append-only storage.

## Tests required

- After erasure, no personal field of that family can be found in register, history or submission; the ledger chain verifies.
- Restore a backup taken before the erasure: the re-apply job erases it again.
- Withdrawal and erasure each need a second eligible person.
- A request past its due date is highlighted.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A restore brings back erased details: the erasure list is applied again before the system reopens.
- An erasure is asked for a record already marked Duplicate: both linked records are handled, as the stage record specifies.

## Acceptance criteria

- After an erasure, a full-text search of the test database for the family's name and mobile number returns nothing, and chain verification passes.
- After restoring a pre-erasure backup and running the re-apply job, the same search returns nothing.
- Withdrawal and erasure each fail with one person and succeed with two eligible people (4 tests).
- Withdrawn and Erased records are in no count.
- Every families' request has a due date no later than 90 days and a state.

## Exit conditions

- The lawyer's view on erasure by blanking is recorded, or its absence is an open item before the pilot data is touched.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-05 | unresolved | How many people an erasure needs. |
| OQ-06 | unresolved | Who may confirm a withdrawal. |
| D3 | related | Lawyer's review covers erasure. |

## Master plan sections implemented

- Part 10 (erasure in practice; statuses; life of a record). Part 9 (two-person actions; people's requests).
- Part 15 (erased details in old backups, gap 29). Part 3, QL3 and QL4. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Withdrawal
- [ ] Erasure
- [ ] The erasure list: IDs applied again after any restore
- [ ] Families' requests
- [ ] Alerts to owners on erasure are raised as events (delivered by S32)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
