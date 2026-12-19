# S24. Pilot in two taluks, and its fixes

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**BLOCKED** by decisions D2, D3 and D6 and by outside inputs: the lawyer's review, named owners, super admins and data team, the pilot taluks and their leaders, and a store account.

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** 20 to 40 members in one taluk with poor network and one urban taluk collect for one to two weeks on the Phase 3 build, with a daily debrief. The problems found are fixed.

**Why.** Field problems are found before more is built on top (Part 17). This is the first time real family data enters the system, so the legal and naming decisions must be settled first.

## In scope

- Support for the pilot: daily check of reconciliation, sync success and crash reports.
- Recording which phone models members carry and the slowest timings.
- Fixing severity 1 and 2 problems found.
- Agreed wording changes to the form, as the last changes before the freeze is final.
- A pilot report: results against each acceptance criterion.

## Out of scope

- New features. Anything not found by the pilot.

## Dependencies

Earlier stages:

- [S23](S23-demo-sign-in-phase3-acceptance-pilot-build.md): Demonstration sign-in, Phase 3 acceptance and the pilot build

Needed from outside the session:

- D2 (store account), D3 (lawyer's written view), D6 (named owners, super admins, data team, signed no-misuse rule).
- Pilot taluks, leaders and trainers named; slips or stickers printed; the second OTP route working; S03 live environment.

## Areas and files touched

- Any area where a pilot fix is needed; `docs/test-records/pilot/**` (no personal data in the report).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- None planned. Any change found necessary follows the rule for change in Part 10.

## Deliverables

- Fixes, the pilot report, the list of phone models seen.

## Tests required

- Nightly reconciliation checked every night of the pilot.
- Regression run of the full automated suite after each fix.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A severity 1 problem (a record lost, or data seen by the wrong person): release stopped or fixed the same day, owners told.
- A member cannot sign in: handled by the support lines, counted against the nine-in-ten target.

## Acceptance criteria

- The nightly reconciliation balances every night of the pilot.
- Nine in ten members complete their first sign-in without the technical team.
- The typical time for a family of five is 8 minutes or less by the end of the first week.
- No member's phone fails the speed limits by a wide margin; phone models are recorded.
- No severity 1 problem is open.

## Exit conditions

- Severity 1 and 2 problems are fixed. Wording changes to the form are agreed and the freeze is final.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D2 | blocks start | Store account for the pilot build. |
| D3 | blocks start | One adult answering, children's details, notice wording. |
| D6 | blocks start | Named people and the no-misuse rule. |
| OQ-20 | process | The pilot is run by people, not by a coding session. |
| OQ-17 | related | Whether Phase 4 work may begin beside the pilot. |

## Master plan sections implemented

- Part 18 (pilot in two taluks, and its fixes). Part 16, test 14 and severity levels.
- Part 17 (work that runs beside the build). Part 19 (wave 0).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Support for the pilot: daily check of reconciliation, sync success and crash reports
- [ ] Recording which phone models members carry and the slowest timings
- [ ] Fixing severity 1 and 2 problems found
- [ ] Agreed wording changes to the form, as the last changes before the freeze is final
- [ ] A pilot report: results against each acceptance criterion
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
