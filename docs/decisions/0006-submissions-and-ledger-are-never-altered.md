# ADR-0006: Submissions as received and a hash-chained ledger; the register is rebuilt from them

- **Status:** Approved decision
- **Source:** Master plan Part 10; gap 2
- **Related:** ADR-0007; S02; S33; S36

## Decision

- The server keeps every submission exactly as the phone sent it, for good.
- A ledger holds one numbered entry per event, each carrying the hash of the entry before it.
- The working register (current household and person rows) is changed only by applying a ledger event and can be rebuilt from submissions and ledger. History keeps every earlier version.
- Later needs are met by adding tables, columns, indexes and summaries. Existing tables are not reshaped.

## Reason

- A bad migration or parsing bug cannot damage a record when the original is kept.
- The chain makes a silent change detectable by the nightly check.
- The analytics application must connect later without restructuring.

## What follows from it

- The server's database login cannot delete rows, empty tables or change structure. A separate login runs releases.
- Structure changes go forward only and are first run against a restored backup.
