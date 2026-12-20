# S18. Invitations and OTP protection

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** An authorised member invites one mobile number to one role and one area. The invitation expires, can be resent or revoked, is used once, and its link opens a harmless page. OTP is limited against abuse and has a second route.

**Why.** An invitation is a record tied to one number, and the link alone opens nothing (gap 9). One SMS route failing on an onboarding day would leave hundreds of new members outside (Part 11).

Requirement codes delivered here: EN3, PE3.

## In scope

- Invitation records: one number, one role, one area; valid 7 days; resend, revoke; used once.
- Each level invites the levels below it, inside its own area, exactly as the matrix allows (PE3).
- The invitation page: a short page in Kannada and English with the store buttons and two lines of instructions; it carries no secret.
- Invite and pending-invitations screens in the app.
- The "this number is not invited" screen.
- OTP is sent only to invited or member numbers; limits per number, per phone and per network address.
- A second OTP route behind the provider interface, with a switch the technical team can change.
- Audit entries for every invitation event.

## Out of scope

- Onboarding after the OTP (S19). Invitations from an uploaded list (analytics application).

## Dependencies

Earlier stages:

- [S17](S17-assignments-permission-check.md): Assignments and the single permission check

Needed from outside the session:

- A second SMS provider account (choice open, OQ-09). Store links for the page (placeholders until S23 and S39).

## Areas and files touched

- `server/app/modules/people/invitations/**`, `server/app/modules/signin/**`, `apps/mobile/src/screens/team/invite/**`, `apps/mobile/src/screens/entry/**`, `ops/invitation-page/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Table: `invitation` (number, role, area, organisation, invited by, expires, state).
- API (proposed): create, resend, revoke, list pending invitations; the public invitation page.

## Deliverables

- The invitation routes and screens, the page, the OTP limits and the second route.

## Tests required

- Expiry after 7 days, revoke, resend, second use refused.
- A leader cannot invite above their own level or outside their own area (from the matrix tests).
- A forwarded link opened on another phone leads only to the store page; that number gets no OTP.
- OTP flooding from one number, one phone and one address is throttled.
- Switching to the second route delivers an OTP.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- An invitation link is forwarded: harmless.
- The first OTP provider is down: the technical team switches route; members with a PIN are unaffected.
- An invitation is revoked after the SMS was sent: sign-in is refused.

## Acceptance criteria

- A forwarded link does not admit another number, and an expired or revoked invitation is refused (3 tests pass).
- An invitation cannot be created for a role or area the inviter's assignment does not cover (matrix tests pass for all 7 roles).
- More OTP requests than the limit from one number, phone or address are refused and logged.
- With the first route disabled on the test server, an OTP arrives through the second route.
- The invitation page contains no token or personal data (page source inspected).

## Exit conditions

- The second OTP route works on the test server, or is recorded as an open item needed before the pilot.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-08 | propose and confirm | OTP limits. |
| OQ-09 | decide here | Second OTP provider. |

## Master plan sections implemented

- Part 4 (a member's life: invite; invitation links). Part 9 (sign-in layer). Part 11 (MSG91 plus a second route).
- Part 3, EN3 and PE3. Part 18, Stage 3. Part 21, failure 17.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Invitation records: one number, one role, one area; valid 7 days; resend, revoke; used once
- [ ] Each level invites the levels below it, inside its own area, exactly as the matrix allows (PE3)
- [ ] The invitation page
- [ ] Invite and pending-invitations screens in the app
- [ ] The "this number is not invited" screen
- [ ] OTP is sent only to invited or member numbers; limits per number, per phone and per network address
- [ ] A second OTP route behind the provider interface, with a switch the technical team can change
- [ ] Audit entries for every invitation event
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
