# S32. Owner alerts, the daily digest, push and account freeze

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Owners receive alerts by push and a daily digest of sensitive events. An alarm rises when one account reads unusually many records. Any owner can freeze any account at once.

**Why.** Most real leaks come from people with permission, so every sensitive action must leave a trace the owners can read (Part 9). A taken-over account must be stopped within a minute (Part 18, Stage 4).

Requirement codes delivered here: QL9.

## In scope

- Push through Firebase only: device registration, an alert with a title only, no family data. The inbox is the delivery; push is the bell.
- Alerts to owners: a new owner or super admin, a named data request asked for or approved, an erasure, a form change, more than 20 members switched off in an hour, a sign-in on a new phone by an owner or super admin, the reading alarm, a failed ledger check, a failed backup.
- The daily digest to owners, including each owner's own actions shown to the other owners.
- The reading alarm, and an alarm on repeated refusals.
- Freeze: any owner freezes any account; its sessions end within a minute.
- Alert permission asked once after an explaining screen; if refused, the list still works.
- Delivered through the system notices of S20 (assumption, OQ-02).

## Out of scope

- Leader-composed announcements, important flag, counts and muting (S40).

## Dependencies

Earlier stages:

- [S20](S20-phone-binding-sessions-notices.md): Phone binding, sessions, secure connection and system notices
- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full

Needed from outside the session:

- A Firebase project owned by the organisation or, until D2 is settled, by the developer under the written fallback.

## Areas and files touched

- `server/app/modules/announcements/push/**`, `server/app/modules/people/alerts/**`, `server/app/worker/jobs/digest/**`, `apps/mobile/src/services/push/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `push_token`, `owner_alert`, `digest_run`. No family data in any push payload.
- API (proposed): register push token; freeze and unfreeze account.

## Deliverables

- Push delivery, the nine alerts, the digest job, the reading alarm, the freeze action.

## Tests required

- Each of the nine alert conditions raises exactly one alert to every owner.
- The push payload is inspected: title only.
- Freeze: sessions end within 60 seconds; unfreeze restores access.
- With push permission refused, the alert still appears in the list at the next open.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A leader's account is taken over: any owner freezes it; the audit trail shows what was seen and done.
- Push is not delivered: the notice is in the list at the next open.
- An owner misbehaves: their actions are in the other owners' digest; they cannot suppress it.

## Acceptance criteria

- An owner freezes a test account and its sessions end within a minute.
- Every sensitive action in the plan's list is in the audit trail and in the owners' digest (checklist of 9, all present).
- A test account reading records above the alarm threshold raises the alarm to all owners.
- No push payload in the test log contains a name, number or record content.
- An owner cannot remove their own actions from another owner's digest (no route exists; matrix test).

## Exit conditions

- The security alerts cannot be muted (checked again in S40).

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-02 | assumption | Push and notices arrive here, before the announcements stage. |
| OQ-08 | propose and confirm | Reading alarm and refusal alarm thresholds. |

## Master plan sections implemented

- Part 9 (alerts to owners; insiders; administrative actions layer). Part 14 (push is the bell; permissions and battery).
- Part 11 (Firebase for push only). Part 3, QL9. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Push through Firebase only
- [ ] Alerts to owners
- [ ] The daily digest to owners, including each owner's own actions shown to the other owners
- [ ] The reading alarm, and an alarm on repeated refusals
- [ ] Freeze: any owner freezes any account; its sessions end within a minute
- [ ] Alert permission asked once after an explaining screen; if refused, the list still works
- [ ] Delivered through the system notices of S20 (assumption, OQ-02)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
