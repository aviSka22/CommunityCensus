# S33. Reconciliation, ledger check, register rebuild, the status card and Phase 4 acceptance

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Each night the server proves that receipts issued, submissions stored and ledger entries are equal and that the ledger chain is unbroken. The register can be rebuilt from submissions and the ledger. Owners and one named super admin see a status card. The plan's Stage 4 acceptance tests are run.

**Why.** The daily check that phones' sent records equal the register's is how "no record lost" is measured (Part 1). A view of sync, backups and health that a non-developer can read was missing (gap 17).

Requirement codes delivered here: OP2.

## In scope

- Nightly reconciliation per phone and in total; any difference alerts the technical team and shows on the status card.
- Nightly ledger chain check; the day's ledger checksum sent to the owners.
- The register rebuild: build register and history again from submissions and ledger events, and compare with the live register.
- The status card: sync health, backups, the last restore drill, the last reconciliation.
- Recovery tests: a deliberate change to an old ledger row must be caught the same night.
- The Stage 4 acceptance run and record.

## Out of scope

- Full monitoring and alert routing (S34). System pages (analytics application).

## Dependencies

Earlier stages:

- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview
- [S27](S27-district-taluk-map-assignment.md): The district and taluk map with assignment
- [S28](S28-duplicate-finding-review.md): Duplicate finding and review
- [S29](S29-held-records-corrections.md): Held records and corrections
- [S30](S30-withdrawals-erasure-family-requests.md): Withdrawals, erasure and families' requests
- [S31](S31-quality-marker-verification-calls.md): Quality marker and verification calls
- [S32](S32-owner-alerts-digest-freeze.md): Owner alerts, the daily digest, push and account freeze

Needed from outside the session:

- S03 for real backup and drill data on the card. The committee's own people to review pilot data in the app (exit condition).

## Areas and files touched

- `server/app/worker/jobs/nightly/**`, `server/app/modules/ledger/rebuild/**`, `server/app/modules/overview/status/**`, `apps/mobile/src/screens/status/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `reconciliation_run`, `ledger_check_run`; reads `backup_run` and drill results.
- API (proposed): status card (owners and the named super admin only).

## Deliverables

- The nightly jobs, the rebuild tool, the status card, the Phase 4 acceptance record.

## Tests required

- Reconciliation with a planted difference: one receipt with no submission, one submission with no ledger entry.
- A changed ledger row is caught by the nightly check.
- Rebuild on a synthetic register with corrections, duplicates, withdrawals and erasures: equal to the live one.
- The status card is refused to every role but owners and the named super admin.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A ledger row is altered: caught the same night, owners and technical team alerted.
- The register is damaged: rebuilt from submissions and ledger.
- A nightly job fails to run: the card shows the check as overdue, not as passed.

## Acceptance criteria

- A changed ledger row is caught the same night.
- The rebuilt register equals the live one, row for row, on a synthetic set of at least 10,000 households with every status present.
- Planted reconciliation differences are each reported with the phone and record concerned.
- Counts match a manual count and never mix waiting records into the count (re-run from S26 on pilot or synthetic data).
- The status card shows four items, each with a time and a plain-word state, to the right roles only.
- The remaining Stage 4 criteria of the plan (map assignment, duplicates at target rate, two-person duplicate mark, account freeze, audit and digest) are re-run together and recorded.

## Exit conditions

- The committee's own people, not the developer, review the pilot data in the app.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-20 | process | The exit condition needs the committee's people. |

## Master plan sections implemented

- Part 8 (daily reconciliation). Part 10 (changing the structure: rebuild). Part 15 (routine: every night).
- Part 12 (sync health, backups, the restore drill). Part 16, test 13. Part 3, OP2. Part 18, Stage 4 (accepted when; before moving on).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Nightly reconciliation per phone and in total; any difference alerts the technical team and shows on the status card
- [ ] Nightly ledger chain check; the day's ledger checksum sent to the owners
- [ ] The register rebuild
- [ ] The status card: sync health, backups, the last restore drill, the last reconciliation
- [ ] Recovery tests: a deliberate change to an old ledger row must be caught the same night
- [ ] The Stage 4 acceptance run and record
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
