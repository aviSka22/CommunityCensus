# ADR-0009: A phone stores only what its own member entered

- **Status:** Approved decision
- **Source:** Master plan Part 9; gap 5; decision D12 (awaiting the user's yes)
- **Related:** ADR-0008; S22; S35

## Decision

- A phone stores only its own member's records.
- Other people's named records are read online, a page at a time, only when the viewing switch allows, and every read is logged.
- All counting is done on the server. A phone receives a few numbers, a page of a list, or one record, never a data set.
- The app does not export unsent records to files, WhatsApp or another phone.

## Reason

- A leader's lost phone must not hold a whole area's records.
- A copy outside the encrypted store is a leak waiting to happen.

## What follows from it

- In the first release nobody can download anything themselves; named extracts go only through the request route (S35).
