# ADR-0040: A household is sent first; the check-in stores a report, not an answer

- **Status:** Owner decision (PA-33); the details are engineering defaults, open to the owner's review, 2026-12-21
- **Source:** The owner's pre-build review of 2026-12-21 and his instruction to push its plans in their simplest form; master plan Part 8 (when the phone may let go of a record), Part 13
- **Related:** ADR-0020; ADR-0022; ADR-0039 (its first bullet and first "Rejected" line are changed by this record); [sync-protocol.md](../architecture/sync-protocol.md), sections 4 and 6; S16; S17; S24; S51

## Decision

- A sync run sends its batches first, with no request before them. The check-in comes after the batches and only at these moments: the app is opened or returns after 5 minutes away; Sync now; a receipt carries a ledger epoch newer than the phone knows; a push arrives; once a day from the background task when nothing is waiting.
- A receipt with a newer epoch: the phone checks in, retries that batch once, and counts a second such answer as a failed receipt. It never loops.
- The background task is registered once, at one fixed interval, and makes no request when nothing is waiting and the day's check-in is done. Background sync is promised to no one.
- The check-in has no stored answer and no repeat key. Each member file carries a file ID and a counter kept inside the file. The server replaces the stored report in one statement, only when the incoming counter is higher; it answers every request, and the answer carries the stored counter.
- What the server must hear about travels as events with an ID made on the phone, resent until acknowledged; a repeated ID inserts nothing. The phone keeps acknowledged events 8 days and sends them again on a verified resend instruction.
- The phone applies only the parts of an answer that move forward: a higher marker, a newer status, the next epoch.
- The member's roles travel in the check-in answer with a hash of their content; the roles route is called only when the hash differs.

## Reason

- A household should reach the server in one request. Behind a check-in, and after an idle token, it took four.
- Nothing in a check-in answer is used up on the server, so working it out again loses nothing; storing every answer was the largest avoidable store.
- A counter beats arrival order: an older request that arrives late is refused for the report and still answered.

## Rejected

- Keeping the check-in before every batch. It protects no record that the rules below do not protect.
- A fixed 60-minute gap between check-ins. It was not derived from any requirement.
- Changing the background interval at run time. Registering again with a new interval does nothing in the library; one fixed registration with a quiet handler is simpler.
- A second background library. It waits for pilot evidence.

## What follows from it

- Unchanged: a record is trimmed only inside a check-in answer whose signed held list names it; signed receipts after commit; one transaction per household; nightly reconciliation.
- Housekeeping rules are written in sync-protocol section 4: when the failed-receipt count resets, clearing the trimmed-above-floor list, the pause flag's audit entry only on a change, and a cap on records named for trimming per check-in.
- A phone that only ever runs in the background learns of a restore up to a day later. Its records stay on the phone meanwhile.
- Load tests (S51) use these triggers, not a check-in per save.
