# S09. Phone sender, fault harness and Phase 1 acceptance

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IN PROGRESS.** Begun 2026-12-22 in worktrees (PA-54). Open: the tag `phase-1` (activity 12), and with it A3, A4, A15 and A16. The phone run on a120032 is green with every job, and that commit is to get the tag. GitHub refused the tag from the build's environment (403), so it waits for the owner; the work goes on with S10 (ROADMAP rule 5).

## Goal and why it is needed

**Goal.** A minimal sender on the phone sends saved records in batches to S08's route and marks a record Received or Held only after the receipt passes every check of [sync-protocol.md](../architecture/sync-protocol.md) section 5. Sync now sits on the minimal Home. A fault harness runs the real record store and sender headless against the real server with fault switches, and the same failures are forced on the CI emulator. Every request this build makes is recorded as a fixture that CI replays from now on. A self-check screen in test builds lets a person clear the phase's field rows in minutes. The Phase 1 acceptance list is run, each item classed [A], [F] or [X], the receipt design is reviewed line by line, and the Phase 1 build is tagged and kept.

**Why.** "Save, send and verified receipt" is the riskiest path and is proven first (Part 17; Part 18, Stage 1). A record counts as synced only on a verified, signed receipt (SY5), and sending twice must be harmless (SY6). Upgrade tests and old-version replays later need this build and its real requests (test-strategy section 2). Phase 1 is accepted on the list of master plan Part 18, Stage 1, "Accepted when", and may move on only after the receipt review ("Before moving on").

Requirement codes delivered here: SY4 (first triggers: app opened, a record saved, Sync now), SY5, SY6 (phone side). Completes Phase 1's EN1, EN2, SY1 to SY6, QL1, LA1, LA2 as an acceptance record.

## Scope

**In scope.**
- The sender service (no React Native imports): one batch path, oldest first, up to 20; the section 5 checks; Received and Held stored with the receipt in one local transaction; the credential fallback of security section 4; one run at a time.
- Phone structure version 2: `sync_attempt` and four `phone_status` keys.
- The trusted receipt keys in each build (current and spare), from build configuration.
- Sync now and a sync status line on S07's minimal Home.
- Server fault switches and a test-only route to set them; the tier 1 harness and its named tests; the tier 2 emulator flows with automated kills (100 runs).
- The request recorder and the replay job.
- The self-check screen in development and preview builds.
- The Phase 1 acceptance run and record, the receipt review, the list of loss paths, the `phase-1` tag with its build assets.

**Out of scope.**
- The full engine: waits and retries, network-returned and background triggers, adaptive batch size, gzip, the stuck flag, every allowed and refused move tested, property tests, tier 2 clock and storage faults: [S16](S16-full-sync-engine.md).
- Check-in, epoch changes, the secured marker, trimming, resend: [S17](S17-checkins-secured-trim-reconciliation.md). Sending another member's records from a shared phone: S16.
- The store manifest on the self-check screen and the upgrade test from this build: [S21](S21-upgrade-speed-phase2-acceptance.md). The release pipeline and build archive: [S29](S29-release-build-pipeline.md).
- Home proper, Sync details: [S18](S18-home-my-entries-settings-shell.md). Alerts from fault signals: S30.

## Dependencies and inputs

**Earlier stages.**
- [S03](S03-deployable-package-backup-scripts.md): the compose stack the harness and the emulator talk to, the restore-and-verify script, `ops/smoke`.
- [S07](S07-core-form-save.md): saved records from the fixed form, the minimal Home, the flow service and its timing marks, fixture `phase1-households-20`.
- [S08](S08-sync-route-receipts-projector.md): `POST /v1/sync/batch`, the answers, the receipt vectors and signed text, `tools/keys/receipt-keypair`, the hook points for fault switches in `batch.py`.

