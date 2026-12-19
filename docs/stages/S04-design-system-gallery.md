# S04. Design system, both languages and the component gallery

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The named design values, about 25 components and a gallery screen in the test build that shows every component in Kannada and English, in light and dark, at three text sizes.

**Why.** The plan settles the design system before any screen: no screen may use a colour, size or gap outside the set (Part 6). The gallery is how the design system is tested.

Requirement codes delivered here: LA1, LA2.

## In scope

- One file of named values: colours by job, text sizes (22, 18, 16, 14), spacing in steps of 4, touch targets of 48, one corner radius.
- Light and dark themes from the same named values; in-app choice of Normal, Large, Extra large; follows the phone's text scaling up to double.
- Noto Sans Kannada and Noto Sans shipped inside the app.
- The components of Part 6: actions, choices, entry, structure, feedback, people.
- The five screen states as reusable pieces: loading shape, empty, offline strip, error, success.
- The language framework: every word from the Kannada and English files, switchable at any time; dates as day, month, year; numbers grouped as lakh and crore.
- Spoken names for TalkBack and VoiceOver on every component; reduced motion respected.
- The gallery screen, in test builds only.

## Out of scope

- Real screens (S05 onward). Tablet-specific layouts (Priority 3).
- Final brand colours and logo: placeholders until the committee supplies them.

## Dependencies

Earlier stages:

- [S01](S01-repo-tooling-ci.md): Repository, tooling and CI baseline

Needed from outside the session:

- Name, logo and colours from the committee (placeholders until then). Kannada wording by a native speaker (OQ-16).

## Areas and files touched

- `apps/mobile/src/design-system/**`, `apps/mobile/src/i18n/**`, `apps/mobile/assets/fonts/**`.
- `.claude/rules/ui-i18n.md`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- None.

## Deliverables

- The values file, the component set and the gallery.
- A lint or test rule that fails on a raw colour, size or text string in a screen file.
- An accessibility check record for the gallery.

## Tests required

- Component tests for each component in both languages and both themes.
- Contrast check of every text and icon colour pair (4.5 to 1, and 3 to 1 for large text and icons).
- Gallery walked with TalkBack at the largest text size; VoiceOver if an iPhone build exists.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A long Kannada label wraps to a second line and is never cut with dots.
- At double system text size nothing clips or overlaps.
- A missing translation key shows visibly in test builds and fails a test.

## Acceptance criteria

- The gallery shows every component of Part 6 in 2 languages, 2 themes and 3 text sizes with no clipped or overlapping text.
- Every colour pair in the values file meets its contrast ratio; the check output is saved with the stage record.
- Every status is shown with an icon and a word, never by colour alone.
- Switching language or theme in the gallery takes effect without restarting the app.
- The lint rule rejects a screen file containing a hard-coded string or colour.

## Exit conditions

- Component names and the rules for using them are in `.claude/rules/ui-i18n.md`.
- Kannada strings written during the session are marked as awaiting native-speaker review.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-16 | assumption | Who writes and reviews Kannada wording. |

## Master plan sections implemented

- Part 6 (all). Part 5 (five states; navigation rules that are component-level).
- Part 3, LA1 and LA2. Part 16, test 10. Part 18, Stage 1.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] One file of named values
- [ ] Light and dark themes from the same named values; in-app choice of Normal, Large, Extra large; follows the phone's text scaling up to double
- [ ] Noto Sans Kannada and Noto Sans shipped inside the app
- [ ] The components of Part 6: actions, choices, entry, structure, feedback, people
- [ ] The five screen states as reusable pieces: loading shape, empty, offline strip, error, success
- [ ] The language framework
- [ ] Spoken names for TalkBack and VoiceOver on every component; reduced motion respected
- [ ] The gallery screen, in test builds only
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
