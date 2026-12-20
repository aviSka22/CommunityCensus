# S41. The Forms area for the data team

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules for this file: [README](README.md).

## Status

**BLOCKED** by decision D7, which the plan marks "Needs your approval": whether the data team manages the form in the app's Forms area or on one small web page.

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A data team member drafts a form change in a Forms area that only the data team sees, tries it on a test group, a second data team member approves it, and it is published with a start date. The data team also sets where location is required.

**Why.** The data team must change questions and mandatory settings without a developer, inside limits that keep early and late records comparable (Part "Where I disagree", point 11).

Requirement codes delivered here: FM1, FM2, FM4.

## In scope

- Forms area reached from the data team's profile: questions list, question editor, preview, publish and approve, versions.
- What can be done: add questions of the six types, attached to the household step or the member screen; add, reorder and retire options; set mandatory for new records only; one simple condition per question.
- Kannada and English labels both required before publishing.
- Never allowed: deleting a question, changing its type, reusing its code.
- A warning past eight added questions.
- Publishing: test group first; a second data team member approves through approvals; a change to a core question also needs an owner; a start date at least 48 hours ahead.
- A count of phones on each version; a version can be withdrawn from new use.
- Setting the location rule for the state or per district (FM4).
- A system notice to members about a new form version.

## Out of scope

- A wording editor for existing text (Priority 3). Changing the type of a core question (technical team only).

## Dependencies

Earlier stages:

- [S08](S08-versioned-form-definitions.md): Versioned form definitions
- [S12](S12-location-rule-duplicate-warning.md): Location rule and the duplicate warnings
- [S25](S25-approvals-mechanism-audit-trail.md): Approvals mechanism and the audit trail in full
- [S32](S32-owner-alerts-digest-freeze.md): Owner alerts, the daily digest, push and account freeze

Needed from outside the session:

- Decision D7.

## Areas and files touched

- `apps/mobile/src/screens/forms/**`, `server/app/modules/forms/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `form_version` gains draft, test, approved and published states and a start date; `location_rule` gains the data team as editor.
- API (proposed): draft a change, send to test group, request approval, publish, withdraw, set location rule, phones per version.

## Deliverables

- The five Forms screens and the publishing flow on top of the S08 model.

## Tests required

- A form change with phones offline: records made on the old version are accepted and shown as "not asked".
- Publishing with one person is refused; a core change without an owner is refused; a start date under 48 hours is refused.
- The Forms area is absent for every role but the data team, on the phone and on the server.
- A condition that would hide a mandatory question from everyone is caught in preview or validation.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The form changes while thousands of phones are offline: nothing needs repair.
- A faulty version is published: withdrawn from new use and a corrected one published; records made on it stay valid.

## Acceptance criteria

- A data team member adds a question on their own phone, a second approves it, it reaches the test group and then all phones, and records from phones that were offline are accepted and shown as "not asked".
- The three never-allowed changes cannot be made from the Forms area (3 tests).
- A location rule change for one district by the data team takes effect on a phone in that district at its next contact.
- The Forms area shows how many phones are on each version.

## Exit conditions

- D7 is decided and recorded.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D7 | blocks start | Where the data team manages the form. |
| OQ-19 | propose and confirm | How the test group is chosen. |

## Master plan sections implemented

- Part 7 (questions added by the data team; publishing a form change safely). Part 5 (Forms screens).
- Part 3, FM1, FM2, FM4. Part 18, Stage 6. Part 21, failure 9.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Forms area reached from the data team's profile
- [ ] What can be done
- [ ] Kannada and English labels both required before publishing
- [ ] Never allowed: deleting a question, changing its type, reusing its code
- [ ] A warning past eight added questions
- [ ] Publishing
- [ ] A count of phones on each version; a version can be withdrawn from new use
- [ ] Setting the location rule for the state or per district (FM4)
- [ ] A system notice to members about a new form version
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
