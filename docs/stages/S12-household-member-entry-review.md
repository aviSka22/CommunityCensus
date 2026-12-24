# S12. Household and member entry, review and saved

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-23. 20 of 21 [A] criteria pass. Open: A1, with its reason under Progress notes.

## Goal and why it is needed

**Goal.** A collector enrols a household through the five steps, drawn from the form definition by the engine: "Where are you meeting this family?" first, the household questions, "How many people in the family?", one card per person on one screen, "Who is answering" preset to the head, a review of every answer, Save, and a Saved screen that says thank you, shows the member's own count and the household reference, and offers Add next household with the place kept (PA-39). The fixed household, review and saved screens of S07 are gone.

**Why.** This flow is the whole product for ninety-nine members in a hundred (Part 3). Part 7 sets the target: a family of five in 5 to 8 minutes, with almost no typing. That is the practised figure; the bar for older members is a median under 10 minutes (S21, PA-39). Neither is measured yet. Stage 2 delivers "household and member entry, drafts, review, the saved screen" (Part 18).

Requirement codes delivered here: CO3 (steps 3 to 5 and the step frame; consent is S13, place is S14); CO4; CO7 (the review screen; the checks on real screens); CO10; CO1 (the flow asks for no role; proof for every role is S23).

## Scope

**In scope.**
- The collection flow service: opens a form on the usable version, holds the step, moves forward and back, and hands each answer to the draft as it is given.
- The step frame: "Step 3 of 5", Back to the previous step, leaving without a question.
- Screens: Household questions, Members list (one card per person, PA-39, PA-52), Added questions, Review, Saved. S07's "Where are you meeting this family?" screen is kept as the first screen of step 1, and its answer is passed to Save as `at_home` (PA-39).
- The head typed in step 3 becomes member 1, already filled in (PA-12).
- "How many people in the family?" before the members; the cards on one screen: add, edit and remove before Save (CO4, PA-39).
- Exactly three preset answers, visible and changeable with one tap: gender where the relation implies it, "lives here", and "Who is answering" set to the head when the head is 18 or over. Everything else is unselected (PA-39).
- "Who is answering", at the end of the members step, picked from the members (PA-12).
- Review: every answer on one screen, a tap on any line changes it and returns to Review, Save. No tick row: the meeting-place question replaces it (PA-39).
- Saved: a tick, a thank-you, the member's own count of households, the household reference, Add next household with the place kept (CO10, PA-39).
- Hard and soft checks of Part 7 on these screens, through S11's components.
- A form opened on one version is saved on that version, shown through the screens.
- Scripted accessibility checks of the collection flow (plan test 10), and the benchmark script.
- The server check that a five-member record made by this flow fills the register as Part 10 lists.

**Out of scope.**
- The Consent notice from the definition, the consent record, the decline path, Resume draft, draft discard, crash and kill proofs: S13. Until then steps 1 and 2 are S07's fixed consent and place screens.
- The place step and pickers: S14. Location status and Possible duplicate: S15.
- Change on a saved record and My entries: S16, S18. Screenshot blocking on these screens: S19.
- Memory across 200 households, the soak test and the older members' trial: S21.
- Door slips or stickers that carry the reference: printed by the committee, an input to S32.

## Dependencies and inputs

**Earlier stages.**
- [S07](S07-core-form-save.md): the fixed core form this stage replaces in part; Save in one exclusive transaction with the tick after the flush; the household reference; the free-space check before a form opens; the Add household entry on Home; double-tap protection on Save.
- [S11](S11-form-engine-conditions-checks.md): the engine (`usableVersion`, `buildView`, `checkStep`, `checkAll`, `finalAnswers`), `QuestionField`, `FormStep`, `SoftCheckSheet`, the check wording.

