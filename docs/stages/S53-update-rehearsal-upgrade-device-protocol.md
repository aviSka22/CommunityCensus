# S53. Update rehearsal, upgrade tests and the device protocol

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One release candidate is proven safe for what phones already hold. It installs over every archived build, directly and in a chain, with every hash, draft and receipt intact. A staged over-the-air update is taken through the whole written procedure, halted and rolled back, with nothing lost. The soak test and the sync fault suite pass again on the hardened build with every Phase 3 to 5 feature switched on. A device protocol exists that a person runs on the device set in minutes per phone, with its numbers arriving on the test server. What these tests find is fixed.

**Why.** "An update never harms what a phone holds" (Part 16, test 6: from every released version, every release). Part 18, Stage 5, is accepted only when "a staged over-the-air update reaches the pilot group, is rolled back, and nothing is lost", and its tests name upgrades from every earlier build and the device set. Tests 4, 5 and 7 are due again in this stage. An uninstall destroys unsent records, so an update that fails must never push a member towards one.

Requirement codes delivered here: none; supports SY3, SY6 and SY8 (Part 16 tests 4, 5, 6 and 7).

## Scope

**In scope.**

- The upgrade matrix: every build in `ops/release/builds.json` to the candidate, directly and as a chain, on the Android emulator and, for builds that have one, the iPhone simulator.
- State carried across an upgrade: records in every state, drafts, receipts, the PIN and step-up secret, settings, inbox items, the practice database, a second member's file, a member file that could not be opened (kept as OQ-28's answer leaves it), the demonstration folder.
- An interrupted upgrade, and an older build installed over a newer database.
- Server compatibility for old builds: migrations from every released schema, and the fixture replay.
- The over-the-air rehearsal: publish to the pilot group, promote by shares, halt, roll back, publish again; with awkward phone states.
- The soak test and the sync fault suite, tiers 1 and 2, on the candidate.
- The device protocol for Phase 5 and self-check results sent to the test server under a run code.
- Fixes and speed work arising from these.

**Out of scope.**

- Load and server timings: S51. Security tests: S52.
- The second usability round, the release candidate's full gate record, store listing and the go-live checklist: [S54](S54-android-release-readiness-go-live.md).
- iPhones and the iPad in the device set, VoiceOver, and the sync suite on real iPhones: [S57](S57-iphone-complete-release-acceptance.md).
- The pipeline, the publish job, the guard and the stand-in update server: S29 (used, not changed). The procedure "a bad app release": S46.
- New features.

## Dependencies and inputs

**Earlier stages.**

- [S29](S29-release-build-pipeline.md): the archive and `builds.json`; the release job and its upgrade step; the stand-in update server and the update-test build; the publish job and `publish-guard`; `ops/runbooks/ota-update.md` and `release-app.md`.
- [S50](S50-in-app-help-training.md): Help in the build, so the candidate has its final offline content and size; the training lessons that the device protocol's steps follow.
- [S51](S51-load-performance-testing.md): the performance fixes are in the candidate; the hosted test environment's use for [X] runs; server sizing settled.

Reached through those (not extra dependencies): S21 (`tools/upgrade-test/`, `tools/soak/`, `tools/perf/`, the store manifest on the self-check screen, the Phase 2 device protocol, fixtures `upgrade-seed` and `soak-2000`); S06 (the migration runner and its test-only fault switch); S09, S16 and S17 (the fault suites and server fault switches); S30 (the diagnostics route, the canary); S31 (the pilot build in the archive, the demonstration profile); S44 (the restore and resend case).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The device set of at least eight (Part 16, test 7), chosen with the pilot's phone list if the pilot has run | The CI emulator and iPhone simulator; the protocol is written and waits | G2 |
| The pilot group's real phones on the pilot channel | Two emulator installs, one flagged as pilot by the server | G2 |
| The hosted update service with the real signing key (OQ-27) | The stand-in update server of S29 | G2 |
| A Play internal track holding the candidate (D2) | The upgrade job re-signing both builds with the run's key | G2 |
| The reference phone, and a person to run the protocol | The emulator; the self-check screen's scripted steps | G2 |
| Hosted test environment (D14) | The compose stack | G2 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 2, 3 and 5. [test-strategy.md](../architecture/test-strategy.md) sections 2, 4, 5 and 6.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 8 to 13. [security.md](../architecture/security.md) sections 5 and 7. [data-model.md](../architecture/data-model.md) sections 8 and 9.
- ADR-0024, ADR-0029, ADR-0018. Rules: `.claude/rules/offline-sync.md`, `mobile-app.md`, `tests-ci.md`, `ops.md`.
- Master plan Part 8 (the failure table), Part 16 (tests 4 to 7), Part 18 (Stage 5).

