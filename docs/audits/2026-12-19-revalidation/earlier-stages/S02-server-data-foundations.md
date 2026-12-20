# S02. Server data foundations: database, logins, submissions, ledger

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The PostgreSQL and PostGIS database exists with forward-only migrations, two database logins, and the two tables that are never altered: submissions as received and the hash-chained ledger. An audit-event writer is available to every later stage.

**Why.** Everything else is built on these tables. The plan keeps every submission exactly as received and builds the register from it, so that no later bug can damage a record (Part 10). No role can delete a record (QL1).

Requirement codes delivered here: QL1.

## In scope

- Migration tooling, forward-only, run with a separate release login (Part 10).
- The server's own database login cannot delete rows, empty tables or change structure (Part 9, database layer).
- Tables: `submission`, `ledger_entry` (each entry carries the hash of the one before), a first `household` and `person` register with coded columns, `history`, and `audit_event`.
- Append-only enforcement on submissions, ledger, history and audit, at the database level.
- A ledger service: append an event and return its number, inside the caller's transaction.
- An audit writer: who, what, when, which device, record IDs only, no personal details.
- A chain-verification function used later by the nightly check.
- A minimal `member` and `device` table for members entered by the technical team (full people model in S17).

## Out of scope

- The sync route (S07), the permission model (S17), duplicate fields such as the name key (S28).
- Hosted databases and backups (S03).

## Dependencies

Earlier stages:

- [S01](S01-repo-tooling-ci.md): Repository, tooling and CI baseline

Needed from outside the session:

- Choice of migration tool if not made in S01 (OQ-09).

## Areas and files touched

- `server/migrations/**`, `server/app/core/**`, `server/app/modules/ledger/**`, `server/tests/**`.
- `.claude/rules/database.md`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- New tables as listed, following the sketch in Part 10. IDs for households and people are supplied by the phone and never change.
- Every household row carries village, hobli, taluk and district IDs (filled once S11 exists).
- No API routes.

## Deliverables

- Migrations that build the schema from nothing.
- The ledger service, audit writer and chain verifier with tests.
- A short data dictionary started in `docs/data-dictionary.md` (handed over under Part 20).

## Tests required

- Unit tests for chain hashing and verification, including a deliberately altered row.
- A test that connects with the application login and proves DELETE, TRUNCATE, UPDATE on append-only tables and DDL are all refused.
- A migration test: empty database to current schema, run in CI.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A transaction that fails half way leaves no ledger entry and no submission.
- Two writers at once still produce an unbroken chain with no duplicate number.
- An altered ledger row is reported by the verifier with its number.

## Acceptance criteria

- CI builds the schema from an empty database using only the release login.
- Using the application login, every attempted delete, truncate, update of an append-only table and structure change fails; the test lists each attempt and its refusal.
- 1,000 ledger entries appended by 10 concurrent writers verify as one unbroken chain.
- Changing any one stored ledger row makes verification fail and name that row.
- Audit rows contain no name, mobile number or other personal field (checked by a test on the schema).

## Exit conditions

- The append-only rule and the two-login rule are written in `.claude/rules/database.md`.
- No table uses a design that would need reshaping for the analytics application (checked against the table in Part 10).

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-09 | decide here | Migration tool, database access library. |

## Master plan sections implemented

- Part 10 (what is stored; the sketch; design choices; changing the structure; the rule for change).
- Part 9 (database layer; the audit trail).
- Part 3, QL1.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Migration tooling, forward-only, run with a separate release login (Part 10)
- [ ] The server's own database login cannot delete rows, empty tables or change structure (Part 9, database layer)
- [ ] Tables
- [ ] Append-only enforcement on submissions, ledger, history and audit, at the database level
- [ ] A ledger service: append an event and return its number, inside the caller's transaction
- [ ] An audit writer: who, what, when, which device, record IDs only, no personal details
- [ ] A chain-verification function used later by the nightly check
- [ ] A minimal `member` and `device` table for members entered by the technical team (full people model in S17)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