Reached through them, not direct dependencies: S04 (scaffold, step header, list row, member card, bottom sheet, review row, dialog, screenshot harness), S06 (the record store's draft and Save calls, byte format 1), S08 (the projector), S09 (tier 1 harness, self-check screen), S10 (form version 1).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The frozen form and the 26 names (D4) | Form version 1 with placeholder names |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |
| The reference phone and a trained tester | Emulator timings as a trend; the [F] rows wait |
| A TalkBack listener | Scripted label and order checks now; the [F] row waits |

## Read first

- [screen-map.md](../architecture/screen-map.md): Collection. [design-system.md](../architecture/design-system.md) sections 4, 5, 7, 8, 9 and 10.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 2 and 3 (Draft to Saved). [data-model.md](../architecture/data-model.md) sections 1, 2 and 7.
- [system-overview.md](../architecture/system-overview.md) section 2. [test-strategy.md](../architecture/test-strategy.md) sections 2, 4 and 7.
- `docs/plan-amendments.md`: PA-12. [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md).
- `.claude/rules/forms-collection.md`, `mobile-app.md`, `ui-i18n.md`, `offline-sync.md`.
- Master plan Part 7 (the five steps; core questions; checks) and Part 5 (navigation rules; five states).

## Implementation activities

1. **Flow service.** `services/collection/flow.ts`: `open(draftId or new)`, `current`, `next`, `back`, `goTo(question)`, `answer(code, value, person?)`. A new form takes `usableVersion` and the place of `lastPlace()`. Every `answer` calls the record store's draft write before the screen moves on. The meeting-place answer from S07's first screen is kept in the draft as `at_home` (`yes` at their home, `no` somewhere else) and passed to Save (PA-39).
2. **Step frame.** One layout for steps 1 to 5 with the step header and Back. The phone's back button and gesture go to the previous step. Closing the form asks nothing. S07's consent and place screens are mounted as steps 1 and 2.
3. **Household questions.** The household-scope questions of step `household`, mandatory first and optional last (S11), in one `FormStep`. Sub-community is one list of large rows, the last used first: the sub-community of the member's most recent saved household, read like `lastPlace()` (engineering default) (PA-39). "Other" shows a name field, and an empty name counts as no answer.
4. **Head as member 1.** On the first Next of step 3 the flow creates person 1 with the head's name and the relation Head. The draft holds the head's name once, on that person; the step 3 field reads and writes it; at Save it is written under both question codes.
5. **Members list (PA-39).** First "How many people in the family?" (a number, 1 or more), then that many cards on one screen, card 1 the head (PA-52). An open card holds the name at full width, relation (opens a list sheet), gender as short chips, age on the number keypad, and that person's other questions below, the age-dependent ones once the age is given. Only one card is open at a time: opening one folds the other. A finished card (no mandatory question unanswered) folds to one line with name, relation, age and a tick, and reopens on a tap; an unfinished one folds without the tick, and Next opens the first card with a problem (engineering default). Add one more person adds a card; Remove after a dialog that names the member. Lowering the number removes only untouched cards from the end; a card with anything entered goes only through Remove, and presets do not count as entered. If entered cards stop it, the number shows the cards that remain (engineering default). The number only sets the cards; it is not saved as an answer (engineering default).
6. **Member questions in each card.** The remaining member-scope core questions for that person, with the age rules, mandatory first and optional last. The presets of S11's `presets` are written to the draft as ordinary answers, each marked as preset in the draft (engineering default); a tap by the collector clears the mark, and a change of relation re-sets gender only while its mark stands. Saved bytes do not record which answers were preset.
7. **Added questions.** One screen for added questions of the household scope, shown after Household questions. Added member questions show in each member's card, after the core ones. Skipped when the version has none.
8. **Who is answering.** The last screen of step 4, preset to the head when the head is 18 or over, one tap to change (PA-39): the members aged 18 or over, by the age or birth date given, as choice rows (the picker beyond seven). Mandatory (master plan Part 9, "the adult who answered"). If no member is 18 or over, a household headed by a child, the screen lists every member; Part 7's soft check `head_under_18` already flags such a record, and it is saved as Part 7 allows (engineering default). Whether such a household may be recorded, and who consents for it, is put to the lawyer (D3).
9. **Review.** Review rows in groups: place, household, each member, the consent answers. "Not answered" shows for an asked, empty question. Passed soft checks are listed. The meeting place shows as a row like any answer. The review-step questions of the definition follow, then Save; there is no tick row (PA-39). Save runs `checkAll`, builds `finalAnswers` and calls the record store's `save(draftId, finalAnswers)` (S06), the one Save there is. The bytes carry the passed soft-check codes in `flags` (from `finalAnswers`) and the meeting-place answer as `at_home`, which the flow passes to Save with the final answers: `yes` at their home, `no` somewhere else (byte format 1, S06; PA-39). S08's projector maps both to the register.
10. **Saved.** Tick, a thank-you line, the member's own count of households (engineering default: the count of their records that this phone lists in My entries), reference in large text, Add next household (main), Done (to Home) (PA-39).
11. **`lastPlace()`.** A record-store read: the place IDs of the member's most recent saved household or open draft.
12. **Remove** S07's fixed household, review and saved screens and their routes.
13. **Server check.** Send a record made by this flow through the tier 1 harness. Where projector version 1 has no register column for a Part 7 answer, add the mapping and, if needed, the column by an additive migration with the data dictionary.
14. **Wording, flows, accessibility script, benchmark script on the self-check screen, documents.**

## Files and modules

- `apps/mobile/src/services/collection/`: `flow.ts`, `head-member.ts`, tests. `apps/mobile/src/services/record-store/`: `lastPlace` (read only).
- `apps/mobile/src/screens/collection/`: `frame`, `household`, `members-list`, `added-questions`, `who-is-answering`, `review`, `saved`; the collection route files.
- `apps/mobile/src/i18n/en.json`, `kn.json`. Maestro flows and screenshot flows beside S04's.
- `server/app/modules/sync/` (projector mapping, only if activity 13 finds a gap), `server/migrations/`, `server/tests/sync/`.
- `tools/synthetic/`: fixtures `family-of-five`, `family-of-sixteen`, `family-of-twelve`.

## Database changes

**Server.** No new table. Activity 13 confirms that `household` and `person` hold every coded answer of Part 7 (sub-community and its typed name, head, mobile, ration card, income, house, land, respondent, contact agreement; name, relation, gender, birth date or stated age, lives where, marital status, education, studying and class, work, own mobile). A missing column is added, nullable, in this stage's migration.

**Phone.** No table change; the phone schema version is unchanged. Answers, persons and the current step live in the `draft` row S06 created.

## API changes

None.

## UI and UX

All five screens work fully offline (W) and use the screen scaffold. Entry is Add household on Home, through steps 1 and 2.

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Household questions | Place step | Shape of the questions | Not applicable | Quiet strip; works | "Could not keep this answer. Your earlier answers are safe." with Try again | Moves to the members step |
| Members list | Household questions | Shape of rows | Not applicable: member 1 is always there | Works | As above | One card per person, one open at a time |
| Added questions | Household or member step | Shape | Skipped when the version has none | Works | As above | Moves on |
| Review | Members step | Shape of rows | Not applicable | Works | "Not saved yet. Nothing is lost; your answers are still in the draft." with Try again | Opens Saved |
| Saved | Review | None | Not applicable | Works; says the family will be sent when there is network | Not applicable | Tick, thank-you, own count, reference, Add next household |

- **Members list.** The number question sits at the top. The main button is Next, to Who is answering; Add one more person is a secondary button. Presets show as selected answers like any other. Member 1 is the head: its relation is fixed and it cannot be removed; Head is not offered for another member (engineering default, so step 3 and the list cannot disagree).
- **Changing from Review.** A tap on a row opens that question's screen with one button, Back to review. A change that makes new questions visible shows them before returning.
- **Problems.** Hard problems sit beside their question in words with an icon. Soft problems come as one sheet on Next. At Save a problem on an earlier step takes the collector to it.
- **Review** shows the mobile number in full: it is the collector's own entry, not yet sent.
- **Saved** never offers Change or Delete. Add next household opens step 1 of a new form with the place of this one.
- Each step's header carries the help "?" that opens its S50 topic (PA-39); until S50, it opens a placeholder line.
- Wording keys added under `collection.*`, `household.*`, `members.*`, `review.*`, `saved.*`. During the build the session writes everyday Kannada from the glossary and marks it awaiting review; a native reader corrects it before the gate (OQ-16, PA-52). "Family" and "household" follow S04's glossary.

## Security and privacy

- Answers go only to the member's own encrypted database, through the record store. No screen calls storage or the network itself.
- Nothing from these screens is logged or reported: no name, number or answer. A failure reports the screen name, the question code and an error code.
- No question is asked that the definition does not hold. No photograph, card number or health question exists in the flow.
- The flow reads no role and no assignment. Hiding is never the protection; there is nothing here to protect by role.
- Fixtures and screenshots use synthetic families only.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Flow | Jest: next, back, go to a question, answer | Every answer reaches the draft before the step changes; back never loses an answer |
| Head and member 1 | Jest and component tests | Head typed once; member 1 pre-filled; a later edit in either place shows in both; saved bytes hold the same name under both codes |
| Members | Component tests | The number question makes that many cards; one open at a time; a finished card folds with a tick and reopens on a tap; lowering the number keeps every card with an entry; add, edit, remove (with the dialog); member 1 cannot be removed; age-dependent questions open in the card; the list and Review show the final set |
| Presets | Component tests | Gender follows a relation that implies it and stays unselected for one that does not; "lives here" is selected; each changes with one tap and a changed gender is not reset by a later relation change; the respondent is the head when 18 or over; no other answer is selected |
| Who is answering | Component test | Lists exactly the current members aged 18 or over; with every member under 18, lists every member and the record carries `head_under_18`; blocks Next when nothing is chosen; a removed member, or one whose age is changed below 18 while an adult is listed, is no longer the answer |
| Review | Component tests | One row per asked question and the meeting place; "Not answered" shown; a change returns to Review; a newly visible question is asked first; no tick row; At their home saves `at_home` `yes`, Somewhere else saves `no` |
| Checks on screen | Maestro `checks-on-screen`, fixtures `family-of-sixteen` | Each reachable hard check blocks with its text; a prepared draft with no head is refused at Save; each soft check passes with one tap and the saved bytes carry its flag |
| Whole flow | Maestro `enrol-five` on the Android emulator and the iPhone simulator, aeroplane mode, Kannada then English; also on S04's small profile (Android 7, 2 GB, 320 by 568) | A five-member household is saved; the reference shows; Add next household opens with the same place |
| Version kept | Maestro `version-kept` | A form opened on version 1, finished after version 2 starts, is saved with version 1; the next form uses version 2 |
| Double tap | Maestro | Two fast taps on Save make one record |
| Register | Tier 1 harness against the real server | `family-of-five` gives 1 household row and 5 person rows whose columns equal the answers; `flags` and `at_home` equal the bytes; the respondent is one of the 5 |
| Accessibility by script | Component tests and the accessibility lint on all five screens | Every control named in both languages; reading order top to bottom; contrast and target size pass |
| Screenshot matrix | Emulator | Five screens in 2 languages, 2 themes, 3 sizes and 200 percent; each state that applies in Kannada, Light, Extra large; Members list with a card open and with all folded |
| Timings | Self-check screen script on the emulator | Add household, step change and Save recorded as trend figures |

## Failure scenarios

| What goes wrong | What the app does |
| --- | --- |
| A draft write fails | The screen stays, says the earlier answers are safe, and offers Try again. It does not move on. |
| The collector leaves half-way | No question is asked. The draft stays (listed on Resume draft from S13; in My entries from S18). |
| The head's name is cleared in step 3 | The mandatory check blocks Next; member 1 keeps its other answers |
| A member is removed who was "Who is answering" | That answer is cleared and asked again before Review |
| A family has more than seven members | "Who is answering" uses the searchable picker; the list scrolls and draws only the rows on screen |
| A new form version starts while a form is open | The form finishes on its own version |
| Save is refused by a hard check on an earlier step | The collector is taken to the first problem; after fixing it, Review returns |
| The number of people is lowered after some are entered | Only untouched cards go, from the end. A card with anything entered stays; it goes only through Remove (PA-52). |
| Storage fills at Save | The record store's failure is shown; the draft is intact (the full proof is S13's) |

