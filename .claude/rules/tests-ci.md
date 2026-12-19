---
paths:
  - "server/tests/**/*"
  - "apps/mobile/**/*.test.{ts,tsx}"
  - "apps/mobile/**/__tests__/**/*"
  - "tools/**/*"
  - ".github/**/*"
  - "docs/test-records/**/*"
---

# Tests and CI

Source: master plan Part 16. The CI location in `paths:` is an assumption until S01 chooses the CI service (OQ-09).

## A feature is done only when

- It works offline where it should.
- It works in both languages, both themes and the largest text size.
- It has its permission test.
- It writes its audit entry.
- It has its loading, empty and error states.

## What is tested

- Unit tests for form rules, checks, hashing, the permission check and the record state machine. Every change.
- Interface tests for every server route: good input, bad input, repeats. Every change.
- The permission matrix test, generated from the matrix: every route against every role, inside and outside the area. A route with no entry fails the build.
- The sync failure suite with faults injected at the server. Every release, and any change to storage or sync code.
- Upgrade tests from every released version, with drafts and waiting records. Every release.
- Timings on the reference phone for any stage that adds a screen.

## Test data

- Synthetic only, from the generator in `tools/synthetic/`: Kannada and English names and households, repeatable from a seed.
- Test servers never hold real family data. Never copy live data to a test or development machine.

## Recording results

- Write actual results (numbers, device, command, date) in the stage file. "Expected to pass" is not a result.
- A criterion that needs a person, a real device or an outside firm stays open until that person records the result. The stage is then IMPLEMENTED, not TESTED.
- A test is never weakened, skipped or deleted to make a stage pass. If a test is wrong, say why in the stage file.

## The release gate

Nothing is released without: all automated tests passing; the upgrade test; any database change run against a restored backup; a staged rollout; a written way back.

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
