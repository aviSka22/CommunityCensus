# S20. Practice mode

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member opens Practice from the profile row, enrols make-believe families through the real collection flow, and sees on every screen that it is practice. Nothing entered there is a record. It lives in a separate file on the phone, is never queued, sent, counted or listed, and practice ends with the flow or an app restart.

**Why.** Sanchalakas are trained in 90 minutes by enrolling two practice families, and "a practice mode lets a new member enrol make-believe families that never reach the register" (Part 19, Training). The plan placed it in Stage 5; PA-05 moves it before the pilot build, because the pilot trains members first and a practice family entered as a real one would be a permanent register row before withdrawal exists (audits REL-12, UX-06, TRB-10).

Requirement codes delivered here: none; supports the training of Part 19.

## Scope

**In scope.**

- The Practice screen, reached from the profile row on Home through the Settings list.
- A practice session: a value held in memory only, so it is always off after an app restart.
- A practice store: one separate encrypted file per member with its own key, used through the same record-store code, emptied when a session starts and when it ends.
- The collection flow shown under a practice context: the same screens, a banner on every one, and a Saved screen that shows no household reference.
- The exclusions, each with a test: the sync queue, My entries, every count on Home, the duplicate checks in real mode, the online "already counted?" check, the declined tally, the household reference counter, reminders, the check-in, the sign-out counts.
- The "practice active" value that lifts screenshot blocking on practice screens.
- A build rule that keeps the practice module out of sync, read-model, reminder and network code.

**Out of scope.**

- The Help topics, the link from Help to Practice, the three rules, training material: S50.
- The phase-gate run of the exclusions under the soak and upgrade tests, and with S15 and S19 together: S21.
- Training sessions with members: S32 (pilot) and the people's work listed in S50.
- Pretend sending, pretend receipts, or any server knowledge of practice: no stage. The plan has none; the practice Saved screen says in words what a real family would do next.

## Dependencies and inputs

**Earlier stages.**

- [S13](S13-drafts-consent-resume.md): the complete collection flow (consent, the declined screen, drafts, resume, discard), the draft and `declined_tally` tables, crash safety of a form.
- [S18](S18-home-my-entries-settings-shell.md): the Settings row registry (the Practice row), the read models in `services/entries/` that must never see a practice row, Home and My entries.
- [S15](S15-location-duplicate-warnings.md): the duplicate warnings and location step, which the practice provider replaces with no-ops.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): screenshot protection and the reminders, both switched off under the practice provider.