## Acceptance criteria

- [A] `enrol-five` passes with the network off, in Kannada and in English, on the Android emulator and the iPhone simulator: 4 of 4 runs.
- [A] The head's name is typed once: member 1 is pre-filled, and the saved bytes hold the same name under the household code and the person code.
- [A] Members can be added, edited and removed before Save, as one card per person on one screen after the number question, with one card open at a time and a finished card folded to one line that reopens on a tap (PA-52); Review and the saved bytes hold exactly the final list (tested with 1, 5 and 16 members).
- [A] "Who is answering" is asked after the members, lists only current members, and its person ID is in the saved bytes.
- [A] Review shows one row for every asked question and none for a hidden one; a change made from Review returns to Review.
- [A] Each of the four hard checks a collector can reach (mandatory missing, age over 120, date in the future, mobile not ten digits) blocks on its screen with its text beside the question. A prepared draft with no head is refused at Save with the `no_head` text. Each of the three soft checks that need no lookup passes with one tap and its flag is in the saved bytes.
- [A] Sub-community "Other" with no typed name blocks Next; with a name, the name is in the saved bytes.
- [A] After Save, the Saved screen shows the tick, the thank-you, the member's own count and the reference, and Add next household opens a new form whose place equals the last one.
- [A] Two fast taps on Save create one record with one reference.
- [A] A form opened on version 1 and saved after version 2 has started carries version 1; the next form carries version 2.
- [A] The register built from `family-of-five` has 1 household and 5 persons, with every Part 7 answer in its column and none missing, and its `flags` and `at_home` equal those in the bytes.
- [A] No file under `screens/collection/` or `services/collection/` imports a role or assignment module (import rule in CI), so any signed-in member can enrol.
- [A] Screen checklist for the five screens: five states where they apply; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; all work with the network off.
- [A] S07's fixed household, review and saved screens no longer exist in the build, and S07's Save tests still pass through the new flow.
- [F] On the reference phone, release build: Add household opens in under 1 second, a step changes in under a third of a second, and Save completes in under 1 second (self-check screen, median of 10 each).
- [F] A trained tester enrols `family-of-five` in 6 minutes or less on the reference phone, in Kannada, with the network off.
- [F] With TalkBack on and Extra large text, a tester completes a five-member household in Kannada and in English; every control and every problem is spoken.
- [A] "Who is answering" offers only the members aged 18 or over when the household has one (Part 9); when every member is under 18, it offers every member and the saved record carries the soft-check flag `head_under_18` (Part 7; D3).
- [A] A five-member household in `enrol-five` has exactly three kinds of preset answer and no others: gender only where the relation implies it, "lives here" on each card, and the respondent set to the head aged 18 or over; each is shown selected and changes with one tap (PA-39).
- [A] Sub-community shows as one list of large rows with the last used first, and in every step no optional question comes before a mandatory one (PA-39).
- [A] Of 2 test households, At their home saves `at_home` `yes` and Somewhere else saves `no`, and Review has no tick row (PA-39).
- [A] The saved count on Saved rises by one after each of 5 saves (PA-39).
- [A] Lowering "How many people" from 5 to 2 with persons 1 to 3 entered removes 2 untouched cards and keeps 3; a card holding only presets counts as untouched; an entered card goes only through Remove (PA-52).
- [A] `enrol-five` passes in Kannada on the small profile (Android 7, API 24, 2 GB of memory, 320 by 568; PA-52).

