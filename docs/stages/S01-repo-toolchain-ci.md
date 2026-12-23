# S01. Repository, toolchain and CI baseline

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-22. Everything that can be checked without CI passed. Open, because GitHub starts no CI job (PROGRESS, "Waiting for the owner"): activities 7 and 17, and criteria A1, A2, A7, A9 to A13, A18, A19 and A22.

## Goal and why it is needed

**Goal.** An empty but working project. The Expo and TypeScript app builds in three variants with every native library of the first release already inside it. The FastAPI server starts, answers two health routes and returns errors in one standard shape. Every change runs lint, type checks, unit tests, the contract check and three security scans; an Android emulator and an iPhone simulator smoke flow run whenever app code changes, at stage close and nightly (PA-48).

**Why.** Part 18 Stage 1 begins with "project set-up with automatic builds and tests for Android and iPhone". The encrypted database does not work in Expo Go, so the team needs its own builds from the first day (Part 11). A development session has no phone and no emulator, so CI must prove both phone jobs now; every later [A] criterion about a screen rests on them ([test-strategy](../architecture/test-strategy.md), section 1).

Requirement codes delivered here: none; supports all of them (Part 16 tests 1, 2 and 9).

## Scope

**In scope.**
- The folder layout of [ADR-0002](../decisions/0002-repository-layout.md).
- The toolchain, chosen on the day and recorded with exact versions in ADR-0028 (toolchain).
- The app shell: Expo, TypeScript in strict mode, Expo Router, three variants (development, preview, production) with placeholder application IDs.
- The full list of native libraries for the first release, installed now, so the binary does not change before the pilot.
- No update client: every change to the app reaches a phone in a store build (PA-46, [ADR-0051](../decisions/0051-app-changes-go-through-the-stores.md)).
- One placeholder screen with a toolchain check (cipher version, hash, signature check, key store, network state) shown in development and preview builds.
- The server skeleton: module folders, `/v1`, typed configuration that refuses to start on a missing name, liveness and readiness routes, the standard error shape, structured logs with the redaction rule.
- The committed OpenAPI snapshot, TypeScript types generated from it, and a CI check that fails on a breaking change.
- Lint, format, type-check and unit-test runners on both sides, each with one real test.
- The CI workflows listed under Implementation activities, with fail thresholds for the scans.
- The synthetic data generator skeleton: seeded, Kannada and English names, synthetic mobile numbers.
- Secret hygiene: ignore rules, example environment files with names only, a secret scan.

**Out of scope.**
- Tables, migrations, the two database logins, the route registry, the worker: [S02](S02-server-data-foundations.md).
- The container image, the compose stack, backup scripts: [S03](S03-deployable-package-backup-scripts.md).
- Design values, components, language files, the screenshot harness: [S04](S04-design-system-gallery.md).
- The root navigator with its start-up gates, the one network client, any real screen: [S05](S05-welcome-otp-sessions.md).
- Opening an encrypted database and refusing to collect without a cipher: [S06](S06-encrypted-store-record-bytes.md).
- Archiving the Phase 1 build: [S09](S09-sender-fault-harness-phase1.md).
- Real signing keys, release builds, the build archive, store uploads: [S29](S29-release-build-pipeline.md).
- Error reports and the privacy canary: [S30](S30-observability-pilot-readiness.md).

## Dependencies and inputs

**Earlier stages.** None.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Permanent application ID and bundle ID (OQ-22) | `org.example.communitycensus.dev`, `.preview` and `org.example.communitycensus`. Read from one configuration file, so the change is one line. |
| App name and logo (D17, EN1) | The placeholder name "Community Census" and a plain placeholder icon |
| App signing keys | A throwaway key made inside the CI job. Real keys by secret name from S29. |
| Apple developer account | Not needed. Simulator builds need no account. |
| Firebase configuration file for Android push | None. Push registration is S41 and arrives with a store release. |
| A real Android phone | The CI emulator. One [F] row records the install on a real phone. |
| CI minutes and a spending limit, set by the owner before S01 | The free allowance; when it runs out: rule 5 of [ROADMAP](../ROADMAP.md) "How work proceeds", never a move to [F] (PA-48) |

