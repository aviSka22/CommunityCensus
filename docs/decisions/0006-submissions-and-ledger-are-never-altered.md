# ADR-0006: Submissions as received and a hash-chained ledger; the register is rebuilt from them

- **Status:** Approved decision
- **Source:** Master plan Part 10; gap 2
- **Related:** ADR-0007; ADR-0020; ADR-0021; ADR-0022; ADR-0025; ADR-0030; ADR-0035; S02; S17; S42; S43; S48 (stage numbers converted 2026-12-19, PA-18)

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
- Structure changes go forward only and are first run against a restored backup. Changed 2026-12-19 (PA-13, ADR-0030): that backup is restored to a restore target inside the live account, never to a test server.
