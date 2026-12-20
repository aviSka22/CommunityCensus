---
paths:
  - "server/tests/**/*"
  - "apps/mobile/**/*.test.{ts,tsx}"
  - "apps/mobile/**/__tests__/**/*"
  - "apps/mobile/.maestro/**/*"
  - "tools/**/*"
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
- A stage is TESTED when every [A] criterion has a recorded pass and every [X] criterion has passed against its stand-in. Every [F] and [X] criterion is entered in `docs/FIELD-VERIFICATION.md`, where a person records its result.
- TESTED never means verified on real phones. Say so wherever a reader might assume it.
- A test is never weakened, skipped or deleted to make a stage pass. If a test is wrong, say why in the stage file.
- A failed [F] or [X] check opens a fix rated by the severity table below. Severity 1 and 2 fixes come before any new stage.

## The release gate

Nothing is released without: all automated tests passing; the upgrade test; any database change rehearsed on a restore target; a staged roll-out; the smoke test; a written way back.

## Severity

| Level | Meaning | Response |
| --- | --- | --- |
| 1 | A record lost, or data seen by someone who should not see it | Release stopped or fixed the same day. Owners told. |
| 2 | Collection or sync blocked for many members | Fixed within a day |
| 3 | Anything else | Next weekly release |

## Commands

Not yet defined. S01 writes the real build, lint and test commands here.

## Conventions added during implementation

None yet.
