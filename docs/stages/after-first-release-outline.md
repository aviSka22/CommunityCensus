# After the first release: outline only

Status of every item here: **NOT PLANNED**. These are outlines, not stage plans. They have no acceptance criteria and must not be started from this file. Each is planned properly, in its own stage file, when its requirements are written (master plan Parts 17, 18 and 22).

Nothing here may be built inside a first-release stage. What the first release builds in advance for these items is listed in master plan Part 10 and proven in [S48](S48-analytics-proof-reports-contract.md).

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

## The analytics application (Priority 2, a separate application for about 50 people)

Built on the same server and database, against the contract written in S48. The plan estimates about 470 hours and marks that estimate low confidence because the requirements are not written.

First version (about 250 hours in the plan):

- **A01. Requirements and choices.** Write the requirements. Decide website or desktop (the plan leans to a website) and whether there is a read-only analyst role. Both are the user's decisions.
- **A02. Sign-in and access.** OTP plus an authenticator code; sessions that end after 30 idle minutes; the reserved permissions switched on; only people an owner has assigned.
- **A03. Totals with filters** (RP1, RP6). Counts by place, constituency, sub-community, ration card type, age, gender, education, occupation, economic status, collector and date; any two crossed. Below taluk level a cell under 5 is hidden for viewers without named-data rights.
- **A04. Controlled downloads** (RP2). Background jobs in parts that can resume; named lists need a second approver, a purpose, one district at most, a watermark, a 72-hour expiry and a log. Excel, CSV and PDF.
- **A05. Desk review tools** (part of RP5). Desk versions of duplicate review, held records, the quality checks and verification results, with two people for every set-aside.

The rest (about 220 hours in the plan):

- **A06. Charts, comparisons, dashboards and collector reports** (RP3).
- **A07. Record search** (RP3). Named-data rights only; every record opened is logged.
- **A08. Detailed maps and constituency links** (RP4). Districts and taluks, then hoblis and villages once those boundaries have a source. Areas only.
- **A09. Administration** (rest of RP5). Audit search, system pages, invitations from a list, the register of families' requests with due dates.
- **A10. Security test and release.** The outside security test is repeated when the analytics application is built (Part 16, test 9).

## Priority 3 (optional; only if the owner judges each worth its cost; about 80 hours in the plan before two items were dropped)

- **X01 and X02 are dropped** by the owner on 2026-12-21 ([plan-amendments](../plan-amendments.md), PA-31 and PA-30): announcements stay text only, and nothing records who read what. Their IDs are not reused.
- **X03. Tablet-specific layouts.**
- **X04. A wording editor** for the data team.

## Designed for, not built

Scheme eligibility, a members' own app, guidance from community professionals, a second round of the count. The master plan stores data so none needs collection again, and plans none of them. No outline item exists.
