# S17. Assignments and the single permission check

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Members hold assignments of one role over one area. One permission check, by role, area and action, guards every server route and is closed by default. Tests generated from the permission matrix prove every route against every role.

**Why.** Access comes from role plus area, not from who added whom (gap 3). The server checks both on every request; hiding a screen is never the protection (Part 4).

Requirement codes delivered here: PE1, PE2, PE7, PE8.

## In scope

- The seven roles of Part 4 and the `assignment` model: role, area, organisation if any, start and end dates, who granted it. A person can hold several.
- The permission matrix of Part 4 stored as one machine-readable table in the repository; the check and the tests both read it.
- One check used by every route; the area limit is part of the database query itself.
- A new route with no entry in the table fails the build.
- The permissions reserved for the analytics application exist in the model, switched off.
- Owners' and super admins' phone numbers never appear in any response to a lower level (PE8).
- Nobody approves an action on their own records or their own request (rule in the check, used from S25).
- Existing routes (sign-in, sync, forms, reference) brought under the check.
- A set-up script for the first owners, run by the technical team on the committee's written word.

## Out of scope

- Invitations (S18), lifecycle actions (S21), Team screens (S22).

## Dependencies

Earlier stages:

- [S02](S02-server-data-foundations.md): Server data foundations: database, logins, submissions, ledger
- [S05](S05-welcome-otp-sign-in.md): Welcome, language and OTP sign-in
- [S11](S11-place-lists-pickers.md): Place lists and pickers

Needed from outside the session:

- Decision D11 (meaning of district-level leadership); the plan's reading is followed.

## Areas and files touched

- `server/app/core/permissions/**`, `server/app/modules/people/**`, `server/tests/permissions/**`, `data/reference/permission-matrix.*`.
- `.claude/rules/access-audit.md`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `member` (extended), `assignment`, `organisation` (name and lead only; managed in S22).
- No new member-facing route; every existing route gains a matrix entry.

## Deliverables

- The assignment model, the permission check, the matrix file and the generated test suite.

## Tests required

- Generated tests: every route, every role, inside and outside the area, expected result from the matrix.
- A route added without a matrix entry fails CI (shown once).
- A response-scanning test: no response to an admin or below contains an owner's or super admin's number.
- A person with two assignments gets the union of both areas and nothing more.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Someone tries to read another area: refused, and the refusal is logged.
- An assignment past its end date grants nothing.
- A request with no matching rule is refused (closed by default).

## Acceptance criteria

- The generated permission tests pass for every route that exists, and the count of route-role-area cases is recorded.
- Adding a route without a matrix entry fails the build.
- A query made as a taluk leader for a household in another taluk returns nothing, and the SQL shows the area filter (test inspects the query).
- No response to a lower role ever contains an owner's or super admin's number (automated scan of all responses in the test suite).
- Each difference between the matrix and the prose of Parts 4, 5 and 13 is implemented as the matrix says and listed against OQ-04, OQ-06 and OQ-07.

## Exit conditions

- The matrix file is the single source for permissions; `.claude/rules/access-audit.md` says so.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D11 | follows plan recommendation | District-level leadership is the admin role assigned to a district. |
| OQ-04, OQ-06, OQ-07 | unresolved | Places where the matrix and the prose differ. |

## Master plan sections implemented

- Part 4 (roles; rules for every role; permission matrix; reserved for the analytics application).
- Part 9 (server rules layer). Part 16, test 3. Part 3, PE1, PE2, PE7, PE8. Part 18, Stage 3.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] The seven roles of Part 4 and the `assignment` model
- [ ] The permission matrix of Part 4 stored as one machine-readable table in the repository; the check and the tests both read it
- [ ] One check used by every route; the area limit is part of the database query itself
- [ ] A new route with no entry in the table fails the build
- [ ] The permissions reserved for the analytics application exist in the model, switched off
- [ ] Owners' and super admins' phone numbers never appear in any response to a lower level (PE8)
- [ ] Nobody approves an action on their own records or their own request (rule in the check, used from S25)
- [ ] Existing routes (sign-in, sync, forms, reference) brought under the check
- [ ] A set-up script for the first owners, run by the technical team on the committee's written word
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