## Read first

- [ADR-0002](../decisions/0002-repository-layout.md) (layout), [ADR-0003](../decisions/0003-technology-stack.md), [ADR-0004](../decisions/0004-one-server-one-database-one-worker.md); ADR-0028 (toolchain) and ADR-0018 (test levels) in `docs/decisions/`.
- [release-and-operations](../architecture/release-and-operations.md), sections 1 (toolchain facts and the rule), 2 (variants) and 5 (updates go through the stores).
- [test-strategy](../architecture/test-strategy.md), sections 1 to 3.
- [system-overview](../architecture/system-overview.md), sections 2 (app layers) and 4 (interface rules).
- [security](../architecture/security.md), sections 7 (secrets) and 9 (no personal data in a URL or a log).
- `.claude/rules/tests-ci.md`, `server-api.md`, `mobile-app.md`, `privacy-and-data.md`.

## Implementation activities

1. **Check the facts on the day.** Confirm the latest stable Expo SDK and its React Native, React and Node versions, a supported Python, and a PostgreSQL and PostGIS pair that managed hosts in India offer. Write the exact versions in ADR-0028, with the CI runner images, the Xcode version and the emulator system images beside them, and pin each in the workflows: never "latest" (PA-51). Pin Node and Python in version files.
2. **Layout.** Create `apps/mobile`, `server`, `tools`, `ops`, `data` (already present) with a one-line README in each new top folder. Add `.gitignore`, `.editorconfig` and `.gitattributes`.
3. **App shell.** Expo with TypeScript strict. `app.config.ts` reads `APP_VARIANT` and sets name, application ID, bundle ID and API base address per variant. Android 7 (API 24) and iOS 16.4 as floors. Portrait only. New Architecture on. Android backup off and clear-text traffic off. One Expo Router route showing the placeholder screen.
4. **Native libraries.** Install the list below with the SDK's own installer so versions match. Add each config plugin. Add permission purpose texts in both languages as placeholders awaiting review (OQ-16). Record the list in ADR-0028.
5. **No update client.** `expo-updates` is not installed, and the app configuration holds no update address, channel or certificate. A test over the lockfile and the resolved configuration of each variant fails if one appears (PA-46). The app always runs the code of its own build.
6. **Placeholder screen and toolchain check.** In development and preview only, show: variant, version, build number, the SQLCipher version (`PRAGMA cipher_version` on an in-memory database), a SHA-256 test vector, an Ed25519 verification of a published test vector in plain TypeScript, a key-store write and read, and the current network state. Each line reads "ok" or "failed".
7. **Network state.** Prove on the emulator that the chosen library reports off then on within 5 seconds when aeroplane mode is toggled. If it does not, install the alternative now and record why.
8. **App quality tools.** ESLint, Prettier, `tsc --noEmit`, Jest with one real test. Two lint rules from the start: `src/services/record-store/**` and `src/services/sync/**` may not import React Native or Expo UI modules; `src/screens/**` may not import from `src/storage/**` or `src/network/**`. Scripts for `expo-doctor` and the SDK version check.
9. **Server skeleton.** A Python project in `server/` with a lockfile. A FastAPI application factory, a `/v1` router, and empty packages `signin`, `people`, `forms`, `sync`, `ledger`, `quality`, `overview`, `announcements`, `reports` under `app/modules/`.
10. **Typed configuration** in `app/core/config/`. Every setting is declared once with its type and three flags: required, secret, development-only. `ENVIRONMENT` is `development`, `test` or `live`. The server refuses to start, naming the setting and never its value, when a required name is missing, a value has the wrong type, or a development-only setting is set on live.
11. **Health, errors, logs.** The two health routes. An error catalogue (code, HTTP status, Kannada sentence, English sentence) and handlers that turn every failure into the standard shape. A request ID on every request and response. JSON logs with the fields of [release-and-operations](../architecture/release-and-operations.md), section 8, and a redaction step: bodies, query strings and the `Authorization` header are never logged, and any key on the deny list is dropped.
12. **Contract.** A command writes `server/openapi/v1.json` from the running code. A second writes `apps/mobile/src/network/generated/api-types.ts` from it. A third compares the snapshot with the one at the build branch's last green commit and fails on a removed route, method, field or enum value, a changed type, or a new required request field (default tool: oasdiff; record the choice).
13. **Server quality tools.** Ruff for lint and format, mypy in strict mode, pytest with real tests for activities 10 and 11, and one test that reaches PostgreSQL and reads the PostGIS version.
14. **A database for sessions.** `tools/dev/db-up` starts PostgreSQL with PostGIS for a development session: a container where a container runtime is running, the system package otherwise.
15. **Synthetic generator skeleton** in `tools/synthetic/`: given a seed and a count, it writes households with members, with names in Kannada and in English. Mobile numbers are ten digits beginning with 0, a form no Indian mobile number takes (engineering default).
16. **CI workflows** in `.github/workflows/`, the jobs below, with dependency caches and lockfile-only installs. The phone emulator, iPhone simulator and long kill-loop jobs, those of later stages included, run when app code changes, at stage close and nightly, not on every change; the rest run on every change. A newer push cancels a superseded run of the same workflow. Each run writes its minutes, by job, to the CI summary (PA-48). `repo-checks` holds two checks in `tools/checks/`: the test guard, which compares skip markers and the number of tests with the build branch's last green commit and reads `tests/skip-reasons.md` (engineering default name), and the stage-results checker, which reads the result lines of `.claude/rules/tests-ci.md`.
17. **Prove CI is alive.** Push a deliberately failing test on a throwaway branch, record the red run, drop the branch. Record whether each phone job ran. If CI cannot run an emulator or a simulator, record it, move the affected criteria to [F], and update ADR-0018; nothing is skipped silently. A used-up allowance or a passing outage is not "cannot run": it is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48).
18. **Write it down.** `docs/dev-setup.md` (from a clean clone to a running app and server) and the real commands in `.claude/rules/tests-ci.md`.

