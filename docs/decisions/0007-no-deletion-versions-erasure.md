# ADR-0007: No deletion; every change adds a version; erasure by blanking

- **Status:** Approved decision
- **Source:** Master plan Parts 3 (QL1 to QL5), 9, 10; "taken as settled"
- **Related:** ADR-0006; ADR-0010; S30

## Decision

- No role can delete a record. Every change adds a version.
- A record leaves the counts only as Duplicate, Withdrawn or Erased, each by two people with a reason.
- Erasure at a family's request blanks personal fields in the register and history, replaces the stored submission with a marker that keeps its hash, and puts the ID on an erasure list that is applied again after any restore.

## Reason

- The census must be traceable and trusted; deletion by an admin would break both.
- The privacy law still gives a family the right to erasure, so there is one narrow path for it.

## What follows from it

- Nothing in the app can delete a record, edit the ledger or switch off logging.
- How the erased marker fits append-only storage is designed in S30 and recorded as its own decision.
