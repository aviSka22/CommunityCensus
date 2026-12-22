# S07. The fixed core form and Save

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Begun and joined to the build branch on 2026-12-22. Open: A1, A3, A4, A12 and the pictures of A13, which need an emulator in CI, and the green run of `phone.yml`.

## Goal and why it is needed

**Goal.** With no network, a signed-in member taps Add household on a minimal Home, answers the core household questions on fixed screens (consent, place, household, review), taps Save once, and sees a tick and a household reference. The record is in the encrypted store as final bytes before the tick shows. Home shows how many families are on this phone.

**Why.** Phase 1 proves the riskiest path first: one record, end to end (Part 17). The store of S06 has no screen yet, and the sender of S09 needs real records made by a real form. The versioned form engine comes later (S10 to S12); until then the screens are fixed, so that saving can be proven early (Part 18, Stage 1: "the core form as fixed screens").

Requirement codes delivered here: SY1, SY2 (in use on screen); CO3 in part (consent, place, household and review as fixed screens; the members step and the form drawn from a definition arrive in S11 and S12).

## Scope

**In scope.**
- A minimal Home: Add household, and the count of families on this phone.
- The first question of every household, "Where are you meeting this family?" (at their home, or somewhere else), on its own fixed screen before the Consent notice; it replaces the Review tick (PA-39).
- Four fixed screens and the result screen: Consent notice, Place, Household questions, Review, Saved.
- A short fixed place list (synthetic), with the place remembered from the last household.
- Every answer written to the draft as it is given; an unfinished form reopens at its step.
- A family that does not agree: nothing about it is stored.
- The two hard checks the fixed form needs: a mandatory answer missing; a mobile number that is not ten digits.
- Save: one tap, one record, the tick only after the store has flushed; the reference; Add next household with the place kept.
- The free-space check before a form opens (engineering default: warn below 50 MB).
- What the member is told when a write fails because the phone is full.
- Timing marks for Add household, a step change and Save, and one line on the toolchain check screen: records held and hashes verified.

**Out of scope.**
- The members step, "Who is answering", the head becoming member 1, soft checks, the full hard checks, conditions: S11 and S12.
- The form drawn from a versioned definition: S10 to S12. Until then the form version written into every record is 1.
- The drafts list, Resume or Start new, discard, the declined tally and its village confirmation, crash tests of drafts: S13.
- Real place lists, search and pickers: S14. Location and the duplicate warning: S15.
- Sending and the Sync now button: [S09](S09-sender-fault-harness-phase1.md). Home proper, My entries, Settings: S18. App lock: S19.

## Dependencies and inputs

**Earlier stages.**
- [S06](S06-encrypted-store-record-bytes.md): the record store (`createDraft`, `putAnswer`, `putPlace`, `eraseEmptyDraft`, `save`, `countWaiting`, `verifyAllHashes`, change events), byte format 1, the question and option codes in `core-codes-v1.json`, the typed error `storage_full`, the free-space reading, the encryption gate.

Reached through S06: S04 (screen scaffold, step header, choice row, text and number fields, searchable picker, review row, main button, banner, short notice, the screenshot harness, the language files), S05 (sign-in, the member ID and device code, the root navigator), S01 (the toolchain check screen, the CI emulator job).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The frozen form (D4) | The household questions of Part 7; placeholder options from S06's code file |
| The 26 sub-community names (D4) | "Sub-community 01" to "26" and "Other", in both languages, marked placeholder |
| The consent notice wording (D3, OQ-16) | Placeholder text covering the six points of Part 9, with "[phone number]" in place of a number, marked awaiting review |
| Place lists (D5) | A fixed synthetic list: 2 districts, 4 taluks, 4 hoblis, 12 villages, with made-up IDs, replaced in S14 |
| The reference phone | The CI emulator gives a trend; the three [F] timings wait for a person |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review in `tools/i18n` |

## Read first

- [design-system.md](../architecture/design-system.md) sections 4, 5, 7, 8 and 10. [screen-map.md](../architecture/screen-map.md): Home, Collection.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 2, 3, 8 and 9. [security.md](../architecture/security.md) section 5. [system-overview.md](../architecture/system-overview.md) sections 2 and 3.
- `.claude/rules/forms-collection.md`, `ui-i18n.md`, `mobile-app.md`, `offline-sync.md`.
- Master plan Part 7 (the five steps; core questions about the household; checks while typing) and Part 8 ("Saving", "Space").

