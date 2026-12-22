# S21. Upgrade safety, low-cost phone speed and Phase 2 acceptance

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** An app update is proven never to harm what a phone holds. The speed, size and memory limits for low-cost phones are measured by CI on the emulator and can be measured by a person on the reference phone in minutes. One layout holds from a small phone to a tablet. Every line of the plan's Stage 2 list has a named proof, and the Phase 2 build is tagged and kept for later upgrade tests.

**Why.** "The app is updated with records waiting" is a row of the Part 8 failure table, and every released version must upload for the whole census (SY8). The limits of Part 11 are a confirmed requirement (LA4), as is one adaptive layout (LA3). Part 18 lists what Stage 2 must prove; PA-01 splits that list into what CI proves now and what people prove before gate G1.

Requirement codes delivered here: LA3, LA4, SY8.

## Scope

**In scope.**

- The upgrade proof from the archived Phase 1 build, with drafts, waiting records and sent records, every hash compared; a failed structure change; a kill during the change.
- The phone schema version and the byte-format version as two build constants with a lock, and a command that compares them with a released build's.
- Measuring tools on the self-check screen and a nightly emulator job: four timings, memory over a long sitting, download size, idle work, battery.
- The speed work that the measurements call for.
- The adaptive layout checked at three window sizes.
- The soak test: headless, on the emulator, and as a script for a real phone.
- The phase-gate run: every suite of S09 to S20 on one build, the failure-table check, practice with reminders, screenshot blocking and the duplicate warnings together.
- The accessibility pass of the collection flow by script, and the protocols people run: device set, usability trial, accessibility by ear, outdoor check.
- The Phase 2 acceptance record, and the tagged Phase 2 build with its request fixtures.

**Out of scope.**

- The migration runner itself: S06. The sync engine and its tier 1 and tier 2 tests: S16, S17.
- The release job, signing, the build archive, the size gate on release builds: S29.
- Upgrades from every archived build, the soak and device protocol repeated: S53.
- The second usability round: S54. Real iPhones, the iPad and VoiceOver on a device: S57.
- Server load: S51. The lost-phone and switched-off rows of the failure table: S26, S27.
- The committee's form freeze: a people's input for gate G1 (D4), not part of this stage.

## Dependencies and inputs

**Earlier stages.**

- [S14](S14-place-lists-pickers.md): the bundled places database at realistic size (about 30,000 rows) and the pickers, timed here.
- [S15](S15-location-duplicate-warnings.md): Off, Try and Required; both duplicate warnings; the collection flow complete.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): app lock, reminders, guarded sign-out, screenshot blocking, verified here together with practice.
- [S20](S20-practice-mode.md): the practice store and its exclusion tests.

Reached through those (each TESTED before this stage starts; not extra dependencies): S01 (emulator and simulator jobs, variants), S04 (the adaptive layout primitive, the screenshot harness), S06 (migration runner and its test-only fault switch), S09 (the archived Phase 1 build, its request fixtures, the recorder, the self-check screen, the fault harness), S10 (form versions, the test-group flag), S12 and S13 (the flow), S16 and S17 (the engine, the fault suites, the failure-table list and map), S18 (self-check seeding, Home, My entries).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The reference phone (Part 11) | The emulator trend; the [F] rows wait for a person |
| The device set of at least eight (Part 16, test 7) | Emulator and iPhone simulator for tiers 1 and 2; the device protocol is written and waits |
| Five to eight older members and a facilitator | The usability protocol is written; S12's trained-tester benchmark stands until the trial |
| A native reader's check of the collection wording (OQ-16) | Wording marked awaiting review; the trial records wording problems |
| The frozen form (D4); real place lists (D5) | Form version 1 with placeholder names; the synthetic list of realistic size |
| A test server that real phones can reach (D14) | The compose stack with fault switches on a laptop on the same Wi-Fi |
| The permanent application ID and signing key (OQ-22) | Placeholder ID; the upgrade job re-signs both builds with the run's key |

## Read first