Reached through them: S06 (record store, `readRevision`, `countWaiting`, the `receipt` table, the move table, the Node adapter, the migration runner, `verifyAllHashes`); S05 (network client, session store, upload credential, "Sign in again", `otp-peek`); S04 (components, screenshot harness); S02 (`verify_chain`, `verify_submissions`); S01 (the toolchain check screen and its Ed25519 library, emulator and simulator jobs).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The reference phone and a tester (Part 18 "Depends on") | The CI emulator and simulator; [F] rows for a person |
| A test server real phones can reach (D14) | The compose stack on a laptop on the same Wi-Fi, with fault switches |
| A real SMS for the tester's sign-in | The stand-in code read with `otp-peek`; the real SMS is S05's [X] row |
| Live receipt public keys (D6) | Keys made in each CI run, passed to the build; a kept build takes the fixed test-only pair of activity 12 (PA-49); the production list stays empty until G1 |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 3, 4, 5, 6, 9 and 13. [security.md](../architecture/security.md) sections 4 and 7. [test-strategy.md](../architecture/test-strategy.md) sections 1, 2 and 5.
- [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md), [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md), [ADR-0018](../decisions/0018-verification-classes-statuses-and-release-gates.md). `data/reference/receipt/README.md` (S08).
- `.claude/rules/offline-sync.md`, `tests-ci.md`, `mobile-app.md`, `ui-i18n.md`. Master plan Part 8 (successful sync, sending, failure cases), Part 18, Stage 1 (its table, from "Implements" to "Before moving on").

## Implementation activities

1. **Phone migration to structure version 2** through S06's runner: `sync_attempt`; `phone_status` keys `ledger_epoch` (absent means 1), `failed_receipts`, `last_sync_at`, `last_sync_result`.
2. **Trusted keys** `apps/mobile/src/services/sync/keys.ts`: a list of `{key_id, public_key}` from the build's configuration (`RECEIPT_PUBLIC_KEYS`), current and spare. Development and CI builds take the stack's pair, and a kept build the fixed test-only pair of activity 12; the production variant reads `apps/mobile/config/receipt-keys.production.json`, empty until G1.
3. **Receipt checks** `receipt-check.ts`: all of section 5, in this order: `record_id` is the record's own; `payload_hash` equals the stored hash of a retained revision and `rev` is that revision's number; the key ID is trusted and the Ed25519 signature verifies over S08's signed text; `ledger_epoch` is the phone's (S17 adds the floor rule for an older epoch, sync-protocol section 5; a newer one fails until the phone has applied its resend instruction). Each failure has a code.
4. **Sender** `sender.ts` with a `Transport` port, `runOnce(memberId)`: take up to 20 Saved records, oldest first, latest revision each; send with the session; on 403 `member_switched_off`, `phone_replaced` or `phone_lost` send the same batch again with the upload credential alone; on 401 after the client's one refresh, stop with `sign_in_needed`. For each answer: `received`, `held` or `already_held` with a passing receipt moves the record, in one exclusive transaction, to Received (or Held when the answer, or `original_answer`, is held), storing the receipt, `received_rev` and `hold_reason`; a receipt matching an earlier revision than the latest also sets `change_not_sent`. A failed check adds one to `failed_receipts`; `try_later`, a timeout (30 seconds), an error or an unreadable reply leaves every record of the batch Saved. Continue while a batch fully succeeds and records wait. Every attempt is written to `sync_attempt`.
5. **Triggers**: app opened or brought to the front, after a Save, and Sync now; only with a signed-in member or a credential fallback in force; a second trigger during a run is ignored.
6. **Minimal Home additions**: Sync now and one status line (Sending now; All sent; n not yet sent; held families count as sent, PA-34; Sign in again to send, opening S05's sign-in).
7. **Server fault switches** `server/app/modules/sync/faults.py` and `PUT /v1/test/faults` (below). They exist only when the environment is development or test and `FAULT_SWITCHES_ENABLED` is true; live refuses to start with the flag.
8. **Tier 1 harness** `tools/fault-injection/`: a Node runner using S06's Node adapter, the real sender and a fetch transport with client faults (no connection, cut before the reply, timeout, partial reply), against the compose stack; one named test per row under Tests; a CI job `sync-faults` on every change to storage or sync.
9. **Tier 2 flows** on the emulator and simulator: Maestro with `adb` force-stop and aeroplane mode, below.
10. **Recorder and replay**: server middleware `server/app/core/testing/recorder.py`, on only with `REQUEST_RECORDER_DIR` set (refused on live); it saves method, path, body and client headers, with tokens, the credential and codes removed. `tools/fixtures/replay` seeds members and devices with the fixture's IDs, gives them fresh sessions and credentials, replays, and checks each answer's kind and stored hash. Fixtures in `server/tests/fixtures/requests/phase-1/`; CI replays every archived set on every change.
11. **Self-check screen** `apps/mobile/src/dev/self-check/`, grown from S01's toolchain check, in development and preview only: toolchain lines; build, variant and embedded key IDs; the four timings (app open from process start to Home, Add household, step change, Save; median of the last 10); Ed25519 verification time (median of 100 over S08's vectors) and the vectors' pass count; counts per state and hashes verified; "Enter 20 households" (fixture `phase1-households-20` through the flow service); "Send now and report" (received, held, failed checks). Keys under `selfcheck.*`, both languages.
12. **Phase-gate run and tag**: on one commit, every suite of S01 to S09 on the emulator and simulator, then the acceptance run; tag `phase-1`; attach the preview APK (release configuration), the simulator build, `SHA256SUMS`, `build-info.json` (commit, versions, receipt key IDs) and the request fixtures as CI release assets until S29's archive takes them.
    - **Fixed test-only keys** (PA-49). `phase-1` and every later kept test build trust one fixed receipt key pair and one fixed certificate authority, so a kept build can still talk to a test server in any later run. Both are committed, private halves included, as published test vectors in `data/reference/test-only-keys/` (engineering default) and are on the secret scan's allow list by exact path and hash. They are not real keys: CLAUDE.md rule 4 is about real ones. The receipt key's public half is added to S08's `test-public-keys.json`, so live refuses to start with it, and no production build trusts either.
