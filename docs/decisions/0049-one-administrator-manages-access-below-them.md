# ADR-0049: One administrator manages access below them, alone

- **Status:** Owner decision (PA-44), 2026-12-22; the details are engineering defaults
- **Source:** The owner's three final decisions of 2026-12-22 and his answers of the same day; master plan Part 4 (permission table), Part 9, Part 12
- **Related:** Replaces the "Taking away", "Objection", "Panel", "Emergency suspension" and "Reversal" parts of [ADR-0042](0042-adding-people-and-taking-access-away.md); its "Adding" and "Undo" parts stand. ADR-0008 (unchanged: access follows role and area); ADR-0025; ADR-0027; [ADR-0050](0050-the-owner-lock-and-owner-changes-on-the-server.md); [security.md](../architecture/security.md), sections 6 and 8; S22; S27; S33; S38; S41

## Decision

- **Who.** A leader manages any member whose roles are all below their own level, inside their own area. Owners and super admins do so anywhere; super admins and the data team are managed by owners only. A member with no open role is managed by whoever could manage their last role. "Manage" means stop, restore, move, end a role, replace a leader, change a number and mark a phone lost.
- **How.** One person, one step, at once. Each action carries a reason and one audit entry naming who did it, to whom and why, and the step-up proof where [security.md](../architecture/security.md) section 3 lists it.
- **Never.** Leaders at the same level cannot act on each other. Nobody acts on themselves. No ordinary route acts on an owner (ADR-0050).
- **Nothing else.** No request to confirm, no agreement step, no second leader, no objection, no panel and no suspension below owner level.
- **A stop loses nothing.** Households already received stay counted. The people the member added stay. The phone keeps saving and sending on the upload credential; the server keeps those households, held outside the counts.
- **Restore.** One step by any leader who could have stopped that person. Roles return as they were. One job on the job table releases together the households held because the member was off. Households held for a lost or replaced phone, and households a leader has returned, still wait for a leader.
- **The person is told** by one plain line on their phone's Home: access is paused, saved families are safe, speak to your leader.
- **Many at once.** Nothing blocks it and nobody else confirms. The owners are told when one person stops more than 20 members within 60 minutes.
- **Kept.** Any member adds a sanchalaka at once and may undo it for 30 days. Changed 2026-12-22 (PA-53): a sanchalaka's own addition waits for one leader's approval; see [ADR-0055](0055-a-leader-approves-a-helper-before-they-join.md). A member asks to leave and one leader completes it. A member changes their own number with an OTP; a leader above may change it alone. Ending a leader role leaves a sanchalaka in that area.
- **On the server.** Every rule is decided by the one permission check, from the matrix. Screens only hide what the server would refuse.

## Reason

- The owner's words: a friendly organisation working for a common cause, not a government body. Nobody is forced, nobody shows power, and a disagreement is settled the easiest way.
- A stop can be undone in one step and deletes nothing, so a second person adds delay and no safety.
- The four safeguards the owner asked to keep are all here: the record of who did what, no loss of submitted data, restore, and server-side enforcement.

## Rejected

- A second leader's confirmation, objections, the access panel and the 72-hour suspension (PA-38). Rejected by the owner on 2026-12-22.
- A cap on how many members one leader may stop in an hour. A stop loses nothing, so a cap would only slow honest tidying up.
- Asking the restorer to release held households one by one. Restoring means the stop is over.

## What follows from it

- The access request, the objection, the access case and the panel duty flag are not built. Eight approval kinds remain, all about data ([security.md](../architecture/security.md), section 8).
- The two-person approvals for data actions and the second owner's confirmation of a desk export right are unchanged.