- [test-strategy.md](../architecture/test-strategy.md): all of it; section 4 fixes the meaning of each limit.
- [sync-protocol.md](../architecture/sync-protocol.md): section 9 ("Also defined"), sections 12 and 13. [security.md](../architecture/security.md): section 5.
- [data-model.md](../architecture/data-model.md): sections 8 and 9. [release-and-operations.md](../architecture/release-and-operations.md): sections 1, 2 and 5.
- [design-system.md](../architecture/design-system.md): sections 2, 3, 9, 10.
- `docs/decisions/0016-low-cost-phone-limits.md`, `0024`, `0029`. `.claude/rules/offline-sync.md`, `mobile-app.md`, `tests-ci.md`, `ui-i18n.md`.

## Implementation activities

1. **Version constants and the lock.** `apps/mobile/src/storage/versions.ts` holds `PHONE_SCHEMA_VERSION` and `RECORD_BYTE_FORMAT_VERSION`, the only place either number is written; the migration runner and the serialiser read them. `schema.lock.json` beside it records both numbers, a hash of the ordered migration list and a hash of the byte-format test vectors. `tools/phone-schema/check-lock` fails CI when a migration or a vector changes without its number rising and the lock renewed. Each build writes both numbers into its build information file.
2. **Compare with a released build.** `check-lock --compare <build information file>` fails when either constant differs from that build's. It answers the release checklist's line "phone-schema or byte-format change (yes or no)" (S29). Every app change ships as a store build (PA-46).
3. **Store manifest.** The self-check screen of test builds prints, for every record, its ID, revision numbers and hashes, for every draft its ID and a hash of its answers, and the counts per state. IDs and hashes only.
4. **Upgrade test.** `tools/upgrade-test/` on the emulator: install the archived Phase 1 build; seed fixture `upgrade-seed` (3 drafts, 12 waiting records, 5 sent); take the proof; install this build over it; compare. The archived build can still talk to the test server, because every kept build uses the one fixed, test-only receipt key pair and certificate authority of S09, which this job's server uses too (PA-49). The Phase 1 build prints no manifest, so its proof comes from outside it: the harness server answers one batch with `try_later(busy)` and the recorder keeps the 12 record IDs and hashes; the 5 sent records are on the server; the drafts hold the answers the flow typed.
5. **Failed and interrupted change.** The same upgrade with the runner's fault switch failing half-way, and again with the app killed during the change. A leftover practice file is present in both.
6. **Measuring tools.** On the self-check screen: the four timings, each the median of 10, with 500 records stored and the full place list; a "long sitting" script that walks the real screens through 200 households and reads memory at 20 and at 200; the battery level before and after 50 households; "seed 2,000". `tools/perf/` runs them nightly on the emulator, keeps the figures, and warns when one is more than 20 percent slower than `baseline.json`. The bundle tool reports the download size for each ARM target.
7. **Speed work.** Measure first. For each limit, name the three slowest spans, fix, measure again. Likely levers (engineering defaults): start the first sync run after Home has drawn; open the places database at the first picker; memoise step rows; index the Home counts; release form state at Saved. Never: a record cache in memory, background work, or a weaker flush before the tick.
8. **Idle check.** A test hook counts timers and requests while Home sits idle for 10 minutes, and lists the registered background tasks.
9. **Adaptive layout.** The screenshot matrix gains three window sizes, 320 by 568, 412 by 915 and 800 by 1280, for the collection flow, Home, My entries and Sync details, with layout assertions.
10. **Soak.** Tier 1: 2,000 households made offline, the store closed and reopened every 100, then sent through a shaping wrapper on the network interface (50 kbit/s, 1 second, 5 percent loss). Nightly on the emulator: 2,000 seeded, 3 force-stops, the slowest network profile.
11. **Phase-gate run.** On one commit: every suite of S09 to S20 on the Android emulator and the iPhone simulator; the failure-table check; the flows `offline-day` and `practice-full`; S10's form-version flow; S15's three location flows; the Phase 1 fixture replay.
12. **Accessibility pass.** The script checks of design-system section 9 over every collection screen, both languages, both themes, at Extra large.
13. **Protocols for people**, in `docs/test-records/phase-2/`: `device-protocol.md` (per device: self-check, 20 households offline, kill during Save 5 times and during upload 10 times, network cut and switched, server error after commit, the same batch twice, resend after a restore, clock changed, sign-in expired mid-batch, storage nearly full, restart, upgrade from Phase 1; the tablet adds the layout step), `usability-trial.md`, `accessibility-by-ear.md`, `outdoor-check.md`. Each is a numbered script with a result line per step.
14. **Phase 2 build and record.** Tag `phase-2`; build the preview variant in release configuration with S09's fixed test-only keys (PA-49); record its request fixtures and checksums; keep them as a CI release asset until S29's archive takes them. Write `acceptance.md` with one result line per row of the trace table below.

