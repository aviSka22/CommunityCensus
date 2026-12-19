# S38. Practice mode, in-app help and training material

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A new member can enrol make-believe families that never reach the register, find help inside the app in Kannada and English, and trainers have the material the plan lists.

**Why.** 5,000 to 10,000 people must be trained, mostly by their own taluk leaders in 90 minutes (Part 19). One member in ten needing help at first sign-in would mean a thousand calls.

## In scope

- Practice mode: clearly marked, uses the real form, and its records never reach the register or any count.
- Help inside the app on the six topics: install and sign in, enrol a family, unsent records and sync, mistakes and corrections, the notice and consent, a lost phone.
- Scripts and storyboards for six Kannada videos of two to three minutes and a one-page picture guide (production is outside the session).
- The three rules shown in the app: sync every evening, keep the paper tally, never share your sign-in.
- The administrators' guide (to be put into Kannada by a native speaker).

## Out of scope

- Recording videos, printing, running training sessions (people's work).

## Dependencies

Earlier stages:

- [S16](S16-speed-upgrade-safety-phase2-acceptance.md): Low-cost phone speed, upgrade safety and Phase 2 acceptance
- [S22](S22-team-tab-organisations-viewing-switch.md): Team tab, organisations and the viewing switch

Needed from outside the session:

- Native Kannada writer and reviewer (OQ-16). Trainers named by the committee. One group of real members to try the training.

## Areas and files touched

- `apps/mobile/src/screens/settings/help/**`, `apps/mobile/src/services/practice/**`, `docs/training/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Practice records are kept apart on the phone and are never queued for sending. No server change.

## Deliverables

- Practice mode, help screens, training scripts, the administrators' guide draft.

## Tests required

- A practice record can never enter the sync queue (unit test on the record store and a device test).
- Practice mode is visibly different on every screen (banner with icon and word).
- Help opens with no network.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A member forgets they are in practice mode and enrols a real family: the banner and the saved screen both say it was practice and not counted.
- A member in real mode thinks they are practising: real mode has no practice banner and the saved screen shows the household reference.

## Acceptance criteria

- 20 practice households saved on a test phone produce 0 submissions on the server and 0 entries in the waiting count.
- All six help topics exist in Kannada and English and open offline.
- The training has been tried on one group of real members and the problems noted (a people step; recorded as open until done).
- Every practice-mode screen shows the banner at the largest text size without clipping.

## Exit conditions

- Kannada text is reviewed by a native speaker, or marked as awaiting review.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-16 | unresolved | Who writes and reviews Kannada wording. |
| OQ-20 | process | Training trial needs real members. |

## Master plan sections implemented

- Part 19 (training; practice mode; support). Part 20 (documents handed over: administrators' guide). Part 18, Stage 5.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Practice mode: clearly marked, uses the real form, and its records never reach the register or any count
- [ ] Help inside the app on the six topics
- [ ] Scripts and storyboards for six Kannada videos of two to three minutes and a one-page picture guide (production is outside the session)
- [ ] The three rules shown in the app: sync every evening, keep the paper tally, never share your sign-in
- [ ] The administrators' guide (to be put into Kannada by a native speaker)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
