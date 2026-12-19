# S01. Repository, tooling and CI baseline

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** An empty but working project. The Expo TypeScript app builds as a development build for Android and iPhone, the FastAPI server starts and answers a health check, and every change runs lint, type checks and tests automatically.

**Why.** Part 18 Stage 1 begins with project set-up and automatic builds and tests for both platforms. The encrypted phone database does not work in Expo Go, so the team needs its own development builds from the first day (Part 11).

## In scope

- Create the folder layout of ADR-0002 (an assumption): `apps/mobile`, `server`, `tools`, `ops`, `data`.
- Expo and TypeScript app shell with development-build configuration for Android and iPhone. No reliance on Expo Go.
- FastAPI program skeleton with the module folders named in Part 11 (sign-in, people, forms, sync, ledger, quality, overview, announcements, and an empty reports module), one versioned interface (`/v1`), a health route.
- The standard error shape: a code for the app and a sentence for the person in Kannada and English (Part 11 interface rules).
- Lint, format, type-check and unit-test runners on both sides, with one sample test each.
- CI that runs all checks and builds on every change, plus dependency and code scanning (Part 16, test 9).
- Skeleton of the synthetic data generator in `tools/synthetic` (Kannada and English names and households, seeded and repeatable).
- Secret handling: an example environment file with names only, ignore rules, a secret scan in CI.

## Out of scope

- Any feature screen, database table or hosting (S02 to S05).
- Store accounts and store builds (S23, S39, S42).

## Dependencies

Earlier stages: none.

Needed from outside the session:

- The start gate in docs/ROADMAP.md (user approval, decisions D1 and D16).
- Choice of CI service and build service (OQ-09). An Apple account for iPhone builds (OQ-13).

## Areas and files touched

- `apps/mobile/**`, `server/**`, `tools/synthetic/**`, CI configuration, root configuration files.
- `.claude/rules/tests-ci.md` (record the real build and test commands).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- No tables.
- API: `GET /v1/health` (proposed name). The shared error shape.

## Deliverables

- A buildable app shell and a runnable server skeleton.
- A CI pipeline that tests both and builds the app.
- The generator skeleton and a developer set-up note in `docs/dev-setup.md`.
- An ADR for each tooling choice made here (CI service, test runners, migration tool if chosen).

## Tests required

- Sample unit tests on both sides run in CI.
- A deliberately broken test turns CI red (shown once, then reverted).
- The generator gives the same output for the same seed.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A missing CI secret fails the run with a clear message and never prints the secret.
- An unknown route returns the standard error shape, not a stack trace.
- A build made in Expo Go is not treated as valid evidence.

## Acceptance criteria

- From a clean clone, the documented commands produce an Android development build that installs on a real phone and shows a placeholder screen.
- The iPhone development build succeeds in CI, or the stage record states that it is blocked by OQ-13 and by nothing else.
- The server starts locally, `GET /v1/health` returns 200, and an unknown route returns the standard error with Kannada and English sentences.
- CI runs on every push and fails when any test, lint or type check fails.
- The secret scan finds no key, password or real personal data in the repository.

## Exit conditions

- Build, test and run commands are written into `.claude/rules/tests-ci.md`.
- Tooling choices are recorded as ADRs and OQ-09 is updated for the items settled.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D1, D16 | start gate | The plan says both are needed before anything is built. |
| OQ-09 | decide here | CI service, test runners. |
| OQ-10 | assumption | Repository layout (ADR-0002). |
| OQ-13 | may block iPhone build | Apple account for early builds. |

## Master plan sections implemented

- Part 18, Stage 1 (project set-up, automatic builds and tests).
- Part 11 (stack; development builds; interface rules; modules of the server).
- Part 16 (tests 1 and 9; the synthetic data generator).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Create the folder layout of ADR-0002 (an assumption): `apps/mobile`, `server`, `tools`, `ops`, `data`
- [ ] Expo and TypeScript app shell with development-build configuration for Android and iPhone. No reliance on Expo Go
- [ ] FastAPI program skeleton with the module folders named in Part 11 (sign-in, people, forms, sync, ledger, quality, overview, announcements, and an empty reports module), one versioned interface (`/v1`), a health route
- [ ] The standard error shape
- [ ] Lint, format, type-check and unit-test runners on both sides, with one sample test each
- [ ] CI that runs all checks and builds on every change, plus dependency and code scanning (Part 16, test 9)
- [ ] Skeleton of the synthetic data generator in `tools/synthetic` (Kannada and English names and households, seeded and repeatable)
- [ ] Secret handling: an example environment file with names only, ignore rules, a secret scan in CI
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
