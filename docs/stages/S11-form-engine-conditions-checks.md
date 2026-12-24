# S11. Form engine: conditions, checks and form behaviour

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-23. 17 of 17 [A] criteria pass. It is TESTED with the first run of `phone.yml` that is green with all its jobs.

## Goal and why it is needed

**Goal.** One engine on the phone turns any form definition and a set of answers into the steps and questions to show. It applies the one condition a question may carry, the age rules of the member questions, the hard checks that stop Next and the soft checks that warn. Three form components draw a question of any type and behave as the design system says. The shared comparison key exists once for the phone and once for the server, proved equal by one set of test vectors.

**Why.** Stage 2 replaces the fixed screens with "the form drawn from a versioned definition, with conditions and checks" (Part 18). Questions can depend on earlier answers (CO6), and mistakes are explained in plain words beside the question (CO7). The screens of S12 and S13 are thin because this engine decides what is asked and what is wrong.

Requirement codes delivered here: CO6; CO7 (the checks and their wording beside the question; the review screen is S12); CO3 (the engine yields the five steps; the screens are S12 to S14).

## Scope

**In scope.**
- The engine service, plain TypeScript with no React Native import: the "understood" test, the view (steps, visible questions, per member), conditions, age rules, checks, and the final answer set for Save.
- Every question type of format 1: `single_choice`, `multi_choice`, `number`, `short_text`, `date`, `yes_no`, and the core types `name`, `mobile`, `birth_or_age`, `member_ref`, `sub_community`.
- Conditions: show only when one earlier question has, or does not have, a chosen option. Age rules: a member question is asked only inside its `ask_age` range.
- The five hard checks and the four soft checks of Part 7, each with a wording key in both languages.
- "Mandatory applies only to households started after the change": the rule and its test.
- An unknown newer definition: the engine falls back to the newest version it understands. Collection is never blocked by a form.
- Text rules: normalise at Save (NFC, trim, collapse spaces), never while typing; Kannada digits in number fields converted; comparison key version 1 in TypeScript and Python with shared vectors.
- "Not asked" apart from "not answered" in the final answer set.
- Three form components (`QuestionField`, `FormStep`, `SoftCheckSheet`) that carry the behaviour of design-system section 7, and a Form preview screen in test builds.

**Out of scope.**
- The collection screens, the members list, Review and Saved: S12. Consent, drafts and resume: S13. The place step: S14.
- The lookup behind the soft check "mobile number already used on this phone", and the Possible duplicate screen: S15. Here the check runs against an injected lookup.
- The definition format, its validator and the phone's definition store: S10 (TESTED before this stage starts). Adding questions in the app: S56.
- The name key for duplicate finding on the server: S37. It builds on this stage's comparison key.

## Dependencies and inputs

**Earlier stages.**
- [S04](S04-design-system-gallery.md): choice row, tick row, searchable picker, text, number and date-or-age fields, bottom sheet, screen scaffold with the sticky main action, the gallery, the screenshot harness, the language files and the glossary.
- [S10](S10-versioned-form-definitions.md): form definition format 1 and its TypeScript types, form version 1, the definition store (`get`, `versionForNewForm`), the sub-community list.

Reached through them, not direct dependencies: S01 (Jest, pytest, CI emulator), S02 (`server/app/core/`), S06 (byte format 1 and its flag list, the version 1 question-code file), S09 (the self-check screen in test builds).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The frozen form (D4) | Form version 1 from S10, with its placeholder lists |
| Kannada wording of the check messages (OQ-16) | Written in the session, marked awaiting review in `tools/i18n` |
| The reference phone, for the step-change timing | Emulator trend as a warning; the [F] row waits for a person |

## Read first

- [design-system.md](../architecture/design-system.md) sections 4, 5, 7, 9 and 10.
- [data-model.md](../architecture/data-model.md) section 7 (names and text). [sync-protocol.md](../architecture/sync-protocol.md) section 2 (bytes: absent and empty; soft-check flags).
- [system-overview.md](../architecture/system-overview.md) sections 2 and 3. [test-strategy.md](../architecture/test-strategy.md) sections 2 and 3.
- [ADR-0014](../decisions/0014-versioned-forms-bounded-builder.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md), and the format decision record written by S10.
- `.claude/rules/forms-collection.md`, `ui-i18n.md`, `mobile-app.md`, `tests-ci.md`.
- Master plan Part 7 (core questions; checks while typing; questions added by the data team) and Part 6 (form rules).