## Completion conditions

- Only the engine-driven flow remains for steps 3 to 5. Steps 1 and 2 are still S07's screens, named as stand-ins below.
- The emulator timings for Add household, step change and Save are recorded as trend figures.
- Every Kannada key added here is marked awaiting review.

## Documentation updates

- [screen-map.md](../architecture/screen-map.md): confirm the rows of Household questions, Members list, Added questions, Review and Saved; Member form is no longer a screen (PA-39).
- `docs/data-dictionary.md`: only if activity 13 added a column.
- `.claude/rules/forms-collection.md`: member 1 is the head; the head's name is held once; `lastPlace()` is the one source of the remembered place.
- `docs/FIELD-VERIFICATION.md`: the three [F] rows. No OpenAPI change.

## Handoff

- **S13** replaces step 1 with the Consent notice from the definition, adds the consent record, the decline path, Resume draft and discard, and proves the draft against kills. It receives the flow's `open(draftId)` and the step frame.
- **S14** replaces step 2 with the Place screen and keeps `lastPlace()`. **S15** adds Location status to the step frame and Possible duplicate after Household questions and before Save.
- **S16** opens the same flow on a change draft of a saved record. **S18** lists drafts and records. **S19** blocks screenshots on these screens. **S20** runs the same flow on the practice database.
- **S21** measures memory over 200 households and runs the older members' trial. **S23** proves CO1 for every role.
- Stand-ins left in place: S07's fixed consent screen (S13) and fixed place list (S14); placeholder names and lists (D4, gate G1); Kannada awaiting review (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: the screens draw form version 1; the three additions are in it. Final content before G1. |
| D3 | Input with stand-in: "Who is answering" lists the members aged 18 or over (Part 9, "the adult who answered"), and every member only when none is; the lawyer's view may add a rule before G1, including for a household with no adult and for an adult respondent who is not a child's parent or guardian |
| OQ-16 | Input with stand-in: Kannada wording awaits a native reader before G1 |

