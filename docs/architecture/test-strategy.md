# Test strategy

What is tested, with what, where it runs, and who can run it. Source: master plan Part 16, with PA-01. Conventions are in `.claude/rules/tests-ci.md`. Decision: ADR-0018.

Testing is not a final stage. Every stage file lists its own tests and criteria, and a stage is TESTED only on recorded results.

## 1. Who can run what

| Class | Means | Examples |
| --- | --- | --- |
| [A] Automated | A command in the session, or CI, including the phone emulator in CI | Unit, interface, permission, fault-injection, emulator flows, contrast and label checks |
| [F] Field | A person, a physical phone, real members or an outside firm | Timings on the reference phone, TalkBack and VoiceOver by ear, older members' trial, the outside security test, the pilot |
| [X] External | A real account, credential or hosted service; proven now against a stand-in | A real OTP by SMS, a store upload, a hosted deployment, a real push |

A development session runs in a cloud container with no phone, no emulator and no Xcode. Everything shaped like a phone therefore runs in CI: an Android emulator, and an iPhone simulator on a macOS runner. S01 proves both CI jobs work. If CI cannot run an emulator, the affected criteria become [F] and ADR-0018 is updated; nothing is silently skipped. A used-up allowance or an outage is not "cannot run"; it is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48). The phone jobs and the long kill loops run when app code changes, at stage close and nightly.

## 2. Test levels

| Level | Tool (default) | Introduced | Runs |
| --- | --- | --- | --- |
| Unit, server | pytest | S01 | Session and CI, every change |
| Unit, app | Jest | S01 | Session and CI, every change |
| Unit and interface, desktop | Vitest; Playwright's Electron driver for screens and the security baseline | S59 | Session and CI, every change to `apps/desktop/` |
| Interface and database | pytest against a real PostgreSQL with PostGIS, never a mock | S02 | Session and CI, every change |
| Contract | The committed OpenAPI file; CI fails on a removed or changed route or field; app types are generated from it | S01 | CI, every change |
| Permission matrix | Tests generated from the matrix files: every route, every role, in and out of area, own and not own, five special callers | S22, S23 | CI, every change |
| Component | React Native Testing Library; accessibility lint; contrast script; every pressable at least 48 by 48 | S04 | Session and CI |
| Screenshot matrix | Emulator flows capture each screen in 2 languages, 2 themes, 3 text sizes and 200 percent system scale, on development or preview builds, where screen protection is off (PA-26); each state that applies is forced by a test-build route; the probe's three counts (texts clipped, small targets, words broken across lines) are 0; the small profile is Android 7 with 2 GB of memory (design-system section 10; PA-52) | S04 | CI; images kept for a native reader |
| End to end on a phone | Maestro flows on the Android emulator and the iPhone simulator | S01 (one smoke flow), then each screen stage | CI |
| Sync faults, tier 1 | The engine and record store run headless against the real server with fault switches; property tests | S09, S16 | CI, every change to storage or sync |
| Sync faults, tier 2 | Emulator: force-stop, network off, clock change, storage full | S16 | CI, nightly |
| Sync faults, tier 3 | The device set | S21, S53 | [F] |
| Old versions | Recorded requests of every released build replayed against the current server | S09 onward | CI, every change |
| Server migration | From each released schema, with data, to head; as a non-superuser | S02 onward | CI |
| App upgrade | Install an archived build, seed drafts and waiting records, install the new build over it, compare every hash | S21, S29 | CI; real phones [F] |
| Build and install | Release APK installs and passes the smoke flow; release-build checks | S29 | CI |
| Soak | 2,000 households offline across restarts, then synced on a poor link | S21, S53 | CI headless; real phone [F] |
| Load | Locust using the server's own record code | S08 (smoke), S51 (full) | Smoke in CI; full run [X] on the hosted test environment |
| Security | Dependency, secret and code scans with fail thresholds; scripted attacks | S01, S52 | CI; outside firm [F] |
| Privacy canary | Marked synthetic values must not appear in logs, diagnostics, push payloads or audit rows | S30 | CI |
| Recovery | Restore, point-in-time restore, register rebuild, a tampered ledger row | S03, S43, S44 | CI against the stand-in; hosted run [X] |
| Accessibility | Labels, order, contrast by script; TalkBack and VoiceOver by a person | S04 onward | CI, and [F] |
| Localisation | Identical key sets and placeholders in both language files; no raw key; no hard-coded text | S04 onward | CI; native reading [F] |
| Phone speed | Emulator trend as a warning; the reference phone decides | S09 onward | [F] |
| Usability | Five to eight older members, twice | S21, S54 | [F] |
| Field pilot | Two taluks | S32 | [F] |

## 3. Rules

- The sync engine and the record store import nothing from React Native. They take storage, network and the clock as interfaces, so tier 1 can run them headless.
- A test is never weakened, skipped or deleted to make a stage pass. If a test is wrong, the stage file says why.
- Test data is synthetic only, from the generator in `tools/synthetic/`, repeatable from a seed. Synthetic mobile numbers are not real allocated numbers.
- Engineering checks that the plan says use "pilot data" use a synthetic set shaped like pilot data (PA-15).
- A result is recorded as: criterion, pass or fail, measured value, command and CI run or device and person, date.

## 4. Terms with a fixed meaning

| Term | Meaning |
| --- | --- |
| The app opens in under 3 seconds | Release build, cold start, median of 10 runs, reference phone |
| Poor connection | 50 kbit/s, 1 second delay, 5 percent loss |
| Smoke-load level | 20 records a second for 2 minutes, no errors, 95 in 100 answers under 1 second; the highest rate reached is recorded and not gated (PA-49) |
| About 40 MB | Play download size for each ARM target, reported by the bundle tool |
| By a wide margin | More than double a limit |
| The reference phone | An entry-level Android phone with 2 GB of memory, several years old, Android 7 or later (master plan Part 11) |
| The device set | At least eight real devices, as master plan Part 16 lists |

## 5. Field verification

- Every [F] and [X] criterion of every stage has a row in `docs/FIELD-VERIFICATION.md`, placed under the gate that first needs it: ID, stage, class, the check (what to do, its stand-in and runbook), result, who, date. The gate is the section the row sits in (PA-23).
- To make field checks quick, test builds carry a self-check screen (from S09) that runs the timings and scripted flows and shows the numbers, so a non-developer can clear a phase's rows in minutes.
- The four release gates and what each needs are in [ROADMAP](../ROADMAP.md).

## 6. The release gate

Nothing is released without: all automated tests passing; the upgrade test; any database change rehearsed on a restore target; a staged roll-out; the smoke test; a written way back (master plan Part 16).

## 7. Master plan tests and their owning stages

| Plan test | Stage |
| --- | --- |
| 1 Unit, 2 Interface | Every stage; set up in S01, S02 |
| 3 Permission matrix | S22, S23 |
| 4 Sync failure | S09, S16, S17, S21, S53 |
| 5 Soak | S21, S53 |
| 6 Upgrade | S21, S29, S53 |
| 7 Device set | S21, S53, S57 |
| 8 Load | S08 (smoke), S48, S51, S70 (desktop, with the desk loop) |
| 9 Security | S01, S23, S52; repeated for the desktop in S59 and S70 |
| 10 Accessibility | S04, S12, S21, S57 |
| 11 Usability with real members | S21, S54 |
| 12 Duplicate matcher | S37 |
| 13 Recovery | S03, S43, S44 |
| 14 Field pilot | S32 |
| 15 Low-cost phone speed | S09, S21, and each screen stage |