**Native libraries installed now.** The first ten are the list of [release-and-operations](../architecture/release-and-operations.md), section 1. The rest are engineering defaults added so that no later stage changes the binary; each serves something the plan already requires.

| Library | Needed for | First used |
| --- | --- | --- |
| `expo-sqlite` with `useSQLCipher: true` | The encrypted database (Part 8) | S06 |
| `expo-secure-store` | Keys, tokens, the upload credential | S05 |
| `expo-local-authentication` | Fingerprint or face unlock (EN5) | S19 |
| `expo-notifications` | Reminders (S19), push (S41) | S19 |
| `expo-background-task` with its task manager | The background sync slot (Part 8) | S16 |
| `expo-location` | The location reading (CO8) | S15 |
| `expo-image-picker`, `expo-image-manipulator` | The profile photo, shrunk on the phone | S25 |
| `expo-localization` | The phone's language and text settings | S04 |
| `react-native-svg` | Icons, the map | S04, S36 |
| `expo-router` and its navigation libraries | Navigation (ADR-0032) | S05 |
| `expo-dev-client` | Development builds (Part 11) | S01 |
| `expo-crypto` | Random IDs, SHA-256 | S05, S06 |
| `expo-file-system` | Free-space check, file copy before a migration | S04, S06 |
| `expo-font` | Fonts shipped in the app (Part 6) | S04 |
| `expo-device`, `expo-application` | Phone model, system and app versions at check-in | S05, S17 |
| `expo-network` (or NetInfo, by activity 7) | The "network returned" trigger, the offline strip | S04, S16 |
| `expo-screen-capture` | Blocking screenshots on record screens (Part 9) | S19 |
| `expo-contacts` (engineering default) | Picking one number from the phone's contacts, in the phone's own picker | S24 |
| `expo-build-properties`, `expo-splash-screen`, `expo-system-ui` | Build levels and the shell | S01 |

A later stage that finds it needs another native library records it in ADR-0028 as a planned change to the binary. It never arrives as a side effect.

