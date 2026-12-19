---
paths:
  - "server/app/core/permissions/**/*"
  - "server/app/core/approvals/**/*"
  - "server/app/core/audit/**/*"
  - "server/app/modules/people/**/*"
  - "server/app/modules/signin/**/*"
  - "server/tests/permissions/**/*"
  - "data/reference/permission-matrix.*"
---

# Access, approvals and audit

Source: master plan Parts 4 and 9.

## Access

- Access is decided by two things only: the role a person holds and the area it covers. Not by who invited whom.
- One permission check, by role, area and action, is used by every request. It is closed by default.
- The permission matrix of Part 4 is kept as one machine-readable file. The check reads it and the tests are generated from it. Change permissions by changing that file, with the user's agreement, never by special cases in code.
- Where the matrix and the plan's prose differ, follow the matrix and note the difference under OQ-04, OQ-06 or OQ-07.
- An assignment is one role over one area with start and end dates. A person can hold several.
- Each level manages only the levels below it, inside its own area.
- Nobody sees the statewide picture except owners, super admins and the data team's totals.
- The permissions reserved for the analytics application exist in the model and stay switched off.
- The technical team is not a role in the app.

## Approvals

- Two-person actions go through the one approvals mechanism: named data request, erasure, duplicate mark, withdrawal, form change, new owner, closing the census; and switching off more than 20 members at once.
- The confirmer is a different eligible person. Nobody approves an action on their own records or their own request.
- Every approval, and every change to people or forms, asks for the PIN or fingerprint again. The server must be able to tell that the proof is fresh.
- Whatever can be undone has an undo (reactivate, release a held record, reverse a duplicate mark).

## Sign-in and sessions

- OTP goes only to invited or member numbers: six digits, valid 5 minutes, five tries, with limits per number, phone and network address.
- An invitation is for one number, one role and one area, valid 7 days, used once. Its link carries no secret.
- One active phone per member. All tokens die on deactivation or a lost-phone report.

## Audit

- Record: sign-ins, invitations, role and area changes, every read of a named record, every record version, every decision on duplicates, withdrawals and erasures, every data request from request to file, form changes, messages sent, settings changed.
- Each entry holds who, what, when and from which device, with record IDs and no personal details.
- Append-only and chained to the ledger. Nothing can switch logging off.

## Conventions added during implementation

None yet.
