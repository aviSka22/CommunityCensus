# Backend readiness for the desktop application

Deliverable 3 of the owner's request of 2026-12-21. Each requirement of the desktop application is classed against the planned backend (no code exists; "supported" means the plan already builds it). Classes: **Supported** (the first-release plan already provides it); **Now** (a small additive change placed in a first-release stage by PA-42 or PA-43); **Later** (added in Phases 7 to 10 by additive migrations and new routes, with no change to phones); **Measure** (needs benchmarking before it is relied on).

## A. What would force a disruptive change if ignored before collection

Only four things, because only these touch what families are asked or told, or what the ledger records forever. All four are now in first-release stages.

| Item | Why it cannot wait | Where it is now |
| --- | --- | --- |
| The consent notice names analysis, statistics and exports to authorised officials | Data may be used only for the purposes in the notice families heard; a family cannot be asked again (PA-39) | PA-43; S13; the lawyer (D3, OQ-37) before G1 |
| The district of a member living elsewhere in Karnataka | "People living in Bengaluru" cannot be counted from `lives_where`; a sent household is finished | PA-42; S02, S06, S08, S10, S12 |
| Education with "never went to school" and ordered levels; fixed income and land bands; analysis groups | "Educated or not" and economic categories need lists built for counting | PA-42; S06, S10; D4 before G1 |
| Every register change is a ledger event naming its household, with version rows carrying its ledger number | Exports "as of H" and the change feed read only the ledger and history, which are never rewritten | PA-43; `.claude/rules/database.md`; tested in S48 |

## B. Database design

| Requirement | Class | Detail |
| --- | --- | --- |
| Coded columns for every filter dimension | Supported | Part 10; S02, S08 |
| Household and person levels, linked | Supported | `household`, `person.household_id` |
| District, taluk, hobli, village on every household | Supported | Part 10; indexed (S02) |
| Constituency links | Later | S67 fills `area.assembly_id`, `area.lok_sabha_id`, which exist empty from S14 |
| Where a person lives, by district | Now | PA-42 |
| Filters on questions added later | Supported | `added_answers` by code (S48 Q21) |
| A gap-free, commit-ordered change clock | Supported | Ledger under the head-row lock (S02) |
| State as of any ledger number | Supported, now stated | Version rows with ledger numbers (S08); invariant PA-43 |
| Summary tables for common totals | Supported, switched off | S48; switched on in S63 |
| Report indexes | Later | Listed by S48; added `CONCURRENTLY` in S62, S63, S64 |
| A flattened analysis table | Measure | Only if S48's Q31 to Q34 miss their limit; decided in S63 |
| Desk grants, computers, authenticator, export series, runs, chunks, saves | Later | S58, S60, S64, S66 |
| Approval decisions proven from a computer | Now (nullable columns) | S33: the phone proof columns may be null so S58 adds a desk proof without altering a column |
| One live session per member and client kind | Now | S05's unique index, so a desk session never ends the phone's |

## C. Interface

| Requirement | Class | Detail |
| --- | --- | --- |
| Routes declared per client; a phone session refused on desk routes | Now | S02 `client` field |
| Record retrieval, keyset paging | Later | S61; Part 11 "lists come in pages" already a rule |
| Search | Later | S62 (reserved path from S48) |
| Statistics and geographic totals | Later | S63, S67, S68 (reserved paths from S48) |
| Export series, runs, chunks, completion | Reserved now, built later | S48 reserves; S64 builds |
| Export status and download management | Later | S64, S65 |
| Audit search | Reserved now, built later | S48; S69 |
| Version 1 never broken | Supported | Part 11; OpenAPI check in CI |

## D. Performance and load

| Question | Class | Where |
| --- | --- | --- |
| Part 22 queries on 30 lakh people | Measure | S48 (before G2) |
| Combined household and person filters, statewide | Measure | S48 Q31 to Q34 (PA-43) |
| Export chunks as of H; the change feed | Measure | S48 Q35 to Q38 (PA-43) |
| Sync not slowed by desk load | Measure | S48 smoke; S51 full load with the desk loop (PA-43); S70 hosted |
| A reading login, a desk process, limits | Later | S58 (ADR-0048) |
| A readable standby | Open input | D14 and OQ-38; S70 decides if it is required for G4 |
| Exports kept off the one worker | Later, by design | Chunks computed on request in the desk process (ADR-0046) |

## E. Integrity

| Requirement | Class | Detail |
| --- | --- | --- |
| The desktop sees committed data only | Supported | Rows exist only after commit; the desktop shows the ledger number read |
| No export claims uncommitted data | Later, by design | H is a committed head; the standby must have replayed to H (S64) |
| Exports never skip or repeat | Later, by design | Contiguous windows, upsert by ID, check value (S64, S65) |
| Erasure reaches exports and local copies | Later, by design | Applied at serve time; local datasets at next run; saved files flagged (S64, S65, S66) |
| The desktop cannot touch the phone queue, receipts or history | Supported | Read-only login; desk routes read only; no phone route in the desk process |

## F. Verdict

The planned backend serves both applications without a disruptive redesign, provided the four items of section A land before real families are counted. Everything else is additive. The remaining uncertainty is measured, not designed: S48, S51 and S70 must show the numbers, and the host's readable standby (D14, OQ-38) may become a G4 requirement if the primary cannot carry desk load.
