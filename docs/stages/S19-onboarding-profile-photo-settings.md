# S19. Onboarding, profile, photo and settings

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A newly invited member goes through onboarding in four steps (language, OTP, profile with name and optional photo, app PIN) and then sees why location and alerts are asked for. The settings screens exist.

**Why.** Nine in ten members must complete their first sign-in without the technical team (pilot acceptance, Part 18).

Requirement codes delivered here: EN4, PE9.

## In scope

- Onboarding: language, OTP, profile, set PIN, permissions explained, Home.
- Profile with name and optional photo; the photo is shrunk on the phone to a few tens of KB before upload; initials when there is none.
- The private file store for profile photos, reached through links that expire in minutes.
- Home shows the photo (completes that part of EN8).
- Settings: profile, language, theme and text size, app lock, alert preferences, help (placeholder until S38), privacy notice and about, sign out, and "ask to leave".
- The first sign-in ties the phone to the member (the binding rules are completed in S20).

## Out of scope

- Activity history and lifecycle actions (S21). Help content and practice mode (S38).

## Dependencies

Earlier stages:

- [S15](S15-home-my-entries-nudges-app-lock.md): Home, My entries, sync details, nudges and app lock
- [S18](S18-invitations-otp-protection.md): Invitations and OTP protection

Needed from outside the session:

- The file store from S03. The privacy notice text (lawyer's review, D3).

## Areas and files touched

- `apps/mobile/src/screens/entry/**`, `apps/mobile/src/screens/settings/**`, `server/app/modules/people/profile/**`, `server/app/core/files/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `member` gains display name and photo reference. Table `file_object` (owner, kind, expiry policy).
- API (proposed): update own profile, upload photo, get expiring photo link, request to leave.

## Deliverables

- The onboarding flow, profile, photo upload, the eight settings screens.

## Tests required

- First sign-in of an invited member on a clean phone, end to end, in both languages.
- Photo upload size is under 100 KB for a 12-megapixel source image.
- A photo link stops working after its expiry.
- Onboarding interrupted at each step resumes at that step.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Photo upload fails or there is no network: onboarding continues with initials and the upload is retried later.
- Permission for location or alerts refused: onboarding still completes.
- The app is killed during set PIN: the member is asked again and is not locked out.

## Acceptance criteria

- An invited tester with a clean phone reaches Home through the four onboarding steps without help, in under 5 minutes.
- A profile photo taken on the phone is stored at under 100 KB and shows on Home.
- A photo link older than its expiry returns an error.
- All eight settings screens exist and work in both languages, both themes and the largest text size.
- "Ask to leave" creates a request the member's leader can see; it does not delete anything.

## Exit conditions

- OQ-12 records how "ask to leave" behaves and that the store requirement is unverified.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-12 | unresolved | What "ask to leave" does in a system with no deletion. |
| OQ-09 | decide here | File store service (within the host chosen under D14). |
| OQ-01 | assumption | Completes the photo part of EN8. |

## Master plan sections implemented

- Part 5 (entry and settings screens; onboarding flow). Part 4 (first sign-in). Part 11 (file store; pictures).
- Part 19 ("ask to leave"). Part 3, EN4, PE9, EN8. Part 18, Stage 3.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Onboarding: language, OTP, profile, set PIN, permissions explained, Home
- [ ] Profile with name and optional photo; the photo is shrunk on the phone to a few tens of KB before upload; initials when there is none
- [ ] The private file store for profile photos, reached through links that expire in minutes
- [ ] Home shows the photo (completes that part of EN8)
- [ ] Settings
- [ ] The first sign-in ties the phone to the member (the binding rules are completed in S20)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
