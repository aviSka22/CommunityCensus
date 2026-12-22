# ADR-0010: Sensitive actions need two people, through one approvals mechanism

- **Status:** Approved decision
- **Source:** Master plan Parts 4 and 9; gap 4
- **Related:** ADR-0007; ADR-0023; ADR-0026; ADR-0027; ADR-0035; S33 (stage number converted 2026-12-19, PA-18)

## Decision

- Seven actions need a second eligible person: named data request, erasure, duplicate mark, withdrawal, form change, new owner, closing the census.
- All seven run through one mechanism, with one screen, one log and one expiry rule.
- Changed 2026-12-19: PA-17, ADR-0027. Nine kinds now go through the one mechanism: the seven, switching off more than 20 members at once, and release of a full export (PA-09). A request can need more than one confirmer.
- At least two owners. Approval is never tied to one fixed individual.
- Every approval and every change to people or forms asks for the PIN or fingerprint again.
- Changed 2026-12-21 (PA-36, PA-38): step-up proof is asked only for the actions listed in security.md section 3, not for adding sanchalakas or hobli leaders; the bulk switch-off kind is dropped and replaced by the access case, because every stop now needs two people; see ADR-0042 and ADR-0043.
- Changed 2026-12-22 (PA-44): the access case is dropped and the bulk switch-off kind does not come back, because one leader stops or restores a member alone; eight kinds remain, all about data; see [ADR-0049](0049-one-administrator-manages-access-below-them.md).

## Reason

- One owner approving everything means a lost phone or one compromised account stops or exposes everything.

## What follows from it

- Switching off more than 20 members at once also needs a second person. Withdrawn 2026-12-22 (PA-44): no stop needs a second person; see the changed line above.
- Changed 2026-12-19: PA-20, ADR-0027. The count of people for an erasure is settled and OQ-05 is closed. A leader logs the family's request. Two different people then approve it, at least one of them an owner, neither of them the person who logged it or the collector. Before: the count was open.