## Master plan sections implemented

- Part 7: the five steps (3, 4 and 5; the frame); after Save; core questions about the household and about each member, on screen; checks while typing, on screen; the 5 to 8 minute target.
- Part 5: Collection screens household questions, members list, member form, added questions, review, saved; navigation rules; five states. Part 6: form rules in use.
- Part 3: CO1, CO3, CO4, CO7, CO10. Part 16: test 10 (scripted part) and test 15. Part 18, Stage 2: "household and member entry, drafts, review, the saved screen".

## Progress notes

- [x] 1 Flow service
- [x] 2 Step frame
- [x] 3 Household questions
- [x] 4 Head as member 1
- [x] 5 Members list
- [x] 6 Member questions in each card
- [x] 7 Added questions
- [x] 8 Who is answering
- [x] 9 Review
- [x] 10 Saved
- [x] 11 `lastPlace()`
- [x] 12 S07 fixed screens removed
- [x] 13 Server check of the register
- [x] 14 Wording, flows, accessibility and benchmark scripts, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top, without the three [F] ones between A14 and A15. The commands run in `apps/mobile` with `npx jest`; SC is `src/screens/collection`, CO is `src/services/collection`, NAV is `src/navigation`. The commit is the one on which the whole gate was run after joining. `run` is `tools/fault-injection/run`.