## Implementation activities

1. **Fixed form description.** One typed constant listing the four steps and, for the household step, each question's code, type, mandatory flag and options, read from S06's code file. A test fails if a code or option is not in that file. No screen holds a question's text.
2. **Fixed place list.** `fixed-places.json`, synthetic, with made-up UUIDs and names in both languages. `services/places/` exposes `list(level, parent)` and `remembered()`; S14 replaces what is behind it.
3. **Collection flow service.** `services/collection/flow.ts`: start (free-space check, then `createDraft` or reopen the one unfinished draft), write an answer, move between steps, run the hard checks of a step, decline, save. It calls the record store and nothing else. It records the three timing marks.
4. **Minimal Home.** Add household as the one main button; the line "n families on this phone", read from `countWaiting` and refreshed on the store's change events.
5. **Meeting place, then the consent notice.** First the question "Where are you meeting this family?" as two choice rows, At their home and Somewhere else, nothing selected in advance (PA-39). It is a flow value, not a definition question: kept in the draft as `at_home`, `yes` or `no` (engineering default). Then the notice, Kannada first; two questions, each a pair of choice rows: agrees to be counted; agrees to be contacted about schemes. The first answer's time, by the phone's clock, is kept in the draft's `consent_at` (S06). "Does not agree to be counted" ends the form: the empty draft is erased and a short notice says nothing was stored.
6. **Place.** Four pickers from the fixed list. From the second household the remembered place is shown filled in, with Change.
7. **Household questions.** Sub-community (with a name field when Other is chosen), head of family, mobile number, ration card type, income band, house (own or rented, and type), farm land. Behaviour as design-system section 7.
8. **Review and Save.** Every answer on one screen, the meeting place included; tapping a line opens its question and returns to Review; Save. There is no tick row: the meeting-place question replaces it (PA-39). The button is disabled from the first tap until the store answers.
9. **Saved.** A tick, the reference in large type, Add next household (place kept), and Done.
10. **Failure wording.** The low-space sheet; the "phone is full" error state on Review.
11. **Toolchain check line and timing output.** The emulator job prints the timing marks to the run summary.
12. **Wording, tests, documents.**

## Files and modules

- `apps/mobile/src/screens/home/` (minimal Home), `screens/collection/` (`consent.tsx`, `place.tsx`, `household.tsx`, `review.tsx`, `saved.tsx`, the route files).
- `apps/mobile/src/services/collection/` (`flow.ts`, `fixed-form.ts`, `hard-checks.ts`, `timing.ts`), `services/places/` (`fixed-places.json`, `index.ts`).
- `apps/mobile/src/i18n/en.json`, `kn.json`; Maestro flows and screenshot flows beside S04's.
- `tools/synthetic/`: fixture `phase1-households-20` (seeded).

## Database changes

**Server.** None.

**Phone.** No table change; the structure version stays 1. `phone_status` gains the key `last_place` (the four place IDs). Every record made here carries form version 1 and byte format 1. In its bytes: `consent` is `{"at": the time of the first answer, "notice_version": 1}`, because Phase 1 records carry consent notice version 1 (S10 later loads notice version 1 with the same meaning); `persons` is an empty list and `respondent` is absent, because the members step is not asked; `location` is `{"reason": "rule_off"}`; `flags` is empty; `at_home` is `yes` for At their home and `no` for Somewhere else (PA-39); an optional question left blank is present with `null`.

## API changes

None.

## UI and UX

Screens use the scaffold and components of S04. All work fully offline (W). The step header reads "Step 1 of 4" to "Step 4 of 4" until S12 adds the members step.

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Home (minimal) | After the gates | Shape of the count line | "No families yet" with Add household | Quiet strip; everything works | "Could not read this phone's records. Nothing is lost." with Try again | The count |
| Where are you meeting this family? | Add household | None | Not applicable | Works | "Could not start a new family. Nothing was lost." with Try again | Moves to Consent notice |
| Consent notice | Where are you meeting this family? | Shape of the notice | Not applicable | Works | "Could not start a new family. Nothing was lost." with Try again | Moves to Place |
| Place | Consent | Shape of four rows | Remembered place absent: four empty pickers | Works | As above | Moves on |
| Household questions | Place | Shape of the questions | Not applicable | Works | A problem is shown beside its question, in words with an icon | Moves to Review |
| Review | Household questions | Shape of the rows | Not applicable | Works | "This phone is full. Your answers are kept as a draft. Free some space and try again." | Moves to Saved |
| Saved | Review | None | Not applicable | Works | Not applicable | Tick, reference, Add next household |

