# S09. Form engine: conditions and checks

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The phone draws the form from a definition, shows or hides questions from earlier answers and age, and applies hard and soft checks with the reason beside the question.

**Why.** Stage 2 replaces the fixed screens with a form drawn from a versioned definition (Part 18). Mistakes must be explained in plain words beside the question (CO7).

Requirement codes delivered here: CO6, CO7.

## In scope

- Form engine service: reads a definition and produces the steps and questions to show.
- Question types: one choice, several choices, number, short text, date, yes or no; plus the core-form fields.
- Conditions: show only when one earlier question has, or does not have, a chosen answer; age-based asking for member questions (18 and over, 6 and over, 3 to 25, 15 and over).
- Hard checks that block Next: a mandatory answer missing, age over 120, a date in the future, a mobile number that is not ten digits, no member marked as head.
- Soft checks the collector can pass with one tap, flagging the record: family larger than 15, head under 18, two members with the same name, a mobile number already used on this phone.
- Form rules of Part 6: label above the field, large rows up to seven choices, searchable picker beyond, number keypad, "required" in words.
- Mandatory settings apply only to households started after the change takes effect.

## Out of scope

- The household and member screens and drafts (S10). Place pickers (S11). Location (S12).

## Dependencies

Earlier stages:

- [S04](S04-design-system-gallery.md): Design system, both languages and the component gallery
- [S08](S08-versioned-form-definitions.md): Versioned form definitions

## Areas and files touched

- `apps/mobile/src/services/form-engine/**`, `apps/mobile/src/design-system/**` (form components only).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- No server change. The saved record carries the flags raised by soft checks.

## Deliverables

- The form engine with a test screen that renders any definition.

## Tests required

- Unit tests for every condition and every hard and soft check listed, on the engine alone.
- A definition with a condition that hides a mandatory question: the hidden question never blocks Save.
- Rendering test of each question type in both languages at the largest text size.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A definition the engine cannot understand (newer than the app) is refused for new forms with a plain "update needed" message; saved records are untouched.
- A condition pointing at a retired option does not crash the form.

## Acceptance criteria

- Every hard check in Part 7 blocks Next and shows its reason beside the question, in Kannada and English; one passing test per check.
- Every soft check in Part 7 shows a warning that one tap passes, and the saved record carries the flag; one passing test per check.
- Member questions appear only for the ages stated in Part 7.
- A step change takes under a third of a second on the reference phone with a 12-member family.

## Exit conditions

- The engine has no screen-specific code: the same engine renders version 1 and a test version with added questions.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D4 | gates Phase 2 exit | Final wording and lists come with the frozen form. |

## Master plan sections implemented

- Part 7 (core questions; checks while typing; questions added by the data team).
- Part 6 (form rules). Part 3, CO6 and CO7. Part 18, Stage 2.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Form engine service: reads a definition and produces the steps and questions to show
- [ ] Question types: one choice, several choices, number, short text, date, yes or no; plus the core-form fields
- [ ] Conditions
- [ ] Hard checks that block Next
- [ ] Soft checks the collector can pass with one tap, flagging the record
- [ ] Form rules of Part 6
- [ ] Mandatory settings apply only to households started after the change takes effect
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