Reached through those (each TESTED before this stage starts; not extra dependencies): S04 (the scaffold's practice slot, the banner component, the screenshot harness), S05 (member, start-up gates), S06 (the encrypted store behind a storage interface, key handling, backup exclusion, the free-space check), S07 (Save, the household reference), S10 to S12 (form definitions, engine, entry screens), S14 (place pickers), S16 (sync engine and its triggers), S17 (the check-in report).

S21 depends on this stage, S15 and S19 and proves them together.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Kannada wording by a native writer (OQ-16) | Written in the session, marked awaiting review in `tools/i18n` |
| A physical phone, for the two [F] rows | The CI emulator and the iPhone simulator |
| Make-believe families for trainers to read out | Fixture `practice-family-5` from the synthetic generator; printed cards are S50's |

## Read first

- [data-model.md](../architecture/data-model.md): section 8 ("Practice mode uses its own separate file, and nothing in it is a record").
- [security.md](../architecture/security.md): section 5 (what never deletes a database; the screenshot exemption).
- [sync-protocol.md](../architecture/sync-protocol.md): sections 1, 2, 6 (triggers) and the check-in in section 4.
- [design-system.md](../architecture/design-system.md): sections 4 (scaffold slots, banner), 5, 8, 10. [screen-map.md](../architecture/screen-map.md): Settings, Collection.
- [system-overview.md](../architecture/system-overview.md): section 2. `.claude/rules/offline-sync.md`, `mobile-app.md`, `ui-i18n.md`, `forms-collection.md`, `privacy-and-data.md`.

## Implementation activities

1. **Collection context.** In `services/collection-context/`, one provider that hands the collection screens what they use today: the record store, the declined-tally writer, the online duplicate helper of S15, and a `practice` flag. The real provider wraps the existing services with no change of behaviour; the suites of S12, S13, S16 and S18 must pass untouched.
2. **Practice store.** In `services/practice/`: a store over the file `practice-<member id>.db` in the database folder, encrypted like the member's file, with its own 32-byte random key in the secure store. It is created at the current structure by the same table-creation code and holds rows only in `draft`, `record`, `revision`, `declined_tally` and its own counter in `phone_status`. It does not go through the migration runner: a missing key, an unreadable file or an older structure means the file and its key are removed and made again.
3. **Empty and recreate, fenced.** `emptyPractice()` and `recreatePractice()` take no path. They build the practice file name themselves and refuse to act if that name is not the practice name. This is the only code in the app that may delete a database, and it cannot name a member's file.
4. **Practice session.** `services/practice/session`: `practiceActive` and a count of families this session, in memory only. `start()` empties the file and switches on; `finish()` and `leave()` empty it and switch off. At app start the value is off and a leftover file is not read.
5. **Practice screen and route group.** `screens/practice/`: the Practice screen, and the collection screens mounted under the practice provider. Back from the first step returns to the Practice screen and ends the session. Add the Practice row to the Settings registry.
6. **Banner and the practice Saved screen.** The scaffold's practice slot shows the banner whenever the context flag is on. The Saved screen has a practice form: no household reference, the practice sentences, and the buttons Practise another family (place kept) and Finish practice.
7. **Exclusions by construction.** The practice store is never given to the sync engine, the read models, the check-in report, the reminder plan or the sign-out counts. It carries its own type, which those inputs refuse at compile time, and an import rule fails the build if code under `services/sync/`, `services/entries/`, `services/reminders/` or `network/` imports `services/practice/`.
8. **Exclusions by switch.** Under the practice provider: Save counts in the practice file, with a fixed practice code in place of the device code, so the member's `ref_counter` (S06) is never read or raised; the online duplicate helper is the no-op; a declined answer writes only to the practice file; a practice Save is not a sync trigger. The on-phone duplicate checks read the practice file only.
9. **Screenshot blocking.** Export `practiceActive`, and make S19's protection off on screens under the practice provider: practice data is make-believe, and the training stills of S50 are taken there.
10. **Self-check line** (test builds only): practice file present or absent, its row count, and the session value.
11. **Wording, flows and documents.** Keys in both language files; Maestro and screenshot flows; the documents under Documentation updates.

## Files and modules

- `apps/mobile/src/services/collection-context/`, `services/practice/` (store, session).
- `apps/mobile/src/screens/practice/`, the Practice row in `screens/settings/`, the practice form of Saved in `screens/collection/`.
- `apps/mobile/src/i18n/en.json`, `kn.json`; the import-rule configuration set up in S01.
- Maestro and screenshot flows beside those of S04; fixture `practice-family-5` in `tools/synthetic/`; a practice case in the tier 1 generator under `tools/fault-injection/`.

## Database changes

**Server.** None. No table, column or setting knows about practice.

**Phone.** The member's database is unchanged; the phone schema version is unchanged. One new file per member, `practice-<member id>.db`, with the same tables as data-model section 8, of which `receipt`, `sync_attempt` and `inbox_item` always stay empty and `phone_status` holds only the file's own counter. It sits in the database folder of S06. One new secure-store entry per member, the practice key. The file is excluded from phone backup and device transfer like every database file (S06).

## API changes

None. Practice makes no request and no route accepts practice data. The OpenAPI snapshot is unchanged.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Practice | Profile row on Home, then the Practice row; Help (S50) | Shape while the file is prepared | Not applicable: the screen is the explanation and the Start practice button | Works | "Practice could not start. Your real families are not affected." with Try again | After Finish: "Practice finished. Nothing was sent or counted.", with the count of practice families |
| The collection screens, under practice | Start practice | As the real screens | As the real screens | Works | As the real screens | The practice Saved screen |

- **Practice screen.** Three sentences: what practice is; that nothing is sent or counted; that real families are added with Add household on Home. One main button, Start practice.
- **Banner**, on every screen of the flow: one fixed icon and the words "Practice. Nothing here is sent or counted." It uses the banner component with the information colour job; no new colour or size is added. It wraps at large text and is never cut.
- **Practice Saved screen.** A tick; "Practice family saved. It was not sent and is not counted."; no household reference; "If this was a real family, enter it again with Add household."
- **No tab bar** inside the flow. Add household on Home never opens practice, and no real screen shows the banner.
- **Leaving** asks no question: the practice draft is dropped, because it is not a record.
- **App lock.** Nothing locks while a practice form is open, as for a real one (PA-36). An app restart opens Home, not practice. A practice form follows the same steps as a real one, the meeting-place question first (PA-39).
- Wording keys under `practice.*`. The glossary word for the banner is fixed in both languages.

## Security and privacy

- Enforce: no practice row can reach the server, by type, by import rule and by test. Nothing about practice is sent: no count, no flag, no diagnostic field.
- A member may type a real family into practice by mistake. So the file is encrypted, kept out of backups, and emptied at the start and the end of every session.
- The practice file is the one database the app may delete or recreate. The member's file, its key, drafts and the upload credential are never touched by this code (security.md section 5).
- Screenshots are allowed on practice screens so training material can be made; the banner is in every such picture. Real record screens stay blocked.
- Never log or report: any practice answer. Error reports from practice screens carry the screen name and an error code only.
- Never store: the session value; a practice row in the member's database.

## Tests

- **Unit (Jest).** Session moves (start, another, finish, leave, restart); the fenced functions refuse any other name; recreate on a missing key, an unreadable file and an older structure; a practice Save leaves the member's `ref_counter` alone; a compile-time test that the sync engine and the read models refuse the practice store's type.
- **Build rule.** A seeded import of `services/practice/` from `services/sync/` fails the lint job.
- **Tier 1, headless, real server.** 20 practice saves beside 5 real saves: batch items, check-in body and server rows compared. A property test over random real saves, practice saves, edits, faults and syncs.
- **Component.** The banner on every route under the practice provider, and on none outside it; five states of the Practice screen; spoken names; targets.
- **Maestro, emulator and iPhone simulator.** `practice-20` (20 families, network on); `practice-kill` (force-stop at step 3, fixture `five-saved-two-drafts` intact by hash); `practice-declined` (3 declines); `practice-offline` (aeroplane mode, family of five); `practice-then-real` (a real household reusing a practice mobile number); `practice-two-members` (fixture `two-members-one-phone`).
- **Tier 2, nightly.** The secure window flag on the same screens in and out of practice; clock moved 24 and 48 hours with only practice families held; storage nearly full.
- **Screenshot matrix** for the Practice screen, the practice Saved screen and each collection screen with the banner.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A member enters a real family while in practice | The banner on every step and the Saved screen both say it was not sent or counted, and say to enter it again with Add household |
| A member in real mode thinks it is practice | No banner; the Saved screen shows the household reference |
| The app is killed during practice | Practice is over at the next start. The leftover file is not read and is emptied at the next Start practice. Real drafts and records are untouched. |
| The practice key is missing or the file is unreadable | The file is made again and practice starts. No `key_absent` or `file_unreadable` event is reported at check-in. |
| The phone is nearly full | The same warning as before a real form. A failed write ends practice with the error state; real data is intact. |
| Sign-in expired, or no network | Practice works in full |
| The minimum app version blocks new collection | Practice stays available (engineering default: it collects nothing) |
| A sync run starts during practice | It sends the member's real records as usual and never opens the practice file |
| A second member signs in on the phone | They get their own practice file; the first member's is not opened |

## Acceptance criteria

- [A] After 20 practice families with the network on (`practice-20`), the server holds 0 new submissions and 0 new ledger entries, no batch request carried a practice ID, and Home says "All sent".
- [A] The tier 1 property test finds, in 1,000 random sequences, no case where the waiting count or the server's submissions differ from the real saves alone, and 0 practice IDs on the server.
- [A] A practice Save starts no sync run (0 runs triggered by 20 practice saves).
- [A] After 20 practice families, My entries shows 0 of them under every chip, the own count and the needs-attention line are unchanged, and Add household offers no practice draft to resume.
- [A] The check-in body after practice has the same counts per state as before it, and after 3 practice declines the member's `declined_tally` rows are identical.
- [A] The member's `ref_counter` is the same before and after 20 practice saves; the practice Saved screen shows no reference; the next real household takes the next number with no gap.
- [A] A real household that reuses a practice family's mobile number raises no "already used on this phone" warning; the same practice family entered twice in one session raises it.
- [A] Under the practice provider the online duplicate helper is the no-op: 0 requests leave the phone because of 20 practice families.
- [A] After a force-stop at step 3 of a practice form, the app opens on Home with no banner, the session value is off, no practice draft is offered anywhere, and all 5 saved records and 2 drafts of the fixture have identical hashes.
- [A] After a kill with 3 practice families held, the next Start practice begins with 0 rows.
- [A] Across 100 start and finish cycles and one forced recreate, the member's database file, its key and every record hash are unchanged, and the fenced functions refuse a member database name (unit).
- [A] With the practice key removed, and with the file made unreadable, Start practice succeeds, and the check-in reports no `key_absent` or `file_unreadable` event.
- [A] The seeded import violation fails the build, and the type test shows the sync engine and the read models refuse the practice store.
- [A] With 0 real records waiting and 5 practice families held, the waiting queries return 0 after 24 and 48 hours, and no reminder is scheduled and no Home banner shows.
- [A] On S19's CI-only build of the preview variant with `SCREEN_PROTECTION` on, on the CI emulator (PA-49), the secure flag is absent on every screen under the practice provider and present on Review in real mode straight after Finish practice.
- [A] Guarded sign-out after a practice session names 0 families and 0 drafts from practice.
- [A] With two members on one phone, each has their own practice file, and neither session opens the other's.
- [A] In aeroplane mode, and with the sign-in expired, a practice family of five is completed from Start practice to Finish practice.
- [A] The banner shows on every screen of the practice flow, with its icon and words, in both languages, at Extra large and at 200 percent with nothing clipped; no screen outside practice shows it.
- [A] Screen checklist for the Practice screen and the practice Saved screen: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; works offline as the screen map says.
- [A] The OpenAPI snapshot and the member database's schema version are unchanged by this stage.
- [F] On the reference phone in aeroplane mode, a person enrols 2 practice families; after reconnecting, the server shows 0 new households and Home says "All sent".
- [F] On a real Android phone with a production-variant build, a screenshot taken during practice succeeds and shows the banner, and a screenshot of a real Review screen taken straight after is refused or blank.

## Completion conditions

- The suites of S12, S13, S16, S17 and S18 pass unchanged after the collection-context change; no test was weakened.
- The exclusion list is written once, in `.claude/rules/offline-sync.md`, with the name of the test that proves each line.
- Every Kannada key added here is marked awaiting review in `tools/i18n`.

## Documentation updates

- `docs/architecture/screen-map.md`: confirm the Practice row and its entry; note the practice form of Saved.
- `docs/architecture/data-model.md` section 8 and `security.md` section 5: the practice file's name, its own key, and that it alone may be emptied or recreated.
- `docs/data-dictionary.md`: the practice file in the phone section. OpenAPI snapshot: no change.
- `.claude/rules/offline-sync.md`: the exclusion list; "practice rows are not records". `.claude/rules/mobile-app.md`: the collection context is the only way a collection screen reaches a store.
- `docs/FIELD-VERIFICATION.md`: the two [F] rows.

## Handoff

- S21 receives the exclusion tests and runs them in the soak and upgrade tests (a leftover practice file must change nothing), and proves the S15 warnings, the S19 reminders and screenshot blocking together with practice.
- S15's online duplicate helper reaches the collection flow through the collection context; the practice provider replaces it with a no-op, so no practice entry is checked against the server.
- S29: the practice file is outside the release checks on the phone database, because it is recreated, never migrated (no publish guard exists, PA-46).
- S31 and S32: the pilot build contains practice, and pilot training uses it.
- S50 adds the Help link to the Practice screen, shows the three rules after Finish practice, and makes its stills and video shot lists from practice screens.
- Stand-ins left: Kannada awaiting review (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |
| OQ-11 | Default adopted: a practice decline adds nothing to the declined tally |
| OQ-21 | Default adopted: draft discard is for real drafts; a practice draft is dropped without a question because it is not a record |

## Master plan sections implemented

- Part 19, Training: "A practice mode lets a new member enrol make-believe families that never reach the register"; the sanchalaka session, "enrol two practice families".
- Part 18, Stage 5, Implements: "practice mode" (moved to Phase 2 by PA-05).
- Part 8: nothing here weakens "the app never deletes an unsent record"; practice rows are kept apart so that rule and the counts stay true. Part 9, phone storage: screenshots blocked on record screens, with practice exempt (security.md section 5).
- Part 5: the profile row as the way in; one main action per screen; five states.

## Progress notes

- [ ] 1 Collection context
- [ ] 2 Practice store
- [ ] 3 Empty and recreate, fenced
- [ ] 4 Practice session
- [ ] 5 Practice screen and route group
- [ ] 6 Banner and the practice Saved screen
- [ ] 7 Exclusions by construction
- [ ] 8 Exclusions by switch
- [ ] 9 Screenshot blocking
- [ ] 10 Self-check line
- [ ] 11 Wording, flows and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): screen protection tested on a preview build; S15 helper named.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): no publish guard; practice file outside release checks.
- 2026-12-21, planning session, no code: updated for PA-36, PA-39 (owner's decisions of 2026-12-21): no lock during a practice form; practice follows the new flow.
