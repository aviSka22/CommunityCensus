# S22. Team tab, organisations and the viewing switch

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Leaders get a fourth tab, Team, loaded only for their role: members list, organisations, pending invitations. An admin switches data viewing on or off for members below, and named records of others are read online, a page at a time, with every read logged.

**Why.** All organisational work lives in the Team tab, and leaders' features must add nothing to a collector's phone (Part 5). A phone stores only what its own member entered (gap 5).

Requirement codes delivered here: PE4, PE6, CO2, PE3.

## In scope

- The Team tab by role, with its screens loaded only when a leader opens them.
- Members list for the leader's area: name, role, last active day, when the phone was last seen.
- Organisations: an owner or super admin adds an organisation as an admin under its own name with a named lead; real people hold the accounts.
- The viewing switch per the matrix; when on, named household records in the area are read online, in pages, never stored on the phone, each read logged with reader and record ID.
- Mobile numbers shown as last four digits on most screens.
- Entries outside the member's own area are allowed and flagged for review (CO2).
- Home and its role-specific lines ("reviews waiting" appears in Phase 4).

## Out of scope

- Basic counts and the overview (S26). The map (S27). Reviews and approvals (S25, S28 to S30). The quality marker (S31).

## Dependencies

Earlier stages:

- [S18](S18-invitations-otp-protection.md): Invitations and OTP protection
- [S21](S21-member-lifecycle-held-list.md): Member lifecycle and the held list

## Areas and files touched

- `apps/mobile/src/screens/team/**`, `server/app/modules/people/**`, `server/app/modules/overview/records/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `organisation` managed; `viewing_switch` (area, on or off, set by). `household.out_of_area` flag. Audit event kind `record_read`.
- API (proposed): list members in area; manage organisations; set viewing switch; read records in area by page; read one record.

## Deliverables

- The Team tab with members, invitations and organisations; the viewing switch; logged online reading.

## Tests required

- A sanchalaka's phone database, examined directly, holds only their own records, even after a leader with viewing on has browsed many.
- With viewing off, record reads by leaders in that area are refused by the server.
- Every record read creates one audit entry.
- The Team code is not loaded on a sanchalaka's phone (bundle or load trace inspected).
- An out-of-area household is saved, synced and flagged.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A leader browses records with no network: nothing is shown from the phone; a plain offline message.
- An organisation's lead leaves: another real person is named lead; the organisation and its members are untouched.

## Acceptance criteria

- A sanchalaka's phone, examined directly, holds only their own records.
- With the viewing switch off, 0 of 20 attempted record reads by a leader below succeed; with it on, all 20 succeed and 20 audit entries exist.
- A list of 500 members scrolls smoothly on the reference phone, drawing only rows on screen.
- An organisation appears under its own name and every action under it is traced to a real person's account.
- A household collected outside the collector's area is accepted and carries the flag.

## Exit conditions

- The pilot build contains every Phase 3 screen in the plan's screen list.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D12 | follows plan recommendation | Other people's records are read online only. |
| OQ-18 | unresolved | Who reviews out-of-area entries and what the review decides. |
| OQ-01 | assumption | CO2 is delivered here, not in Phase 2. |

## Master plan sections implemented

- Part 5 (what each role sees; Team screens; navigation rules). Part 4 (organisations; viewing switch in the matrix).
- Part 9 (phone storage; insiders: a leader). Part 13 (team list). Part 3, PE4, PE6, CO2. Part 18, Stage 3.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] The Team tab by role, with its screens loaded only when a leader opens them
- [ ] Members list for the leader's area: name, role, last active day, when the phone was last seen
- [ ] Organisations
- [ ] The viewing switch per the matrix; when on, named household records in the area are read online, in pages, never stored on the phone, each read logged with reader and record ID
- [ ] Mobile numbers shown as last four digits on most screens
- [ ] Entries outside the member's own area are allowed and flagged for review (CO2)
- [ ] Home and its role-specific lines ("reviews waiting" appears in Phase 4)
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
