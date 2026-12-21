# ADR-0026: The permission matrix as data, derived rows and task-bound reads

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 4 (the permission matrix) and Part 9 ("Server rules", "Insiders"); PA-14, PA-21; settles OQ-04, OQ-06 and OQ-07
- **Related:** ADR-0008; ADR-0009; ADR-0023; ADR-0025; ADR-0027; [security.md](../architecture/security.md), section 6; S22; S23; S28

## Decision

- The matrix is two data files in `data/reference/permissions/`. `actions` gives, for each action and role, the scope (none, own, area or state), whether a second person is needed, and any condition. `routes` maps a method and path to an action. The one check reads them, and the tests are generated from them.
- Where the plan's prose and its matrix differ, the matrix wins (PA-21). The readings to implement are listed in security.md section 6.
- A route the matrix does not list gets a row derived by the written rules in that section. The rules are approved once, with the amendments register.
- The viewing switch governs browsing only. It is off by default, stored per area, and applies to levels below the setter (PA-14).
- A read bound to a review task (a duplicate pair, a held record, a correction awaiting approval, a verification call) follows that task's own row, whatever the switch says. It is online, covers only the records in that task, and is logged with the task ID.
- The area limit is part of the database query, never a filter applied afterwards.

## Reason

- The plan generates the permission tests from the matrix, so the matrix is the one reading that can be tested.
- The matrix has 34 action rows (PA-21; changed 2026-12-21 from "35", a miscount) and the app needs more routes than that. Without rules, every new route would need the owner.
- With viewing off, duplicate review, held records, corrections and verification calls would stall. The plan already treats the data team this way.

## Rejected

- Following the prose where it gives more than the matrix, for example reviews for hobli leaders. The generated tests would then disagree with the plan's own table.
- Asking the owner about each route the matrix does not list. Only product decisions wait for him (ADR-0019).
- Making review work depend on the viewing switch. Quality work would stop wherever viewing is off.
- Viewing on by default. Every leader could then browse names in their area from the first day.
- Row-level security in the database as a second check. More moving parts, and no named threat closed.

## What follows from it

- Only a change to a cell of the plan's matrix needs the owner. A derived row follows the rules and is recorded in security.md.
- The generated tests cover every route against every role, inside and outside the area, own and not own, and five more callers: anonymous, switched off, frozen, a replaced phone and the upload credential. They check what comes back, not only the status code.
- The reading alarm counts browsing reads. Task-bound reads are counted by their task.
