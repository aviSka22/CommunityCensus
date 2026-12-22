# After the first release: outline only

Status of every item here: **NOT PLANNED**. These are outlines, not stage plans. They have no acceptance criteria and must not be started from this file. Each is planned properly, in its own stage file, when its requirements are written (master plan Parts 17, 18 and 22).

Nothing here may be built inside a first-release stage. What the first release builds in advance for these items is listed in master plan Part 10, PA-43 and ADR-0045, and proven in [S48](S48-analytics-proof-reports-contract.md).

## Maintenance during the count

**M01. Platform upgrade during the count** (Part 20 "Upkeep"). Expo and the stores raise their minimum versions through the year. One planned upgrade of the toolchain during a six-month count, away from the peak, taken through the full release gate. The minimum Android and iOS versions are not raised during the count. Depends on S29 and S53.

## Closure tools (Priority 2, built during the count, before the closing date)

C01 must be planned properly, as its own stage file, by the middle of the count. It needs the owner's decision on the closing date and retention (D15).

**C01. Closure tools** (RP7; Part 15 "Closing the census"; about 40 hours in the plan).
- Freeze: two owners close the census through the approvals mechanism; the register becomes read-only; the final ledger checksum is recorded.
- Collection ends at the closing time; earlier households still upload for 30 days. A household collected before the close that arrives after it goes to the held list, as the plan says (Part 18, "After the first release"). A household collected after the close is still received, receipted and held with the reason `after_close`; it is never refused, because no saved record is ever lost. The plan says the server "stops taking" such households; reading that as "stops counting" is a default recorded as OQ-33, for the owner when C01 is planned.
- Final sweep lists: as PA-29 leaves them, a technical-team list of the members whose phones last reported records not yet sent, read from `device_report` (S17), for their leaders to call; no phones-not-seen list. Reconciliation on the final state, a restore drill on the final state.
- Final outputs: totals by place and profile, and a method note. Collectors' access ends; phones show "census closed".
- Archive and the retention date (decision D15). The final archive includes the portable export of S49.
- The plan's acceptance: a full closing rehearsal on a copy of the live data.
- Depends on: the Android release (S54), the approvals mechanism (S33), reconciliation and rebuild (S17, S43), backups and drills (S44), the portable export (S49).

## The desktop application (planned: S58 to S70)

The analytics application of Part 22 is now a read-only Electron desktop application (PA-40, ADR-0044), planned in full as stages S58 to S70 in Phases 7 to 10, behind gate G4 ([ROADMAP](../ROADMAP.md)). The earlier outline items map as: A01 to S58 (with OQ-36 for the analyst role); A02 to S58 and S60; A03 to S63; A04 to S64, S65 and S66; A06 to S68; A07 to S62; A08 to S67; audit search of A09 to S69; A10 to S70. Two items stay here, because they write and the desktop is read-only:

- **A05. Desk review tools.** Desk versions of duplicate review, held records, the quality checks and verification results, with two people for every set-aside. Each needs its own justification and amendment (PA-40); the phone app's review routes serve until then.
- **A09 (rest). Invitations from a list, the register of families' requests with due dates, system pages.** The same rule.

## Priority 3 (optional; only if the owner judges each worth its cost; about 80 hours in the plan before two items were dropped)

- **X01 and X02 are dropped** by the owner on 2026-12-21 ([plan-amendments](../plan-amendments.md), PA-31 and PA-30): announcements stay text only, and nothing records who read what. Their IDs are not reused.
- **X03. Tablet-specific layouts.**
- **X04. A wording editor** for the data team. Edited wording would reach phones only inside a store build (PA-46).

## Designed for, not built

Scheme eligibility, a members' own app, guidance from community professionals, a second round of the count. The master plan stores data so none needs collection again, and plans none of them. No outline item exists.