**The CI jobs and what each proves.**

| Job | Runs | Proves |
| --- | --- | --- |
| `server` | Ruff, mypy, pytest with a PostgreSQL and PostGIS service | The server code is clean and its tests pass against a real database, never a mock |
| `contract` | Regenerates the snapshot and the types; runs the breaking-change check and its two self-test fixtures | The committed contract matches the code, the app's types match the contract, and version 1 is never broken |
| `mobile` | Lockfile install, `expo-doctor`, SDK version check, ESLint, Prettier, `tsc`, Jest | The app code is clean and every library matches the SDK |
| `android-emulator` | Builds the preview variant in release mode with a throwaway key; starts an emulator; runs the Maestro smoke flow on the newest stable image and on API 24 | The app really builds, installs and starts on Android, on the floor version too, and the binary contains SQLCipher |
| `ios-simulator` | On a macOS runner: builds for the simulator, installs, runs the same smoke flow | The app really builds and starts on iPhone, with no Apple account |
| `security-scans` | Secret scan, dependency scan for both lockfiles, static code scan | No secret is committed; no library with a known serious flaw is shipped |
| `repo-checks` | The test guard and the stage-results checker of activity 16, each with its fixtures | No test is quietly skipped or removed, and no stage is TESTED without its results |

Scan thresholds: any secret fails. A high or critical advisory with a fix available fails. A high-severity code finding fails. An advisory with no fix may be allowed by an entry that states a reason and an expiry date; CI fails when the date passes. A patch or minor update inside the current SDK goes in its own commit with the full suite; when the fix needs a new SDK, a dated allow entry is written and the upgrade waits for S29 or S54 (ADR-0028; PA-51).

## Files and modules

- `apps/mobile/`: `app.config.ts`, `package.json`, lockfile, `tsconfig.json`, ESLint and Prettier configuration, `app/index.tsx`, `src/dev/toolchain-check/`, `src/network/generated/`, `e2e/smoke.yaml`, empty `src/design-system/`, `src/screens/`, `src/services/`, `src/storage/`, `src/i18n/`.
- `server/`: `pyproject.toml`, lockfile, `app/main.py`, `app/core/config/`, `app/core/errors/`, `app/core/logging/`, `app/core/health/`, `app/modules/*/`, `app/worker/` (empty), `openapi/v1.json`, `tests/`.
- `tools/synthetic/`, `tools/openapi/`, `tools/dev/`.
- `ops/env/example.env` (names only).
- `.github/workflows/ci.yml`, root configuration files, `docs/dev-setup.md`.

## Database changes

None. CI starts PostgreSQL with PostGIS and one test proves it can be reached. Tables begin in S02.

## API changes

- `GET /v1/health/live`. Class public (declared in the registry by S02). No sign-in. Answers 200 `{"status": "ok"}` while the process runs. It checks nothing else.
- `GET /v1/health/ready`. Class public. Answers 200 `{"status": "ok", "checks": [{"name", "ok"}]}` when every registered check passes, and 503 with code `not_ready` otherwise. Check names only; never an address or a credential. S01 registers one check, `config`. S02 and S03 add theirs.
- **The standard error shape**, used by every route for the whole census: `{"error": {"code", "message": {"kn", "en"}, "request_id", "retry_after_seconds"?, "fields"?}}`. `fields` lists the path and a reason code for each bad field and never repeats a submitted value. No stack trace and no internal name is ever returned.
- Codes added here: `not_found` (404), `method_not_allowed` (405), `invalid_request` (422), `too_large` (413), `not_ready` (503), `internal_error` (500).
- **Headers.** `X-Request-Id` is returned on every answer. Four optional request headers are declared for every route and logged: `X-App-Version`, `X-App-Build`, `X-Platform`, `X-OS-Version` (engineering default names; the app sends them from S05 and S29 fills the build number).
- No write route exists yet. The repeat-key rule arrives with S02.

## UI and UX

One placeholder screen, not in the screen map: the placeholder name, and in development and preview builds the toolchain check lines. S04 moves its text into the language files. S05 replaces it with Welcome and language. No wording keys are added here.