- A1 | open | 2 of 4: `enrol-five` passes on the newest Android in Kannada and in English in aeroplane mode, 22 households held and verified, again in run 51381225818. On the iPhone it went up to the village in that run, then the flow tapped Next, which lay over the field it meant: an iPhone tells the whole frame of a field also where the bar covers it. The flow is being repaired. The iPhone's simulator has no aeroplane mode, so there only the server is away | `tools/phone/form-flows … enrol-five`; `src/dev/self-check NAV/household e2e/form` | e29548e | 51381225818 | 2026-12-23
- A2 | pass | Typed once; changed on either page it stands on both; the bytes hold it under both codes | `SC/Members CO/head-member` | 3bc3322 | none | 2026-12-23
- A3 | pass | Families of 1, 5 and 16: after a removal, an addition and a change Review and the bytes hold exactly the final list. One card open at a time; a complete one folds to one line with a tick and opens on a tap | `SC/Members CO/members` | 3bc3322 | none | 2026-12-23
- A4 | pass | Comes after the members, lists only who is there now, and the ID in the bytes is that of the person tapped | `SC/Respondent CO/members` | 3bc3322 | none | 2026-12-23
- A5 | pass | A family of five: 59 lines, one for each question asked and for the two places, none for a hidden one; a change leads back to Review, after what it has brought up | `SC/Review CO/review` | 3bc3322 | none | 2026-12-23
- A6 | pass | 4 of 4 hard checks hold Next with their text beside the question; `no_head` is refused at Save; 3 of 3 soft checks pass with one tap, their flags in the bytes. The flow `checks-on-screen` goes through them step by step on the whole app in Jest, and passes on the newest emulator | `SC/Review SC/Respondent CO/review e2e/form` | 48fa68c | 51570995313 | 2026-12-24
- A7 | pass | Empty and spaces alone hold Next; with a name it is in the bytes | `SC/Household CO/flow` | 3bc3322 | none | 2026-12-23
- A8 | pass | Tick, thanks, own count and reference in both languages; the next form begins with the same place and nothing else | `SC/Saved` | 3bc3322 | none | 2026-12-23
- A9 | pass | 1 record, 1 reference, by two taps on the button and by two calls in one moment. On the newest emulator `double-tap-save`: 20 pairs of taps within 100 ms, each with one record and its reference in sight | `SC/Saved NAV/household CO/flow` | 48fa68c | 51570995313 | 2026-12-24
- A10 | pass | Version 1 in the bytes after version 2 has started, version 2 in the next; the flow `version-kept` goes through it on the whole app in Jest, and passes on the newest emulator | `CO/flow CO/app-form e2e/form` | 48fa68c | 51570995313 | 2026-12-24
- A11 | pass | Every answer of `family-of-five`, `flags`, the age that was worked out and `at_home` are in their columns; with an answer put into the wrong column on purpose the test fails | `run register`; `tools/fault-injection/suite/register.test.ts` | 3bc3322 | none | 2026-12-23
- A12 | pass | 0 imports in both folders; a planted one is refused | `npx eslint .`; `eslint/boundaries.test.ts` | 3bc3322 | none | 2026-12-23
- A13 | pass | In Jest 36 states of the six pages in 2 languages, 2 themes and 4 sizes, 576 of 576: every text there, every control named and at least 48 by 48. In a browser no word was cut or broken and no target too small. On the newest emulator every count is 0 on 1,834 of 1,834 pages, 69 of 69 on the tablet and 224 of 224 of the look, and at 320 by 568 on 87 of 87 (50aaa9d). The look at the newest emulator's pictures of db24a3e (Kannada, Light, at Normal and at 200 percent) took in the 26 pages of the six screens and the 3 of the meeting place, in 104 pictures, each to its end. 25 have nothing wrong, among them all 8 pages of an error. On Review the longest village name was broken inside a word at 200 percent (DEF-21); the pictures of 50aaa9d show it whole, with its line ending at the hyphen | `src/screens/screens`; `tools/phone/screens` | 50aaa9d | 51500268232 | 2026-12-24
- A14 | pass | No file of S07's fixed form is left; its Save tests pass in the new form, 28 of 28 | `NAV/household CO` | 3bc3322 | none | 2026-12-23
- A15 | pass | Of five the four of 18 or over; with nobody of 18 everyone, nobody chosen in advance, and `head_under_18` in the bytes | `SC/Respondent CO/people` | 3bc3322 | none | 2026-12-23
- A16 | pass | In Jest exactly three, in both languages: the gender where the relation says it, "lives here", and the head of 18 or over who answers; nothing else is chosen on any page. In `enrol-five` on the newest Android all three were seen as chosen and changed with one tap each, in Kannada and in English | `SC/Members SC/Respondent SC/Household e2e/form`; `tools/phone/form-flows … enrol-five` | a24d9e7 | 51365677345 | 2026-12-23
- A17 | pass | One list of 27 rows, the last used first and not chosen; 0 optional questions before a mandatory one in both forms | `SC/Household` | 3bc3322 | none | 2026-12-23
- A18 | pass | 2 of 2: `yes` and `no` in the bytes; Review has no row to tick | `SC/Review NAV/household` | 3bc3322 | none | 2026-12-23
- A19 | pass | 5 of 5: one more after each save | `SC/Saved` | 3bc3322 | none | 2026-12-23
- A20 | pass | From 5 to 2 with three people entered: two cards go, that hold presets alone, and three stay; an entered one goes only through Remove | `SC/Members CO/members` | 3bc3322 | none | 2026-12-23
- A21 | pass | On the oldest emulator (Android 7, 2 GB, 320 by 568): a family of five entered in Kannada without a network in 412 s, the three kinds of preset seen and changed with one tap each, the reference shown, 1 household held and verified | `tools/phone/form-flows … enrol-five-small` | e29548e | 51381225818 | 2026-12-23