## Implementation activities

1. **Candidate.** `tools/release/cut` makes the candidate tag; the release job of S29 runs on it. Every test below names this build.
2. **Seed flows for old builds.** For each archived build, a Maestro flow kept beside its entry in the archive that drives that build to a known state. An old build seeds only what it knows. The newest pilot build seeds fixture `upgrade-seed-full`: 3 drafts at different steps, 12 waiting records, 5 Received, 3 Held, 4 Secured, 2 Trimmed, 1 record with `change_not_sent`, a PIN, the three settings, 4 inbox items, 2 of them opened (read state is kept on the phone only: PA-30), 5 practice families, a second member's file with 2 waiting records, 1 member file that could not be opened (in place or set aside, as OQ-28's answer leaves it), and a demonstration sign-in with 2 records.
3. **Matrix runner.** Extend `tools/upgrade-test/` (S21) to read `builds.json` and run, for every build: seed, take the store manifest, install the candidate over it, compare. Then one chain run: oldest build, each later build in order, the candidate. A new archived build joins the matrix with no change to the runner.
4. **After-upgrade behaviour.** In each run, after the comparison: unlock with the old PIN and no OTP; open each draft at its step; run a sync and check that the seeded waiting records reach the server with the hashes the old build made; check the second member's records arrive on the upload credential.
5. **Interrupted and backward cases.** Kill the migration half-way 20 times with S06's fault switch. Install the previous archived build over the candidate's database with the emulator's downgrade install: it must write nothing and show Update required. Install the candidate again and compare.
6. **iPhone simulator.** The same matrix for every build that has an archived simulator build, including the keychain case: the app container removed and the build installed again asks for an OTP and keeps nothing stale.
7. **Server side.** The migration test from every released schema with data, as a non-superuser (S02's pattern), for every schema in the index. The fixture replay of every archived build against the candidate server.
8. **Over-the-air rehearsal**, `tools/release/ota-rehearsal`: it follows `ota-update.md` step by step against the stand-in server, with the real publish job and guard. The update is a real wording fix: one Kannada sentence changed. Order: pilot channel; main channel at 10, 50, then 100; a halt at 50; a roll-back to the embedded code; a corrected update published again. The one-day waits of the runbook are skipped by a rehearsal flag that the guard refuses for a production channel.
9. **Awkward states during the rehearsal.** A form open; a sync run in progress; the phone offline when the update is published; the download cut 5 times; free space under the 50 MB limit; the app locked; the demonstration profile active.
10. **Pilot-group report**, `ops/release/ota-rehearsal-report`: from check-ins alone, for each flagged phone, the update ID and the count of records in each state. The server keeps only each phone's latest report (PA-32), so the command is run at three moments, before the update is published, while it is live and after the roll-back; each run writes its snapshot into the rehearsal record, and the last run compares the three. It is how the field check is read.
11. **Soak on the candidate.** S21's headless and emulator soak with the later features on: check-ins with inbox items and the status list, 5 in 100 records answered Held, a new form version published mid-run, the secured marker and seven days of server time so trimming runs.
12. **Fault suite on the candidate.** Tiers 1 and 2 in full. The list kept beside the suite is checked against the Part 8 failure table, which now includes a lost phone and a switched-off member.
13. **Self-check results.** In test builds the self-check screen takes a run code and posts each step's result to the diagnostics route as a `selfcheck` event. `ops/device-set/report --run <code>` prints one row per device and step.
14. **Device protocol**, `docs/test-records/phase-5/device-protocol.md`, and the other three protocols of this phase's field rows (pilot-group update, reference-phone soak, real-phone upgrade).
15. **Fixes.** Each finding is rated by severity, fixed, and its test run again on a new candidate. Results go in `docs/test-records/phase-5/`.

## Files and modules

- `tools/upgrade-test/` (matrix runner, seed flows per build), `tools/release/ota-rehearsal`, `tools/soak/`, `tools/fault-injection/` (failure-table check).
- `apps/mobile/` self-check screen (test builds only) and `services/diagnostics/` (the `selfcheck` kind); any screen or service a fix touches.
- `server/app/core/observability/` (accepting `selfcheck` outside live), `server/migrations/`, `server/tests/`.
- `ops/release/ota-rehearsal-report`, `ops/device-set/report`, `.github/workflows/` (`upgrade-matrix.yml`, `ota-rehearsal.yml`, the nightly soak).
- `docs/test-records/phase-5/` (four protocols, `acceptance.md`).

## Database changes

**Server.** `diagnostic_event` (S30), additive: the allowed values of `kind` gain `selfcheck`; one new nullable column `run_code` (text, 12 at most, capital letters and digits). Index on (`run_code`, `received_at`) where `run_code` is not null. The data dictionary is updated in the same commit.

**Phone.** None. The phone schema version and the byte-format version are unchanged; if a fix needs a phone database change, it goes through the migration runner and this matrix again.

## API changes

No new route.

| Change | Detail |
| --- | --- |
| `POST /v1/diagnostics` (S30), kind `selfcheck` | New optional field `run_code`. `code` is the step name from a fixed list; `detail` holds `value_ms` or `pass` (0 or 1). Accepted only when the server's environment is not live; on live the event is dropped and counted in `dropped_fields`. Sent only by development and preview builds. Repeat key unchanged (`event_id`). |
| `ops/device-set/report`, `ops/release/ota-rehearsal-report` | Commands in the server image, not routes. Each prints counts and IDs only and writes one audit entry, actor type "named technical person". |

## UI and UX

No release screen is added or changed. The self-check screen, in test builds only, gains a Device protocol section: a run code field, the scripted steps with their numbers, and a pass or fail mark for each step a person does by hand. It uses the design system's components and both language files. The build checks of S29 prove it is absent from the production variant. A fix may touch any screen; each touched screen passes the screen checklist of design-system section 10 again in the screenshot matrix.

## Security and privacy

- An upgrade, an update or a roll-back never deletes, overwrites or recreates a database, and never asks a member to uninstall. Stored records are never part of what is rolled back.
- The update rehearsal publishes only through the publish job, signed, with a second person as approver. The rehearsal flag is refused for a production channel.
- Seed data is synthetic. The upgrade matrix runs on emulators and the test environment only. The field checks on real phones use preview builds against test, or read live check-in counts, which hold numbers and IDs.
- `selfcheck` events hold step names and numbers. They are never accepted on live.
- The older-build-over-newer case must write nothing: an app that finds a newer structure than it knows asks for an update (security.md section 5).
- The canary of S30 runs over every workflow here.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Upgrade matrix, direct | Emulator, `upgrade-matrix.yml`, every build in the index | Manifest equal; drafts reopen; PIN unlocks; waiting records arrive |
| Upgrade chain | Emulator | The same after every step of the chain |
| Carried state | Emulator, `upgrade-seed-full` from the pilot build | Seven kinds of state present and unchanged |
| Interrupted migration | Emulator, fault switch, 20 kills | The copy is restored each time; the final manifest is equal |
| Older build over newer database | Emulator | 0 writes; Update required; candidate restores full use |
| iPhone simulator matrix | Simulator on the macOS runner | As the Android matrix, plus the keychain case |
| Server migrations and replay | pytest; fixture replay | Every schema reaches head; 0 replay failures |
| Over-the-air rehearsal | Two emulator installs, stand-in server | Each step reaches only whom it should; manifests equal at 6 checkpoints |
| Awkward states | Emulator | As the criteria |
| Soak | Tier 1 headless; emulator nightly | 2,000 arrive once each; trimming completes |
| Fault suite | Tiers 1 and 2 | 0 lost, 0 doubled; every failure-table row has a named test |
| Self-check results | Interface and emulator | Rows arrive on test; dropped on live |

Fixtures: `upgrade-seed-full`, the per-build seed flows, `soak-2000` (S21), `ota-wording-fix` (the one-sentence update and its corrected version), all synthetic with fixed seeds.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| A hash differs after an upgrade | Severity 1 finding. The candidate is not released. The migration is fixed and the whole matrix runs again. |
| The migration is killed or the phone is full | The runner restores the copy; the old data is readable; the app asks for space and tries again later |
| An older build is installed over newer data | It writes nothing and asks for an update |
| An update is published while a form is open or a sync is running | It is applied only when no form is open or at the next cold start; the run finishes first |
| The update download is cut or space is short | The app keeps the code it has. No partial update runs. Collection continues. |
| A bad update reaches the pilot group | Halt, roll back to the embedded code, publish a corrected update. Records, drafts and receipts are untouched. |
| An archived build cannot be installed on the current emulator image | The job fails loudly; the image that build needs is pinned for that row. The build is never dropped from the matrix. |
| One device fails one protocol step | Model, system version and step are recorded; the fix is rated; that step is run again |
| The device set is not yet in hand | The stage is TESTED on the emulator and simulator; the [F] rows wait under G2 |

## Acceptance criteria

- [A] Direct upgrade from every build in the index to the candidate (the number of builds is recorded, at least 3): 0 hash differences, every draft reopens with every typed answer, the old PIN unlocks with no OTP asked, and every seeded waiting record reaches the server with its original hash.
- [A] Chain upgrade from the oldest build through every later build to the candidate: 0 differences after each step.
- [A] From the pilot build with `upgrade-seed-full`, all seven kinds of carried state are present and unchanged: records in every state, the 4 inbox items with their read state (2 opened, 2 not), the three settings, the 5 practice families, the second member's file, the kept file that could not be opened (same checksum), the demonstration folder (7 of 7).
- [A] After that upgrade the second member's 2 waiting records arrive on the upload credential and are Held, and the 2 opened inbox items still show as read, with 0 requests carrying read state (PA-30).
- [A] With the migration killed half-way 20 times, the copy is restored 20 of 20 times and the final manifest equals the seed.
- [A] The previous build installed over the candidate's database makes 0 writes and shows Update required; with the candidate installed again the manifest is identical.
- [A] iPhone simulator: upgrade from every archived simulator build with 0 differences, and after the app container is removed the build asks for an OTP and ignores the old PIN.
- [A] The server migration test passes from every released schema, as a non-superuser, and the fixture replay of every archived build has 0 failures.
- [A] Over-the-air rehearsal: the pilot-flagged install runs the update within two cold starts while the other does not; at 100 both do and show the changed sentence; after the halt at 50 no further install takes it; after roll-back both run the embedded code and show the old sentence; the corrected update then installs. Manifests are identical at all 6 checkpoints.
- [A] The update is held back correctly in each awkward state: form open, sync running, offline at publish, download cut 5 times, free space under 50 MB, app locked, demonstration profile (7 of 7), with 0 records lost or doubled and every draft intact.
- [A] The rehearsal flag is refused for a production channel, and an update carrying a phone migration is refused by the guard (2 of 2).
- [A] Headless soak on the candidate: 2,000 households, the store reopened 20 times, the poor connection, a form version published mid-run and 5 in 100 answered Held: the server holds 2,000 submissions with 2,000 distinct IDs and 0 hash differences, the chain verifies and reconciliation balances.
- [A] After the secured marker and seven days of server time, all 2,000 are Trimmed on the phone, each with its receipt and summary kept.
- [A] Emulator soak: after 3 force-stops all seeded records are Sent and the waiting count is 0; the long-sitting memory check of S21 passes over 200 households.
- [A] Sync fault suite, tiers 1 and 2, on the candidate: 0 lost and 0 doubled; every row of the Part 8 failure table has a named test, and the count of rows equals the count of tests.
- [A] With a run code, self-check steps posted from a preview build arrive on the test stack and `ops/device-set/report` prints one row per device and step; a live configuration drops the same events (1 of 1); the production artefact holds no self-check screen.
- [A] `ops/release/ota-rehearsal-report`, run before publishing, while live and after the roll-back, prints for each flagged phone of the fixture equal state counts before and after, and each run writes 1 audit entry (3 of 3).
- [A] The canary of S30 finds 0 marked values over the three workflows.
- [A] The device protocol names at least eight device classes and every step has a pass mark that is a number or yes or no (checked by script).
- [X] The rehearsal passes on the hosted update service with the real signing key, on the preview pilot channel, with publish, share, halt and roll-back; or, if the plan tier is not taken (OQ-27), the same rehearsal passes for wording served from the census server. Stand-in: the stand-in server. Runbook: `ota-update.md`.
- [X] The candidate, uploaded to a Play internal track, updates a phone that holds the pilot build from the closed track, with its waiting records and drafts intact. Stand-in: the upgrade job with one signing key. Runbook: `release-app.md`, part A.
- [F] A staged update reaches at least 5 real phones of the pilot group, is rolled back, and the report shows equal state counts before and after for every one of them.
- [F] The device protocol passes on every Android phone and the Android tablet of the device set, each step recorded with model and system version, with no record lost or doubled. The iPhones and the iPad follow in S57.
- [F] On the reference phone, the soak script enters 2,000 households offline across restarts and all 2,000 arrive over a poor connection; with 2,000 records stored the four timings of Part 11 are within their limits.
- [F] On a real phone holding the pilot build with at least 10 waiting records and 2 drafts, the candidate installs over it; all are present and the 10 are sent.

## Completion conditions

- `docs/test-records/phase-5/acceptance.md` lists the Part 18, Stage 5 items this stage carries, each with its class and criterion: tests "upgrades from every earlier build" and "the device set"; accepted when "a staged over-the-air update reaches the pilot group, is rolled back, and nothing is lost"; failure scenario "a bad release"; "fixes from testing, speed work".
- Every finding of severity 1 or 2 is fixed and its test has passed on a new candidate. Each severity 3 finding has an owner and a release.
- The matrix workflow is part of the release job, so every later release repeats it (Part 16: "every release").

## Documentation updates

- `docs/data-dictionary.md` (`diagnostic_event`: `selfcheck`, `run_code`). The OpenAPI snapshot (one optional field).
- `ops/runbooks/ota-update.md` (what the rehearsal changed, the report command). `docs/release-checklist.md` (the matrix and the chain as named lines).
- `.claude/rules/tests-ci.md` and `offline-sync.md`: the real matrix, rehearsal and soak commands; "a new archived build needs a seed flow".
- `docs/FIELD-VERIFICATION.md`: the two [X] and four [F] rows. `docs/test-records/phase-5/`.

## Handoff

- **S54** receives the candidate that passed, the matrix as a release-gate step, the rehearsal record for the go-live checklist, and the device results.
- **S57** receives the device protocol and the simulator matrix for its iPhone and iPad rows, and runs the matrix again for the complete release.
- **M01** (platform upgrade during the count) runs this matrix before its release. **C01** relies on old builds still uploading.
- Stand-ins left in place: the stand-in update server (hosted service, G2); two emulator installs for the pilot group (real phones, G2); the emulator for the device set (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-27 | Default adopted: signed updates are rehearsed. If the plan tier is not taken, code updates are off and the rehearsal covers wording served from the census server instead. |
| OQ-19 | Default adopted: the pilot group is flagged on the server and named by the check-in |
| D2 | Input with stand-in: a Play internal track for the store-signed upgrade check |
| D14 | Input with stand-in: the hosted test environment; the compose stack until then |
| OQ-28 | Owner decision before S06 is TESTED: the seed's unopenable file is kept the way S06's answer leaves it, in place or set aside; the criterion checks only that it is kept unchanged |

## Master plan sections implemented

- Part 16: test 4 (sync failure, every release), test 5 (soak, Stage 5), test 6 (upgrade from every released version), test 7 (device set, Stage 5); the release gate's upgrade test.
- Part 18, Stage 5: tests "upgrades from every earlier build" and "the device set"; accepted when the staged update is rolled back with nothing lost; failure scenario "a bad release"; "fixes from testing" and "speed work".
- Part 11: "App updates". Part 19: "Releases" (order, way back, old versions). Part 8: every released version can upload (SY8).

## Progress notes

- [ ] 1 Candidate; 2 seed flows; 3 matrix runner; 4 after-upgrade behaviour; 5 interrupted and backward cases
- [ ] 6 iPhone simulator; 7 server side; 8 over-the-air rehearsal; 9 awkward states; 10 pilot-group report
- [ ] 11 soak; 12 fault suite; 13 self-check results; 14 protocols; 15 fixes
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the seeded inbox items keep their read state on the phone; criteria 3 and 4 no longer send read marks (PA-30). The rehearsal report takes its own snapshots of the flagged phones' reports, because the server keeps only the latest (PA-32); its criterion is rewritten in place.
