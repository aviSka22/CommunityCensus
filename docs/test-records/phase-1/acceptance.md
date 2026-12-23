# Acceptance of Phase 1

One line for every item of [master plan](../../master-plan.md) Part 18, Stage 1, from "Tests" to "Before moving on", as S09's completion conditions ask. The classes [A], [F] and [X] are those of [S09](../../stages/S09-sender-fault-harness-phase1.md), whose results hold the numbers.

- **State: open.** The acceptance run is one run of everything on the commit that gets the tag `phase-1`. It has not taken place. Until then a line says what is shown so far and on which commit; the run writes its own commit and run into every line.
- **pass** means that the command named here did it, in a session and in CI. It never means that a person saw it on a real phone: such lines have a row in [FIELD-VERIFICATION](../../FIELD-VERIFICATION.md), and they stay open there.
- CI so far: `ci.yml` on f25f96e, run 51245407737, all nine jobs. `phone.yml` on f25f96e, run 51245407783: `ios-simulator`, `android-emulator (oldest)` and `no-cipher` are green; `android-emulator (newest)` fails on one page of 1,037 that did not open. (An iPhone job of e3c62d4 stood here once. It said success although one of its flows had failed, see DEF-15.)
- All data is synthetic, and the code of a sign-in comes from the stand-in for the SMS service.

## Accepted when

| Item | Class | Result | Evidence |
| --- | --- | --- | --- |
| P1-1. Signed in by a code, 20 households with the network off, a restart, the network back: all 20 on the server with matching hashes, none twice | [A] | pass, 2 of 2 platforms | `tools/phone/sync-flows … phase1-end-to-end`, run 51245407783 on f25f96e. The newest Android (job `android-emulator`, 152 s) and the iPhone simulator (job `ios-simulator`, 600 s): 20 of 20 saved without a network, there after a restart, sent with Sync now, each once on the server with a receipt that it signed |
| | [F] | open | FV-S09-01, on the reference phone |
| | [X] | open | FV-S09-02, with a real SMS code. Gate G1 |
| P1-2. Killing the app during upload loses nothing | [A] | pass | Without a phone: 100 of 100 kills, 0 lost, 0 doubled; `run kill-during-upload`, job `sync-faults`, run 51208580200. On the emulator (Android 7), 100 kills while the app was sending: 680 households, 0 lost, 0 doubled; `tools/phone/sync-flows … kill-during-upload`, run 51208580240 on 82439f7 |
| | [F] | open | FV-S09-03, 10 kills on the reference phone |
| P1-3. The app refuses to collect when encryption is absent | [A] | open | Passes on 82439f7: such a build shows the first message at every link and never reaches Add household; `tools/phone/no-cipher`, job `no-cipher`, run 51208580240. The criterion asks for it on the tagged commit |
| P1-4. Every component shows correctly in both languages, both themes and three text sizes | [A] | open | `tools/phone/screens small` and `phone,tablet,look`, jobs `android-emulator`: on f25f96e 46 of 46, 36 of 36 and 126 of 126 pages show with 0 wrong, and 1036 of 1037 in the full matrix; every page of the gallery is right, one page of S05 did not open. The criterion asks for it on the tagged commit. On the simulator the five pages of the gallery count 0 cut texts, 0 small targets and 0 broken words: `e2e/ios/gallery.yaml`, run 51149152528 |
| | [F] | open | FV-S04-01: a person looks through the pictures. FV-S04-02: a native reader |
| P1-5. One backup has been restored | [A] | pass | `tools/phone/restore-copy out/server 20`, straight after `phase1-end-to-end` in the job `android-emulator (newest)`, run 51208580240 on 82439f7: the nightly copy with the 20 households of the phone, restored by S03's `ops/backup/restore-verify` on another server: 20 submissions, last ledger number 20, its hash and the chain verified. With one row changed or missing it fails (`tests/stack/test_phone_copy.py`, job `stack`) |
| | [X] | open | FV-S09-04, on the hosted test environment. Gate G1 |

## Tests

| Item | Class | Result | Evidence |
| --- | --- | --- | --- |
| Unit and interface tests | [A] | pass | `npm test` (job `mobile`), `uv run pytest` (job `server`), `tools/openapi/self-test` and `check-breaking` (job `contract`) |
| The first sync failure tests | [A] | pass | `tools/fault-injection/run`, every case that S09 names, job `sync-faults`; `tools/fixtures/replay`, job `fixture-replay` |
| An accessibility check of the gallery | [A] | pass | Every control named, every target 48 by 48 or more, in Jest: `npx jest src/dev src/design-system`. On the simulator the probe counted 0 small targets (run 51149152528) |
| | [F] | open | FV-S04-03 with TalkBack, gate G1; FV-S04-04 with VoiceOver, gate G3 |
| First timings on the reference phone | [F] | open | FV-S07-01 to FV-S07-03 and FV-S09-05, measured on the self-check screen |

## Failure scenarios

| Item | Class | Result | Evidence |
| --- | --- | --- | --- |
| The app is killed during Save | [A] | pass | In Jest, a process killed 203 times: 0 half records; `npx jest src/services/record-store/kill`. On the emulator: `tools/phone/form-flows … kill-during-save`: 100 kills, no half record and no lost answer, run 51208580240 on 82439f7 |
| The app is killed during upload | [A] | pass | As P1-2 |
| The network is lost | [A] | pass | Without a phone: `run network-drop-during-upload`, `run reply-lost-after-commit`, job `sync-faults`. On the emulator: `tools/phone/sync-flows … network-lost-during-upload`: 700 households, each once on the server, every receipt on the phone (Android 7), run 51208580240 on 82439f7 |
| The same record is sent twice | [A] | pass | `run same-batch-twice`, job `sync-faults`; `uv run pytest tests/sync -k very_same_receipts`, job `server`: one submission, and the same receipt again |
| A build without encryption | [A] | open | As P1-3 |

## Before moving on

| Item | Class | Result | Evidence |
| --- | --- | --- | --- |
| The receipt design is reviewed line by line | [A] | pass | [receipt-review.md](receipt-review.md), by a session that wrote none of the code, on e3c62d4 |
| | [F] | open | FV-S09-06: the technical lead reads it and signs. Before gate G1 |
| No known way to lose a saved record | [A] | pass | [loss-paths.md](loss-paths.md): every row has its test, its later stage, or the words "cannot be designed away" |

## The kept build

| Item | Class | Result | Evidence |
| --- | --- | --- | --- |
| The tag carries the app for Android, the one for the simulator, `SHA256SUMS`, `build-info.json` and the requests, and the checksums verify | [A] | open | `tools/phone/phase-build`, jobs `phase-android`, `phase-ios`, `phase-keep` of `ci.yml` on the tag |
| The kept build works with a test server of a later run, and trusts the published keys alone | [A] | open | `phase-build finish` reads out of the two apps whom they trust. `tools/phone/kept-build phase-1`, in the job `android-emulator (oldest)` of every phone run after the tag |