What the session saw, in a browser like S04's and not on a phone, in Kannada, Light, on 360 points to the end of each page and on 320 by 568. The five points are in this order: right screen; nothing overlapping or hidden; every glyph drawn; main button visible; wording as this stage says.

| Screen | Normal | 200 percent |
| --- | --- | --- |
| Household questions (new, an answer missing, a wrong one, a change from Review) | pass, pass, pass, pass, pass | the same |
| Added questions | pass, pass, pass, pass, pass | the same |
| Members list (first, a card open, all folded, people who stay, Remove) | pass, pass, pass, pass, pass | the same, after two repairs: a long name was broken in its card, and "Here, with the family" was |
| Who is answering (rows, the picker, a family of children) | pass, pass, pass, pass, pass | the same |
| Review (filled, saving, asked at Save, passed) | pass, pass, pass, pass, pass, after a repair: what was passed stood as if it belonged to the consent | the same |
| Saved (also the first household, and without a network) | pass, pass, pass, pass, pass | the same |

36 faults were planted in the screens; two went unseen at first and got tests, and now all are caught. The author of the flow service tried about 150 changes of its code. No suite lost a test: every test of S07's fixed form has one in the new form, and nothing is switched off, so `tests/skip-reasons.md` needs no row.

Engineering choices made here, each open to change:

