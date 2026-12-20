# S05. Welcome, language and OTP sign-in

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A member whose number was entered by the technical team opens the app, picks a language, receives an OTP by SMS and is signed in on that phone.

**Why.** Sign-in is on the riskiest path that Stage 1 must prove end to end (Part 17). Only invited or member numbers may ever receive an OTP (EN2).

Requirement codes delivered here: EN1, EN2.

## In scope

- Welcome screen with placeholder logo and name, and the language choice first (EN1).
- Mobile number and OTP screens, with all five screen states.
- Server sign-in module: an OTP is sent only to a number that holds a live membership; six digits, valid 5 minutes, five tries.
- MSG91 as the SMS route behind a small provider interface, with a local stand-in for development and tests.
- Tokens: a short-lived token plus a renewing one tied to the phone (Part 9, sessions).
- Basic limits per number so that the route cannot be flooded (full limits in S18).
- Audit entries for OTP requests and sign-ins.

## Out of scope

- Invitations, onboarding, profile, PIN (S15, S18, S19). The second OTP route (S18). One active phone per member (S20).

## Dependencies

Earlier stages:

- [S01](S01-repo-tooling-ci.md): Repository, tooling and CI baseline
- [S02](S02-server-data-foundations.md): Server data foundations: database, logins, submissions, ledger
- [S04](S04-design-system-gallery.md): Design system, both languages and the component gallery

Needed from outside the session:

- SMS sender and OTP template registration (Avi; plan says before Stage 1 ends). Until then the stand-in route is used.

## Areas and files touched

- `apps/mobile/src/screens/entry/**`, `apps/mobile/src/services/auth/**`, `apps/mobile/src/network/**`.
- `server/app/modules/signin/**`, `server/tests/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `otp_attempt`, `session`; uses `member` and `device` from S02.
- API (proposed): request OTP, verify OTP, renew token, sign out.

## Deliverables

- The three entry screens and the sign-in service on the phone.
- The sign-in module with the provider interface and its stand-in.
- A script the technical team uses to add a test member by number.

## Tests required

- Interface tests: good code, wrong code, expired code, sixth try, unknown number, repeat request.
- Unit tests for token issue, renewal and expiry.
- A check that the response for an unknown number does not reveal whether the number exists beyond the plan's "this number is not invited" screen.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- SMS provider down or slow: the member sees a plain message and can retry; nothing crashes.
- No network at sign-in: the offline strip and a retry button.
- OTP typed after 5 minutes or after five wrong tries is refused with the reason.

## Acceptance criteria

- On a real phone, a seeded member signs in by OTP delivered by SMS (or, if sender registration is still pending, by the stand-in route, recorded as such).
- A number with no membership never causes an SMS to be sent, shown by the provider log or stand-in log.
- The sixth wrong try and a code older than 5 minutes are both refused.
- Every sign-in and OTP request appears in the audit table with member, device and time and no OTP value.
- All three screens pass in both languages, both themes and the largest text size.

## Exit conditions

- SMS sender registration state is recorded in docs/PROGRESS.md.
- No OTP, token or mobile number is written to any log.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-08 | propose and confirm | OTP limits per number, phone and network address; token lifetimes. |
| OQ-09 | decide here | Token format. |

## Master plan sections implemented

- Part 3, EN1 and EN2. Part 5 (entry screens). Part 9 (sign-in and sessions layers).
- Part 11 (MSG91). Part 18, Stage 1.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Welcome screen with placeholder logo and name, and the language choice first (EN1)
- [ ] Mobile number and OTP screens, with all five screen states
- [ ] Server sign-in module
- [ ] MSG91 as the SMS route behind a small provider interface, with a local stand-in for development and tests
- [ ] Tokens: a short-lived token plus a renewing one tied to the phone (Part 9, sessions)
- [ ] Basic limits per number so that the route cannot be flooded (full limits in S18)
- [ ] Audit entries for OTP requests and sign-ins
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