## Security and privacy

- **Enforce.** No secret, key or certificate in the repository: example files hold names only; throwaway keys are made inside the CI job and never stored. A missing CI secret fails the run with a message that names the secret and prints no value.
- **Enforce.** Android backup off and clear-text traffic off in the app configuration from the first build.
- **Log.** Request ID, route template, method, status, milliseconds, the four client headers.
- **Never log.** Bodies, query strings, `Authorization`, any key on the deny list (name, mobile, code, token, payload, answers and their variants).
- **Never return.** A stack trace, a file path, a library name.
- **Never store.** Real names or allocated mobile numbers in any fixture: the generator is the only source of test people.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Configuration refuses to start | pytest, one case for each required setting removed, one for a wrong type, one for a development-only setting on live | Non-zero exit; the message names the setting and holds no value |
| Health routes | pytest interface | Live 200. Ready 200 with all checks. Ready 503 `not_ready` when a fixture check fails. |
| Error shape | pytest interface | Unknown route, wrong method, malformed body and an unhandled exception each return the standard shape, both sentences non-empty, no trace. Every catalogue code has both sentences. |
| Redaction | pytest unit, fixture `marked_values` (a synthetic name, a synthetic number, a six-digit code, a token-shaped string) | None of the four appears in the captured log output |
| Database reachable | pytest | The PostGIS version is returned |
| Contract | CI `contract` job; fixtures `removed-field`, `removed-route`, `added-optional-field` | Stale snapshot fails; stale types fail; the first two fixtures fail; the third passes |
| App configuration | Jest over the resolved configuration of each variant | Three distinct application IDs and bundle IDs; floors, portrait, New Architecture, SQLCipher option, backup off, clear-text off; no update setting and no `expo-updates` (activity 5) |
| Import rules | Jest running ESLint on two fixture files | Both fixtures are rejected |
| Smoke flow | Maestro, `e2e/smoke.yaml` | The app starts; the placeholder name shows; all five toolchain lines read "ok"; the cipher version is not empty |
| Generator | pytest | Same seed gives byte-identical output; 10,000 households hold names in both scripts and only synthetic numbers |
| Repository checks | CI `repo-checks` job; fixtures `added-skip`, `removed-test`, `tested-without-results` | Each fixture fails; the first two pass once listed in `tests/skip-reasons.md` (PA-48) |
| Scans | CI `security-scans` job | The secret scan finds a dummy key written at run time into a scratch folder, and finds nothing in the repository |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A required setting is missing at start | The server exits at once and names the setting |
| A request reaches an unknown route, or code raises an unexpected error | The standard error shape; the detail goes to the log under the request ID |
| The build option for SQLCipher is lost | The smoke flow fails on an empty cipher version, so the build never passes CI |
| A library brings an update client in | The check of activity 5 fails; the library is replaced or its client left out |
| A native library does not support the New Architecture | The build or `expo-doctor` fails; an alternative is chosen and recorded in ADR-0028 |
| CI cannot run an emulator or a simulator | Recorded; the affected criteria become [F]; ADR-0018 updated. A used-up allowance or an outage: rule 5 of ROADMAP instead (PA-48) |
| Someone tests in Expo Go | Not valid evidence. The project declares the development client and no criterion can be met in Expo Go. |
| An advisory has no fix | An allow entry with a reason and an expiry date; CI fails when it expires |

## Acceptance criteria