- Labels sit above fields. A required question says "required" in words. Next is always enabled; tapped with a problem, it scrolls to the first one.
- The mobile field opens the number keypad. The name fields accept any script with autocorrect off, and nothing is changed while the member types.
- Back, and the phone's own back, go to the previous step; from the first step they go to Home. Leaving never asks a question.
- Nothing is chosen in advance except the remembered place.
- The low-space sheet says how much space is left and that saved records are safe; it has one button, Continue. It never blocks collection.
- Wording keys under `home.*`, `meeting.*`, `consent.*`, `place.*`, `household.*`, `review.*`, `saved.*`, `space.*`. Option labels are keyed by option code.

## Security and privacy

- Enforce: Save goes only through the record store; no screen writes to storage or the network; nothing is sent anywhere in this stage.
- A family that does not agree leaves no row: no draft, no record, no name, no number.
- Never log or report an answer, a name or a number. Timing marks carry a label and milliseconds only.
- The fixed place list and every fixture are synthetic. Synthetic mobile numbers are not real allocated numbers.
- The app does not read location here, and never between households.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Fixed form against the code file | Jest | Every question and option code exists in `core-codes-v1.json` |
| Hard checks | Jest, table of 12 cases | Mandatory missing and a nine-digit or eleven-digit number block Next with the reason; valid input passes |
| Flow service | Jest on the Node adapter of S06 | Each answer is in the draft at once; reopening returns the same step and answers; decline leaves 0 rows |
| Bytes of a saved household | Jest, against S06's schema | Valid format 1; `consent.notice_version` 1 and `consent.at` set; `persons` empty; `at_home` as answered at the first question; an unanswered optional question present with `null`; `sub_community_other` absent unless Other |
| Typing | Component test with decomposed Kannada input | The field shows what was typed; the saved bytes are NFC and trimmed |
| Screens | Component tests | Five states; spoken names; every pressable at least 48 by 48 |
| Screenshot matrix | Emulator | Home, the four steps, Saved, the low-space sheet, the full-phone error |
| `core-form-offline-20` | Maestro on the emulator, aeroplane mode, fixture `phase1-households-20` | 20 saved; after a force-stop and an emulator restart the toolchain line reads 20 records, 20 hashes verified; Home says 20 |
| `kill-during-save` | Maestro with `adb` force-stop at a random moment after the Save tap, 100 runs | Each run ends with the saved record or the draft at Review; 0 half records |
| `double-tap-save` | Maestro, two taps within 100 milliseconds, 20 runs | 1 record each time |
| `decline` | Maestro | Back on Home; draft and record counts unchanged |
| `place-kept` | Maestro | The second household opens Place already filled; Change works |
| Low space and full phone | Jest and component tests with a fake `FileSystem` port and the `storage_full` error | The sheet appears below 50 MB and Continue goes on; a failed Save shows the error and the draft still holds every answer |
| Timing trend | Emulator job | The three marks are printed for 20 households |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The app is killed, or the battery dies, part-way through the form | The draft holds every answer given; Add household reopens it at its step |
| The app is killed during Save | The record is saved, or the draft is still at Review; never half |
| Save is tapped twice | One record; the second tap is ignored |
| The phone is nearly full | A sheet warns before the form opens; the member may continue |
| The phone is full at Save | The write fails cleanly; the draft is intact; the member is told |
| The family does not agree | Nothing is stored; the member is told so |
| A call or another app interrupts | Returning shows the same step with the same answers |
| The store cannot be opened | Home shows its error state; the encryption gate of S06 has already stopped a phone with no cipher, and has set aside a file that will not open and opened a fresh one (PA-47) |

## Acceptance criteria

