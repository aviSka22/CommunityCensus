# S39. Android production release and the go-live checklist

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**BLOCKED** by decisions D2 (the body that holds the store account), D17 (the app's name and store wording) and D8 (the order of opening).

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The production release for Android is public on Google Play under the agreed account, released through the release gate, with a signed go-live checklist and a support process.

**Why.** The first districts open on Android when Stage 5 is accepted and the checklist is signed (Part 19). The Android opening never waits for Apple.

Requirement codes delivered here: OP4.

## In scope

- The store listing: names the organisation, carries its privacy policy, says plainly that this is the community's own count for invited members; no government emblem or wording.
- The demonstration sign-in handed to reviewers.
- The release gate: all automated tests pass, the upgrade test, any database change run against a restored backup, a staged rollout, a written way back.
- Release order: internal testers, the pilot group, a share of members, everyone. One planned release a week at most.
- The minimum-version setting for new collection only.
- The release checklist and the go-live checklist of Part 19 as documents to be signed.
- The support process: three lines, with what each handles.
- Production deployment in India confirmed.
- The hand-over document set of Part 20 checked as present: architecture note, procedures, data dictionary, administrators' guide, release checklist.

## Out of scope

- The iPhone release (S42). Running training and opening waves (people's work).

## Dependencies

Earlier stages:

- [S37](S37-load-security-upgrade-device-testing.md): Load, security, upgrade and device testing
- [S38](S38-practice-mode-help-training.md): Practice mode, in-app help and training material

Needed from outside the session:

- D2 (store account in the agreed body's name), D17 (name and wording), D8 (order of opening).
- Lawyer's review received; owners, super admins and data team named and signed; trainers ready; slips printed; the second OTP route working.

## Areas and files touched

- `ops/release/**`, `apps/mobile/` (store configuration only), `docs/checklists/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- None.

## Deliverables

- The public Android release, the release checklist, the go-live checklist ready for signature, the support process note.

## Tests required

- The full release gate run on the release candidate.
- Install from the store on the reference phone; sign in with the demonstration sign-in.
- Roll back to the previous release on the test track.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The store rejects or removes the app: fix and resubmit, or appeal; members who already have the app keep working.
- A bad release reaches a share of members: rolled back; stored records untouched.

## Acceptance criteria

- The app is installable from Google Play by a member outside the test group.
- The release gate record shows every automated test passing, the upgrade test, and a tested way back.
- The store listing contains no government emblem or wording and names the organisation (reviewed against Part 19).
- Every item of the go-live checklist is ticked or has a named owner and date; Stage 5 accepted with no serious security finding open.
- The whole of the plan's Stage 5 acceptance list is re-checked and recorded.

## Exit conditions

- The committee decides to open the first districts. The order in which taluks are brought in is agreed.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D2 | blocks start | The body that owns the store accounts. |
| D17 | blocks start | The app's name and store wording. |
| D8 | blocks start | The order of opening. |
| D15 | related | A provisional closing date is on the go-live checklist. |

## Master plan sections implemented

- Part 19 (store accounts; releases; support; opening in waves; go-live checklist).
- Part 16 (the release gate). Part 3, OP4. Part 18, Stage 5 (delivers; before moving on). Part 21, failure 18.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] The store listing
- [ ] The demonstration sign-in handed to reviewers
- [ ] The release gate
- [ ] Release order
- [ ] The minimum-version setting for new collection only
- [ ] The release checklist and the go-live checklist of Part 19 as documents to be signed
- [ ] The support process: three lines, with what each handles
- [ ] Production deployment in India confirmed
- [ ] The hand-over document set of Part 20 checked as present
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
