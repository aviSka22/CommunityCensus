# S20. Phone binding, sessions, secure connection and system notices

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A member has one active phone. A second phone needs a fresh OTP and tells the member's leader. All tokens die on deactivation or a lost-phone report. The app trusts only the census server's key and one spare. System notices to one member have somewhere to land.

**Why.** A stolen sign-in token or a swapped SIM must not open the register (Part 9, sessions). EN6 requires the leader to be told, which needs a delivery channel before announcements exist (OQ-02).

Requirement codes delivered here: EN6.

## In scope

- One active phone per member; sign-in on a new phone needs a fresh OTP and ends the old phone's session.
- The old phone can still upload what it holds; those records go to the held list (the held answer is completed in S21).
- All tokens for a member or a phone can be ended at once on the server.
- Quiet for 30 days: flagged to the leader; the next use needs an OTP.
- Connection: encrypted only; the app accepts the census server's key and one spare key, so a key can be changed without locking phones out.
- System notices (assumption, see OQ-02): a server record addressed to one member, shown as a plain read-only list in the Announcements tab and fetched when the app opens. No push yet.
- Notices raised here: sign-in on a new phone (to the member's leader), quiet for 30 days.

## Out of scope

- Push alerts and owner alerts (S32). Leader-composed announcements (S40).

## Dependencies

Earlier stages:

- [S15](S15-home-my-entries-nudges-app-lock.md): Home, My entries, sync details, nudges and app lock
- [S17](S17-assignments-permission-check.md): Assignments and the single permission check
- [S19](S19-onboarding-profile-photo-settings.md): Onboarding, profile, photo and settings

Needed from outside the session:

- Confirmation of the assumption in OQ-02.

## Areas and files touched

- `server/app/modules/signin/**`, `server/app/modules/announcements/notices/**`, `apps/mobile/src/network/**`, `apps/mobile/src/screens/announcements/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `device` gains binding state; `session` gains revocation. Table `notice` (member, kind, subject ID, created, read) within the Messages group of Part 10.
- API (proposed): list own notices, mark read.

## Deliverables

- Binding and revocation, the pinned-key client, the notices list.

## Tests required

- Sign in on a second phone: fresh OTP needed, first phone's session ends, leader receives a notice.
- The first phone uploads a waiting record after being replaced: accepted into Held.
- A connection to a server presenting an unknown key is refused; the spare key is accepted.
- Revocation: a token is refused within one minute of the member being switched off.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A SIM is swapped and someone signs in on a new phone: the leader is told and the old phone's session ends.
- The server key is changed to the spare: phones keep working.
- A fake server with a valid public certificate but a different key: the app refuses to talk to it.

## Acceptance criteria

- With two test phones, the second sign-in ends the first session and creates exactly one notice for the leader.
- A waiting record on the replaced phone still reaches the server and is not counted as Active.
- The app refuses a server whose key is neither the pinned key nor the spare, and accepts the spare (2 device tests).
- A revoked token is refused within 60 seconds.
- A notice contains record IDs and plain text only, with no family data.

## Exit conditions

- OQ-02 is confirmed, or the notices list is recorded as provisional.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-02 | assumption | The channel for telling leaders before announcements exist. |
| OQ-08 | propose and confirm | Token lifetimes. |

## Master plan sections implemented

- Part 3, EN6. Part 4 (new phone; quiet for 30 days). Part 9 (sessions and connection layers).
- Part 14 (the system as a sender; system kind). Part 18, Stage 3 (phone binding).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] One active phone per member; sign-in on a new phone needs a fresh OTP and ends the old phone's session
- [ ] The old phone can still upload what it holds; those records go to the held list (the held answer is completed in S21)
- [ ] All tokens for a member or a phone can be ended at once on the server
- [ ] Quiet for 30 days: flagged to the leader; the next use needs an OTP
- [ ] Connection
- [ ] System notices (assumption, see OQ-02)
- [ ] Notices raised here: sign-in on a new phone (to the member's leader), quiet for 30 days
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