- [A] From a clean clone, the commands in `docs/dev-setup.md` install from lockfiles only, and lint, format check, type check and unit tests pass on both sides in CI.
- [A] The `server` job passes against PostgreSQL with PostGIS, and the PostGIS test passes.
- [A] The server refuses to start for every one of the required settings removed in turn, for a wrong type, and for a development-only setting on live; 0 messages contain a value.
- [A] `GET /v1/health/live` returns 200; `GET /v1/health/ready` returns 200 when healthy and 503 when a check fails.
- [A] Four failures (unknown route, wrong method, malformed body, unhandled exception) return the standard error shape with non-empty Kannada and English sentences and no stack trace.
- [A] The redaction test finds 0 of the 4 marked values in the log output.
- [A] The `contract` job fails on a stale snapshot, on stale generated types and on the two breaking fixtures, and passes on the added optional field.
- [A] The app configuration test passes for all three variants: 3 distinct application IDs, 3 distinct bundle IDs, floors API 24 and iOS 16.4, backup off, clear-text off, SQLCipher option on, and 0 update addresses, channels or certificates (PA-46).
- [A] Every library in the table above is in the lockfile, and `expo-doctor` and the SDK version check report 0 problems.
- [A] The `android-emulator` job installs the CI-built preview variant and the smoke flow passes on the newest stable image and on API 24, with all five toolchain lines "ok".
- [A] The `ios-simulator` job builds on a macOS runner and the same smoke flow passes.
- [A] The development and preview variants are installed together on one emulator and both package names are listed.
- [A] With aeroplane mode toggled on the emulator, the network line changes to off and back to on within 5 seconds each way.
- [A] `expo-updates` is in neither the app's dependency list nor its lockfile, and the check of activity 5 fails on a fixture that adds it (PA-46).
- [A] The two import-rule fixtures are rejected by lint.
- [A] The generator test passes: identical output for one seed, and 10,000 of 10,000 households carry only synthetic mobile numbers.
- [A] The scans report 0 secrets, 0 high or critical advisories with a fix available and 0 high-severity code findings; the scanner self-test finds its dummy key.
- [A] A deliberately failing test turned a CI run red; the run is linked in Progress notes.
- [A] The download size of the 32-bit and 64-bit ARM builds is printed by CI and recorded as the baseline (the limit is checked in S29).
- [F] The preview APK built by CI installs on a real phone running Android 7 or later and shows all five toolchain lines "ok". Gate G1.
- [A] The test guard fails when a skip marker is added or the number of tests falls, unless `tests/skip-reasons.md` lists it: a fixture that adds a skip and one that removes a test both fail, and each passes once listed (4 of 4; PA-48).
- [A] The stage-results checker fails a fixture stage file marked TESTED whose Progress notes lack a result line for one [A] criterion, and passes it with every line present (2 of 2; PA-48).
- [A] One scheduled CI run and one run started by hand, both green, are linked in Progress notes. Both need the build branch to be the repository's default branch (PA-48).

## Completion conditions

- Both phone jobs are proven, or the reclassification is recorded in ADR-0018 and in this file.
- ADR-0028 holds the exact versions and the native library list, and both lockfiles are committed.
- The real commands are in `.claude/rules/tests-ci.md`.
- Nothing is outside the layout of ADR-0002; if the layout changed, ADR-0002 and every rules file's `paths:` list changed in the same commit.
- Every Kannada sentence written here is marked as awaiting review.

## Documentation updates

- ADR-0028: exact versions, the CI runner, Xcode and emulator images, the native library list, the tools chosen (CI service, scanners, contract check, network-state library).
- ADR-0002: the layout as built. ADR-0018 only if a phone job could not run.
- `.claude/rules/tests-ci.md`: commands, the CI location, the synthetic number range. `.claude/rules/server-api.md`: the error shape and the header names.
- `docs/dev-setup.md` (new). `server/openapi/v1.json` (first snapshot).
- `docs/FIELD-VERIFICATION.md`: the one [F] row.
- No table and no screen-map change.

## Handoff

- **S02** receives the server skeleton, typed configuration with its three flags, the error catalogue, the readiness check list, the `server` job and the contract commands.
- **S03** receives a server that starts from environment names alone, and the health routes its smoke test calls.
- **S04** receives the app shell, Jest, ESLint to extend, Maestro and both phone jobs, on which the screenshot harness is built.
- **S05** receives Expo Router, the generated types, the error shape and the header names.
- **S06** and **S09** receive a binary that already contains SQLCipher, the key store and a working signature check, and the two import rules. S09 may grow the toolchain check into its self-check screen.
- **S29** receives the variants.
- **Stand-ins left in place:** placeholder application IDs (OQ-22, before the first store upload, gate G1); placeholder name and icon (D17, before G2); throwaway signing key (S29, real key before G1); no Firebase file (S41).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-22 | Owner decision before gate G1. Placeholder IDs until then. |
| OQ-27 | Closed by the owner (PA-46): no over-the-air updates, so no update client here. |
| D17 | Owner decision before gate G2. Placeholder name until then. |
| OQ-16 | Default adopted: Kannada error sentences are written here and marked as awaiting review. |

