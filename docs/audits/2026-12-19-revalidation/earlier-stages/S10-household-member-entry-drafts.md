# S10. Household and member entry, drafts and review

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A collector enrols a household in the five steps of the plan using the form engine: consent, place, household, members one at a time, review, Save, then Add next household with the place kept. Every answer is saved as a draft as it is given.

**Why.** This flow is the whole product for most members (Part 17). Target: a family of five in 5 to 8 minutes (Part 7).

Requirement codes delivered here: CO1, CO3, CO4, CO5, CO10.

## In scope

- Consent step: the notice read aloud, agreement to be counted, and separately agreement to be contacted; the consent record (time, notice version, both answers, the adult who answered, the collector).
- If the family does not agree to be counted, nothing about it is stored except one added to a declined tally for that village.
- Household step and the members list with a repeated member screen; a running list that can be edited before saving (CO4).
- "Who is answering" picked from the members list.
- Review screen: every answer on one screen, tap any line to change it, confirm "I am at the family's home", Save.
- Saved screen: a tick, a short household reference, Add next household with the place kept (CO10).
- Drafts: every answer written to storage as given; resume-draft screen; a crash loses at most the answer being typed; drafts are never removed by the app.
- Step header "Step 2 of 5"; leaving a form never asks a question.
- Free-space check before a form opens, with a warning when low.
- Every active member can enrol, whatever their role (CO1).

## Out of scope

- Real place lists (S11 supplies them; a small fixed list is used until then). Location and duplicate warnings (S12). Editing after Save (S15).

## Dependencies

Earlier stages:

- [S06](S06-encrypted-store-core-form-save.md): Encrypted store, the fixed core form and Save
- [S09](S09-form-engine-conditions-checks.md): Form engine: conditions and checks

Needed from outside the session:

- Text of the consent notice in Kannada (lawyer's review, D3, gates the pilot, not this stage).

## Areas and files touched

- `apps/mobile/src/screens/collection/**`, `apps/mobile/src/services/record-store/**`, `apps/mobile/src/services/form-engine/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Phone: `draft` holds per-answer state; `declined_tally` per village (see OQ-11).
- Record bytes include the consent record and the respondent. Server register columns `consent_contact`, `respondent_person_id` filled when the register is built.

## Deliverables

- The collection screens: consent notice, household questions, members list, member form, added questions, review, saved, resume draft.

## Tests required

- Kill the app at every step of a 5-member household: reopening shows every answer but the one being typed.
- Decline at consent: no household or person data exists on the phone afterwards; the tally for the village rose by one.
- Edit and remove members from the running list before Save; hashes and review screen reflect the final list.
- Accessibility pass of the whole flow with TalkBack at the largest text size.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A phone call or dead battery during a form: the draft reopens.
- Low storage: warned before the form opens; a failed write leaves the draft intact and says so.
- The collector leaves the form half way: no question asked, draft kept in My entries.

## Acceptance criteria

- A tester enrols a 5-member household end to end with the network off, in both languages, and the saved record contains the consent record and the respondent.
- Killing the app at each of the five steps never loses more than the answer being typed (5 runs, all pass).
- After a declined consent, a search of the phone database finds no name, number or answer from that family.
- After Save, Add next household opens with the previous place already filled.
- Add household opens in under 1 second and Save completes in under 1 second on the reference phone.

## Exit conditions

- The fixed screens from S06 are removed; only the engine-driven flow remains.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-11 | unresolved | Where the declined tally is kept and whether it is sent to the server. |
| D3 | gates the pilot | Notice wording and one adult answering for the family. |
| D4 | gates Phase 2 exit | Frozen form. |

## Master plan sections implemented

- Part 7 (the five steps; drafts; core questions). Part 9 (notice; consent record).
- Part 5 (collection screens; navigation rules). Part 3, CO1, CO3 to CO5, CO10. Part 18, Stage 2.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Consent step
- [ ] If the family does not agree to be counted, nothing about it is stored except one added to a declined tally for that village
- [ ] Household step and the members list with a repeated member screen; a running list that can be edited before saving (CO4)
- [ ] "Who is answering" picked from the members list
- [ ] Review screen
- [ ] Saved screen: a tick, a short household reference, Add next household with the place kept (CO10)
- [ ] Drafts
- [ ] Step header "Step 2 of 5"; leaving a form never asks a question
- [ ] Free-space check before a form opens, with a warning when low
- [ ] Every active member can enrol, whatever their role (CO1)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
