# S28. Duplicate finding and review

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The server suggests likely duplicate households. A leader compares two records side by side in the app, marks one a duplicate with a reason, and a second person confirms. The decision can be reversed.

**Why.** Duplicates cannot wait for the later desk tools; they pile up and the chance to correct a collector in the field is lost (Part "Where I disagree", point 5).

Requirement codes delivered here: QL2, QL6.

## In scope

- A sound-alike name key that brings Kannada and English spellings together, stored beside the name as typed.
- Scoring of each new household against others nearby: the same mobile number, or a close name key with the same village and a similar family size. Run by the worker.
- Likely pairs go to the area's review list.
- Review screen: two records side by side, a decision with a reason; the first valid entry stays by default; the reviewer can keep the other with a reason.
- Confirmation by a second leader in the area or above, through the approvals mechanism.
- The set-aside record gets status Duplicate, is linked to the one that stays, and leaves the counts.
- Reversal of a duplicate mark.
- A prepared, synthetic set of name pairs for testing the matcher.

## Out of scope

- Bulk and search-based desk tools (analytics application).

## Dependencies

Earlier stages:

- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full
- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview

Needed from outside the session:

- Pilot data for planting test duplicates (the plan's acceptance); synthetic pairs are used until then.

## Areas and files touched

- `server/app/modules/quality/duplicates/**`, `server/app/worker/jobs/duplicates/**`, `apps/mobile/src/screens/team/duplicates/**`, `tools/synthetic/name-pairs/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `household.name_key`, `person.name_key`; table `duplicate_candidate` (pair, score, state). Indexes on mobile number and name key.
- API (proposed): list candidates in my area, view pair, propose mark, reverse mark.

## Deliverables

- The name key, the scoring job, the review flow, the test set and a measured hit rate.

## Tests required

- The duplicate matcher on the prepared name set: share found and share of false alarms.
- A duplicate mark needs two different people; the proposer cannot confirm.
- A marked duplicate leaves the counts; a reversed one returns.
- The pair view goes through logged record reads.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Two members enter the same household: found, reviewed, one set aside and linked.
- The reviewer picks the wrong record: the mark is reversed and both histories remain.
- Scoring falls behind under load: candidates appear later; sync is never slowed.

## Acceptance criteria

- On the prepared set, at least nine in ten real duplicates are found with fewer than one false alarm in ten (the plan's target, itself an assumption), or the measured rates are recorded and the target is raised as an open question.
- Duplicates planted in the pilot data (or the synthetic set, if the pilot has not run) are found at the target rate.
- A duplicate mark needs two different people and can be reversed (3 tests pass).
- Marking and reversing each add a version and an audit entry; no row is deleted.

## Exit conditions

- The name-key method and its measured accuracy are recorded in an ADR.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D10 | follows plan recommendation | Duplicate review in the app. |
| OQ-09 | decide here | The sound-alike key method for Kannada and English. |

## Master plan sections implemented

- Part 10 (duplicates; design choices: name key; statuses). Part 7 (on the server layer). Part 12 (duplicate review; undo).
- Part 3, QL2 and QL6. Part 16, test 12. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] A sound-alike name key that brings Kannada and English spellings together, stored beside the name as typed
- [ ] Scoring of each new household against others nearby
- [ ] Likely pairs go to the area's review list
- [ ] Review screen
- [ ] Confirmation by a second leader in the area or above, through the approvals mechanism
- [ ] The set-aside record gets status Duplicate, is linked to the one that stays, and leaves the counts
- [ ] Reversal of a duplicate mark
- [ ] A prepared, synthetic set of name pairs for testing the matcher
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
