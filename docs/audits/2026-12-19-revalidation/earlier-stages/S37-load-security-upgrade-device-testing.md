# S37. Load, security, upgrade and device testing

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The server holds at 10,000 members, the controls hold against a deliberate attacker, updates from every earlier build are safe, and a staged over-the-air update can be rolled back. Findings are fixed.

**Why.** Nothing opens untested (Part 17). Testing is weighted toward saving, syncing and access (Part 16).

## In scope

- Load test: 100 submissions a second for 10 minutes; 10,000 phones checking in within an hour; the basic overview under load.
- Security tests: automated scans, OTP flooding, attempts to read another area, an attempted delete with the server's own database login; preparation for and fixes from the outside firm's test.
- Upgrade tests from every earlier build, with drafts and waiting records.
- The device set again (at least eight real devices).
- The soak test again on the hardened build.
- Over-the-air updates for wording and small fixes: to a pilot group first, then everyone, with roll-back; never changing the phone database's structure without the full upgrade tests.
- Fixes and speed work arising from all of the above.

## Out of scope

- New features.

## Dependencies

Earlier stages:

- [S34](S34-backups-drills-monitoring-procedures.md): Backups, restore drills, monitoring and written procedures
- [S35](S35-named-data-request-route-weekly-sheet.md): The named data request route and the weekly totals sheet
- [S36](S36-analytics-proof-reports-contract.md): Proof for later analytics and the written reports interface

Needed from outside the session:

- An outside security tester, booked and quoted (D14). The device set. Choice of update service (OQ-09).

## Areas and files touched

- `tools/load/**`, `tools/security/**`, `ops/release/ota/**`, any area needing a fix, `docs/test-records/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- None planned.

## Deliverables

- Load and security test tools and results, the over-the-air update set-up, the fix list with each fix closed or deferred with a reason.

## Tests required

- As listed in scope; each produces a dated record with numbers.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The server is unavailable under load: phones keep collecting and return spread over time.
- A bad release: rolled back; phones' stored records are never part of what is rolled back.
- The outside test finds a serious hole: fixed and re-tested before S39.

## Acceptance criteria

- 100 submissions a second are held for 10 minutes with zero errors, and 10,000 simulated phones check in within one hour.
- No serious finding from the outside test is open.
- Upgrades from every earlier build keep all drafts and waiting records.
- A staged over-the-air update reaches the pilot group, is rolled back, and nothing is lost.
- Attempts to read another area and to delete with the server's database login all fail (re-run of S02 and S17 tests against the test environment).
- The sync failure suite passes on every phone in the device set.

## Exit conditions

- Every finding is fixed or explicitly accepted in writing by Avi.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D14 | gates exit | The outside security test. |
| OQ-19 | propose and confirm | How the pilot group for staged updates is defined. |
| OQ-09 | decide here | The build and update service. |
| OQ-20 | process | Tests that need real devices and an outside firm. |

## Master plan sections implemented

- Part 16 (tests 4 to 9; the release gate). Part 11 (size and load; app updates). Part 18, Stage 5 (tests; accepted when).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Load test
- [ ] Security tests
- [ ] Upgrade tests from every earlier build, with drafts and waiting records
- [ ] The device set again (at least eight real devices)
- [ ] The soak test again on the hardened build
- [ ] Over-the-air updates for wording and small fixes
- [ ] Fixes and speed work arising from all of the above
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
