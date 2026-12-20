# S36. Proof for later analytics and the written reports interface

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The queries the analytics application will need are run against 30 lakh made-up people and answer in a few seconds from summaries without slowing sync. The interface for reports and downloads is written down as a contract, with its paths reserved.

**Why.** The backend is built once for the whole system, and the later application must connect without restructuring (Parts 2 and 10). The proof is required before the opening.

## In scope

- Generate 30 lakh synthetic people (about 4 to 7 lakh households) on the test server with the generator.
- Write and run the future report queries: totals by place, sub-community, ration card type, age, gender, education, occupation, economic status, collector and date, and two of these crossed.
- Report summary tables added beside the daily totals, filled from the register.
- Queries read from summaries and from a read-only copy where the host offers one.
- The written contract for reports and downloads: reserved paths, inputs, outputs, paging, the area limit, the small-number rule below taluk level, noted as a rule for the later application.
- Confirm the analytics permissions exist in the model and are switched off.
- Complete the data dictionary.

## Out of scope

- Building any report, filter, chart, search or download screen or route (analytics application).

## Dependencies

Earlier stages:

- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview
- [S28](S28-duplicate-finding-review.md): Duplicate finding and review

Needed from outside the session:

- A readable standby from the host (assumption in Part 10; part of D14).

## Areas and files touched

- `server/app/modules/reports/**` (contract and summaries only), `tools/synthetic/**`, `tools/analytics-proof/**`, `docs/contracts/reports-v1.md`, `docs/data-dictionary.md`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Summary tables added (additive only). Indexes added where the proof shows a need. No existing table reshaped.
- API: reserved paths documented; none of them is switched on.

## Deliverables

- The synthetic data set recipe, the query set with timings, the contract document, the data dictionary.

## Tests required

- Each future report query timed on 30 lakh people.
- Sync throughput measured with and without the queries running.
- A test proving the reserved report paths return "not available" to every role.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A heavy report runs during the evening sync burst: sync success and response time do not degrade.
- A query needs a table reshaped: recorded as a failure of the stage, not worked around.

## Acceptance criteria

- The report queries answer in a few seconds (each under 5 seconds, measured) from summaries on 30 lakh made-up people.
- Sync at the smoke-load level shows no measurable slowdown while the queries run (response time within 10 percent).
- The contract document lists every reserved path with inputs, outputs and permission, and is reviewed.
- No migration in this stage alters or drops an existing column or table.
- The reserved paths are closed to all seven roles (matrix tests).

## Exit conditions

- The contract is the agreed base for the analytics application's outline stages.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D14 | related | Whether the host offers a read-only copy. |

## Master plan sections implemented

- Part 10 (built now, so the analytics application needs no restructuring; the rule for change; proof before the opening).
- Part 11 (interface rules, last bullet). Part 22 (keeping it fast). Part 20 (documents handed over). Part 18, Stage 5.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Generate 30 lakh synthetic people (about 4 to 7 lakh households) on the test server with the generator
- [ ] Write and run the future report queries
- [ ] Report summary tables added beside the daily totals, filled from the register
- [ ] Queries read from summaries and from a read-only copy where the host offers one
- [ ] The written contract for reports and downloads
- [ ] Confirm the analytics permissions exist in the model and are switched off
- [ ] Complete the data dictionary
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
