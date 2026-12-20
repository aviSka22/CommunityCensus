# ADR-0007: No deletion; every change adds a version; erasure by blanking

- **Status:** Approved decision
- **Source:** Master plan Parts 3 (QL1 to QL5), 9, 10; "taken as settled"
- **Related:** ADR-0006; ADR-0010; ADR-0025; ADR-0027; ADR-0037; S39 (stage number converted 2026-12-19, PA-18)

## Decision

- No role can delete a record. Every change adds a version.
- A record leaves the counts only as Duplicate, Withdrawn or Erased, each by two people with a reason.
- Erasure at a family's request blanks personal fields in the register and history, replaces the stored submission with a marker that keeps its hash, and puts the ID on an erasure list that is applied again after any restore.

## Reason

- The census must be traceable and trusted; deletion by an admin would break both.
- The privacy law still gives a family the right to erasure, so there is one narrow path for it.

## What follows from it

- Nothing in the app can delete a record, edit the ledger or switch off logging.
- Changed 2026-12-19 (ADR-0025): how the erased marker fits append-only storage is now decided. Erasure is one database function, the only path that blanks stored bytes, callable only with the ID of an approved erasure request ([data-model.md](../architecture/data-model.md), section 3). Who approves is in ADR-0027 (PA-20). Before: the design was left to the erasure stage, now S39.
