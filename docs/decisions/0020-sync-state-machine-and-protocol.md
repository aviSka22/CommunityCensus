# ADR-0020: The sync state machine and protocol

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 8, Part 10 ("Life of a record") and Part 11 ("Interface rules"); settles OQ-18
- **Related:** ADR-0005; ADR-0021; ADR-0022; ADR-0023; ADR-0024; ADR-0037; [sync-protocol.md](../architecture/sync-protocol.md); S08; S09; S16; S17

## Decision

- [sync-protocol.md](../architecture/sync-protocol.md) is the one specification: the states and allowed moves (section 3), the routes (section 4), the checks before "sent" (section 5), the failure cases (section 9). Code, tests and that file change together.
- The plan's seven states. Sending is held in memory only: on disk a record without a receipt is Saved, so a crash needs no repair.
- Two sync routes: a batch of up to 20 records, each stored in its own transaction with its own answer, and a check-in at every contact. The answers are `received`, `held`, `already_held` and `try_later`. Nothing is refused for its content. Changed 2026-12-21 (PA-33): the check-in follows the batches and runs only at five moments, with no stored answer and no repeat key; see ADR-0040.
- A change before a receipt writes a new revision. All revisions are kept until the record is trimmed. A receipt is accepted when its hash equals that of any retained revision.
- An edit after a lost receipt: the server keeps the revision it holds and answers `already_held` with that receipt. The record becomes Received at that revision with the flag `change_not_sent`. The later revision stays on the phone, and the member is offered a correction request filled in from the difference.
- The projector runs inside a savepoint of the submission's transaction. If it fails, the submission and its receipt stand and the household is held as `unreadable`.
- A record is held only for the state of its member or phone, or because it cannot be read. Quality flags never hold a record.
- No move is ever made on an unsigned statement from the server.

## Reason

- The earlier stages coded half of the engine before its state machine was written. One written machine can be tested move for move.
- A reply lost after the server commits is routine on village networks. Without the revision rule an edited record would be sent for ever.
- A transaction per record means one bad record never fails the rest.

## Rejected

- The server accepts later revisions of a record it already holds. It breaks the plan's rule that nobody edits a record from a phone after sync (Part 8), and it would make the phone a second way to change the register, outside correction requests.
- A "rejected" answer, or refusing a submission for a missing form version. The plan stores every authentic submission and flags it.
- Running the projector after the commit, from the worker (one audit's suggestion). The savepoint already keeps a projector fault from blocking the receipt, and there is no cursor or second code path to keep in step.
- Holding a record for a failed quality check. The plan names no check as serious; a flagged record counts and is reviewed.
- Letting a leader send a counted record back to Held. A record leaves the counts only by the two-person paths.

## What follows from it

- On the phone `applyMove` is the only writer of the state, and takes the evidence with the move (S16): `save`, `receipt_verified`, `status_verified`, `marker_verified`, `resend_verified`, `held_verified` or `held_missing`. What is signed counts only as the type that its one check makes. Engineering default: the trim time is measured against the server's time inside the signed `held` list, so the time needs no evidence of its own.
- Every allowed and every refused move has a unit test. Every row of the plan's failure table has a named test (sync-protocol section 13).
- Once the server holds a record, a change is a correction request, and a mistaken record is withdrawn (ADR-0037).
- Version 1 of the interface stays alive for the whole census. The recorded requests of every released build are replayed against the current server in CI.
