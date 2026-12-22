# ADR-0052: A member's file that cannot be opened is set aside, and collection carries on

- **Status:** Owner decision (PA-47), 2026-12-22, answering OQ-28 with its option B
- **Source:** The owner's answer of 2026-12-22; master plan Part 8 (never lose a saved record; the paper tally); PA-22
- **Related:** [ADR-0024](0024-local-store-per-member-database-key-handling-and-migration-runner.md) (confirmed, and extended to a damaged file); ADR-0011; ADR-0039; [security.md](../architecture/security.md), section 5; [sync-protocol.md](../architecture/sync-protocol.md), section 9; S06; S16; S17

## Decision

- When a member's encrypted database file is on the phone but cannot be opened, the app keeps it aside, untouched, opens a fresh file, and collection carries on at once. This is the same whether the key has gone from the phone's key store or the file is damaged.
- The file is never deleted, overwritten or re-created.
- A key store that answers with an error is tried three times, then the member is asked to restart the phone. Only after that is a fresh file opened.
- The member is told in plain words that earlier work could not be opened and has been kept, and that they can carry on.
- The event is reported at the next check-in and listed by reconciliation, so the technical team knows without anyone reporting it, and the member's leader directly above gets one notice for each kept file (S27).
- At every start the app tries the kept file again with the keys it holds. If it opens, every record hash is verified and its unsent records are sent by a sender for re-opened files.
- The check-in carries the kept file's counts, and the phone's report is keyed by file number as well.
- The household reference never repeats: its counter lives outside the member's file.

## Reason

- The owner's first two priorities: no data lost, and a volunteer never left unable to work.
- Stopping collection would leave a volunteer in a village waiting for technical help, and might tempt them to uninstall, which destroys the kept file.

## Rejected

- Stopping collection on that phone until the key returns (option A). Fewer moving parts, but it stops the person holding the phone.
- Different answers for a missing key and a damaged file. One rule is easier to build, test and explain.

## What follows from it

- Records never sent from a file whose key never returns are lost under any design. The paper tally is the safeguard: those houses are visited again.
- One member can have two files on one phone. S16 builds the sender for re-opened files; S17 carries their counts.
- S06 no longer waits on an owner decision.
