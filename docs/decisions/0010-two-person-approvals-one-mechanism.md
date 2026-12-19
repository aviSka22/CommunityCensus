# ADR-0010: Sensitive actions need two people, through one approvals mechanism

- **Status:** Approved decision
- **Source:** Master plan Parts 4 and 9; gap 4
- **Related:** ADR-0007; S25

## Decision

- Seven actions need a second eligible person: named data request, erasure, duplicate mark, withdrawal, form change, new owner, closing the census.
- All seven run through one mechanism, with one screen, one log and one expiry rule.
- At least two owners. Approval is never tied to one fixed individual.
- Every approval and every change to people or forms asks for the PIN or fingerprint again.

## Reason

- One owner approving everything means a lost phone or one compromised account stops or exposes everything.

## What follows from it

- Switching off more than 20 members at once also needs a second person.
- The exact count of people for an erasure is open (OQ-05).
