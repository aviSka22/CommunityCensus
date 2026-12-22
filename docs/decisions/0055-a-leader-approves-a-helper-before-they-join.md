# ADR-0055: A leader approves a helper before they join

- **Status:** Owner decision (PA-53), 2026-12-22, made after the planning sign-off; the details are engineering defaults, open to the owner's review. **Replaces the "Adding" part of [ADR-0042](0042-adding-people-and-taking-access-away.md) for a sanchalaka's own additions.** Its "Undo" part stands.
- **Source:** The owner's message of 2026-12-22 (07:32 UTC): when sanchalakas add one more sanchalaka "they should not directly get into the organization. There should be approval system. The people above them should be able to approve them. Okay, only then they will be added into the organization." Before it: PA-37 (his "Option A" of 2026-12-21).
- **Related:** ADR-0008 (unchanged: access follows role and area); ADR-0043 (unchanged: adding asks for no passcode); [ADR-0049](0049-one-administrator-manages-access-below-them.md); [security.md](../architecture/security.md), section 6; S22; S24; S26; S28; S52

## Decision

- **Who it covers.** A member who holds no leader role over the area (a sanchalaka) and adds a sanchalaka from Home's "Add a helper". Nothing else changes: a hobli leader or anyone above adds the roles below them at once, as before.
- **Waiting.** The addition is saved as an invitation in state `waiting_for_leader`. The number gets no code and cannot sign in: it is answered `not_invited`, like any number that is not in. If the number already belongs to an active member, the new role is granted only on approval.
- **Who approves.** Any one leader above the adder whose area contains the invitation's area: hobli leader, taluk leader, admin, super admin or owner. One tap, Approve or Do not approve. No passcode, no reason, no second person. Nobody decides their own request.
- **After approval** the invitation is an ordinary pending one: its 7 days start then, and the first sign-in makes the member. A leader who adds a number that is already waiting approves it by doing so.
- **Nothing lapses.** A waiting request never ends by time, and nothing counts or limits requests. A declined number can be added again.
- **Telling people.** The adder's list under "Add a helper" shows each row in plain words: Waiting for a leader's approval, Approved, Joined, Not approved. The leaders of the nearest level above get one notice (S26) and a push (S41); every leader above sees the request in Pending invitations. The adder gets one notice when it is decided.
- **The server enforces it.** The phone only shows states. Who added and who decided are stored on the invitation and in the audit trail, and shown on the member's profile.

## Reason

- The owner wants nobody to enter the organisation on a sanchalaka's word alone.
- One leader, any leader above: an absent or unwilling leader cannot hold a helper out, because the next level can approve.
- The person is kept out of sign-in altogether, which needs no new screen and sends no SMS to an unapproved number.

## Rejected

- Letting the waiting person collect, with their households held until approval. It keeps households, but it puts a person the organisation has not accepted inside a family's home with the form.
- A request that lapses after some days. A lapse loses a willing helper for nothing.
- Approval by the level directly above only. One absent leader would block a village.
- A second approver, limits per day, or a reason on decline. Not asked for (the owner's rule of 2026-12-21: no added verification).

## What follows from it

- A helper cannot start until one leader has tapped Approve. Where leaders answer slowly, collection in that village waits for them, and a willing helper may give up. Until push exists (S41, after the pilot) a leader learns of a request only on opening the app. The fast path is unchanged: a leader who is present adds the helper themselves, with no approval.
- No household is lost by waiting: the waiting person has collected nothing, and the adder goes on collecting.
- One more route and one more permission action in S24; two notice kinds in S26.
