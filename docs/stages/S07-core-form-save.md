# S07. The fixed core form and Save

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IN PROGRESS.** Begun 2026-12-22. S06 is IMPLEMENTED and lacks only CI capacity, so this stage may start (ROADMAP rule 5).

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
- [ ] 4 Minimal Home
- [ ] 5 Consent notice
- [ ] 6 Place
- [ ] 7 Household questions
- [ ] 8 Review and Save
- [ ] 9 Saved
- [ ] 10 Failure wording
- [ ] 11 Toolchain check line and timing output
- [ ] 12 Wording, tests, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-47 (owner's decisions of 2026-12-22): the row for a store that cannot be opened follows S06.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): meeting-place question asked first; it replaces the Review tick. One criterion appended; the screen checklist criterion names the new screen.