## Master plan sections implemented

- Part 18, Stage 1: project set-up with automatic builds and tests for Android and iPhone; "delivers test builds for Android and iPhone, the server".
- Part 11: the stack; development builds, not Expo Go; the server's modules; the interface rules on one versioned interface and on errors; app updates as PA-46 leaves them (store builds only).
- Part 16: tests 1, 2 and 9 (scans); the generator of Kannada and English names; synthetic data only.
- Part 9: no secrets in the repository; logs without personal details.

## Progress notes

- [x] 1 Facts checked and ADR-0028 written
- [x] 2 Layout
- [x] 3 App shell with three variants
- [x] 4 Native libraries
- [x] 5 No update client: the check
- [x] 6 Placeholder screen and toolchain check
- [ ] 7 Network state proven
- [x] 8 App quality tools
- [x] 9 Server skeleton
- [x] 10 Typed configuration
- [x] 11 Health, errors, logs
- [x] 12 Contract snapshot, types, breaking-change check
- [x] 13 Server quality tools
- [x] 14 Database for sessions
- [x] 15 Synthetic generator skeleton
- [x] 16 CI workflows
- [ ] 17 CI proven alive; phone jobs proven or reclassified
- [x] 18 Set-up note and commands written
- [x] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. `open` waits for CI; its line gives what a session could show without it.

