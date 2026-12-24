---
paths:
  - "server/tests/**/*"
  - "apps/mobile/**/*.test.{ts,tsx}"
  - "apps/mobile/**/__tests__/**/*"
  - "apps/mobile/e2e/**/*"
  - "tools/**/*"
  - "tests/**/*"
  - ".github/**/*"
  - "docs/test-records/**/*"
  - "docs/architecture/test-strategy.md"
  - "docs/FIELD-VERIFICATION.md"
---

# Tests and CI

The levels, tools and where each test runs are in `docs/architecture/test-strategy.md`. Source: master plan Part 16.

## A feature is done only when

- It works offline where it should.
- It works in both languages, both themes and the largest text size.
- It has its permission test.
- It writes its audit entry.
- It has its loading, empty and error states.

## Criteria classes

- [A] Automated: a command in the session or CI, including the CI emulator and simulator.
- [F] Field: a person, a physical phone, real members or an outside firm.
- [X] External: a real account, credential or hosted service; proven now against a stand-in.
- Prefer [A]. A check moves from [A] to [F] only when it truly cannot be automated, and the stage file says why.

## What every change runs

- Unit tests, server and app.
- Interface and database tests against a real PostgreSQL with PostGIS. The database is never mocked.
- The contract check on the committed OpenAPI file.
- The permission matrix tests, generated from the matrix files. A route with no entry fails the build.
- The sync fault suite, tier 1, for any change to storage or sync code.
- The recorded requests of every released app version, replayed against the current server.
- The privacy canary: marked synthetic values must not appear in logs, diagnostics, push payloads or audit rows.
- Dependency, secret and code scans.

## Test data

- Synthetic only, from the generator in `tools/synthetic/`: Kannada and English names and households, repeatable from a seed. Synthetic mobile numbers are not real allocated numbers.
- Test servers never hold real family data. Never copy live data to a test or development machine. A restore of live data goes only to a restore target inside the live account.

## Recording results

- Write actual results in the stage file: the criterion, pass or fail, the measured value, the command and CI run or the device and person, and the date. "Expected to pass" is not a result.
- TESTED and ACCEPTED mean exactly what `docs/ROADMAP.md` says; that is their only definition. Every [F] and [X] criterion is entered in `docs/FIELD-VERIFICATION.md`, under its gate, where a person records its result.
- TESTED never means verified on real phones. Say so wherever a reader might assume it.
- A test is never weakened, skipped or deleted to make a stage pass, and no limit, timeout or retry count is loosened for that purpose. If a test is wrong, say why in the stage file. A session never rewords a criterion it fails. CI fails when a skip marker appears or the number of tests falls, unless a committed list gives the reason (S01).
- One result line per [A] criterion, in the stage file's Progress notes: `A<n> | pass or fail | value | command | commit | CI run | date`. CI logs expire, so the value and the commit are written down.
- Every bug fix comes with a test that failed before the fix. Bugs found and not yet fixed go in PROGRESS under "Open defects" with a severity; that list is never archived.
- Flaky tests: only an emulator's start-up or an install may be retried, once, and the retry is logged. A test that passes on a second run is a defect to find, not a pass. No test of sync, storage, permissions or security is ever set aside.
- Advisories during the build: a patch or minor update inside the current SDK goes in its own commit with the full suite. If the fix needs a new SDK, a dated allow entry is written and the upgrade waits for S29 or S54 (ADR-0028).
- A failed check opens a fix rated by the severity table below. Severity 1 and 2 fixes come before any new stage. While no real data exists, a session fixes them without asking (PA-48).

## The release gate

The list is `docs/architecture/test-strategy.md` section 6; S29 writes it into `docs/release-checklist.md`, and every release follows it.

## Severity

| Level | Meaning | Response |
| --- | --- | --- |
| 1 | A record lost, or data seen by someone who should not see it | Release stopped or fixed the same day. Owners told. |
| 2 | Collection or sync blocked for many members | Fixed within a day |
| 3 | Anything else | Next weekly release; during the build, before the phase's last stage is TESTED |

## Commands

CI is `.github/workflows/ci.yml` (every push) and `phone.yml` (emulator and simulator: app changes, a new line in `docs/test-records/stage-close.md`, nightly). From a clean clone: `docs/dev-setup.md`.

