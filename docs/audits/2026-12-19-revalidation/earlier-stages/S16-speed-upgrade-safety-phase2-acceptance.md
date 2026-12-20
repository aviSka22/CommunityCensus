# S16. Low-cost phone speed, upgrade safety and Phase 2 acceptance

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Every speed limit is met on the reference phone, one layout adapts from a small phone to a tablet, an app update never harms what a phone holds, and the plan's Stage 2 acceptance tests are run and recorded.

**Why.** The app must run well on low-cost phones (Part 11) and every released app version must be able to upload for the whole census (SY8). Stage 2 does not hand over until its acceptance tests pass (Part 18).

Requirement codes delivered here: LA3, LA4, SY8.

## In scope

- Speed work against the limits: opens under 3 seconds, Add household under 1 second, step change under a third of a second, Save under 1 second.
- Memory does not grow across 200 households in one sitting; download stays under about 40 MB.
- One adaptive layout: the form in a centred column, buttons keep their size (LA3).
- Upgrade safety: stored record bytes are never converted; the database file is copied before any change to its structure and restored if the change fails.
- The update available or required screen.
- The full sync failure suite run on the device set; the soak test; the upgrade test from the Phase 1 build.
- Usability session scripts for five to eight older members; accessibility pass of the collection flow.

## Out of scope

- Load and security testing of the server (S37).

## Dependencies

Earlier stages:

- [S11](S11-place-lists-pickers.md): Place lists and pickers
- [S12](S12-location-rule-duplicate-warning.md): Location rule and the duplicate warnings
- [S15](S15-home-my-entries-nudges-app-lock.md): Home, My entries, sync details, nudges and app lock

Needed from outside the session:

- The reference phone and a device set of at least eight real devices (Part 16, test 7).
- Five to eight older members for the usability session; the committee's form freeze (D4); Kannada wording.

## Areas and files touched

- `apps/mobile/**` (performance), `apps/mobile/src/storage/migrations/**`, `tools/soak/**`, `docs/test-records/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Phone database structure versioning with copy-before-change. No server change.

## Deliverables

- Performance fixes, the upgrade mechanism, the soak tool, the test scripts.
- A Phase 2 acceptance record with measured numbers per device.

## Tests required

- Timed runs of the four speed limits on the reference phone.
- Soak: 2,000 households entered offline across restarts, then synced over a poor connection.
- Upgrade from the Phase 1 build with drafts and waiting records present.
- A structure change that fails half way: the copied database is restored.
- Layout check on a small phone, a large phone and a tablet.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The app is updated with records waiting: nothing stored is converted or lost.
- A failed structure change: the copy is restored and the member can still upload.
- The phone is nearly full during the soak: warnings appear and no record is damaged.

## Acceptance criteria

- The sync failure suite passes on every phone in the device set.
- 2,000 households entered offline all arrive, none twice.
- An older first-time user enrols a family of five in under 10 minutes after one demonstration.
- An upgrade from the Phase 1 build keeps all drafts and waiting records (counts and hashes compared).
- Every speed limit in Part 11 is met on the reference phone; memory after 200 households is within 10 percent of memory after 20.
- Criteria that need people or devices not available to the session are listed as open, and the stage is not marked TESTED until they are done.

## Exit conditions

- The committee signs the form as frozen (D4). The usability problems found are fixed.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D4 | gates exit | The frozen form. |
| D5 | gates exit | Real place lists loaded (see S11). |
| OQ-20 | process | Who runs device and people tests that a coding session cannot. |

## Master plan sections implemented

- Part 11 (built for low-cost phones). Part 8 (failure case: app updated with records waiting).
- Part 16, tests 4, 5, 6, 7, 10, 11, 15. Part 3, LA3, LA4, SY8. Part 18, Stage 2 (tests; accepted when; before moving on).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Speed work against the limits
- [ ] Memory does not grow across 200 households in one sitting; download stays under about 40 MB
- [ ] One adaptive layout: the form in a centred column, buttons keep their size (LA3)
- [ ] Upgrade safety
- [ ] The update available or required screen
- [ ] The full sync failure suite run on the device set; the soak test; the upgrade test from the Phase 1 build
- [ ] Usability session scripts for five to eight older members; accessibility pass of the collection flow
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
