# S25. Approvals mechanism and the audit trail in full

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** One approvals mechanism, with one screen, one log and one expiry rule, serves every two-person action. Risky actions ask for a reason, show what will change and ask for the PIN or fingerprint again. The audit trail covers every event the plan lists.

**Why.** Every sensitive action needs a second eligible person, never one fixed individual (gap 4). All seven two-person actions run through one mechanism (Part 9).

Requirement codes delivered here: QL9.

## In scope

- `approval_request` as sketched in Part 10: kind, subject, requester, reason, decider, decision, expiry.
- The seven kinds registered: named data request, erasure, duplicate mark, withdrawal, form change, new owner, closing the census. Kinds are switched on by the stages that use them.
- Rules: the confirmer must be a different eligible person; nobody approves their own request or an action on their own records; requests expire.
- New owner needs two existing owners (used at once). Switching off more than 20 members needs a second person (completes S21).
- The Approvals screen in the Team tab; "reviews waiting" on Home.
- Guard rail: reason, exact change shown, PIN or fingerprint asked again for every approval and every change to people or forms.
- Audit trail in full: sign-ins, invitations, role and area changes, every read of a named record, every record version, decisions, form changes, messages sent, settings changed. Append-only and chained to the ledger.
- A check that lists every route and whether it writes an audit entry.

## Out of scope

- The individual workflows (S28 to S30, S35, S41). Alerts and digest (S32). Audit search (analytics application).

## Dependencies

Earlier stages:

- [S22](S22-team-tab-organisations-viewing-switch.md): Team tab, organisations and the viewing switch

## Areas and files touched

- `server/app/core/approvals/**`, `server/app/core/audit/**`, `apps/mobile/src/screens/team/approvals/**`, `apps/mobile/src/services/auth/**` (re-ask).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Table `approval_request`. Audit events linked to ledger numbers.
- API (proposed): list approvals waiting for me, decide, list my requests.

## Deliverables

- The mechanism, the Approvals screen, the re-ask step, the audit coverage check.

## Tests required

- Approval rules: same person refused; requester's own records refused; expired request refused; ineligible role refused.
- A second owner confirms a new owner; one owner alone cannot.
- Audit coverage: every state-changing route writes an entry (generated test).
- The re-ask step cannot be skipped by calling the server directly without a fresh proof.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A leader's unlocked phone is picked up by someone else: no approval goes through without the PIN or fingerprint.
- An approver is absent: a peer at the same level can decide; the request expires if nobody does.

## Acceptance criteria

- For each of the seven kinds, a request by A cannot be confirmed by A, and can be confirmed by an eligible B (14 tests pass).
- Every state-changing route has an audit entry test, and the coverage check reports zero routes without one.
- An approval sent to the server without a fresh PIN or fingerprint proof is refused.
- Audit rows hold who, what, when and device, with record IDs and no personal details (schema test).
- The audit chain verifies together with the ledger.

## Exit conditions

- The list of audited events in `.claude/rules/access-audit.md` matches the code.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-05 | unresolved | How many people an erasure needs. |
| OQ-08 | propose and confirm | Approval expiry period. |
| OQ-17 | related | Whether this phase may begin beside the pilot (S24). |

## Master plan sections implemented

- Part 9 (actions that need two people; administrative actions layer; the audit trail).
- Part 12 (guard rails). Part 4 (delegation and approvals). Part 3, QL9. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] `approval_request` as sketched in Part 10: kind, subject, requester, reason, decider, decision, expiry
- [ ] The seven kinds registered
- [ ] Rules
- [ ] New owner needs two existing owners (used at once). Switching off more than 20 members needs a second person (completes S21)
- [ ] The Approvals screen in the Team tab; "reviews waiting" on Home
- [ ] Guard rail
- [ ] Audit trail in full
- [ ] A check that lists every route and whether it writes an audit entry
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
