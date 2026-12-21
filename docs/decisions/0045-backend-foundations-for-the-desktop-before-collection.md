# ADR-0045: Backend foundations for the desktop, built before collection

- **Status:** Owner requirement (PA-42, PA-43), 2026-12-21; the details are engineering defaults
- **Source:** The owner's message of 2026-12-21 ("plan everything now, implement only what is necessary for the first release"); master plan Part 10, "The rule for change"
- **Related:** ADR-0006; ADR-0021; ADR-0025; ADR-0026; [desktop-data-access.md](../architecture/desktop-data-access.md), sections 2 and 4; [the review's readiness table](../audits/2026-12-21-desktop-review/backend-readiness.md)

## Decision

The test: build now only what cannot be added later without asking families again or rewriting what the ledger already holds. Everything else waits for Phases 7 to 10 as additive migrations.

Built in first-release stages:

1. **The ledger is the change feed.** Every event that changes the register names the household as its subject and writes version rows carrying its ledger number. "State as of ledger number H" is the version with the highest number at or below H. No new register column is needed. Tested in S48.
2. **What families are asked.** The optional district for a member living elsewhere in Karnataka (`lives_district`); education with "never went to school" and ordered levels; fixed income and land bands; analysis groups in the code lists (PA-42; S06, S08, S10, S12, D4).
3. **What families are told.** The consent notice names analysis, statistics and exports to authorised officials on secured computers (PA-43; S13, D3).
4. **Which client a route serves.** The route registry's `client` field, and a phone session refused on desk routes and the reverse (S02, S05).
5. **The contract.** S48 reserves the export paths and the desk actions, and proves the combined filters, export chunks and change feed on 30 lakh synthetic people (Q31 to Q38); S51 adds a desk loop to the full load.

## Reason

- Data already collected cannot be asked again (PA-39), and history and the ledger are never rewritten.
- A new table, column, index, login or process is additive and can be added during the count without touching phones.

## Rejected

- `last_ledger_no` columns on `household` and `person`, a receipt serial, or a change-log table now. The ledger and version rows already answer the same questions.
- Report indexes, summaries switched on, desk tables or the reading login before the desktop. They add load and nothing uses them.
- A flattened analysis table now. Considered in S63 only if measurement needs it.
