# S21. Member lifecycle and the held list

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Leaders can deactivate, reactivate, replace and move members below them, change a number and mark a phone lost. Records uploaded by a switched-off member arrive in a held list and are not counted.

**Why.** Members leave, lose phones and change numbers every week in a body of 5,000 to 10,000 (gap 19). A phone clock can be set back, so records from a switched-off member are held for the leader, not trusted (gap 6).

Requirement codes delivered here: PE5, PE9.

## In scope

- Deactivate (never remove) and reactivate; access ends at once and all tokens die.
- Replace a leader: the new person receives the assignment; members below are untouched.
- Move to another area or a new role: the old assignment ends and a new one starts; records keep the area they were collected in.
- New mobile number, with a reason; the next sign-in needs an OTP to the new number.
- Lost phone: access from that phone ends at once.
- The server's held answer: uploads from a switched-off member or a replaced phone are stored and given status Held, outside the counts.
- The phone shows such records as Needs attention with the reason.
- Bulk cap: switching off more than 20 members at once needs a second person (enforced through approvals from S25; until then refused).
- A short activity history per member (PE9); audit entries for every lifecycle action; undo by reactivation.

## Out of scope

- Reviewing and releasing held records (S29). Team screens that start these actions (S22 builds the lists; this stage builds the actions and the member profile screen).

## Dependencies

Earlier stages:

- [S17](S17-assignments-permission-check.md): Assignments and the single permission check
- [S20](S20-phone-binding-sessions-notices.md): Phone binding, sessions, secure connection and system notices

## Areas and files touched

- `server/app/modules/people/lifecycle/**`, `server/app/modules/sync/**`, `apps/mobile/src/screens/team/member/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `member.state`, `assignment.ends_at`, `member_event` (activity history). `household.status` gains Held with a reason.
- API (proposed): deactivate, reactivate, replace, move, change number, mark phone lost; member activity.

## Deliverables

- The six lifecycle actions, the held answer in sync, the member profile and activity screen.

## Tests required

- Lifecycle cases: lost phone, new phone, switch-off with waiting records, a replaced leader, a move between taluks.
- Each action is refused outside the actor's area and for a member at or above the actor's level.
- Held records are excluded from every count query.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A member leaves: deactivated; waiting records go to the held list; history stays.
- A phone is lost: access ends; unsent records on it are lost and the leader is shown which member and when the phone was last seen.
- A leader is replaced while members below are offline: nothing changes for them.

## Acceptance criteria

- A switched-off member's waiting records arrive in the held list and none appears in a count.
- Replacing a taluk leader changes nothing for the members below (their assignments, access and records compared before and after).
- After "lost phone", a request from that phone is refused within 60 seconds.
- After a number change, the old number receives no OTP and the new one does.
- Every lifecycle action writes an audit entry and appears in the member's activity history.

## Exit conditions

- Each action has an undo or a stated reason why none exists.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D12 | follows plan recommendation | A switched-off member's waiting records are held for review. |
| OQ-18 | unresolved | Which checks send a record to Held besides a switched-off member. |

## Master plan sections implemented

- Part 4 (a member's life in the system). Part 8 (failure cases: member switched off). Part 10 (statuses: Held).
- Part 12 (guard rails: bulk cap, undo). Part 3, PE5 and PE9. Part 18, Stage 3 (lifecycle; held list).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Deactivate (never remove) and reactivate; access ends at once and all tokens die
- [ ] Replace a leader: the new person receives the assignment; members below are untouched
- [ ] Move to another area or a new role
- [ ] New mobile number, with a reason; the next sign-in needs an OTP to the new number
- [ ] Lost phone: access from that phone ends at once
- [ ] The server's held answer
- [ ] The phone shows such records as Needs attention with the reason
- [ ] Bulk cap
- [ ] A short activity history per member (PE9); audit entries for every lifecycle action; undo by reactivation
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