## Implementation activities

1. **Text utilities.** `normaliseForSave` (NFC, trim, collapse runs of spaces), `toLatinDigits` (Kannada digits U+0CE6 to U+0CEF become 0 to 9), `comparisonKey` version 1 (NFC; remove U+200C and U+200D; lower-case Latin letters; drop full stops). Write the vectors file first, then the TypeScript and the Python functions against it.
2. **The "understood" test.** `understands(definition)`: the format number is 1, and every question type, step name and condition form is one this build knows. `usableVersion(store, now)` wraps S10's `versionForNewForm` and returns the newest started version that is understood; version 1 is bundled, so there is always one.
3. **Age.** `ageOn(birthOrAge, today)`: completed years from a full date of birth, or the stated age. "Today" is the phone's date in Indian time, passed in.
4. **The view.** `buildView(definition, answers, today)` returns the five steps in order, the visible household questions of each step, and for each member the visible member questions. A question is visible when its condition holds and, for a member question, the member's age is inside `ask_age`. Age-ruled questions stay hidden until the member's age is known. Within each step and each member, mandatory questions come first and optional ones last, each group in definition order (PA-39). The function is pure and holds no state. Beside it, `presets(memberAnswers, members)` (PA-39, engineering default for how) returns exactly three preset answers and no others: a member's gender where the relation implies it, from a fixed table `relation-gender-v1` keyed by S06's core option codes (a relation that implies no gender gives no preset); "lives where" set to lives here; and "Who is answering" set to the head when the head is 18 or over. The engine only proposes them; S12 writes them to the draft.
5. **Checks.** `checkField` (format, run when a field is left), `checkStep` (hard and soft problems of one step, run on Next) and `checkAll` (every step, run before Save). Each problem names its kind, its question code, the member where it applies, and a wording key.
6. **The final answer set.** `finalAnswers(definition, answers, passedSoft)`: text normalised, digits converted, hidden questions absent, asked and unanswered questions present and empty, and the list of soft-check flag codes. S12 hands this to the record store's Save.
7. **Form components.** `QuestionField` maps a question type to its S04 component. `FormStep` lays the questions of a step in one scroll and owns Next. `SoftCheckSheet` lists the soft problems once, with one button to pass them. Each is added to the gallery.
8. **Form preview.** A screen in test builds, reached from the gallery: pick a definition (version 1 or a fixture) and fill it. Nothing is saved. A change to any file in `data/reference/forms/` runs the screenshot matrix on this screen with that file, and S10's review steps need the pass before publishing (PA-52).
9. **Wording.** Keys for every check in `en.json` and `kn.json`; the three answer words come from S04's glossary.
10. **Tests, timings on the self-check screen, documents.**

## Files and modules

- `apps/mobile/src/services/form-engine/`: `understand.ts`, `view.ts`, `conditions.ts`, `age.ts`, `checks.ts`, `final-answers.ts`, `types.ts`, and tests. `apps/mobile/src/services/text/`: `normalise.ts`, `digits.ts`, `comparison-key.ts`.
- `apps/mobile/src/design-system/form/`: `QuestionField.tsx`, `FormStep.tsx`, `SoftCheckSheet.tsx`; gallery entries; the Form preview screen beside the gallery.
- `server/app/core/text/comparison_key.py` and `server/tests/core/test_comparison_key.py`.
- `data/reference/text/comparison-key-v1.json` (the shared vectors: input, expected key, a note).
- `apps/mobile/src/services/form-engine/fixtures/`: `form-all-types.json`, `form-newer-format.json`, `form-condition-hides-mandatory.json`, `form-mandatory-change-v2.json`.
- `apps/mobile/src/i18n/en.json`, `kn.json`.

## Database changes

None. The server gains no table and the phone schema version is unchanged. Soft-check flags travel as codes in the flag list of byte format 1 (S06); new codes are new values, not a format change.

## API changes

None.

## UI and UX

No release screen is added. The screens that use these components are built in S12 to S15.

**Form preview** (test builds only; not in the screen map). Entry: the gallery. It shows a definition step by step with `FormStep`, and a panel with the current view, problems and final answer set.

**Behaviour the components carry** (design-system section 7):