13. **Records** in `docs/test-records/phase-1/`: `acceptance.md`, `receipt-review.md`, `loss-paths.md`.

## Files and modules

- `data/reference/test-only-keys/` (activity 12).
- `apps/mobile/src/services/sync/` (`sender.ts`, `receipt-check.ts`, `keys.ts`, `transport.ts`, `triggers.ts`, tests); `src/storage/migrations/0002-sync-attempt.ts`; `src/screens/home/` (additions); `src/dev/self-check/`; `apps/mobile/config/receipt-keys.production.json`; `src/i18n/en.json`, `kn.json`.
- `server/app/modules/sync/faults.py`, `server/app/core/testing/recorder.py`, `server/tests/fixtures/requests/phase-1/`.
- `tools/fault-injection/` (`runner/`, `transport-faults.ts`, `suite/`, `compare`), `tools/fixtures/replay`; Maestro flows `phase1-end-to-end`, `kill-during-upload`, `network-lost-during-upload`; `.github/workflows/ci.yml` (jobs `sync-faults`, `fixture-replay`, the tag job); `docs/test-records/phase-1/`.

## Database changes

**Server.** None.

**Phone, structure version 2**, added by the runner (copy, migrate, verify every hash).

| Table | Columns | Rules |
| --- | --- | --- |
| `sync_attempt` (new) | `record_id` text, primary key; `attempts` integer; `consecutive_failures` integer; `last_attempt_at` text; `next_attempt_at` text, null (used from S16); `last_answer` text (answer or check-failure code) | Bookkeeping only; never the bytes |
| `phone_status` (keys) | `ledger_epoch`, `failed_receipts`, `last_sync_at`, `last_sync_result` | Keys, not columns |

## API changes

