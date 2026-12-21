# Backend readiness for the desktop application

Deliverable 3 of the owner's request of 2026-12-21, revised after his message of 18:44 ("completely separate from the app", "it should not create server load"). Each desktop requirement is classed against the planned backend (no code exists; "supported" means the plan already builds it). Classes: **Supported** (the first-release plan already provides it); **Now** (a change placed in a first-release stage, kept to what cannot be added later); **Later** (added in Phases 7 to 10 by additive changes, with no change to phones); **Measure** (benchmarked before it is relied on).

## A. The only first-release changes, and why each cannot wait

| Item | Why it cannot wait | Where |
| --- | --- | --- |
| The consent notice names analysis, statistics and exports to authorised officials | Data may be used only for the purposes families heard; a sent household is finished (PA-39) | PA-43; S10, S13; the lawyer (D3, OQ-37) before G1 |
| The frozen lists: education with "never went to school", in order; fixed income and land bands | Counts by education and economic group need lists built for counting; list content only, no change to the form's mechanics | PA-42; S06, S10; D4 before G1 |
| Every register change is a ledger event naming its household, with version rows carrying its ledger number | Exports "as of H" and the change feed read the ledger and history, which are never rewritten | PA-43; `.claude/rules/database.md`; tested in S48 (Q35 to Q38) |
| S48 reserves six report paths, not nine (no download path) | The desktop's exports replace the plan's background downloads | PA-43; S48 |
| S03's host checklist asks whether the host gives a readable standby | The host is chosen before G1; the answer decides the desk process's limits | S03; OQ-38 |

Nothing else changes in Phases 1 to 6. The phone app, its routes, tables, form, sessions, OTP, approvals and load tests are as the owner approved them at e655593.

## B. Database design

| Requirement | Class | Detail |
| --- | --- | --- |
| Coded columns for every filter dimension; household and person levels | Supported | Part 10; S02, S08 |
| Place on every household (district, taluk, hobli, village) | Supported | The only location the desktop groups by; regions are a desktop-side file (PA-42) |
| Constituency links | Later | S67, in a way that never changes what phones download |
| Filters on questions added later | Supported | `added_answers` by code (S48 Q21) |
| A gap-free, commit-ordered change clock; state as of any ledger number | Supported, now stated | Ledger under the head-row lock (S02); version rows (S08); invariant PA-43 |
| Summary tables | Supported, switched off | S48; switched on by S63, refreshed only while the desktop is in use |
| Report indexes | Later | Built `CONCURRENTLY` in S62, S63, S64 |
| Desk sessions, desk OTP, grants, computers, viewers, authenticator, export series, runs, chunks, saves | Later | Own tables, S58 to S66; no phone table is changed |
| A flattened analysis table | Measure | Only if S63's statewide queries miss their limit |

## C. Interface

| Requirement | Class | Detail |
| --- | --- | --- |
| Routes declared per client; desk routes mounted only in the desk process | Later | S58 |
| Records, search, statistics, maps, charts, audit | Later | S61 to S69; six paths reserved by S48 |
| Exports | Later | S64 adds its paths; nothing reserved now |
| Version 1 never broken | Supported | Part 11; OpenAPI check in CI |

## D. Load

| Question | Class | Where |
| --- | --- | --- |
| Part 22 queries; export chunks as of H; change feed | Measure | S48 (before G2) |
| Statewide combined filters | Measure | S63 (G4) |
| Sync not slowed by desk use | Measure | S48 smoke; S70 sized and hosted, with the desk loop |
| Nothing runs while nobody uses the desktop | Later, by design | Pools open on demand; summaries refresh only after recent desk use; alarms counted in the desk process; S70 proves 0 desk connections when unused |
| A readable standby | Owner's input | D14 and OQ-38; S70 decides whether one is needed for G4 |

## E. Integrity

| Requirement | Class | Detail |
| --- | --- | --- |
| The desktop sees committed data only; no export claims uncommitted data | Supported, by design | H is a committed head; a standby must have replayed to H |
| No skipped or repeated record across downloads | Later, by design | Contiguous windows, upsert by ID, an order-free check value (S64, S65) |
| Erasure reaches exports and local copies | Later, by design | Applied at serve time and when a dataset opens; saved files flagged (S64 to S66) |
| The desktop cannot touch phone data or behaviour | Later, by design | Read-only login; a desk login with no right on phone tables except a viewer's member row; S70's separation check |

## F. Verdict

The planned backend serves both applications without a redesign, provided the items of section A are in place before real families are counted. Everything else is additive and lives in the desktop stages. What remains uncertain is measured, not designed: S48, S63 and S70 must show the numbers, and the host's standby (D14, OQ-38) may become a G4 requirement if the primary cannot carry desk load.
