# ADR-0008: Access is decided by role plus area, enforced on the server

- **Status:** Approved decision
- **Source:** Master plan Parts 4 and 9; gap 3; PE2, PE7
- **Related:** ADR-0009; ADR-0010; S17; OQ-04, OQ-06, OQ-07

## Decision

- Seven roles. An assignment is one role over one area, with dates; a person can hold several.
- One permission check, by role, area and action, is used by every request and is closed by default. The area limit is part of the database query itself.
- The permission matrix in Part 4 is the source: tests are generated from it, and a new route with no entry fails the build.
- Who invited whom is kept only as history.

## Reason

- A chain of who added whom breaks when several admins share a district or a leader is replaced.
- Hiding a screen is never the protection.

## What follows from it

- Owners' and super admins' numbers are never sent to lower levels.
- Nobody approves an action on their own records or their own request.
- The technical team is not a role in the app.