| Rule | Where |
| --- | --- |
| The label sits above the field and stays visible. A mandatory question says "required" in words. | `QuestionField` |
| Up to seven options show as choice rows; more use the searchable picker. Several-choice questions use tick rows. The `sub_community` type is the exception: always one list of large choice rows, the last used first (PA-39). In a member card, relation opens a list sheet and gender shows as short chips (PA-52). | `QuestionField` |
| `number` and `mobile` open the number keypad. `name` and `short_text` accept any script, with autocorrect off. | `QuestionField` |
| `birth_or_age` asks the age first, with optional day, month and year boxes. The phone's date picker is not used. | `QuestionField` |
| A retired option is not offered. An answer already held with a retired option still shows its label. | `QuestionField` |
| Nothing is selected in advance, except a preset answer the flow passes in, which shows as selected and changes with one tap (PA-39). | `QuestionField` |
| The questions of a step are in one scroll. After a one-tap answer the screen moves to the next unanswered question. | `FormStep` |
| Next is always enabled. With problems it scrolls to the first, shows each beside its question in words with an icon, and speaks the first to a screen reader. | `FormStep` |
| A format check runs when a field is left, never while typing. | `FormStep` |
| Soft problems appear as one sheet on Next, passed with one tap. | `SoftCheckSheet` |
| The main button stays above the keyboard at 320 by 568. No motion on a step change. | `FormStep` |

**The checks.**

| Kind | Code | When it is raised |
| --- | --- | --- |
| Hard | `mandatory_missing` | A visible mandatory question has no answer |
| Hard | `age_over_120` | An age, stated or from the date of birth, is over 120 |
| Hard | `date_in_future` | A date is after today |
| Hard | `mobile_not_ten_digits` | A mobile number, after digit conversion, is not exactly ten digits |
| Hard | `no_head` | No member is marked as head, on Next of the members step and at Save |
| Hard | `not_a_number`, `not_a_date` | What was typed is no number, or no date that exists; the record store would refuse it |
| Soft | `family_over_15` | More than 15 members |
| Soft | `head_under_18` | The head's age is under 18 |
| Soft | `same_name_twice` | Two members have the same comparison key |
| Soft | `mobile_on_phone` | The injected lookup says the number is on another household on this phone |

A typed value its type cannot hold (letters in a number, a part-filled date) is a format problem shown the same way. A passed soft check adds its code to the record's flags. A soft problem already passed is not shown again unless its answers change.

Wording keys added under `check.hard.*`, `check.soft.*` and `form.*` ("required", "Next", "Continue anyway").

## Security and privacy

- The engine reads answers in memory and writes nothing. It makes no network call.
- No answer, name or number is logged or put in an error report. A failure reports the question code and the problem kind only.
- The engine never adds a question. It shows only what the definition holds (`.claude/rules/forms-collection.md`).
- The vectors file and every fixture hold synthetic names only.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Comparison key | Jest and pytest, both reading `comparison-key-v1.json` (at least 30 vectors) | Both give the expected key for every vector: composed and decomposed vowel signs match; ZWNJ and ZWJ variants match; "K.R. Pet" equals "kr pet"; Kannada and Latin text are never made equal |
| Normalise and digits | Jest | Leading, trailing and doubled spaces removed; a Kannada-digit mobile number becomes ten Latin digits |
| Conditions | Jest, table of cases on `form-all-types` | `has` and `has_not` each show and hide; a condition on a household answer works for a member question; a condition naming a retired option does not throw |
| Age rules | Jest, ages 2, 3, 5, 6, 14, 15, 17, 18, 25, 26 | Marital status from 18; education from 6; studying from 3 to 25, and class (`study_class`) only when studying is `yes`; main work from 15; all hidden while the age is unknown |
| Hard checks | Jest, one passing and one failing case each | The five codes above, each with its question code |
| Soft checks | Jest, one case each, `mobile_on_phone` with a fake lookup | The four codes; a passed check appears in the flags |
| Hidden and mandatory | Jest, `form-condition-hides-mandatory` | A hidden mandatory question never blocks Next or Save and is absent from the final answers |
| Mandatory timing | Jest, `form-mandatory-change-v2` | A draft begun on version 1 is not blocked by version 2's new mandatory question; a household begun after version 2 starts is |
| Understood | Jest, `form-newer-format` | Not understood; `usableVersion` returns the version before it |
| Not asked, not answered | Jest | A hidden question is absent; an asked, unanswered one is present and empty |
| One engine, two forms | Jest | Version 1 and `form-all-types` both build a view with no type-specific branch outside `QuestionField` |
| Components | React Native Testing Library | Each rule of the behaviour table except the keyboard rule; every pressable at least 48 by 48; spoken names present |
| Button above the keyboard | Maestro, Form preview, S04's small profile (320 by 568) | With the keyboard open on a text and a number question, the main button is fully visible |
| Screenshot matrix | Emulator, Form preview | Every question type in 2 languages, 2 themes, 3 sizes and 200 percent, nothing clipped, no word broken; the same for a changed form file (PA-52) |
| Presets and order | Jest, every relation code of version 1; a member with optional questions | Gender is preset only for a relation in `relation-gender-v1`; "lives where" is lives here; the respondent is the head only when the head is 18 or over; no other question has a preset; mandatory questions come before optional ones |
| Engine speed | Jest benchmark, fixture `household-12-members` | `buildView` plus `checkAll` under 20 ms (median of 100) on the CI runner |

