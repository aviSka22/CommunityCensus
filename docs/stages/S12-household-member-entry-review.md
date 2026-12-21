# S12. Household and member entry, review and saved

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A collector enrols a household through the five steps, drawn from the form definition by the engine: "Where are you meeting this family?" first, the household questions, "How many people in the family?", one compact row per person on one screen, "Who is answering" preset to the head, a review of every answer, Save, and a Saved screen that says thank you, shows the member's own count and the household reference, and offers Add next household with the place kept (PA-39). The fixed household, review and saved screens of S07 are gone.

**Why.** This flow is the whole product for ninety-nine members in a hundred (Part 3). Part 7 sets the target: a family of five in 5 to 8 minutes, with almost no typing. That is the practised figure; the bar for older members is a median under 10 minutes (S21, PA-39). Neither is measured yet. Stage 2 delivers "household and member entry, drafts, review, the saved screen" (Part 18).

Requirement codes delivered here: CO3 (steps 3 to 5 and the step frame; consent is S13, place is S14); CO4; CO7 (the review screen; the checks on real screens); CO10; CO1 (the flow asks for no role; proof for every role is S23).

## Scope

**In scope.**
- The collection flow service: opens a form on the usable version, holds the step, moves forward and back, and hands each answer to the draft as it is given.
- The step frame: "Step 3 of 5", Back to the previous step, leaving without a question.
- Screens: Household questions, Members list (one compact row per person, PA-39), Added questions, Review, Saved. S07's "Where are you meeting this family?" screen is kept as the first screen of step 1, and its answer is passed to Save as `at_home` (PA-39).
- The head typed in step 3 becomes member 1, already filled in (PA-12).
- "How many people in the family?" before the members; the rows on one screen: add, edit and remove before Save (CO4, PA-39).
- Exactly three preset answers, visible and changeable with one tap: gender where the relation implies it, "lives here", and "Who is answering" set to the head when the head is 18 or over. Everything else is unselected (PA-39).
- "Who is answering", at the end of the members step, picked from the members (PA-12).
- Under a member row, when "elsewhere in Karnataka" is chosen, one optional pick: "Which district?" from the 31 districts, skippable (PA-42). Nothing is asked for "here" or "outside Karnataka".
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

