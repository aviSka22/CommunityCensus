# ADR-0005: A record is synced only on a verified, signed receipt

- **Status:** Approved decision
- **Source:** Master plan Part 8; gap 1; SY5, SY6
- **Related:** ADR-0006; ADR-0011; ADR-0020; ADR-0021; ADR-0022; ADR-0023; S08; S09; S16 (stage numbers converted 2026-12-19, PA-18)

## Decision

- A sync succeeds only when all four hold: the server hashed the exact bytes and matched the phone's hash; it wrote the submission and its ledger entry in one committed transaction; only then issued a receipt (record ID, hash, ledger number, server time, signature); and the phone checked ID, hash and signature before marking the record Received in one local transaction.
- Sending is one way, in batches of up to 20, with a per-record answer. Repeats return the same receipt.
- The sync engine is purpose-built, one module with a written state machine.

## Reason

- A network reply proves only that an answer arrived, not that the record is safely stored.
- Records travel one way and are never merged, so a small purpose-built engine is easier to prove correct than a general one.

## What follows from it

- If any step is missing the record stays Saved and is sent again.
- The same ID arriving with different bytes keeps the first copy. Changed 2026-12-19 (ADR-0020): the server answers `already_held` with the receipt it first issued, and raises an alert only if the phone differs from the first one or the revision is not higher than the one held. Before: it always raised an alert.