Fixtures come from `tools/synthetic/` with fixed seeds, and from the four form files above.

## Failure scenarios

| What happens | What the engine does |
| --- | --- |
| The newest version uses a format or type this build does not know | New forms use the newest understood version. The self-check screen shows "newer form not understood". Saved records are untouched. |
| A condition names an option that is retired | It is evaluated like any other. Nothing crashes. |
| A draft holds an answer to a question that is now hidden | The answer stays in the draft and is left out of the final answers. If the question shows again, the answer is back. |
| A member's age changes and a question falls outside its range | The question hides and is absent at Save |
| The phone's date is wrong | A true date of birth may read as in the future. The collector can give the age instead. The server keeps its own time. |
| A definition is malformed in a way the validator missed | The engine reports it as not understood and falls back. It never shows half a form. |
| The lookup for `mobile_on_phone` is not supplied (before S15) | That soft check is skipped. The other eight run. |

## Acceptance criteria

- [A] The TypeScript and Python comparison keys give the expected result for every vector in the shared file, and the file holds at least 30 vectors.
- [A] Each of the five hard checks blocks Next with its own wording key beside the right question, in Kannada and English (5 of 5 pass, both languages).
- [A] Each of the four soft checks raises one sheet entry, is passed with one tap, and its code is in the final flags (4 of 4).
- [A] Member questions appear exactly at the ages of Part 7: 10 ages tested against 4 rules, 40 of 40 cases correct.
- [A] Both condition forms work, and a condition naming a retired option raises no error.
- [A] A hidden mandatory question never blocks Save and is absent from the final answer set.
- [A] A draft begun before a mandatory change is not blocked by it; a household begun after is.
- [A] Given a definition it does not understand, the engine uses the last understood version and a new form still opens (0 blocked forms in the test).
- [A] In the final answer set a question not asked is absent and one asked and not answered is present and empty.
- [A] A mobile number typed in Kannada digits passes the ten-digit check and is held as Latin digits. Text is unchanged while the field has focus.
- [A] The same engine builds version 1 and `form-all-types` (all six added types, one condition, one retired option, a list of nine options).
- [A] Component tests pass for every row of the behaviour table, including Next scrolling to the first problem; the keyboard rule is checked by Maestro on the small emulator profile (320 by 568), where the main button stays fully visible above the open keyboard (PA-52).
- [A] Checklist for the form components on the Form preview screen: both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; works with the network off.
- [A] `buildView` plus `checkAll` for a 12-member household takes under 20 ms on the CI runner (engineering default; a guard against regressions).
- [F] On the reference phone, a step change on the Form preview screen with a 12-member household takes under a third of a second (self-check screen, median of 10).
- [A] `presets` returns at most three preset answers (gender where the relation implies it, "lives where", the respondent), and for version 1 no other question is ever preset: every relation code tested, 0 other presets (PA-39).
- [A] In every step of version 1 and `form-all-types`, no optional question is shown before a mandatory one (PA-39).
- [A] A change to a form file alone runs the matrix on the Form preview with that file, and a fixture form with a word too long for 320 wide fails it (PA-52).

## Completion conditions