**`PUT /v1/test/faults`** and **`DELETE /v1/test/faults`**: test-only, present only as activity 7 says, declared `public` with the registry flag `test_only` and a repeat rule `natural` (setting the same switches twice is the same). Not in the OpenAPI snapshot, which is made with the flag off. Request: `switches[]`, each `name`, `count` (how many requests it affects), optional `device_code`, `after_answers` or `delay_ms`. Names: `fail_before_commit`, `drop_reply_after_commit`, `delay`, `busy`, `http_500`, `corrupt_signature`, `wrong_receipt_hash`, `wrong_receipt_id`, `unknown_key`, `old_epoch`, `cut_after_answers`. Answer 204. Switches change only the answer sent; the stored receipt is always the true one. Every change writes audit `test.faults_set`.

No other route changes. The phone sends S08's request unchanged.

## UI and UX

**Home (minimal, S07), changed.** Works offline (W). Sync now is a secondary button under Add household. The status line follows design-system section 6: "Sending now" while a request is in flight; "All sent"; "3 families not yet sent"; held families are counted as sent, because "Sent, with your leader" asks nothing of the collector (PA-34); "Sign in again to send", with a button to S05's sign-in. Offline: the quiet strip, and Sync now says it needs network. Error: "Could not send. Your families are safe on this phone." with Try again. Keys under `home.sync.*`.

**Self-check** is a test-build tool, not a member screen: not in the screen map; it uses S04's components and the language files.

## Security and privacy

- Enforce: a record is never marked sent on a reply alone, on an unsigned statement, or on a receipt that fails any check; no check is weakened to pass a test.
- Enforce: the credential is used only after the three server answers of security section 4; the fault switches, the test route and the recorder exist only off live, and live refuses to start with them.
- Never log or record: tokens, the credential, codes, record bytes in logs. Fixtures hold synthetic records only.
- The self-check screen shows counts, timings, IDs and hashes, never names or answers, and is absent from the production variant.

## Tests

Tier 1 (`tools/fault-injection/suite/`, against the compose stack; fixture `phase1-households-20` and seeded sets):

| Named test | Expected |
| --- | --- |
| `network-drop-during-upload` | No reply: 20 stay Saved; next run all Received; server holds 20, none twice |
| `reply-lost-after-commit` | Next run `already_held`, same receipts, Received |
| `same-batch-twice` | Identical receipts; server counts unchanged |
| `server-down`, `server-error-before-commit` | Records stay Saved; nothing stored; later all arrive |
| `one-bad-item-in-20` | 19 Received; 1 Saved, Received on the next run |
| `cut-after-7-answers` | Partial reply: all stay Saved; resend gives 7 `already_held` and 13 `received`; 20 Received |
| `receipt-bad-signature`, `-wrong-hash`, `-wrong-id`, `-unknown-key`, `-old-epoch` | 0 Received; `failed_receipts` rises by the count; records sent again later |
| `receipt-spare-key` | Received |
| `held-on-credential` | `member_switched_off`, then credential alone: Held with `member_inactive` |
| `kill-during-upload` | Child process killed at a random moment of a run, 100 runs: 0 lost, 0 doubled |
| `kill-during-receipt-write` | Killed while receipts are written, 100 runs: each record Received with its receipt or Saved |

Unit (Jest): each receipt check alone; the sender's answer table; one run at a time; triggers; the vectors of S08 in TypeScript; the record store and sender import nothing from React Native. Tier 2 (Maestro): `phase1-end-to-end` (fresh install, sign in with `otp-peek`, aeroplane mode, 20 households, force-stop, emulator restart, network on, Sync now; then the server is checked with `verify_submissions` and counts), `kill-during-upload` (adb force-stop at a random 0 to 3 seconds after Sync now, 100 runs), `network-lost-during-upload`. Replay: the Phase 1 fixtures against the current server. Screens: component tests and the screenshot matrix for the changed Home.

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| Network lost or switched during upload | No valid receipt: the records stay Saved and go again |
| The app is killed during upload or during the receipt write | On disk every record without a stored receipt is Saved; the next run gets the existing receipts |
| A receipt is forged, altered or signed by an unknown key | The record stays Saved; the failure is counted; it is sent again |
| The session has expired | At this stage sending stops with "Sign in again to send" and collection goes on. S16 replaces this: the records are sent on the upload credential and held, and the line becomes a quiet "sign in again when you have network" (PA-34) |
| The member is switched off or the phone replaced | The batch goes again on the credential; records are Held |
| A partial reply | Treated as no reply |
| The production build has no receipt keys | Nothing is ever marked sent; S29's release checks stop such a build |