Reached through them, not direct dependencies: S04 (scaffold, step header, list row, review row, dialog, screenshot harness), S06 (the record store's draft and Save calls, byte format 1), S08 (the projector), S09 (tier 1 harness, self-check screen), S10 (form version 1).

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
5. **Members list (PA-39).** First "How many people in the family?" (a number, 1 or more), then that many compact rows on one screen, row 1 the head. Each row holds name, relation, gender and age; the age-dependent questions open under the row once the age is given. Add one more person adds a row; Remove after a dialog that names the member. The number only sets the rows; it is not saved as an answer (engineering default).
6. **Member questions under each row.** The remaining member-scope core questions for that person, with the age rules, mandatory first and optional last. The presets of S11's `presets` are written to the draft as ordinary answers, each marked as preset in the draft (engineering default); a tap by the collector clears the mark, and a change of relation re-sets gender only while its mark stands. Saved bytes do not record which answers were preset. `lives_district` is one of these questions: S11's condition shows it only after "elsewhere in Karnataka", drawn as S11's picker over the 31 district names and Not said; like any optional question it may be left unanswered (PA-42).
7. **Added questions.** One screen for added questions of the household scope, shown after Household questions. Added member questions show under each member's row, after the core ones. Skipped when the version has none.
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
- `tools/synthetic/`: fixtures `family-of-five`, `family-of-sixteen`, `family-of-twelve`, `family-elsewhere-karnataka` (PA-42).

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
| Members list | Household questions | Shape of rows | Not applicable: member 1 is always there | Works | As above | One row per person, questions under each row |
| Added questions | Household or member step | Shape | Skipped when the version has none | Works | As above | Moves on |
| Review | Members step | Shape of rows | Not applicable | Works | "Not saved yet. Nothing is lost; your answers are still in the draft." with Try again | Opens Saved |
| Saved | Review | None | Not applicable | Works; says the family will be sent when there is network | Not applicable | Tick, thank-you, own count, reference, Add next household |

- **Members list.** The number question sits at the top. The main button is Next, to Who is answering; Add one more person is a secondary button. Presets show as selected answers like any other. Member 1 is the head: its relation is fixed and it cannot be removed; Head is not offered for another member (engineering default, so step 3 and the list cannot disagree).
- **District pick** (PA-42). Opens under the member's row only after "elsewhere in Karnataka"; the 31 district names from the definition, Kannada first, plus Not said; left unanswered, it never blocks Next; changing the answer back to here or outside Karnataka hides it and drops its answer. Review shows it as a row under that member.
- **Changing from Review.** A tap on a row opens that question's screen with one button, Back to review. A change that makes new questions visible shows them before returning.
- **Problems.** Hard problems sit beside their question in words with an icon. Soft problems come as one sheet on Next. At Save a problem on an earlier step takes the collector to it.
- **Review** shows the mobile number in full: it is the collector's own entry, not yet sent.
- **Saved** never offers Change or Delete. Add next household opens step 1 of a new form with the place of this one.
- Each step's header carries the help "?" that opens its S50 topic (PA-39); until S50, it opens a placeholder line.
- Wording keys added under `collection.*`, `household.*`, `members.*`, `review.*`, `saved.*` (the district question's label and the district names come from the definition, not from wording keys). Kannada text is written by a native writer, as for all keys (OQ-16). "Family" and "household" follow S04's glossary.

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
| Members | Component tests | The number question makes that many rows; add, edit, remove (with the dialog); member 1 cannot be removed; age-dependent questions open under the row; the list and Review show the final set |
| District pick | Component tests over the three `lives_where` answers | Shown only for "elsewhere in Karnataka"; a chosen district saves `d01` to `d31`, Not said saves `not_said`, leaving it unanswered saves no key; switching to here or outside Karnataka hides it and the saved bytes hold no `lives_district` (PA-42) |
| Presets | Component tests | Gender follows a relation that implies it and stays unselected for one that does not; "lives here" is selected; each changes with one tap and a changed gender is not reset by a later relation change; the respondent is the head when 18 or over; no other answer is selected |
| Who is answering | Component test | Lists exactly the current members aged 18 or over; with every member under 18, lists every member and the record carries `head_under_18`; blocks Next when nothing is chosen; a removed member, or one whose age is changed below 18 while an adult is listed, is no longer the answer |
| Review | Component tests | One row per asked question and the meeting place; "Not answered" shown; a change returns to Review; a newly visible question is asked first; no tick row; At their home saves `at_home` `yes`, Somewhere else saves `no` |
| Checks on screen | Maestro `checks-on-screen`, fixtures `family-of-sixteen` | Each reachable hard check blocks with its text; a prepared draft with no head is refused at Save; each soft check passes with one tap and the saved bytes carry its flag |
| Whole flow | Maestro `enrol-five` on the Android emulator and the iPhone simulator, aeroplane mode, Kannada then English | A five-member household is saved; the reference shows; Add next household opens with the same place |
| Version kept | Maestro `version-kept` | A form opened on version 1, finished after version 2 starts, is saved with version 1; the next form uses version 2 |
| Double tap | Maestro | Two fast taps on Save make one record |
| Register | Tier 1 harness against the real server | `family-of-five` gives 1 household row and 5 person rows whose columns equal the answers; `flags` and `at_home` equal the bytes; the respondent is one of the 5 |
| District in the register | Tier 1 harness, fixture `family-elsewhere-karnataka` (synthetic: one member with a district, one with Not said) | The first person row's `lives_district_id` is that district's ID; the second's is null (PA-42) |
| Accessibility by script | Component tests and the accessibility lint on all five screens | Every control named in both languages; reading order top to bottom; contrast and target size pass |
| Screenshot matrix | Emulator | Five screens in 2 languages, 2 themes, 3 sizes and 200 percent |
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
| Storage fills at Save | The record store's failure is shown; the draft is intact (the full proof is S13's) |

## Acceptance criteria

- [A] `enrol-five` passes with the network off, in Kannada and in English, on the Android emulator and the iPhone simulator: 4 of 4 runs.
- [A] The head's name is typed once: member 1 is pre-filled, and the saved bytes hold the same name under the household code and the person code.
- [A] Members can be added, edited and removed before Save, as one row per person on one screen after the number question; Review and the saved bytes hold exactly the final list (tested with 1, 5 and 16 members).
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
- [A] A five-member household in `enrol-five` has exactly three kinds of preset answer and no others: gender only where the relation implies it, "lives here" on each row, and the respondent set to the head aged 18 or over; each is shown selected and changes with one tap (PA-39).
- [A] Sub-community shows as one list of large rows with the last used first, and in every step no optional question comes before a mandatory one (PA-39).
- [A] Of 2 test households, At their home saves `at_home` `yes` and Somewhere else saves `no`, and Review has no tick row (PA-39).
- [A] The saved count on Saved rises by one after each of 5 saves (PA-39).
- [A] The district pick shows under a member row only when "elsewhere in Karnataka" is chosen, is skippable, and the saved bytes carry `lives_district` with a district code or `not_said`, or no key when skipped; for "here" and "outside Karnataka" it is never shown (PA-42; component tests over the three answers).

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

- [ ] 1 Flow service
- [ ] 2 Step frame
- [ ] 3 Household questions
- [ ] 4 Head as member 1
- [ ] 5 Members list
- [ ] 6 Member questions under each row
- [ ] 7 Added questions
- [ ] 8 Who is answering
- [ ] 9 Review
- [ ] 10 Saved
- [ ] 11 `lastPlace()`
- [ ] 12 S07 fixed screens removed
- [ ] 13 Server check of the register
- [ ] 14 Wording, flows, accessibility and benchmark scripts, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-42): the district pick described in activities and UI; a test row and a register fixture added.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): meeting place first, people count, rows, three presets, thanks and count. Criteria 3, 8 and 13 rewritten in place; four appended.
