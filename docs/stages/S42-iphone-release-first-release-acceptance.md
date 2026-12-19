# S42. iPhone release and acceptance of the complete first release

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules for this file: [README](README.md).

## Status

**BLOCKED** by decision D2: Apple enrols only a registered body with a D-U-N-S number. No Apple developer account in the organisation's name exists yet.

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The iPhone app passes the same tests as Android, is approved by Apple with the demonstration sign-in, and the complete first release is on both stores.

**Why.** Android and iPhone are both in the first release, and iPhone never holds back the Android opening (Part 2 and Part 17).

## In scope

- The sync failure suite on iPhone; the device set with a small and a current iPhone and an iPad.
- VoiceOver pass of the collection flow; background behaviour on iPhone checked (often only overnight; never relied on).
- iPhone-specific checks: encrypted database and key store, data kept out of iCloud backup, push, screenshots.
- The App Store listing with the same wording rules as Android; unlisted distribution considered as the plan notes.
- Submission to Apple's review with the demonstration sign-in.
- Final acceptance of the complete first release: every requirement code in docs/TRACEABILITY.md re-checked against the shipped build.

## Out of scope

- Tablet-specific layouts (Priority 3). The analytics application.

## Dependencies

Earlier stages:

- [S39](S39-android-release-go-live.md): Android production release and the go-live checklist
- [S40](S40-announcements.md): Announcements
- [S41](S41-forms-area-data-team.md): The Forms area for the data team

Needed from outside the session:

- An Apple developer account in the organisation's name (D2). iPhones and an iPad for testing.
- A provisional closing date and retention decision (D15) before the whole state opens.

## Areas and files touched

- `apps/mobile/` (iOS configuration), `ops/release/**`, `docs/test-records/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- None.

## Deliverables

- The iPhone release, the test records, the first-release acceptance record.

## Tests required

- The sync failure suite on iPhone. The device set with iPhones. VoiceOver.
- Upgrade test on iPhone from the first iPhone test build.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Apple's review is slow or refuses: Android opens the whole state on its date and iPhone follows.
- A fingerprint or Face ID change on iPhone: saved records remain readable.

## Acceptance criteria

- The sync failure suite passes on iPhone.
- Apple approves the app.
- The collection flow passes with VoiceOver at the largest text size in both languages.
- All 67 requirement codes are marked delivered in docs/TRACEABILITY.md with the stage that delivered each, and none is open.

## Exit conditions

- The whole state opens. If Apple is late, Android opens the state on its date.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D2 | blocks start | Apple account in the organisation's name. |
| D15 | gates the opening | Retention period and provisional closing date. |
| OQ-13 | related | Account used for earlier iPhone test builds. |

## Master plan sections implemented

- Part 18, Stage 6 (iPhone release; tests; accepted when; before moving on). Part 19 (store accounts).
- Part 16, tests 4, 7 and 10. Part 2 (Priority 1: mobile apps). Part 21, risk "Apple's account or review".

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] The sync failure suite on iPhone; the device set with a small and a current iPhone and an iPad
- [ ] VoiceOver pass of the collection flow; background behaviour on iPhone checked (often only overnight; never relied on)
- [ ] iPhone-specific checks: encrypted database and key store, data kept out of iCloud backup, push, screenshots
- [ ] The App Store listing with the same wording rules as Android; unlisted distribution considered as the plan notes
- [ ] Submission to Apple's review with the demonstration sign-in
- [ ] Final acceptance of the complete first release
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