- [A] With aeroplane mode on, 20 households are saved on the CI emulator; after a force-stop and an emulator restart, 20 records are present and 20 hashes verify.
- [A] The bytes of each saved household validate against the format 1 schema, with form version 1 and consent notice version 1.
- [A] 100 kills during Save leave 0 half-written records and lose 0 answers given before Review.
- [A] 20 double taps on Save produce 20 records, not 40.
- [A] The tick and reference appear only after `save` has resolved (asserted by a test that delays the store by 2 seconds).
- [A] After a decline, the database holds 0 drafts and 0 records for that family.
- [A] A missing mandatory answer and a mobile number that is not ten digits each block Next, with the reason beside the question in both languages.
- [A] The second household opens with the place of the first, and the reference counter rises by one.
- [A] Below 50 MB free the low-space sheet is shown before the form, and Continue opens the form.
- [A] When Save fails with `storage_full`, the error state is shown and the draft still holds every answer.
- [A] Home's count equals `countWaiting` after each of 20 saves.
- [A] The emulator job prints the three timing marks for 20 households (trend only; the reference phone decides).
- [A] Screen checklist for Home (minimal), Where are you meeting this family?, Consent notice, Place, Household questions, Review and Saved: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; works offline as the screen map says.
- [A] The consent notice shows Kannada first in both app languages.
- [F] On the reference phone, release build: Add household opens in under 1 second (median of 10).
- [F] On the reference phone, release build: a step changes in under a third of a second (median of 10).
- [F] On the reference phone, release build: Save completes in under 1 second (median of 10).
- [A] The first screen after Add household asks "Where are you meeting this family?" with nothing selected; of 2 test households, At their home saves `at_home` `yes` and Somewhere else saves `no`; Review shows no tick row (PA-39).

## Completion conditions

- No screen in this stage holds text, a colour or a size of its own, and none imports the storage layer.
- Every Kannada key added here is marked awaiting review in `tools/i18n`.
- The three [F] timings are entered in `docs/FIELD-VERIFICATION.md`; they are measured with the self-check screen that S09 builds.

## Documentation updates

- [screen-map.md](../architecture/screen-map.md): confirm "S07 fixed" on Consent notice, Place, Household questions, Review and Saved; note the minimal Home that S18 replaces.
- `.claude/rules/forms-collection.md`: the flow service is the only caller of the record store from collection screens; the 50 MB default.
- `docs/data-dictionary.md`: the `phone_status` key `last_place`.
- `docs/FIELD-VERIFICATION.md`: the three [F] rows.

## Handoff

