# S08. Versioned form definitions

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The form is described by a versioned definition held on the server and fetched by phones. Every record names the version it was made on, and the server accepts every released version for the whole census.

**Why.** The form will change during the count. Because a question's code and type never change, an old record always means what it meant when collected (Part 7). FM3 requires old versions to be accepted always.

Requirement codes delivered here: FM3, SY8.

## In scope

- Server forms module: form versions, questions with permanent codes and types, options, mandatory flags, one simple condition per question, Kannada and English labels.
- Rules enforced on the server: a question is never deleted, its type never changes, its code is never reused; options are retired, not removed; a version can be withdrawn from new use, never deleted.
- Core questions of Part 7 loaded as version 1 from a reviewed seed file.
- Publishing by the technical team from a reviewed file with a start date (the Forms area arrives in S41).
- Phones fetch only what changed since their last contact; a form already open finishes on the version it started with.
- Answers to added questions stored by question code in a searchable form (Part 10).
- A test-group flag on a phone so a version can reach test phones first.

## Out of scope

- The phone-side renderer (S09). The Forms area and two-person publishing (S41).

## Dependencies

Earlier stages:

- [S02](S02-server-data-foundations.md): Server data foundations: database, logins, submissions, ledger
- [S07](S07-send-signed-receipt-acceptance.md): Send, signed receipt and Phase 1 acceptance

Needed from outside the session:

- The draft core form; frozen form needed only at the end of Phase 2 (D4).

## Areas and files touched

- `server/app/modules/forms/**`, `server/migrations/**`, `data/reference/forms/**`, `apps/mobile/src/services/form-engine/definitions/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `form_version`, `question`, `option`, `form_version_question`; `submission.form_version_id` enforced.
- API (proposed): fetch form versions changed since a marker.

## Deliverables

- The forms module, the version 1 seed, the publish script, the fetch route and the phone cache of definitions.

## Tests required

- Unit tests for the never-allowed changes (delete, type change, code reuse).
- Interface tests: fetch since marker; a record on a withdrawn or old version is still accepted.
- A new version reaches a test-group phone and not other phones before its start date.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A phone offline for weeks submits records on an old version: accepted.
- A definition that fails validation is refused at publish time, before any phone sees it.
- A phone with a half-fetched definition keeps using the last complete one.

## Acceptance criteria

- A new form version published to the test group reaches a test phone, and a record made on the previous version is still accepted by the server.
- Attempts to delete a question, change its type or reuse its code are refused with a clear error (3 passing tests).
- Every stored submission carries a form version ID; a submission without one is refused.
- A form opened before a new version arrives is saved on the version it started with.

## Exit conditions

- The definition format is documented and marked stable in an ADR.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D4 | gates Phase 2 exit | The frozen form, the three additions, the 26 names, ration card wording. |
| OQ-15 | assumption | The technical team publishes form versions until S41. |
| OQ-19 | propose and confirm | How the test group of phones is defined. |

## Master plan sections implemented

- Part 7 (questions added by the data team; publishing a form change safely, steps 4 to 7).
- Part 10 (reference data; filters on added questions). Part 3, FM3 and SY8. Part 18, Stage 2.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Server forms module
- [ ] Rules enforced on the server
- [ ] Core questions of Part 7 loaded as version 1 from a reviewed seed file
- [ ] Publishing by the technical team from a reviewed file with a start date (the Forms area arrives in S41)
- [ ] Phones fetch only what changed since their last contact; a form already open finishes on the version it started with
- [ ] Answers to added questions stored by question code in a searchable form (Part 10)
- [ ] A test-group flag on a phone so a version can reach test phones first
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