## Files and modules

- `apps/mobile/src/storage/versions.ts`, `schema.lock.json`; the self-check screen; any screen or service the speed and layout work touches.
- `tools/phone-schema/`, `tools/upgrade-test/`, `tools/perf/`, `tools/soak/`, the shaping wrapper in `tools/fault-injection/`.
- Maestro flows `offline-day`, `practice-full`, `upgrade-seed`; the nightly workflow in `.github/workflows/`.
- `docs/test-records/phase-2/` (four protocols, `acceptance.md`).

## Database changes

**Server.** None.

**Phone.** No table changes. The schema version and the byte-format version keep the values earlier stages reached; from here each is written in one file and locked. An upgrade that finds an older practice file recreates it (S20).

## API changes

None.

## UI and UX

No release screen is added. The self-check screen, in test builds only, gains the manifest and the measuring items. Speed and layout fixes may touch any Phase 2 screen; each touched screen keeps its checklist and is re-run in the matrix.

Layout rules checked here (design-system section 3): the form stays in a centred column no wider than S04's primitive allows; buttons keep their height on a tablet; at 320 by 568 with the keyboard open the main button is fully visible; nothing is clipped in Kannada at Extra large.

## Security and privacy

- Enforce: proofs and manifests hold IDs and hashes only. No test copies a phone database off a phone, and nothing exports records to files.
- Device tests and the usability trial use synthetic families printed on cards, synthetic member accounts and a server that holds synthetic data only. No participant's own number is entered; the facilitator reads the stand-in code by the operator command.
- Trial notes record a participant number, an age band, the time and the mistakes. No names, no photographs, no recordings.
- The kept Phase 2 build is signed with a CI key and contains no secret.
- Never log: anything new. The timing and memory figures carry no record content.

## Tests

- **Unit (Jest).** The constants are the only source of both numbers; lock hashing; manifest contents (no field beyond IDs, numbers, hashes).
- **Tool tests.** `check-lock` on three seeded faults; the trend job on a seeded 300 millisecond delay; the shaping wrapper's rate, delay and loss.
- **Emulator.** `upgrade-seed` (clean, failed half-way, killed 20 times); `offline-day`; `practice-full`; long sitting; idle check; nightly soak; the three window sizes.
- **Tier 1.** The headless soak; the Phase 1 fixture replay; the failure-table check (the list beside the suite against the table of Part 8).
- **iPhone simulator.** Tier 1, the Maestro fault flows and the layout sizes.
- **Accessibility script** over the 12 collection screens of the screen map.
- Fixtures: `upgrade-seed`, `entries-mixed` and `five-saved-two-drafts` (S18, S19), `practice-family-5` (S20), `soak-2000`, all from the synthetic generator with fixed seeds.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A structure change fails half-way | The copy is restored, every hash is verified, waiting records still upload, the next start tries again |
| The app is killed during the change | The next start finds the copy and completes or restores; the manifest is unchanged |
| Too little free space to copy the file | The change does not start; the app keeps uploading and asks for space (S06) |
| A new build changes the schema or the byte format | The lock check fails until the number rises; the build ships only with the upgrade test passed |
| Emulator timings are noisy | The trend only warns; the reference phone decides |
| A limit is missed on the reference phone | The [F] row fails and opens a fix: severity 2 if missed by a wide margin (more than double), otherwise 3 |
| The poor link drops in the middle of a batch | Records stay Saved, the batch halves, nothing is doubled |
| One device fails one protocol step | Model, system version and step are recorded; the fix is rated; that step is run again |
| An older member cannot finish the task | Recorded as a finding about the app, with a severity; never as a failure of the person |

## Acceptance criteria