| Where | Commands |
| --- | --- |
| `server/` | `uv sync --locked`; `uv run ruff check .`; `uv run ruff format --check .`; `uv run mypy`; `../tools/dev/db-up`; `uv run pytest` (also runs the tests in `tools/`). Three tests run short on a push and as long as their criteria say once a week and by hand: `CENSUS_LOCK_ORDER_SECONDS=600`, `CENSUS_SYNC_LOCK_ORDER_SECONDS=300`, `CENSUS_SYNC_RECORDS_PER_PHONE=1000` |
| `apps/mobile/` | `npm ci`; `npm run lint`; `npm run format:check`; `npm run typecheck`; `npm test`; `npm run types:check`. `npm run doctor` and `npm run sdk-check` need Expo's servers. Lint, format and types also cover `tools/fault-injection/` |
| Contract | `tools/openapi/write-snapshot --check`; `tools/openapi/self-test`; `tools/openapi/check-breaking` |
| Repository | `tools/checks/test-guard`; `tools/checks/stage-results`; `tools/checks/lint-tools` (`--fix` repairs); `tools/checks/move-table`; `tools/checks/failure-table <folder>`, on the reports of the three suites, those of the app in three parts (CI jobs `mobile-tests` and `failure-table`) |
| Places | `tools/load-places/build-bundle` writes the file that the app carries, `apps/mobile/assets/places/places.db`: once in a checkout and after each change, because no commit has it. `check`, `stamp` and `load <list>` in the same folder (`database.md`). The made-up list is `tools/synthetic/places`, its next version `--next <folder>` |
| Receipts, step-up | `tools/keys/receipt-vectors` writes `data/reference/receipt/` again, `tools/keys/step-up-vectors` `data/reference/step-up/`; `tools/keys/receipt-keypair <new file>` |
| Load | `tools/load/smoke`: about five minutes, on a database of its own (CI job `load-smoke`); its phones come from `tools/load/seed-phones` |
| Sync | `tools/fault-injection/run`: every named test and 500 walks on a stack of its own (CI job `sync-faults`); `--here [<file>...]` on the stack that is up. `tools/fixtures/replay`: every kept set of requests (CI job `fixture-replay`); `tools/fixtures/record <new folder>` |
| Scans | `tools/scan/secret-scan`; `tools/scan/dependency-scan`; `tools/scan/code-scan` |
| Design and language | `tools/design/contrast`; `tools/i18n/check`, `report`, `export-review`, `mark-reviewed`; `tools/phone/production-bundle` |
| Phone | `tools/phone/android-build`, `android-size`, `android-smoke`, `member-files` with `tools/checks/locked-files`; `no-cipher`; `tools/checks/backup-exclusion <apk>`; `tools/checks/location-use <apk or app>`; `tools/phone/ios-smoke`; the server of a phone job `tools/phone/job-server`, the sign-in flows `entry-flows`, those of the form `form-flows`, a new version of the form or of the places while the app is in use `form-version-flow` and `place-update-flow`, Next above the open keyboard `keyboard-flow`, the location under each rule and a family that is counted already `location-flows`, and those of sending `sync-flows`; `restore-copy <server folder> <submissions>` copies what they sent and restores it with S03's own programs; the screenshot matrix `tools/phone/screens` and `screen-keys` (`ui-i18n.md` says how to add a page) |
| Kept builds | `tools/phone/phase-build android\|ios\|finish <tag> <folder>`: the test app of a phase, from the commit of its tag, with the published keys (CI jobs `phase-*`, on a tag `phase-*` only; it stays with the tag as a pre-release of GitHub). `tools/phone/kept-build <tag> <folder>` tries it on a phone against today's server |

- "Changed" and "fell" always mean against the last green commit of the build branch (`tools/checks/last-green`), never the last push.
- Between two runs CI keeps downloads and, for the iPhone job, the compiler's results of the libraries (`ios-build … quick`). It never keeps an app, a setting or a key there, and a kept build of a phase takes nothing from it (`tools/phone/test_ios_build.py`).
- Outside programs are pinned with their hash in `tools/dev/tools.lock`; Actions by commit; the database image by digest in `tools/dev/db-image`.

## Conventions added during implementation

