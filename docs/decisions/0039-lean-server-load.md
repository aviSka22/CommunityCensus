# ADR-0039: Lean server load: what phones report and what the server keeps

- **Status:** Owner requirement (PA-32), with the owner's decisions PA-29 to PA-31; the details are engineering defaults, open to the owner's review, 2026-12-21
- **Source:** The owner's message of 2026-12-21 ("Try to minimize the load on server"; data collected offline must sync properly and never be lost); master plan Part 8 (when the phone may let go of a record; daily reconciliation), Part 13, Part 14
- **Related:** ADR-0020; ADR-0022; ADR-0034; [sync-protocol.md](../architecture/sync-protocol.md), sections 4 and 6; [data-model.md](../architecture/data-model.md); S17; S26; S28; S34; S45; S53; S55

## Decision

- Phones report to the server only what protects records or is needed to run the census. Every sync run still starts with the check-in, which brings the secured marker, the resend instructions and the signed list of held records. Changed 2026-12-21 (PA-33): a run sends its batches first, and the check-in follows only at five moments, once a day from the background when nothing waits; the first "Rejected" line no longer holds; see ADR-0040.
- The server keeps each phone's latest check-in report: one row per member file on a phone, replaced at each check-in. A report that names something needing attention (a database file with no key or that cannot be opened, failed receipts, records trimmed above a restore's floor) also writes an event row, which is never replaced. Reconciliation reads the latest reports and the events since its last run.
- A member's activity is judged from the counted households the server holds, by collection day, never from phone contacts (PA-29). Records waiting on phones are summed into area totals only. The report's time is used by reconciliation, the technical team and the Forms area's count of phones on each form version, never shown as anyone's activity.
- Nothing about reading announcements is sent back (PA-30). The inbox is fetched only when the check-in at opening, or a push, shows something newer.
- Server jobs work only on what changed where they can: daily cells from new ledger entries (the few snapshot figures of each area are worked out again each run), duplicate scoring from new entries, reference data on a new version.

## Reason

- The owner asked for the least server load that keeps every record safe. A row for every contact grows with every opening of the app, about 100,000 rows a day at 10,000 members, more than the households themselves, while every reader needs only the latest report and the rare events.
- Figures about when phones were seen and who read what had no use in the census that justified their writes, jobs and screens. The area total of records waiting stays: it costs nothing beyond the check-in and shows collected families not yet safe on the server.
- The check-in cannot be dropped or made rarer without risk: it is how a phone learns that the server holds a record before it lets its own copy go, and how it learns of a restore.

## Rejected

- Dropping the check-in, or skipping it when nothing is waiting. A phone would trim or keep records on stale knowledge after a restore.
- Keeping the check-in log and pruning old rows on a schedule. It keeps the writes, adds a pruning job, and serves no reader that the latest report and the event rows do not serve.
- Fetching announcements by area and role at each opening instead of keeping recipient rows. The audience at the moment of sending would be lost, and each fetch would cost more than the one row written per recipient.

## What follows from it

- Load tests (S51) count report rows per phone, not per contact, and the check-in hour stays inside its limits.
- A phone's earlier reports are not kept. A check that compares reports over time takes its own snapshots (S53's update rehearsal).
- Changed 2026-12-22 (PA-46): there is no update rehearsal, because there are no over-the-air updates; see [ADR-0051](0051-app-changes-go-through-the-stores.md).
- A later feature that wants phones to report more must say what record it protects or what census work it serves, and is recorded in plan-amendments.
