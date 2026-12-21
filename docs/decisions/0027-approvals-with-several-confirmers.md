# ADR-0027: Approvals with several confirmers

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 9 ("Actions that need two people"), Part 12 (switching off more than 20 members), Part 4 and QL4; PA-17, PA-20; settles OQ-05
- **Related:** ADR-0007; ADR-0010; ADR-0014; ADR-0023; ADR-0026; ADR-0035; [security.md](../architecture/security.md), sections 8 and 10; S33

## Decision

- One mechanism: an `approval_request`, any number of `approval_decision` rows, and a policy per kind. The policy says who may ask, who may confirm, how many confirmations are needed, whether one must be an owner, and the expiry.
- Nine kinds: named data request, erasure, duplicate mark, withdrawal, form change, new owner, bulk switch-off (more than 20 members), release of a full export, and closing the census (reserved for the closure tools).
- Changed 2026-12-21 (PA-41): a tenth kind, `desk_export_grant`, is added for the desktop application (S58): an owner asks, a different owner confirms, the proof is the authenticator code on a bound computer (ADR-0047).
- Changed 2026-12-21 (PA-38): the bulk switch-off kind is replaced by the access case (an objection or a suspension, decided by two agreeing panel votes, never closed by time, the owner final); the count stays nine; see ADR-0042.
- Erasure (PA-20): a taluk leader or above logs the family's request. Two different people then approve it, each an owner or super admin and at least one an owner. Neither is the person who logged it or the collector.
- A change to a core form question needs a second data team member and an owner.
- Nobody confirms their own request or an action on their own records. Every decision carries a step-up proof (ADR-0023).
- A request expires after 7 days, with a reminder at 48 hours. An expired erasure request returns to waiting; it is never closed by time.

## Reason

- The plan's table sketch has one decider, yet two of the plan's own actions need more than one confirmer.
- The plan words erasure three ways: "two people", "an owner and one more owner or super admin", and "2, with an owner". The rule above is the strictest reading that fits all three.
- A family's request for erasure must not lapse because an approver was slow.

## Rejected

- One decider column on the request (the plan's sketch). It cannot hold an erasure or a core form change.
- A separate flow for each kind. The plan asks for one mechanism, one screen and one log.
- Erasure on one owner's confirmation of a leader's request (the loosest reading). One approver is too few for an action that cannot be undone.
- An expiry of 14 days that also closes erasure requests (one audit's suggestion). Seven days with a reminder keeps requests moving, and a family's request stays open until it is decided.
- Bulk switch-off and full export release as rules outside the mechanism. Each would need its own screen and log.

## What follows from it

- The plan's seven two-person actions are now nine kinds (PA-17). This record refines ADR-0010.
- Release of a full export is not switched on until the owner confirms who may authorise it (OQ-23, ADR-0035).
- The Approvals screen has an "Asked by me" list, so a requester can see what is waiting.