## Acceptance criteria

Phase 1 acceptance list (master plan Part 18, Stage 1, "Accepted when"), each item classed:
- [A] P1-1. On the CI emulator and the iPhone simulator, `phase1-end-to-end` passes: signed in by OTP (stand-in), 20 households saved offline, restart, reconnect, 20 submissions on the server with verified hashes, 0 stored twice, and 20 records Sent on the phone (2 of 2 platforms).
- [F] P1-1. A tester does the same on the reference phone against the stand-in server on Wi-Fi, using the self-check screen's counts.
- [X] P1-1. The same with a real SMS code on the hosted test environment (with S05's [X] row; G1).
- [A] P1-2. `kill-during-upload` passes 100 of 100 runs in tier 1 and 100 of 100 on the emulator: 0 records lost, 0 doubled.
- [F] P1-2. On the reference phone, 10 kills during upload lose nothing (self-check counts and the server count agree).
- [A] P1-3. The no-cipher build of S06 shows "Encryption not available" and cannot reach Add household, on the tagged commit.
- [A] P1-4. S04's gallery screenshot matrix passes on the tagged commit: 2 languages, 2 themes, 3 text sizes and 200 percent, 0 clipped.
- [A] P1-5. After `phase1-end-to-end`, S03's restore-and-verify restores the stack's copy holding those 20 submissions: counts, last ledger number, its hash and the chain all match.
- [X] P1-5. A backup of the hosted test environment is restored by the runbook (S03's [X] row; G1).

This stage:
- [A] Each of the 5 bad-receipt tests marks 0 records sent, and the spare-key test marks the record Received.
- [A] Every named tier 1 test above passes in the `sync-faults` job.
- [A] The runner moves a structure version 1 database holding 20 saved records to version 2 with all 20 hashes verified; a failure half-way restores the copy (checksum equal).
- [A] Each of the 3 triggers (app opened, a Save, Sync now) starts a run, and a trigger during a run starts none (Jest, 4 of 4).
- [A] On the emulator's preview build the self-check screen shows the four timings, 100 percent of the receipt vectors passing, and "Enter 20 households" saves 20 records with 20 hashes verified.
- [A] The Phase 1 fixtures replay against the current server with 0 failures, and the replay job runs on every change.
- [A] With the session answering `member_switched_off`, the batch is resent on the credential and the records end Held (1 of 1); with an expired session nothing is sent and the status line says "Sign in again to send" (this stage's minimal sender only; S16 sends on the credential instead, PA-34).
- [A] The production variant's bundle contains no self-check route, no fault switch client and no test key (bundle search, 0 hits); live refuses to start with fault switches or the recorder (2 of 2).
- [A] Screen checklist for the changed Home: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; works offline.
- [A] The `phase-1` tag carries the APK, the simulator build, `SHA256SUMS`, `build-info.json` and the fixtures, and the checksums verify.
- [F] On the reference phone, release configuration: the app opens in under 3 seconds (median of 10, self-check), and the Ed25519 verification time is recorded. The other three timings are S07's [F] rows, measured on the same screen.
- [F] The technical lead (D6) reads `receipt-review.md` and signs it before G1.
- [A] The kept `phase-1` build trusts exactly the committed test-only receipt key and certificate authority: against a stack started in a later CI run with them, 1 household ends Received; live refuses to start with that receipt key (PA-49).

## Completion conditions

- **The receipt design is reviewed line by line** (Part 18, Stage 1, "Before moving on"): `receipt-review.md` is written by a fresh subagent or a new session that has not edited the files of S08 or of this stage; the session log names it (PA-49). One line each for the four conditions of Part 8, every receipt field, the signed text, the key-ID rule, key custody, every step of S08's item handling, every check of section 5, every answer, the held mark lying outside the signature, the epoch, the spare: where it is in the code, which test proves it, and a verdict. Every finding is fixed or recorded in OPEN-QUESTIONS.
- **No known way to lose a saved record**: `loss-paths.md` lists every row of Part 8's failure table and sync-protocol section 9 with the test that covers it, the later stage that covers it, or "cannot be designed away" (uninstall, a lost phone) with its safeguards. The case of a file that cannot be opened (key missing, or file damaged) is written as PA-47 decides it: S06's tests prove that the file is set aside unchanged and collection carries on; S16 and S17 cover its sending when it opens again and its report. Records never sent from a file whose key never returns cannot be saved by any design; the paper tally is the safeguard. No row is open without a named stage.
- `acceptance.md` has one result line for every item of Part 18, Stage 1, from "Tests" to "Before moving on", with command and run, or the FIELD-VERIFICATION row.

## Documentation updates

- `docs/data-dictionary.md`: phone structure version 2. `.claude/rules/offline-sync.md`: the order of the receipt checks; the fault-switch and recorder rules. `.claude/rules/tests-ci.md`: the `sync-faults` and `fixture-replay` commands.
- [test-strategy.md](../architecture/test-strategy.md) needs no change. Screen map: note Sync now on the minimal Home.
- `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows above, under gate G1. `docs/test-records/phase-1/` (new).

## Handoff

- **S10** receives the harness to prove old-version records are accepted, the fixtures and the self-check screen. **S16** grows this sender into the full engine and keeps every named test.
- **S17** receives `failed_receipts` and `ledger_epoch` to report and change. **S18** replaces the minimal Home and keeps the status words. **S21** adds the manifest and upgrades from the `phase-1` build. **S29** archives the build and enforces a non-empty key list. **S30** and **S45** reuse the fault switches.
- Stand-ins left in place: CI-made receipt keys and an empty production key list (G1); the stack on Wi-Fi for phones (D14, G1); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: the technical lead who signs the receipt review, and the key holders; before G1 |
| D14 | Input with stand-in: a test server phones can reach; the compose stack on Wi-Fi until G1 |
| OQ-16 | Input with stand-in: Kannada for the new Home lines, awaiting a native reader |
| OQ-22 | Owner decision before G1: the tagged build carries the placeholder application ID |
| OQ-28 | Answered with option B (PA-47): the loss-paths review lists a file that cannot be opened as set aside, with collection carrying on |

## Master plan sections implemented

- Part 8: "What counts as a successful sync" (phone half); "How sending works" (batches, partial failure, sent twice, triggers in part); failure cases: network drops during upload, same batch twice, server down, reply lost after commit, phone restarts, switched-off member's uploads.
- Part 16: tests 4 (first sync failure tests) and 15 (first timings); old-version replay. Part 3: SY4 (part), SY5, SY6.
- Part 18, Stage 1: "Save, send and verified receipt"; Tests; Failure scenarios; "Accepted when"; "Before moving on".

## Progress notes

- [x] 1 Phone structure version 2
- [x] 2 Trusted keys
- [x] 3 Receipt checks
- [x] 4 Sender
- [x] 5 Triggers
- [x] 6 Minimal Home additions
- [x] 7 Server fault switches
- [x] 8 Tier 1 harness and named tests
- [ ] 9 Tier 2 flows (`tools/phone/sync-flows`): all three pass on Android 7; the iPhone is open
- [x] 10 Recorder and replay
- [x] 11 Self-check screen (link `self-check`; the local module `modules/process-start` says when the process began, ADR-0028)
- [ ] 12 Phase-gate run and tag (the fixed test-only keys are there)
- [ ] 13 Acceptance record (written, its last lines open), [receipt review](../test-records/phase-1/receipt-review.md) and [loss paths](../test-records/phase-1/loss-paths.md) (written)
- [x] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. Run in a session: the harness with `tools/fault-injection/run` against the container stack, 31 of 31 cases, 0 skipped, 279 seconds, twice with other seeds (887938, 965709); each of its 17 named tests went red with a fault planted for it.

- A1 (P1-1) | pass | 2 of 2 platforms. The newest Android and the iPhone simulator: signed in by code, 20 of 20 saved without a network, there after a restart, sent with Sync now, each once on the server with a receipt that it signed, 20 received on the phone (152 s and 600 s) | `tools/phone/sync-flows … phase1-end-to-end` | f25f96e | run 51245407783, `android-emulator` (newest) and `ios-simulator` | 2026-12-23
- A2 (P1-2) | pass | Tier 1: 100 of 100 during upload. Emulator (Android 7): 100 of 100, 54 before the server had stored anything new, 6 before a receipt was on the phone, 40 with some receipts kept; 680 households, 0 lost, 0 doubled | `tools/fault-injection/run`; `tools/phone/sync-flows … kill-during-upload` | 82439f7 | run 51208580200, `sync-faults`; run 51208580240, `android-emulator` (oldest) | 2026-12-23
- A3 (P1-3) | open | Shown on a120032, the commit that is to get the tag: such a build shows the first message at every link and never reaches Add household. A pass once the tag stands there | `tools/phone/no-cipher` | a120032 | run 51310585192, `no-cipher` | 2026-12-23
- A4 (P1-4) | open | Shown on a120032: 1,037 of 1,037, 36 of 36, 126 of 126 and 46 of 46 pages, 0 wrong, no address sent twice. A pass once the tag stands there | `tools/phone/screens phone,tablet,look` and `small` | a120032 | run 51310585192, both `android-emulator` jobs | 2026-12-23
- A5 (P1-5) | pass | 20 submissions, last ledger number 20, its hash and the chain verified, on another server; with one row changed or missing it fails | `tools/phone/restore-copy out/server 20` | 82439f7 | run 51208580240, `android-emulator` (newest) | 2026-12-23
- A6 | pass | 5 of 5 mark 0 records sent; the spare key's receipt marks the record Received | `run receipt-`; `npx jest src/services/sync/sender` | 95ca1c8 | none | 2026-12-22
- A7 | pass | Every named test, 31 of 31 cases, and the restore after them | `tools/fault-injection/run` | 7b5aa9f | run 51198748870, `sync-faults` | 2026-12-22
- A8 | pass | 20 of 20 hashes verified after the change to structure 2; a stop half-way restores the copy with the same checksum | `npx jest src/storage` | 95ca1c8 | none | 2026-12-22
- A9 | pass | 4 of 4 | `npx jest src/services/sync/triggers src/navigation/sending` | 95ca1c8 | none | 2026-12-22
- A10 | pass | On the emulator and on the simulator the screen shows the four times and 18 of 18 receipt vectors; "Enter 20 households" gives 20 of 20, and all are verified by their hashes | `e2e/parts/measured.yaml`, `e2e/ios/measured.yaml`, `e2e/sync/households.yaml` | f25f96e | run 51245407783, `android-emulator` (newest) and `ios-simulator` | 2026-12-23
- A11 | pass | 9 requests with 23 records, 0 failures; the job runs on every change | `tools/fixtures/replay` | 7b5aa9f | run 51198748870, `fixture-replay` | 2026-12-22
- A12 | pass | 20 of 20 Held after the second sending on the credential; with an expired session 0 requests, and the line says "Sign in again to send" | `run held-on-credential`; `npx jest src/services/sync` | 95ca1c8 | none | 2026-12-22
- A13 | pass | The production bundle holds none of 9 words (route, switches, test keys), the preview bundle all 9; live refuses to start with the switches and with the recorder (2 of 2) | `tools/phone/production-bundle`; `uv run pytest tests/core/test_configuration.py` | 7b5aa9f | run 51198748870, `mobile` and `server` | 2026-12-22
- A14 | pass | 132 of 132 pictures of Home shown, 0 wrong; states, names, keys and targets in component tests; without a network Home counts what waits | `tools/phone/screens phone`; `npx jest src/screens/home` | f25f96e | run 51245407783, `android-emulator` (newest) | 2026-12-23
- A15 | open | Activity 12: the tag was refused with 403, see PROGRESS, "Waiting for the owner"
- A16 | open | Live refuses the published key; a kept build does not exist yet | `uv run pytest tests/core/test_configuration.py -k receipt_key` | 95ca1c8 | none | 2026-12-22

Beside the named tests: 100 of 100 kills over the 169 statements that run after the reply, each record Received with its receipt or Saved; 41 kills in Jest with 1,035 households, 0 lost, 0 sent twice.

Engineering choices made here, each open to change:

- Only a 200 with exactly one answer for each household, in order, counts as an answer. Busy, no answer and a refused session count against no household.
- A run belongs to one member and never starts another; it goes on only while every household gets through. A receipt for an earlier revision marks that one sent and sets `change_not_sent`.
- Without a credential or a session of that member nothing is sent, and the line asks for a sign-in. Offline, Sync now is there, cannot be pressed and says why. Home's heading counts all families, its line those that wait.
- A database of structure 1 can send; it only keeps no attempts.
- The fault switches are one `config` row, may be limited to one device code, and change only the answer. An altered receipt is signed again, so that exactly one check can find it. A delay comes after the commit.
- The kills during upload take a random moment from a seed that is printed; those during receipt writing take a statement's number.
- The time to open the app does not count a start by a link, through the sign-in or past a closed gate. "Send now" on the self-check screen waits for a run that is under way and tells of that one.
- The fixture set of Phase 1 is made by the app's own services under Node. It can be made again with `tools/fixtures/record` until the tag exists, and never after.

Review of the sender by a session that wrote none of it (2026-12-22, on e3c0464): 400 random runs and 200 with two members, no household lost and none marked sent without a receipt that passed every check. Of 74 faults planted in the code the tests missed 12; those that could matter have a test now (`src/services/sending/wiring.test.ts` runs the app's own sender, store and sign-in together). Repaired: Home's count (DEF-12), and a production build that would have taken a published test key. Its record is `receipt-review.md` (activity 13).

For later stages: **S16** a trigger that comes while an old request is dying starts nothing afterwards, so the household waits for the next trigger; reading the credential and keeping a new token have no time limit of their own, so a key store that never answers would stop sending until the app is opened again; twenty of the largest households are about 7 MB, more than the 6 MB that the server takes, so the batch must also be cut by size; Home counts the households of a kept file as last counted, and as none where the device index was lost too; twenty households that are never taken hold back the later ones; a locked owner's households wait, because `frozen` is not among the three answers that switch to the credential; S16's `last_run_result` and `last_run_at` repeat `last_sync_result` and `last_sync_at`; it adds a switch for a single item; a start in the background must not count as opening the app. **S17** after a restore of the server every receipt of the new epoch fails until its resend instruction is applied, and nothing is lost; the receipt table refuses the same receipt twice.

Session log (newest first):

- 2026-12-22: the same reviewer went through the repairs (on e3c62d4): all right, no way found to lose a saved record or to call one sent without a true receipt; 31 of 31 cases of the harness, seed 767313. F9 to F11 have tests, F12 to F14 are placed; see the review record, section 9.
- 2026-12-22: review of the sender by somebody else, and its repairs.
- 2026-12-22: activities 1 to 8 and 10 and the fixed keys of 12 joined after S08. 863 tests of the server and `tools/` pass together with S07 and S08; of 2,147 of the app all pass, one of them only when the machine is not busy (`household.test.tsx`, 28 of 28 alone). Open: 9, 11, 12, 13.
- 2026-12-22: sign-off review (PA-49): fixed test-only keys for kept builds, held wording, who reviews receipts.
- 2026-12-22: updated for PA-47 (owner's decisions of 2026-12-22): the loss-paths line for a file that cannot be opened.
- 2026-12-21: updated for PA-34 (owner's decisions of 2026-12-21): the expired-session behaviour here is replaced by S16.
