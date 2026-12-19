# S29. Held records and corrections

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Leaders review held records and release or return them. A collector asks for a correction to a synced record; a leader approves it; the data team applies it; the record gains a new version and the collector is told.

**Why.** After sync nobody edits a record from a phone; changes go through correction requests applied one at a time (Part 8). Held records count only after a leader reviews them (gap 6).

Requirement codes delivered here: CO11, QL5.

## In scope

- Held records list for the area; release (becomes Active and counts) or return with a reason; release can be undone.
- "Held or returned record" screen for the collector, with the reason and what to do.
- Correction request from My entries: pick the answer, give the right value and a reason (second half of CO11).
- Approval by a taluk leader or admin per the matrix; nobody approves their own request.
- The data team applies an approved correction; they see only the record in the approved request.
- Each correction names the version it was made against; if the record changed in between, the data team sees both and decides.
- A new version in the register, the old one in history, a ledger event for each.
- A system notice to the collector with the result.

## Out of scope

- Withdrawal and erasure (S30).

## Dependencies

Earlier stages:

- [S21](S21-member-lifecycle-held-list.md): Member lifecycle and the held list
- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full

## Areas and files touched

- `server/app/modules/quality/held/**`, `server/app/modules/quality/corrections/**`, `apps/mobile/src/screens/entries/**`, `apps/mobile/src/screens/team/reviews/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Table `correction_request` (record, version, field, new value, reason, states). Register `version` increments; `history` rows added.
- API (proposed): held list, release, return; raise, approve, apply correction.

## Deliverables

- The held review flow, the correction flow end to end, the two collector-side screens.

## Tests required

- A correction made against version 1 when the record is at version 2 is not applied silently.
- The data team cannot open a record without an approved request for it.
- A requester cannot approve or apply their own correction.
- Releasing a held record adds it to the counts at the next refresh; undoing removes it.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Two corrections for the same answer arrive together: applied one at a time, second one checked against the new version.
- A held record's collector has left: the leader still decides.

## Acceptance criteria

- A correction travels request, approval, application and notice with four different audit entries and one new version; the old value is in history.
- 0 of 10 attempts by a data team member to read a record with no approved correction succeed.
- A stale correction (wrong base version) is flagged for a decision, never applied automatically.
- A released held record is counted; a returned one shows "Needs attention" with its reason on the collector's phone.

## Exit conditions

- No route exists that edits a register row except by applying a ledger event (code review recorded).

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-07 | unresolved | Whether a data team member can ask for a correction to their own entry. |
| OQ-18 | unresolved | What "returned" requires of the collector. |

## Master plan sections implemented

- Part 7 (corrections after sync). Part 8 (changes and conflicts). Part 10 (life of a record; statuses).
- Part 12 (corrections; held records). Part 3, CO11 and QL5. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Held records list for the area; release (becomes Active and counts) or return with a reason; release can be undone
- [ ] "Held or returned record" screen for the collector, with the reason and what to do
- [ ] Correction request from My entries: pick the answer, give the right value and a reason (second half of CO11)
- [ ] Approval by a taluk leader or admin per the matrix; nobody approves their own request
- [ ] The data team applies an approved correction; they see only the record in the approved request
- [ ] Each correction names the version it was made against; if the record changed in between, the data team sees both and decides
- [ ] A new version in the register, the old one in history, a ledger event for each
- [ ] A system notice to the collector with the result
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