- The engine imports nothing from React Native, and no file outside `QuestionField` branches on a question type.
- No screen-specific code is in the engine: S07's fixed form is untouched by this stage and still passes its tests.
- Every Kannada key added here is marked awaiting review in `tools/i18n`.

## Documentation updates

- [data-model.md](../architecture/data-model.md) section 7: name the vectors file and the two implementations of comparison key version 1.
- `.claude/rules/forms-collection.md`: the check codes, the flag codes and the rule that a new check needs a vector or a case in the tables above.
- `.claude/rules/ui-i18n.md`: the form components are the only place a question is drawn.
- `docs/FIELD-VERIFICATION.md`: the one [F] row. No data dictionary, OpenAPI or screen-map change.

## Handoff

- **S12** receives the engine, the three components and the final answer set, and builds Household questions, the Members list (one card per member, PA-52), Added questions and Review on them, using `presets` for the three preset answers.
- **S13** uses `usableVersion` when a draft is created and keeps a resumed draft on its own version.
- **S14** uses `comparisonKey` for place search, on the phone and in the loader. **S15** supplies the `mobile_on_phone` lookup and uses the key for the head's-name match.
- **S21** times the real flow on the reference phone. **S37** builds the name key on the Python comparison key.
- **S56** previews a draft definition with `FormStep` and relies on the "understood" test for older builds.
- Stand-ins left in place: the fake lookup for `mobile_on_phone` (S15); Kannada wording awaiting review (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: the engine is proved on form version 1 as S10 wrote it; the frozen form arrives as a later version before G1 |
| OQ-16 | Input with stand-in: check wording in Kannada is written in the session and awaits a native reader before G1 |

## Master plan sections implemented

- Part 7: core questions about each member ("asked when"); checks while typing; questions added by the data team (types, condition, mandatory timing, retired options in use); publishing step 5 in part (a form finishes on its own version).
- Part 6: form rules. Part 3: CO3, CO6, CO7. Part 16: test 1 (form rules and checks behave as written).
- Part 18, Stage 2: "the form drawn from a versioned definition, with conditions and checks".

## Progress notes

- [x] 1 Text utilities and shared vectors
- [x] 2 The "understood" test and `usableVersion`
- [x] 3 Age
- [x] 4 The view
- [x] 5 Checks
- [x] 6 The final answer set
- [x] 7 Form components
- [x] 8 Form preview
- [x] 9 Wording
- [x] 10 Tests, timings and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top, without the [F] one between A14 and A15. The commands run in `apps/mobile` with `npx jest`; FE is `src/services/form-engine`, DF is `src/design-system/form`. The commit is the one on which the whole gate was run after joining.

- A1 | pass | 38 of 38 vectors on both sides | `src/services/text`; `server/tests/core/test_comparison_key.py` | 3bc3322 | none | 2026-12-23
- A2 | pass | 5 of 5 in both languages | `DF/FormStep FE/checks` | 3bc3322 | none | 2026-12-23
- A3 | pass | 4 of 4 | `DF/FormStep FE/final-answers` | 3bc3322 | none | 2026-12-23
- A4 | pass | 40 of 40 | `FE/view` | 3bc3322 | none | 2026-12-23
- A5 | pass | Both forms; 0 errors with a retired option | `FE/view` | 3bc3322 | none | 2026-12-23
- A6 | pass | Never blocks, never in the answers | `FE/checks FE/final-answers` | 3bc3322 | none | 2026-12-23
- A7 | pass | Begun before: not blocked; begun after: blocked | `FE/checks` | 3bc3322 | none | 2026-12-23
- A8 | pass | 0 forms blocked | `FE/understand` | 3bc3322 | none | 2026-12-23
- A9 | pass | Absent; present and empty | `FE/final-answers` | 3bc3322 | none | 2026-12-23
- A10 | pass | Held as Latin digits; unchanged while in focus | `DF` | 3bc3322 | none | 2026-12-23
- A11 | pass | Version 1 and `form-all-types` | `FE/types-in-one-place FE/view` | 3bc3322 | none | 2026-12-23
- A12 | pass | Every row of the table passes in Jest (90 tests). On the oldest emulator, at 320 by 568, Next stands whole above the open keyboard on a question for text and on one for digits, and its tap shows the first problem while the keyboard is open. On the newest, whose keyboard is higher, Next stands whole above it too. In run 51500268232 (50aaa9d, Extra large) what is wrong stood whole in sight after the tap on both. On the newest the keyboard had closed by itself, because above it there are 143 dots for a line that needs 158. The flow measures the room now (c896510) and passes on both: 143 dots on the newest, where the keyboard closes, and 216 on the oldest, where it stays open; what is wrong stands whole in sight each time (48fa68c) | `DF src/design-system/components/structure`; `tools/phone/keyboard-flow` | 48fa68c | 51570995313 | 2026-12-24
- A13 | pass | Passes in Jest and on 268 pages in a browser. On emulators 1,448 of 1,448 pages, 55 of 55 on the tablet and 69 of 69 at 320 by 568, those of the Form preview among them, with every count 0. On db24a3e 1,668 of 1,668 pages, 69 of 69 and 85 of 85. The look at the newest emulator's pictures (Kannada, Light, at Normal and at 200 percent) found nothing wrong on the 7 pages of the form, in 42 pictures, each to its end and without a gap; all 117 rows of the 16 lists of version 1 are seen at both sizes | `src/screens src/dev/gallery src/dev/capture`; `tools/phone/screens` | db24a3e | 51417548927 | 2026-12-24
- A14 | pass | 0.309 ms, the median of 100, on the CI runner | `FE/speed`, job `mobile` | a24d9e7 | 51365677309 | 2026-12-23
- A15 | pass | 14 relations, 0 other presets | `FE/presets` | 3bc3322 | none | 2026-12-23
- A16 | pass | 0 optional questions before a mandatory one, in both forms | `FE/view` | 3bc3322 | none | 2026-12-23
- A17 | pass | A change to a form file alone starts the phone jobs, and every form file in `data/reference/forms` has its pages in the matrix. On the newest emulator the matrix counts exactly the one broken word of the fixture form whose word is too long, and fails where that is not found; all 1,941 real pages have none | `e2e/screens`; `tools/phone/screens` | 48fa68c | 51570995313 | 2026-12-24

139 faults were planted; 29 went unseen at first and led to new tests, and now all are caught.

Engineering choices made here, each open to change:

- The comparison key ends with NFC, and callers use `comparisonKey(normaliseForSave(name))`. A new rule needs a line in the shared vectors.
- A hidden question counts as not answered in conditions, and its answer stays in the draft. `has_not` holds also where nothing was answered.
- A date of birth counts before a stated age. While the date is incomplete, impossible or in the future the stated age serves the age rules; with neither, the questions that depend on age are hidden. Whoever was born on 29 February completes a year on 1 March.
- A respondent who is no longer in the list is asked for again. "No head" stands at the first person's relation. Two heads are not checked, because Part 7 names no such check.
- What was typed and is no number or no date is kept as typed and blocks Next (`not_a_number`, `not_a_date`); the record store would refuse it.
- A passed soft problem comes back only when the answers behind it change.
- `usableVersion`: a version that is tried out is used at once by who holds it, a withdrawn one never; if none has started, the oldest one that is understood. Any key that the build does not know makes a version not understood.
- After an answer of one tap the page moves to the next open question of the same person or of the household, never after typing, ticking or a change. Only the first problem is spoken.
- A row to tick ignores a tap within 400 ms of an answer elsewhere; that tap is the second of a double tap.
- The time of a step of the Form preview is a line of its own on the self-check screen; S07's line is the real form.

For later stages: **S12** the list in `types-in-one-place.test.ts` names S07's files and follows when they go. **S13** a draft keeps the answers to hidden questions and half-typed values, and ends on its own version, taken by its number. **Native reader (OQ-16)** 25 new texts are unread; "₹5,00,000 ಕ್ಕಿಂತ ಹೆಚ್ಚು" has a space before its suffix, and ಕುಟುಂಬದೊಂದಿಗೆ breaks in a card at 320 wide and 200 percent.

Session log (newest first):

- 2026-12-23: built in a worktree, joined with S10 and S12 on a trial branch, and reviewed by an agent that wrote none of it. Gate on 3bc3322.
- 2026-12-22: sign-off review (PA-52): keyboard check on the small emulator; form files run the matrix. Criterion 12 rewritten in place; one appended.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): three presets proposed by the engine; optional questions last; sub-community rows. Two criteria appended.
