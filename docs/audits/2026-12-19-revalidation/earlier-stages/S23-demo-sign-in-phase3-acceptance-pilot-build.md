# S23. Demonstration sign-in, Phase 3 acceptance and the pilot build

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** A demonstration sign-in for store reviewers reaches sample data only. The plan's Stage 3 acceptance tests are run, a restore drill passes, and the pilot build is published to a closed test.

**Why.** Store reviewers cannot receive an invitation, so they need a way in that touches no real data (EN7). The pilot must start from an accepted build (Part 18).

Requirement codes delivered here: EN7.

## In scope

- Demonstration sign-in that reaches sample data only, isolated from the register.
- The full permission matrix test, the lifecycle cases, invitation expiry and revoking, OTP limits, run together.
- A restore drill on the test environment.
- The pilot build: a closed test on Google Play, and Apple's test channel if the Apple account is ready.
- The invitation page live with real store links.
- Pilot members invited through the app itself.

## Out of scope

- The pilot (S24). The public store release (S39, S42).

## Dependencies

Earlier stages:

- [S16](S16-speed-upgrade-safety-phase2-acceptance.md): Low-cost phone speed, upgrade safety and Phase 2 acceptance
- [S22](S22-team-tab-organisations-viewing-switch.md): Team tab, organisations and the viewing switch

Needed from outside the session:

- A Google developer account (D2; the plan allows the developer's company account as a written fallback). S03 for the restore drill.
- The lawyer's review (D3) is an exit condition set by the plan.

## Areas and files touched

- `server/app/modules/signin/demo/**`, `tools/synthetic/**`, `ops/release/**`, `docs/test-records/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- A marker that separates demonstration members and their sample data from the register (design to be recorded; see OQ-12).

## Deliverables

- The demonstration sign-in, the Phase 3 acceptance record, the closed-test build.

## Tests required

- A demonstration session cannot read, write or count anything in the real register (every route tried).
- The Stage 3 acceptance list of the plan, item by item.
- Restore drill: last night's copy restored and compared.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The demonstration credentials leak: they reach sample data only and can be switched off at once.
- The closed test is rejected by the store: the reason is recorded and the build is fixed and resubmitted.

## Acceptance criteria

- The generated permission tests pass for every route.
- A demonstration session returns only sample data on every route (automated test over all routes).
- A forwarded link does not admit another number; an expired or revoked invitation is refused; a switched-off member's records arrive in the held list; replacing a taluk leader changes nothing below (the plan's Stage 3 list, all pass).
- The restore drill passes with equal household count and last ledger number.
- The build is available to named testers through the store's closed test, or the blocking account issue is recorded.

## Exit conditions

- The lawyer's review is in. Pilot members are invited through the app itself. Avi and the committee agree to start the pilot.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D2 | gates exit | The body that owns the store accounts. |
| D3 | gates exit | Lawyer's written view. |
| OQ-12 | unresolved | How sample data is kept apart from the register. |

## Master plan sections implemented

- Part 3, EN7. Part 18, Stage 3 (delivers; tests; accepted when; before moving on).
- Part 19 (store accounts; reviewers get the demonstration sign-in). Part 16, tests 3 and 13.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Demonstration sign-in that reaches sample data only, isolated from the register
- [ ] The full permission matrix test, the lifecycle cases, invitation expiry and revoking, OTP limits, run together
- [ ] A restore drill on the test environment
- [ ] The pilot build: a closed test on Google Play, and Apple's test channel if the Apple account is ready
- [ ] The invitation page live with real store links
- [ ] Pilot members invited through the app itself
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
