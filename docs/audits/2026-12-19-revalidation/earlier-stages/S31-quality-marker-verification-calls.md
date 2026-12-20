# S31. Quality marker and verification calls

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The server runs quality checks for every collector, owners included, and the team list shows a simple "needs a look" marker with its reason. Each week a leader one level up is given a few random households to verify by phone call from the app.

**Why.** More collectors is not more accuracy; a quality marker applies to everyone (Part "Where I disagree", point 13). The call-back sample measures accuracy (Part 1).

Requirement codes delivered here: QL7, QL8.

## In scope

- Checks: location missing or far from the village picked, forms finished too fast, too many forms in a day, one mobile number across several households, many households at one exact spot, a high share of duplicates, verification calls that disagree.
- The marker and its reason on the team list. No ranking, no prize, no pay per entry.
- Weekly random sample for a leader one level up: the head's name, the village and a button to call. Aim: 3 to 5 households in every hundred.
- Three questions: was your family visited, how many members, which village. The result recorded against the record.
- Nobody verifies their own entries.

## Out of scope

- Desk views of the checks (analytics application). Village re-visit sample (closure).

## Dependencies

Earlier stages:

- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview
- [S28](S28-duplicate-finding-review.md): Duplicate finding and review

Needed from outside the session:

- Village coordinates in the place lists (part of D5); without them the location check is skipped.

## Areas and files touched

- `server/app/modules/quality/checks/**`, `server/app/modules/quality/verification/**`, `server/app/worker/jobs/quality/**`, `apps/mobile/src/screens/team/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `quality_flag` (member, check, reason, period), `verification_call` (household, caller, answers, result).
- API (proposed): team list with marker; my verification sample; record a call result.

## Deliverables

- The checks job, the marker, the verification flow.

## Tests required

- Each check fires on a synthetic collector built to trip it and stays quiet on a normal one.
- The sample never includes the caller's own entries and is drawn only from the area below.
- The location check uses the village's coordinates, or the taluk shape once S27 has loaded it, and is skipped where neither exists.
- An owner who collects gets the same checks.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The family does not answer the call: recorded as not reached, not as disagreement.
- A check misfires for a whole taluk (for example bad village coordinates): it can be switched off by the technical team without a release.

## Acceptance criteria

- Each of the seven checks has a passing test for firing and for not firing (14 tests).
- A verification sample for a taluk of 1,000 households holds between 30 and 50 households and none collected by the caller.
- The call result is stored against the record and appears in the audit trail.
- The marker shows a reason in words in both languages.

## Exit conditions

- Thresholds used are listed in the stage record and confirmed or raised under OQ-08.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D10 | follows plan recommendation | The quality marker and verification calls. |
| OQ-08 | propose and confirm | Thresholds for each check. |
| OQ-06 | unresolved | Which leaders make verification calls. |

## Master plan sections implemented

- Part 13 (team list; what raises the marker; verification calls). Part 3, QL7 and QL8. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Checks
- [ ] The marker and its reason on the team list. No ranking, no prize, no pay per entry
- [ ] Weekly random sample for a leader one level up
- [ ] Three questions
- [ ] Nobody verifies their own entries
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