- A component test draws with `renderIn(cell, element)` from `apps/mobile/src/dev/render.tsx`, which sets the language, theme, text size, phone scale and a 320 by 568 window. React Native's own test setup reports a phone scale of 2 (S04). A page moves to a question two frames after it was drawn, and a test waits for that with `pageMoved` (S11).
- `src/dev/phone.ts` is a phone for tests: its key store, its folder of databases (`disk`), and the server's answers. `src/navigation/start.test.tsx` opens the whole app on it, at any address (S05).
- A Maestro flow cannot read a file, so a flow that needs a code is cut in two, and `entry-flows` reads the code between them. Test pages are opened by link: `e2e/parts/open.yaml` (S05). A question that a new simulator may ask at its first link is answered by `e2e/ios/first-link.yaml`, which checks nothing; no flow of a check gets a longer wait for it. The first question of a new simulator to the server is waited for in the same way, by `e2e/parts/server-answers.yaml`, before the first flow that signs somebody in. After a failure the job's log also has the end of the server's own (`tools/phone/job-server said`). Maestro counts a wait from its last tap or link, so a second wait has only what the first left over (S09).
- `src/dev/whole-app.ts` puts the whole app together on that phone: `signInOn`, `openApp`, `connect`, and `press`, `tap` and `type` for the member's hand. The phone's own lock is `phone.ownLock`, which opens at once unless a test says otherwise, and the server that checks proofs is `phone.confirming` (S19). `press` and `tap` wait first, because a button and a row that answers take no tap in a hurry after another (S07).
- `src/dev/form-on-phone.tsx` opens the form alone, from its pages down to a real store file (`openForm`), at any page: those before it are filled in without drawing them. A test taps and types only what it is about, because the page is drawn anew for each letter, and reads the answers from the saved bytes (`lastSaved`) (S12).
- `tools/phone/form-flows` goes through the form on an emulator. Its driver, `e2e/form/run.ts`, puts small flows together and gives them their values with `env`; what must fall within milliseconds goes over `adb`, and the test pages say what the store then holds. The driver is tested on a phone that is played, with a planted fault for each thing it must find (`form.test.ts`), and the flows themselves are played on the whole app by `e2e/player.ts`, which looks and taps like Maestro (`on-the-app.test.tsx`, S12). There, as on a phone, `childOf` finds what a view holds only where the view has `collapsable={false}` or is one thing for a screen reader (S14). A flow that is new or changed is read by `maestro check-syntax`. The iPhone simulator takes `enrol-five` and `discard`: `--iphone <name> --held <number>`. On Android the flows about forms that are not saved run where they are named, in the part `form-drafts` of the Android job. Each leaves no unfinished form behind, and learns from the phone what stood in a form before it ends the app (S13).
- Every flow enters families of its own. Where the phone holds a number or the name of a head already, the app asks whether it is the same family, and that page is the matter of `e2e/duplicates` alone: no other flow or helper passes it. A household or a family of five with the number of what the phone holds is always a new one (`householdNumber` and `fiveNumber` in `e2e/form/check.ts`, counted by `src/dev/fill/families.ts`). The played phone of `form.test.ts` knows its families too, and runs all flows of the job one after another (S15).
- The families whose members are known are `tools/synthetic/family-of-*.json`, written again by `tools/synthetic/family <name>`. Every Part 7 answer of `family-of-five` is compared with its column in the register by `tools/fault-injection/suite/register.test.ts`; a question that is added to the core needs an answer there (S12).
- `tools/phone/sync-flows` sends to a real server (`e2e/sync/run.ts`). Between the phone and the server stands a road of the driver (`relay.ts`), because `adb reverse` goes on in aeroplane mode: without a network means both, aeroplane mode and a road that is shut. After every kill the self-check screen says what the phone holds, and `tools/phone/job-server ask` whether the server has each record once with a receipt that it signed. `KILL_SEED` makes the same kills again. `home-count` holds what Home counts against the database of the phone, and is played on the whole app too (`e2e/sync/on-the-app.test.tsx`) (S18). The driver is tested like the one of the form (`sync.test.ts`, `trouble.test.ts`) (S09).
- The other flows of the sending run where they are named, in the part `sending` of the Android job (S16): a hundred kills while a request is on its way and a hundred while its receipts are written, a clock that is set, no room for a receipt, a file of a newer app, a change of the structure that fails, and a phone that two members share. For the clock and the files one command at a time runs through `su root`: `adb root` starts adb anew, and the newest image goes away then for a while. An app keeps a connection open and sends over it, also when the road is shut, so what must stay on the phone is entered on a road that is cut. A file gets another structure from the self-check page alone (`src/dev/self-check/structure.ts`), and `structure.test.ts` beside it takes the steps of both flows on the app that sends: a new step has to fail there where it is made a second time. The certificate of a job's server counts from two days ago to sixty days on, so that a jump of a day or of a month still finds it good. The iPhone simulator takes the two kinds of kills (`e2e/sync/iphone.ts`): its app is a program of the Mac, so the driver reads its number in the system's log, where the lines of a page stand too, and ends it with a signal. There a wait counts from the first bytes of the app, because nothing can tap in time (`iphone.test.ts`).
- In the same part (S17) `migration-with-200` makes the newest change of the file's structure over two hundred households, and `secure-and-trim` lets go of all of them. The first takes that change back before (`src/dev/self-check/way-back.ts`), which belongs to the newest step alone: a new step comes with a new way back, or `structure.test.ts` fails. For the second the job's server says that a copy has everything (`job-server secured`) and shows its clock some days ahead (`job-server ahead`). That the details are gone it reads from the size of the file, because nothing in the app tells when the file could not be written anew.
- Every flow runs through `tools/phone/maestro <folder> --env APP_ID=<id> <flow>...`: it puts Maestro's helper on an Android phone first (`maestro_helper.py`), ends a Maestro that does not begin or does not end, says where it stood, and tells why a flow failed without the codes that were typed (`flow-failures`, or the end of Maestro's own log where no step failed). One run may take half an hour, and ten households through the form take half of that. It also gives the app the location on Android, which Maestro fails to do on Android 7: a flow that starts the app without its data has it again only in the next run (S15). On a Mac it puts all flows of a run into one that begins with a tap that meets nothing, because the first tap after Maestro has started is lost there now and then (S12). A log of CI is public (S09).
- `tools/phone/location-flows` begins as after a first install, because a phone is asked for its location once. That the app asked for nothing is read from the notes of two services of the phone: in `dumpsys location` a `+registration` for its receivers or with the number of the app, because Google's part of the phone asks and may name only itself; and in `dumpsys appops` when the app was told a place or listened for one. Either says that it asked. A check that must see one comes before those that must see none, and after a failure the job's log has the end of the notes. While Maestro sets a place (`setLocation`), Google's part of the phone asks that service for nothing, so no flow does it where the notes are looked at. An emulator finds a place by itself, so for a phone without one the location of the whole phone is switched off. `e2e/location/on-the-app.test.tsx` plays the lines of the tool on the whole app, with the values that stand there (S15).
- Each part of the jobs `android-emulator` (the oldest image, the newest, the flows of the form, those of its unfinished forms, those of the location, and those of the sending) and `ios-simulator` (the form, the kills of the sending, and all others) has a machine of its own, which makes its own keys and builds its own app. For the form `tools/phone/sign-in` signs a member in (S12). `out/server` never goes into an artifact: whoever has it can sign for the app of that run (S09).
- Maestro types Kannada on Android by itself. Its `hideKeyboard` is the phone's Back there, so no flow uses it: `pressKey: Enter` closes the keyboard of a field of one line. An iPhone has no such key beside its digits, so a flow of the form leaves a field with `form/keyboard-away.yaml` (S12). CI's emulator shows 320 by 640 points unless it is given a profile (the oldest with 640 by 1280 dots, `tools/phone/small-display`, because Android 7 gives a flow no picture of a display that is set larger than the real one), so a flow scrolls to what it taps, and closes the keyboard first: Maestro swipes from the middle of the screen, which is on the main button while the keyboard is open (S07). What it has scrolled to, a flow taps with `e2e/parts/tap.yaml`: an iPhone tells the whole frame of a thing also behind a bar, where a tap would press the bar, and one swipe of Maestro carries its page about 600 points. So `e2e/parts/in-reach.yaml` compares the thing with the two scroll bars of the page, which end where the page ends, and moves it by a short way. `flows.test.ts` refuses a bare tap there, and the iPhone that is played has a layout for it (`iphone-layout.ts`, S12). A choice is seen to be taken there (`form/taken.yaml`), or is tapped once more, which the job's summary counts as TAPPED AGAIN.
- Node 24 is needed, as `.nvmrc` says: it runs the drivers' TypeScript as it stands, and with Node 22 Jest does not end.
- Synthetic mobile numbers are ten digits beginning with 0 (S01). Names, numbers and households in a test come from `tools/synthetic/`; a household as a phone sends it from `format1_records.py` there (S08).
- A test that needs the database fails when there is none; it is never skipped (`server/tests/db/conftest.py`).
- `marked_values` and `log_capture` (`server/tests/conftest.py`) prove that a route logs no content; `standard_error` checks the error shape.
- A folder of server tests runs by default (`testpaths` in `server/pyproject.toml`) or in the `stack` job (`tools/checks/stack-tests`); a test fails when one runs in neither (S03). Tests of the `stack` job read the stack through `server/tests/stack_settings.py`.