- **S09** receives records to send, the minimal Home on which it puts Sync now, the timing marks its self-check screen shows, and the fixture `phase1-households-20`.
- **S10** receives the fact that Phase 1 records carry form version 1 with household questions only, and consent notice version 1.
- **S11 and S12** replace the fixed form description and screens with screens drawn from the definition, add the members step and make the header "of 5". The flow service, Review and Saved are kept and extended.
- **S13** replaces "reopen the one unfinished draft" with Resume or Start new, and adds the declined tally and discard. **S14** replaces the fixed place list. **S15** replaces the `rule_off` location reason.
- **S18** replaces the minimal Home.
- Stand-ins left in place: the fixed place list (S14; real lists before G1); placeholder notice wording and sub-community names (S10; final before G1); Kannada awaiting review (G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: the Part 7 household questions, with "Other" for sub-community; placeholder names and options until the form is frozen (before G1) |
| D3 | Input with stand-in: placeholder consent notice until the lawyer's view |
| D5 | Input with stand-in: a fixed synthetic place list until S14 and the real lists |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |
| OQ-11 | Default adopted: a decline stores nothing here; the per-village tally arrives in S13 |

## Master plan sections implemented

- Part 7: steps 1, 2, 3 and 5 and the screen after Save; core questions about the household; hard checks (two of them); "every answer is written to the phone's storage as it is given".
- Part 8: "Saving"; "Space"; failure cases: app crashes during Save, the phone is full.
- Part 5: Home (in its minimal form); collection screens Consent notice, Place, Household questions, Review, Saved; the five states.
- Part 11: the speed limits for Add household, a step change and Save (measured here as a trend, decided on the reference phone).
- Part 3: SY1, SY2, CO3 (part). Part 18, Stage 1: "the core form as fixed screens"; "Save".

## Progress notes

- [x] 1 Fixed form description
- [x] 2 Fixed place list
- [x] 3 Collection flow service
- [x] 4 Minimal Home
- [x] 5 Consent notice
- [x] 6 Place
- [x] 7 Household questions
- [x] 8 Review and Save
- [x] 9 Saved
- [x] 10 Failure wording
- [ ] 11 Toolchain check line and timing output (written, and tried on a phone that is played; no emulator has printed the marks yet)
- [x] 12 Wording, tests, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top; A15 is the meeting place, the last in the list. All run in a session on 2026-12-22: 1,862 tests of the app in 51 suites (`npx jest`, at 93441b2), 455 of the server and `tools/` (`uv run --locked pytest`, before the last repairs, which touch only the app); 0 failed, 0 skipped. `open` waits for an emulator in CI. "The phone" in these tests is a folder of real SQLite files on this computer.

- A1 | open | Not run on an emulator. The driver passes on a phone that is played, and fails on a household that Home does not count and on a record lost at the restart; Maestro 2.14.0 accepts every flow. The run that Maestro is given was also played once, by a reader that is not kept, on the whole app in Jest: 1,084 steps, 20 of 20 saved, each the same as the fixture, 0 drafts, in English and in Kannada | `tools/phone/form-flows <application id> <folder> core-form-offline-20`; `npx jest e2e/form` | c40f309 | none | 2026-12-22
- A2 | pass | 20 of 20 households valid, form 1 and notice 1, each answer as in the fixture; asked and left open is `null`, not asked is absent | `npx jest src/dev/fill/fill-form src/services/collection/flow` | 93441b2 | none | 2026-12-22
- A3 | open | Not run on an emulator. The driver finds a half record and a lost answer on the played phone, and fails when all its kills fall on one side of the write. Its steering is tested with the write from 120 ms before the tap to 2 seconds after it: more than 35 of 100 kills on each side, more than 60 within 50 ms of the write. S06's A4 stands under it: 203 kills of a process during Save, 0 half records | `tools/phone/form-flows <application id> <folder> kill-during-save`; `npx jest e2e/form src/services/record-store/kill` | c40f309 | none | 2026-12-22
- A4 | open | Not run on an emulator. In Jest two quick taps on Save give 1 record and leave its reference in sight, and Save is called once; 20 of 20 pairs on the flow alone give 1 record each | `tools/phone/form-flows <application id> <folder> double-tap-save`; `npx jest src/navigation/household src/services/collection/flow -t "taps"` | 93441b2 | none | 2026-12-22
- A5 | pass | With a store that answers after 2 seconds: no tick and no reference at 1.7 seconds, both at 2.1 | `npx jest src/navigation/household -t "shows the tick only"` | 93441b2 | none | 2026-12-22
- A6 | pass | 0 drafts and 0 records in 3 of 3 ways to a refusal (at once, after the second answer, with the whole form answered), each when the member leaves by the button and by Back; also after an erasure that failed at first | `npx jest src/navigation/household src/services/collection/flow -t "does not agree"` | 93441b2 | none | 2026-12-22
- A7 | pass | A missing choice, place, name and number, and numbers of 9 and 11 digits, hold Next with the reason beside the question, in 2 of 2 languages | `npx jest src/navigation/household -t "holds Next"`; `npx jest src/services/collection/hard-checks` | 93441b2 | none | 2026-12-22
- A8 | pass | The second form shows the village of the first, and Change works; references 0001 and 0002 | `npx jest src/navigation/household -t "place of the last"` | 93441b2 | none | 2026-12-22
- A9 | pass | Nothing at 50,000,000 bytes free, the warning at one byte less; with 31.9 MB the sheet stands before the form, and Continue opens it, once for each form | `npx jest src/navigation/household -t "little space"`; `npx jest src/services/collection/flow -t "50 MB"` | 93441b2 | none | 2026-12-22
- A10 | pass | The words for a full phone, 0 records, the draft with every answer; saved once there is space | `npx jest src/navigation/household -t "it is full"`; `npx jest src/services/collection/flow -t "phone in trouble"` | 93441b2 | none | 2026-12-22
- A11 | pass | Home's count equals `countWaiting` after 20 of 20 saves of 20 different households | `npx jest src/navigation/household -t "each of 20 saves"` | 93441b2 | none | 2026-12-22
- A12 | open | No emulator job has run. The driver writes the three lines to the run summary from the played phone, and fails when a mark was timed fewer than 20 times | `tools/phone/form-flows <application id> <folder> core-form-offline-20`; `npx jest e2e/form` | c40f309 | none | 2026-12-22
- A13 | open | In Jest: 39 states of the 7 screens and the low-space sheet in 16 cells each (both languages, both themes, three sizes, 200 percent): every text a key, every control named, every target 48 or more. A household goes from Home to its reference without a network, with 0 requests to the server. In a browser at 320 by 568, Kannada, Light: the same 39 states at Normal and at 200 percent, every count of the probe 0. The pictures wait for the emulator | `npx jest src/screens src/dev/capture`; `npx jest src/navigation/household -t "needs no network"`; `tools/i18n/check`; `tools/phone/screens phone` | 93441b2 | none | 2026-12-22
- A14 | pass | The six points in Kannada stand first in 2 of 2 app languages | `npx jest src/navigation/household -t "Kannada first"` | 93441b2 | none | 2026-12-22
- A15 | pass | Nothing chosen in advance; `yes` and `no` saved, 2 of 2; 0 tick rows on Review | `npx jest src/navigation/household -t "where the family is met"` | 93441b2 | none | 2026-12-22

Engineering choices made here, each open to change:

- **The refusal.** A No to being counted is never written down: a `null` replaces a yes from before. The second question then goes, Next reads "End without recording", and `forgetDeclined` erases the draft even when answers stand in it. Back out of the form does the same. A phone that cannot erase says so once before the member may leave. S13 puts the confirmed decline and the tally in its place.
- **One route.** The five pages and Saved are one route, and the flow says which stands. The phone's own back does what Back does; on Saved, Back does what Done does. After a failed Save, Back returns to Review; after an answer that could not be written, it leaves the form with the earlier answers kept.
- **The place.** The remembered place counts only when the member goes on from it with Next. While a new one is half chosen, the old one does not stand in for it: that was a fault, found and repaired with a test that failed first.
- **Double taps.** The second tap of a double tap never presses, answers or opens what has come in place of the first (`onceForTwo`). A button takes no tap on the same spot (100 points, Android's measure) within 400 ms of another: without that the second of two quick taps on Save pressed Done, and the reference was never seen. A row that answers or opens something takes none anywhere in that time. After a first answer the page brings the next question to the top at once, and in a browser, with two taps 150 ms apart, the second one answered that question in 17 of 21 household rows at 360 by 640 and 16 of 24 at 412 by 840; a Yes to being counted said Yes to being contacted; rows of Review changed an answer; the list of districts took one that nobody chose. Now none of 57 rows and none of 8 lists does.
- **An answer to another question within 400 ms** of the one before does not count either, though it may have been meant. It was aimed at the page as it stood before, and an answer that nobody gave is worse than one to give again. It is not lost in silence: the row stays without its mark, Next stops where an answer is required, and Review says "Not answered". Next right after an answer counts, unless the answer stood within 100 points of it. Rows to tick take every tap, for nothing moves there.
- **Typed text** is written down 1 second after the last key, or when its field is left. What is tapped is written at once.
- **While Save runs** Review takes no change: the answer would have changed under the tick.
- **Another member.** When somebody signs in, the open form is closed at once (`followMember`); its draft stays with its member. That can happen during any wait of the flow. So what is needed after a wait is read before it, and a form that opens, a step, a refusal or a Save that was under way shows nothing to whoever is here then.
- **Read aloud by itself.** React Native 0.88 has live regions on Android only. On an iPhone `AppText` announces a live text when it appears or changes, one after the other. Tested on a component; no iPhone has spoken it. A page that lies under another one speaks too when its own text changes, so the words that there is no network may be heard twice there.
- **Space.** A phone that does not say how much is left still collects.
- **Left to later stages:** "last used first" for the sub-community, the thank-you and the own count on Saved (S12; PA-39); the step header's help (S12, S50); Home without Sign in again in its top bar (S18).
- **Stand-ins:** the 26 sub-communities show as numbers (D4); the notice's wording and its phone number are placeholders (D3).
- Where are you meeting this family? shows the shape of a loading page for the milliseconds in which the draft opens. The table above says "None".
- **The flows on the emulator.** Twenty households go through the real screens in one run of Maestro, not one run each, because Maestro is slow to start. The kills and double taps go over `adb` on a form that a page of the test builds has filled in: Maestro cannot promise two taps within 100 ms, or a kill at a chosen moment. `place-kept` is a part of `core-form-offline-20`, 19 times over. A pair of taps slower than 100 ms is not counted, and must still give one record.
- The kill is `am force-stop`, as the Tests table says, and its moment follows a staircase: sooner after a saved record, later after a form that was kept.
- The answers of a question stand inside their group on Android only with `collapsable={false}`. Found by reading React Native's source: the flows would have pressed the Yes of another question.
- The time limit of the Android job is 120 minutes instead of 90, because these flows need an estimated 22 to 30.

An independent review of S06 and S07 found seven faults, and the work on S12 found the one in Save. Each was repaired in a commit of its own, with a test that failed before it:

| Fault | Commit |
| --- | --- |
| A stop while a failed change of the file's structure was put back left the member's file out of reach (S06) | 2c99a78 |
| A folder that could not be read set a healthy file aside, or passed for a first run (S06) | df88eaa |
| A form that opened while another member signed in was shown to them | a59fd5d |
| An answer changed while Save ran was lost under the tick, and held up the next form | 459418d |
| A family that said No stayed on the phone when the member left by Back | def9d6b |
| The second tap of a double tap answered the next question | 30d9555 |
| A sign-in during Save made a record with every answer empty, and its draft was gone | 3709978 |
| VoiceOver said no problem, no trouble and no tick by itself (S04) | 5fb4189 |

Tests that pressed a row right after another now use `tap`, a press after 400 ms, because that is what a row takes. None of them checks less. The household tests take about a third of the time they took (21 s for 68 s on a busy machine, the longest 1.6 s for 3.7 s); a test that begins at Review gets there through the flow, and one test types letter by letter.

What the session saw, in a browser like S04's and not on a phone, in Kannada, Light, at Normal and at 200 percent, on 360 points and then, with the repairs in it, on 320 by 568. Every count of the probe was 0. The five points are in this order: right screen; nothing overlapping or hidden; every glyph drawn; main button visible; wording as this stage says.

| Screen | Normal | 200 percent |
| --- | --- | --- |
| Home (minimal) | pass, pass, pass, pass, pass | the same |
| Where are you meeting this family? | pass, pass, pass, pass, pass | the same |
| Consent notice | pass, pass, pass, pass, pass | the same |
| Place | pass, pass, pass, pass, pass, after a repair: the village's name stood twice on its card | the same |
| Household questions | pass, pass, pass, pass, pass, after a repair: the questions stood so close that an answer seemed to belong to the next one | the same |
| Review | pass, pass, pass, pass, pass | the same |
| Saved | pass, pass, pass, pass, pass | the same |
| Little space left (sheet) | pass, pass, pass, pass, pass | the same |

This does not replace the look at the emulator's pictures (A13), which waits for CI.

One fault was open when the stage was joined, and is repaired (DEF-11). The strip that says there is no network was fixed under the top bar (S04's `Screen`), and at 200 percent it takes five lines. On 320 by 568 it left 106 points for a page of the form, 58 for Home (none since S09 gave it a second button) and none for Saved, whose reference could then not be seen. The strip is now the first thing of what scrolls, and Saved opens below it. In a browser that leaves 362 points for a page of the form, 184 for Home and 232 for Saved, and the reference is seen. The matrix has a cell for it: the small phone, offline, at 200 percent. No phone has shown it yet.

For the speed on the reference phone (S12, S21): each typed letter draws the whole household page anew, 49 rows. In a browser on this busy machine a letter took 23 ms (the middle one of 20), and 81 ms with the processor slowed six times. Rows that are drawn only when their own question changes would spare that. Not measured on a phone.

Session log (newest first):

- 2026-12-22: the eight faults above repaired; the whole suite again.
- 2026-12-22: activities 11 and 12, with the results above. A1, A3, A4, A12 and the pictures of A13 wait for an emulator in CI.
- 2026-12-22: updated for PA-47 (owner's decisions of 2026-12-22): the row for a store that cannot be opened follows S06.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): meeting-place question asked first; it replaces the Review tick. One criterion appended; the screen checklist criterion names the new screen.
