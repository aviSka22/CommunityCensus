# ADR-0050: The owner lock, and owner changes on the server

- **Status:** Owner decision (PA-45), 2026-12-22; the mechanism is an engineering default
- **Source:** The final review of 2026-12-22 and the owner's answer of the same day; master plan Part 4 ("Two or three, never one"; adding an owner needs a second owner) and Part 9 ("Any owner can freeze any account at once")
- **Related:** [ADR-0049](0049-one-administrator-manages-access-below-them.md); ADR-0023; ADR-0041; [security.md](../architecture/security.md), section 6; S22; S27; S41

## Decision

- **Lock.** Any owner can lock another owner's account at once, with a note. The locked owner's sessions end and sign-in is refused until the account is unlocked. All owners are told.
- **Limits.** Only an owner can be locked, and only by a different owner. An owner cannot lock themselves. A lock that would leave no unlocked owner is refused. It has no time limit and opens no case.
- **Unlock.** Any owner other than the locked one. Households sent from that phone during the lock stay on the held list for an owner or super admin to look at, because the phone may have been in someone else's hands. Where nobody can, the operator's server command lifts it on a written reference.
- **Everyone else.** There is no lock or suspension below owner level. An owner or a leader above stops and restores (ADR-0049) or marks the phone lost.
- **Ending or replacing an owner** is an operator command on the server (`ops/people/owner-change`, S41), run on the committee's written request. It writes an audit entry with the reference and refuses a result with fewer than two owners. It is not a screen in the app.
- **Adding an owner** in the app still needs a second owner (unchanged).
- The lock reuses the freeze planned in S41: the `frozen` member state and the `member_freeze` table, without an end time.

## Reason

- Nothing in the plan could stop an owner's account. If an owner's phone is stolen with its SIM inside, the thief also receives the sign-in codes, and no other owner could act.
- A lock is instant and is undone in one step, so one owner may use it alone.
- Ending an owner is rare and deliberate. Keeping it off the screens means two owners can never remove each other in a quarrel.

## Rejected

- Leaving owners out of reach of every route. That is the gap described above.
- Letting one owner end another owner's access in the app. One taken-over owner account could then remove the rest.
- A lock for every role. Stop and restore already do that job below owner level.

## What follows from it

- Step-up is asked for locking and unlocking, in place of the suspension.
- The operator's commands and who may run them are written in the procedures (S46).
