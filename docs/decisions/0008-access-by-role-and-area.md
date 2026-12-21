# ADR-0008: Access is decided by role plus area, enforced on the server

- **Status:** Approved decision
- **Source:** Master plan Parts 4 and 9; gap 3; PE2, PE7
- **Related:** ADR-0009; ADR-0010; ADR-0023; ADR-0026; S22; S23 (stage numbers converted 2026-12-19, PA-18); OQ-04, OQ-06, OQ-07 (resolved)

## Decision

- Seven roles. An assignment is one role over one area, with dates; a person can hold several.
- One permission check, by role, area and action, is used by every request and is closed by default. The area limit is part of the database query itself.
- The permission matrix in Part 4 is the source: tests are generated from it, and a new route with no entry fails the build. Changed 2026-12-19: PA-21, ADR-0026. Where the plan's prose differs, the matrix wins, and a route the matrix does not list gets a row derived by the written rules in [security.md](../architecture/security.md), section 6.
- Who invited whom is kept only as history. Changed 2026-12-21 (PA-37): the inviter may also undo their own addition alone within 30 days, and cancel their own unused invitation; access still follows role and area. See ADR-0042.

## Reason

- A chain of who added whom breaks when several admins share a district or a leader is replaced.
- Hiding a screen is never the protection.

## What follows from it

- Owners' and super admins' numbers are never sent to lower levels.
- Nobody approves an action on their own records or their own request.
- The technical team is not a role in the app.