- A1 | pass | Installed from lockfiles on clean machines; lint, format and types clean on both sides; 453 server and tool tests, 1,789 app tests passed | `ci.yml`, jobs `server` and `mobile` | e230897 | 51101993542 | 2026-12-22
- A2 | pass | 453 passed against PostgreSQL 18 with PostGIS from the pinned image, the PostGIS test among them | `ci.yml`, job `server` | e230897 | 51101993542 | 2026-12-22
- A3 | pass | 2 of 2 required settings, 3 wrong values, 1 development-only setting on live: all refused; 0 values in a message | `uv run pytest tests/core/test_configuration.py` | 15247c3 | none | 2026-12-22
- A4 | pass | 200; 200; 503 when a check fails and when a check raises | `uv run pytest tests/core/test_health.py` | 15247c3 | none | 2026-12-22
- A5 | pass | 4 of 4 in the standard shape, both sentences filled, 0 traces | `uv run pytest tests/core/test_errors.py` | 15247c3 | none | 2026-12-22
- A6 | pass | 0 of 4 marked values in the log | `uv run pytest tests/core/test_logs.py` | 15247c3 | none | 2026-12-22
- A7 | pass | 15 of 15 cases as they should be, stale snapshot, stale types and the three named fixtures among them | `ci.yml`, job `contract`; `tools/openapi/self-test` | e230897 | 51101993542 | 2026-12-22
- A8 | pass | 3 of 3 variants; 3 application IDs, 3 bundle IDs; 0 update settings | `npm test`, `config/app-config.test.ts` | 15247c3 | none | 2026-12-22
- A9 | pass | Every library is in the lockfile; `expo-doctor` 20 of 20, the version check "up to date": 0 problems | `ci.yml`, job `mobile` | e230897 | 51101993542 | 2026-12-22
- A10 | pass | On both images (API 24 and the newest) the build made by the job starts, and every line of the smoke flow says ok | `tools/phone/android-smoke` | 82439f7 | run 51208580240, `android-emulator` | 2026-12-23
- A11 | pass | Built and signed for the machine only on GitHub's Mac (Xcode 26.6), installed on an iPhone 17 with iOS 26.5; the smoke flow passed in 1 min 34 s | `phone.yml`, `tools/phone/ios-smoke` | a13739d | run 51149152528, `ios-simulator` | 2026-12-22
- A12 | pass | Both installed on one emulator (API 24); `org.example.communitycensus.dev` and `org.example.communitycensus.preview` listed | `phone.yml`, `tools/phone/android-smoke` | 2d428e7 | 51114863109 | 2026-12-22
- A13 | pass | Seen at once and after 2.2 s on the newest image, at once both ways on Android 7 (off, then back on) | `tools/phone/network-flows` | 82439f7 | run 51208580240, `android-emulator` | 2026-12-23
- A14 | pass | In neither; the fixture that adds it fails the check | `npm test`, `config/checks/update-client.test.ts` | 15247c3 | none | 2026-12-22
- A15 | pass | 2 of 2 rejected | `npm test`, `eslint/boundaries.test.ts` | 15247c3 | none | 2026-12-22
- A16 | pass | Identical bytes for one seed; 10,000 of 10,000 numbers synthetic | `uv run pytest ../tools/synthetic` | 15247c3 | none | 2026-12-22
- A17 | pass | 0 secrets in the files and in the whole history; 0 high or critical advisories (9 medium noted, 2 lockfiles, database of the day); 0 high findings by 180 rules; dummy key found | `tools/scan/secret-scan`; `dependency-scan --offline`; `code-scan` | 15247c3 | none | 2026-12-22
- A18 | pass | One test that fails on purpose: 1 failed, 453 passed, job `server` and the run red, the other five jobs green. The next commit took the test back | `ci.yml` on push: https://github.com/aviSka22/CommunityCensus/actions/runs/51103011991 | 9b881cd | 51103011991 | 2026-12-22
- A19 | pass | Baseline of the preview variant: 15.1 MB on arm64-v8a, 13.5 MB on armeabi-v7a | `phone.yml`, `tools/phone/android-size` | 2d428e7 | 51114863109 | 2026-12-22
- A20 | pass | 4 of 4 | `uv run pytest -c pyproject.toml ../tools/checks` | 15247c3 | none | 2026-12-22
- A21 | pass | 2 of 2 | `uv run pytest -c pyproject.toml ../tools/checks` | 15247c3 | none | 2026-12-22
- A22 | open | Not run | needs CI: PROGRESS, "Waiting for the owner" (billing and the default branch) | 15247c3 | none | 2026-12-22

Engineering choices made here, each open to change:

- A push that changes only documents runs `repo-checks` and `security-scans`; the other jobs of `ci.yml` run when anything else changed since the last green commit. They would only repeat a known result, and minutes are short (PA-48).
- The phone jobs have a workflow of their own, so that a push of server code does not cancel a phone run half way. A line in `docs/test-records/stage-close.md` starts them at stage close.
- The secret, dependency and code scans need no account: gitleaks, osv-scanner, semgrep. Ruff's security rules cover the server's Python as well.
- `tools/dev/db-up` serves sessions and CI alike, so one file pins the database image.
- Activity 17 names a throwaway branch. The owner allows work on the build branch only, so the failing test will be one commit there, taken back by the next.

Session log (newest first):

- 2026-12-22: GitHub runs jobs since the owner made the repository public. First run red: the pinned uv cannot fetch Python 3.13.18, so CI takes it from `setup-python`. Second run red: a restore test that did not use sudo (S03). Third run, 51101993542, all six jobs of `ci.yml` green. `phone.yml` has not been green yet.
- 2026-12-22: all code activities done. CI refused every job for billing reasons (runs 51010941892 and after); all checks that need no CI were run from a clean clone of c0de5cd, and the code scan again on the commit named above. The Android and iPhone builds have never been compiled: no Android SDK or Mac here.
- 2026-12-22: the owner's instruction quoted in PROGRESS; stage begun.
- 2026-12-22: sign-off review (PA-48, PA-51): CI triggers and minutes, test guard, results checker, pinned images, contacts picker.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): update client, channel, certificate and header removed; two criteria rewritten.