- **The flows on a phone.** `core-form-offline-20` is two runs of ten households, because one would take more than the 30 minutes after which a run is ended. The form has a job part of its own on both systems (`form`). The simulator has no aeroplane mode, so there the server is away instead. `measure-form` on the self-check screen enters `family-of-five` ten times through the drawn pages and tells three medians (for FV-S12-01); it leaves ten made-up households on that phone.
- **The head** stands on the first card with Head as the only relation that is offered; nobody else is offered it. Only in a prepared draft in which nobody is the head can the first person be given any relation, so that `no_head` can be mended.
- **How many people** is empty until somebody says it, is not marked as required and stands in no record; at most 99. Where people stay although the number was lowered, a line says so at once and how to take one out.
- **The cards.** A card that is opened goes to the top of the page. A complete one folds when another is opened or by a tap, never by itself. At 200 percent its words stand under the tick and the arrow, which left a name 190 points on the smallest phone, less than ಲಕ್ಷ್ಮೀನಾರಾಯಣ needs.
- **A name** on a card and on Review is shown as it will be saved; its field keeps what was typed. One field is typed in at a time, and a tap elsewhere writes it down.
- **Who is answering** is worked out when it is read and never cleared without a word: an age that is typed again loses nothing. The page finds people by name where there are more than seven grown-ups.
- **Review** has the visit, the household with the added questions, each person, who is answering, the consent, and apart from them what was checked and passed. An empty answer says "Not answered", also an optional one; a hidden question has no line.
- **A passed soft check** is not in the draft. It is not asked about again while the form is open; one that is opened again asks once more, at Save.
- **Saved** leaves the count out when it could not be read. "It will be sent when there is network" stands there only without a network.
- **Versions.** A form that is begun takes the version from the member's file; a draft stays with its own, and one that this build cannot draw is kept and left out. A draft of Phase 1 opens at Review, and Save leads to what is missing; one without a yes opens at the notice.
- **Long lists.** The cards and the lines of Review scroll plainly; only the picker draws what is in sight, though the failure table above says so of the list too. In Jest (development mode, a busy machine, no phone) 16 cards came in 100 to 225 ms, a letter took 42 to 85 ms, a card opened in 43 to 78 ms, Review of 16 people came in 469 to 610 ms. Its 125 lines stand still while Save asks and saves: 24 to 40 ms for a tap on Save, before that 133 to 230 ms.
- **The help "?"** opens one line until S50.
- **"Here, with the family"** has shorter words in Kannada (`lives_where`), because the longer one broke in two in a card at 320 points and 200 percent. The hash of form version 1 was renewed with it; the note at the hash allows that until the first real record is kept.

For later stages: **S13** its Save asks for the yes and the number of the notice, which the harness's households need too; `decline` takes the place of `desk.forget`; when a draft opens at Review, the line in `state.look` is not brought into sight. **S14** `Place.tsx` and `fixed-places.json` are S07's stand-ins. **S15** a new page is a name in `pages.ts` and a view in `Collection.tsx`; the lookup `isOnThisPhone` raises `mobile_on_phone`. **S20** gives `CollectionProvider` another form. **S21** a letter still draws its whole page anew; measure the cards and Review of 16 people on a phone. **S50** `household.help` is the one line behind every "?". **Native reader (OQ-16)** 17 new texts and the changed option are unread. On the smallest phone at 200 percent two more words of the form break: ತೀರಿಕೊಂಡಿದ್ದಾರೆ (widowed; 225 points where a card has 220) and ನೋಡಿಕೊಳ್ಳುತ್ತಾರೆ (looks after the home); shorter ones are asked for. No page of the matrix shows them at that size.

Session log (newest first):

- 2026-12-23: built in worktrees by three agents, joined with S10 and S11 on a trial branch, and reviewed by an agent that wrote none of it (4 findings, all repaired; 111 faults planted, 3 of them still unnoticed). Gate on 3bc3322.
- 2026-12-22: sign-off review (PA-52): one card per person; lowering the number never removes entries. Criteria 3 and 19 rewritten in place; two appended.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): meeting place first, people count, rows, three presets, thanks and count. Criteria 3, 8 and 13 rewritten in place; four appended.