- [A] C1. After the upgrade from the Phase 1 build with `upgrade-seed`, both builds using S09's fixed test-only keys (PA-49), the manifest matches the proof for 17 of 17 records with 0 hash differences, and 3 of 3 drafts reopen with every typed answer.
- [A] C2. The 12 waiting records then upload to a server on the same fixed keys; the server's own hash equals the pre-upgrade hash for 12 of 12; none is stored twice; the 5 earlier receipts still verify.
- [A] C3. With the change failed half-way (1 run) and with the app killed during it (20 runs), the manifest is unchanged every time, the 12 records upload, and a later start completes the change.
- [A] C4. The Phase 1 request fixtures replay against the current server with 0 failures, and a record made on form version 1 is accepted, not held, after version 2 reaches the test group.
- [A] C5. `check-lock` fails on a seeded migration change, a seeded vector change and a build information file with different constants (3 of 3), and passes on the committed tree.
- [A] C6. The nightly emulator job records the four timings and warns on the seeded 300 millisecond delay.
- [A] C7. The download size is 40 MB or less for each of the two ARM targets, as the bundle tool reports.
- [A] C8. On the emulator, memory after 200 households in one sitting is within 10 percent of memory after 20.
- [A] C9. Exactly one background task is registered; in 10 idle minutes on Home no timer fires except the reminder plan, and 0 requests are made.
- [A] C10. At the three window sizes, in Kannada at Extra large, the four layout rules hold on every screen in the matrix, with 0 clipped texts.
- [A] C11. Headless soak: 2,000 households, the store reopened 20 times, the poor connection: the server holds 2,000 submissions with 2,000 distinct IDs and 0 hash differences, the ledger chain verifies and the reconciliation balances.
- [A] C12. Emulator soak: after 3 force-stops, all 2,000 seeded records are Sent, the waiting count is 0 and the server holds 2,000.
- [A] C13. The full sync failure suite passes on this build: tiers 1 and 2 on the Android emulator, tier 1 and the fault flows on the iPhone simulator; the failure-table check finds a named passing test for 13 of 13 rows in scope.
- [A] C14. `offline-day`: in aeroplane mode from a cold start, with no unlock asked before collecting (PA-36), 50 households, 2 drafts, 1 change and 3 force-stops; when network returns, 50 of 50 are Sent and none twice.
- [A] C15. Off, Try and Required behave as S15 states in 3 of 3 flows with the emulator's location; Required with no reading asks for a reason, saves and flags the record.
- [A] C16. `practice-full`: after 20 practice families the server holds 0 of them, no reminder is posted at 24 or 48 hours, no duplicate warning in real mode names one, 0 "already counted?" requests were made, and, on S19's CI-only build of the preview variant with `SCREEN_PROTECTION` on (PA-49), the secure flag is off in practice and on straight after.
- [A] C17. After a guarded sign-out with 12 waiting records and a new sign-in, 12 of 12 upload with equal hashes; the sign-out screen shows the removal sentence in both languages; a reinstalled app starts empty.
- [A] C18. The accessibility script passes on 12 of 12 collection screens in both languages and both themes at Extra large: every control named, reading order top to bottom, contrast 4.5 to 1 or better, targets 48 by 48 or more.
- [A] C19. Screen checklist for every screen changed here: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named; targets 48 by 48; offline as the screen map says.
- [A] C20. On the tagged commit every suite of S09 to S20 passes with 0 failures on the Android emulator and the iPhone simulator; the Phase 2 build, its checksums and request fixtures are kept; `acceptance.md` has a line for every row of the trace table.
- [F] C21. On the reference phone, a release build of the preview variant (the production variant has no self-check screen, S29), 500 records stored: the app opens in under 3 seconds, Add household in under 1 second, a step changes in under a third of a second, Save completes in under 1 second (each a median of 10 on the self-check screen).
- [F] C22. On the reference phone the long sitting shows memory after 200 households within 10 percent of memory after 20, and the battery drop over 50 households is written down.
- [F] C23. On the reference phone, an upgrade from the Phase 1 build with 3 drafts and 12 waiting records keeps all 15; the 12 upload and the server's hashes equal the manifest's.
- [F] C24. The device protocol passes on every Android phone and the Android tablet of the device set, each step recorded with model and system version, with no record lost or doubled; the tablet shows the form in a centred column. The iPhones and the iPad follow in S57. Gate G1 (the plan's Stage 2 is accepted only when the sync failure suite passes on every phone in the device set).
- [F] C25. On the reference phone, 2,000 households seeded offline across 3 restarts all arrive over a throttled link, none twice.
- [F] C26. Five to eight older members who rarely use apps, in Kannada, after one demonstration: sign in, enrol a family of five, find unsent records, sync. Times and mistakes are recorded; the median time for the family of five is under 10 minutes. That median is the bar; 5 to 8 minutes is the practised figure, not the bar (PA-39).
- [F] C27. Every problem found in the trial is listed with a severity and a decision; those rated 1 or 2 are fixed and checked again before gate G1.
- [F] C28. By ear, TalkBack reads every control of the collection flow in order, with the phone set to Kannada and again set to English; on the iPhone simulator, Accessibility Inspector lists the same controls in the same order with their labels in both languages. VoiceOver, which the simulator does not run, is checked by ear on a real iPhone in S57.
- [F] C29. In direct sunlight, Light theme, on the reference phone, the consent notice, a choice list, the members list, Review and the Saved reference are read without shading the screen (5 of 5).
- [F] C30. On a physical phone in the test group a new form version arrives at the next open and a record saved before it is accepted; outdoors under Try a reading and its accuracy are stored; indoors under Required with location off the reason is asked and the record saves.
- [F] C31. Gate G1, before the form is frozen: ten older volunteers each enter two practice families on the reference phone and are timed; the median per family is under 10 minutes; and for every family the three preset answers (gender from the relation, "lives here", who is answering) are checked against what the family said, with every mismatch recorded (PA-39).

**Where each line of the plan's Stage 2 is proven.** Class F rows are in FIELD-VERIFICATION under gate G1.

| Plan line (Part 18, Stage 2) | Class | Proven by |
| --- | --- | --- |
| Implements: the form from a versioned definition, with conditions and checks | A | S10, S11; C4, C20 |
| Implements: household and member entry, drafts, review, the saved screen | A, F | S12, S13; C14, C20; C26 |
| Implements: place lists and pickers | A | S14; C20 |
| Implements: location with its rule | A, F | S15; C15; C30 |
| Implements: the on-phone duplicate warning | A | S15; C16, C20 |
| Implements: app lock; nudges | A, F | S19; C14, C16; S19's field rows |
| Implements: the full sync engine (batches, retries, Secured, trimming, check-ins) | A | S16, S17; C11 to C13 |
| Implements: My entries and sync details | A | S18; C20 |
| Implements: the speed work for low-cost phones | A, F | C6 to C9; C21, C22 |
| Implements: the listed requirement codes | A | The stage that names each code: S10 to S19 and this stage; EN8 is completed in S25 and S28, CO1 for every role in S23, CO2 in S28 (OQ-01) |
| Delivers: a build usable for a full day with no network on a low-cost phone | A, F | C14, C20; C21, C22 |
| Tests: the full sync failure suite | A, F | C13; C24 |
| Tests: the soak test | A, F | C11, C12; C25 |
| Tests: the upgrade test from the Stage 1 build | A, F | C1 to C3; C23 |
| Tests: the device set | F | C24 |
| Tests: usability with five to eight older members | F | C26, C27 |
| Tests: accessibility | A, F | C18; C28, C29 |
| Tests: speed on the reference phone | A (trend), F | C6; C21 |
| Failure: crash during a form; crash during Save; phone restarts or battery dies | A | S13, S07, S16; C13, C14 |
| Failure: network drops; same batch twice; server down; reply lost after commit; wrong clock | A | S16; C13 |
| Failure: the database is restored to an earlier point | A | S17; C13 |
| Failure: the app is updated with records waiting | A, F | C1 to C3; C23 |
| Failure: the phone is full | A | S06, S13; C13 |
| Failure: the member signs out; the app is uninstalled or its data cleared | A | S19; C17 |
| Accepted: the sync failure suite passes on every phone in the device set | F | C24 (emulator and simulator: C13) |
| Accepted: 2,000 households entered offline all arrive | A, F | C11, C12; C25 |
| Accepted: an older first-time user enrols a family of five in under 10 minutes | F | C26; C31 |
| Accepted: a new form version arrives; an old-version record is still accepted | A, F | C4; C30 |
| Accepted: Off, Try and Required behave as written | A, F | C15; C30 |
| Accepted: an upgrade from the Stage 1 build keeps drafts and waiting records | A, F | C1, C2; C23 |
| Accepted: every speed limit in Part 11 is met on the reference phone | F | C21 (size C7; memory C8, C22) |
| Before moving on: the committee signs the form as frozen | Input | Gate G1 input (D4); not a completion condition |
| Before moving on: the usability problems found are fixed | F | C27 |

## Completion conditions

- No test of an earlier stage was weakened, skipped or deleted by the speed work.
- The emulator baseline is committed, and the measured figures are in `acceptance.md` with the CI run of each.
- The four protocols exist and name the self-check items they use.
- "The committee signs the form as frozen" and the trial itself are not conditions for TESTED; they are rows for gate G1.

## Documentation updates

- `docs/decisions/0029`: the lock. `docs/decisions/0016`: the measuring method and the baseline.
- `docs/architecture/test-strategy.md`: the nightly jobs added here. `docs/data-dictionary.md`: the two constants in the phone section.
- `.claude/rules/tests-ci.md`: the real upgrade, soak and performance commands. `.claude/rules/offline-sync.md`: a phone migration renews the lock.
- `docs/FIELD-VERIFICATION.md`: the ten [F] rows. OpenAPI snapshot and screen map: no change.

## Handoff

- S29 receives the upgrade test, the two constants in the build information file, `check-lock --compare`, the Phase 2 build with fixtures, and the size and speed definitions.
- S53 receives the soak tools, the device protocol and the upgrade test, and repeats them over every archived build and the full device set. S57 runs the protocol on iPhones and the iPad.
- S31 takes the acceptance record into the pilot's readiness list. S32 records the phone models and slowest timings of pilot members with the same self-check items.
- S54 runs the second usability round with `usability-trial.md`. S50 uses the trial's findings for Help.
- Stand-ins left: the emulator trend in place of the reference phone, the written protocols in place of people (gate G1); placeholder ID and CI key (S29, OQ-22).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: form version 1; the committee's freeze is an input before G1, not a completion condition |
| D5 | Input with stand-in: timings use the synthetic place list of realistic size; real lists before G1 |
| D13 | Default adopted: Try everywhere, as C15 and C30 check |
| D14 | Input with stand-in: the compose stack on a laptop serves the device tests until a hosted test environment exists |
| OQ-16 | Input with stand-in: collection wording awaiting a native reader before G1; the trial records wording problems |
| OQ-22 | Owner decision before gate G1: the permanent ID; until then both builds are re-signed with the run's key |
| OQ-27 | Closed by the owner (PA-46): no over-the-air updates, so no publish guard |

## Master plan sections implemented

- Part 18, Stage 2: Tests, Failure scenarios, Accepted when, Before moving on (the trace table above).
- Part 8: the failure case "the app is updated with records waiting"; old versions keep uploading.
- Part 11: built for low-cost phones (speed limits, size, a long day, idle work); app updates never change the phone database without the full upgrade tests.
- Part 16: tests 4, 5, 6, 7, 10, 11 and 15. Part 6: text scaling and the accessibility standard on the collection flow. Part 5: screen sizes.
- Part 3: LA3, LA4, SY8.

## Progress notes

- [ ] 1 Version constants and the lock
- [ ] 2 Compare with a released build
- [ ] 3 Store manifest
- [ ] 4 Upgrade test
- [ ] 5 Failed and interrupted change
- [ ] 6 Measuring tools
- [ ] 7 Speed work
- [ ] 8 Idle check
- [ ] 9 Adaptive layout
- [ ] 10 Soak
- [ ] 11 Phase-gate run
- [ ] 12 Accessibility pass
- [ ] 13 Protocols for people
- [ ] 14 Phase 2 build and record
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): kept builds use fixed test keys; protection tested on a preview build.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): the publish-guard specification removed; the lock compares a build with a released one.
- 2026-12-21, planning session, no code: updated for PA-36, PA-39 (owner's decisions of 2026-12-21): 10-minute bar, 5 to 8 practised; timed trial; no unlock. C14 and C26 rewritten in place; C31 appended.
