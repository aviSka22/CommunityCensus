# S63. Statistics: combinable filters, totals, percentages and crosses

Phase 8: Reading and counting (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with the `stats` right builds a table on the Statistics screen: any number of filters over place, household, person and added-question dimensions, grouped by up to two of them, with counts of households and people, percentages of the filtered total, the denominators, and "not asked", "not said" and "unknown" shown apart. The server answers from S48's summary tables when it can and from the register otherwise, within 20 seconds, with the ledger number and refresh time. Below taluk level, small cells are hidden from people without the `records` right. A table is saved to CSV or PDF, and each save is audited. The summary refresh runs in production only while the desktop is being used, from its ledger marker and a bounded amount per run, so a desktop nobody uses costs one one-row read every 10 minutes; the proof indexes exist as migrations. Whether an analysis table is needed is decided by measurement, not added by default.

**Why.** Part 22: "Counts by district, taluk, hobli, village, constituency, sub-community, ration card type, age, gender, education, occupation, economic status, collector, date. Any two crossed into a table", with the small-number control, "Counting is done on the server" and "Figures carry the time they were last refreshed". PA-42: analysis groups (for example "educated", or several districts counted as one region) are kept with the desktop, in its own groups file, and never touch the phone app or the form. Design: [desktop-data-access.md](../architecture/desktop-data-access.md) section 4.

Requirement codes delivered here: RP1 and RP6; supports PA-40, PA-42 and master plan Part 22.

## Scope

**In scope.**

- Switching on `reports.refresh` in production (`report_summaries_enabled` true), only after `reports.rebuild_all` has filled the summaries and a comparison shows 0 differences; the refresh works only while the desktop is in use (refresh on demand, below).
- S48's proof indexes as migrations, one per migration, created concurrently, rehearsed on a restore target.
- `GET /v1/reports/totals`, desk process only, action `reports.filtered`, grant right `stats`; the summary or register path; the 10-minute cache; the small-number rule with the second-smallest-cell rule; the save mode for files.
- Analysis groups from the desktop's own groups file, `data/reference/reports/analysis-groups.json`, and the dimension `lives_where` (here, elsewhere in Karnataka, outside Karnataka).
- Q31 to Q34, the statewide combined filters (moved here from S48 so the first release carries no desktop query): defined in S48's query-set format, measured directly and through the route, and the rule for an analysis table.
- The desktop Statistics screen: filter builder, table, crosses, CSV and PDF save of aggregates.

**Out of scope.**

- Constituency dimensions: S67. Charts, trends, collector reports, saved views and PDF summaries with charts: S68.
- Row-level exports: S64 to S66. Record search: [S62](S62-desk-search.md).
- An analysis table: added only by a later amendment if the measurement fails (below).

## Dependencies and inputs

**Earlier stages.**

- [S48](S48-analytics-proof-reports-contract.md): the three summary tables, `reports.refresh` and `reports.rebuild_all`, `report_summaries_enabled`, the age band function, the query-set format, runner and brute-force checks (`tools/analytics-proof/`), `tools/analytics-proof/indexes.sql` and the contract's index list, `analytics-1l`, `analytics-30l`, the runner.
- [S61](S61-desk-records-browsing.md): the desk reports router, the area picker and area tree, the freshness line component, the desktop screen frame and its states. (The main-process save dialog helper is built here, activity 11.)

Reached through them (TESTED before this stage starts): the desk process, `census_reader` with its 20-second limit, desk grants, the desk limits and `try_later` (S58); the Electron shell and bridge (S59); desk sign-in and the idle lock (S60); the shared counted filter (S27); form versions, options and added answers (S10); `daily_total` and the collection-day rule (S34); the restore target procedure (S44); S22's reserved action `reports.filtered`; S23's generated permission tests.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The groups file's real content, written by the data team once the lists are frozen (D4, PA-42) | A synthetic groups file over form version 1's option codes and the 31 districts, marked synthetic |
| The hosted environment and standby (D14, OQ-38) | S48's stated hardware and the compose `standby` profile; `analytics-1l` for the [X] rows |
| Real hobli and village lists (D5) | S14's synthetic lists |
| Kannada wording | Written in the session, marked awaiting a native reader |

## Read first

- [desktop-data-access.md](../architecture/desktop-data-access.md) sections 2, 4, 5 and 6; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 2 to 5; [desktop-application.md](../architecture/desktop-application.md) sections 5, 6 and 8; [desktop-exports.md](../architecture/desktop-exports.md) section 2 (analysis groups).
- [data-model.md](../architecture/data-model.md) sections 5 and 9; [design-system.md](../architecture/design-system.md) sections 5, 9 and 10; `docs/contracts/reports-v1.md`.
- ADR-0021 (not asked and not answered), ADR-0045, ADR-0048. Rules: `database.md`, `server-api.md`, `access-audit.md`, `desktop-app.md` (S59), `ui-i18n.md`, `tests-ci.md`, `ops.md`.

## Implementation activities

1. **Switch-on runbook** (this activity retires S48's CI check that fails when a seed or environment example sets the switch true, with its line in `tests/skip-reasons.md`; the seed stays false. The production switch is a person's step in the "Desk part" of `ops/runbooks/first-deploy.md`: PA-50) `ops/runbooks/report-summaries-on.md` (S46's page form) and its script: run `reports.rebuild_all` on production once, in the night window the runbook names (after 00:30 Indian time, when phones rarely send), with the job enabled for that run only and S48's measured time (under 30 minutes for 30 lakh people) as its budget; run `tools/analytics-proof/compare-summaries` (every summary total against a brute-force register count) as `census_reader` on the standby where there is one; only at 0 differences set `report_summaries_enabled` true by a release (config change with audit), and, with `report_demand` set awake for the day, watch two refresh cycles. Rehearsed first on a restore target.
2. **Index migrations.** One Alembic revision per index of S48's list not yet present: `op.execute` inside `autocommit_block()`, `CREATE INDEX CONCURRENTLY IF NOT EXISTS` with the contract's name, run by the release login; after it, a check of `pg_index.indisvalid`. If invalid, the migration fails and the runbook's retry drops only that invalid index (the one drop allowed, of an index the failed revision made) and runs again. Each rehearsed on a restore target with last night's backup, timed (PA-13).
3. **Dimensions** `server/app/modules/reports/dimensions.py`: one entry per dimension code with its level (place, household, person, added), column or expression, code list, the summary tables that hold it, and whether it may group. Place: `district`, `taluk`, `hobli`, `village`. Household: `sub_community`, `ration_card_type`, `income_band`, `land_band`, `house_tenure`, `house_type`, `consent_contact`, `status`, `collection_day`, `collector` (admins and above), `form_version`, `at_home`. Person: `gender`, `age_band`, `relation`, `marital_status`, `education`, `education_group`, `studying`, `study_class`, `work`, `lives_where`. Added: `aq.<question_code>`.
4. **Analysis groups**: read from `data/reference/reports/analysis-groups.json` (a reviewed file with a version number, published by the technical team like the form files; PA-42) into a code-to-group map per code list, and a district-to-region map; `<list>_group` dimensions become a CASE expression built from that map, and `region` a CASE over the household's district. A code with no group counts under "no group", never hidden. Changing the file changes no stored data; every answer names the groups version it used. Location is always the household's own area: there is no question about where a member lives beyond `lives_where`.
5. **Answer states.** Every dimension carries the codes `not_asked` (question not in the household's form version or not shown by its condition), `not_said` (the "not said" option) and `unknown` (no value, or age with neither birth date nor stated age).
6. **Planner** `server/app/modules/reports/totals.py`: parse and validate; if every dimension and filter is in one summary table, and status is not used, read it, unless the summaries' mark is more than `report_summary_stale_minutes` (60) behind the reader's head and the query lies within one district, when the register answers instead (bounded to one district); a wider query answers from the summaries with their time and the words "Summaries are being brought up to date"; else build one register query on `census_reader` with the area condition first, then coded conditions, joining `person` to `household` when both levels are used. Count `households` (distinct) and `persons` (people of those households, or matching people when a person dimension is used). The counted filter (S27) applies unless `status` is a dimension or filter.
7. **Small numbers** `suppress.py`: for callers without `records`, when the query's area or a place dimension is hobli, village or ward, every cell from 0 to 4 becomes `lt5`; then, repeatedly until nothing changes, in any row or column (margins counted as a row or column total that is shown) with exactly one hidden cell, the next smallest cell of that row or column is hidden too, so no hidden cell can be worked out by subtraction (desktop-access-control section 4); a shown total under 5 is itself hidden; percentages of hidden cells are hidden; margins stay as computed.
8. **Cache**: in memory in the desk process, 10 minutes, key = (normalised query, caller's area set, `records` or not, groups version, source mark). For a summary answer the mark is the summaries' refresh mark, which moves at most every 10 minutes; a register answer is kept for 10 minutes whatever commits meanwhile, and states the ledger number it read (keying it by the ledger head, which moves every second during collection, would make the cache useless). A save reuses a cached answer, whose ledger number the file states; the save is audited either way.
9. **Route**: registry entry `client: desk`, action `reports.filtered` (S58 switched its cells on), `desk_right: stats`, `desk_load: heavy` (S58's limiter counts it against `desk_heavy_queries_max`); OpenAPI snapshot; contract entry built.
10. **Measurement**: add Q31 to Q34 to `tools/analytics-proof/queries.yaml`, each with its brute-force check: Q31 district by gender for BPL households; Q32 education group by sub-community; Q33 people by region of their household for each `lives_where` answer; Q34 taluk by age band for one income band. They use a synthetic groups file, `tools/analytics-proof/analysis-groups.test.json` (education options grouped; three districts joined into one region), and the generator's seeded option `--desk-shares` (about 8 percent of people living elsewhere in Karnataka), off by default so S48's recipe is unchanged; the database is built with it on and recorded as `analytics-30l-desk`. Run Q31 to Q34 directly, then Q31 to Q34 and Q01 to Q21 through the route, on it with the indexes. If every one meets its limit, no analysis table. If any still misses, it is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48): the timings are recorded and an open question proposes a worker-filled analysis table; none is added in this stage, and work goes on.
11. **Statistics screen** and **save** (UI below); main-process save dialog helper (the operating system's dialog, paths kept in the main process), CSV writer and PDF through a hidden window's `printToPDF`.
12. Tests, documents, FIELD-VERIFICATION rows.

**Refresh on demand** (engineering default; the owner asked on 2026-12-21 that the desktop add no server load). S48's `reports.refresh` gains a second condition: it works only while `report_demand.wanted_until` is in the future. The desk process sets `wanted_until` to now plus `report_refresh_wake_hours` (24) when it answers a statistics, map, chart or freshness request, at most once every 10 minutes (an in-memory throttle: at most 144 one-row writes a day while in use, 0 when unused). Otherwise each run reads that one row and returns, with no ledger walk and no recompute. When it works, it walks the ledger from its marker as S48 built it, recomputing only the (hobli or taluk, day) cells touched, at most `report_refresh_max_cells` (5,000) a run; while cells remain it runs again after 1 minute, else every 10 minutes. After a quiet month of collection (about 10 lakh ledger entries touching about 70,000 cells, an estimate to measure) it catches up in about 14 runs; meanwhile answers show how far the summaries have reached, and the planner reads the register within a district (activity 6).

## Files and modules

- `server/app/modules/reports/` (`dimensions.py`, `groups.py`, `totals.py`, `suppress.py`, `cache.py`, `demand.py`, `routes_totals.py`); `server/app/worker/jobs/reports_refresh.py` (the demand condition and the cell bound); `server/migrations/` (index revisions); `server/tests/reports/test_totals*.py`, `test_suppress.py`.
- `tools/analytics-proof/compare-summaries`; `ops/runbooks/report-summaries-on.md`, `ops/runbooks/report-indexes.md`, `ops/runbooks/first-deploy.md` (desk part).
- `data/reference/permissions/routes.yaml`; the OpenAPI snapshot; `docs/contracts/reports-v1.md`.
- `apps/desktop/main/reports/totals.ts`, `save-aggregate.ts`; `apps/desktop/renderer/screens/statistics/` (`StatisticsScreen.tsx`, `FilterBuilder.tsx`, `TotalsTable.tsx`, `PrintTable.tsx`); `apps/desktop/renderer/i18n/en.json`, `kn.json`; `apps/desktop/tests/statistics/`.

## Database changes

- One new table, `report_demand` (one row: `id` 1, `wanted_until` timestamp with zone, `updated_at`); `census_desk` UPDATE on it, the worker's login SELECT; no other new table or column. Indexes: every entry of S48's recorded list not yet present, one revision each, concurrent. The list itself is in the contract; this stage does not invent indexes.
- `config`: `report_summaries_enabled` true on production after activity 1; `desk_totals_cache_seconds` 600; `desk_small_cell_limit` 5; `report_refresh_wake_hours` 24; `report_refresh_max_cells` 5000; `report_summary_stale_minutes` 60 (engineering defaults).
- No analysis table, materialised view or column store unless an amendment follows the measurement.

Phone database: none.

## API changes

| Route | Class, action | Request (query parameters, codes only) | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/reports/totals` | `role`, `reports.filtered`, area; `client: desk`; grant right `stats` | `area_id` (default: all the caller's areas); `group` (0 to 2 dimension codes, comma-separated); `f.<dimension>` (one or more codes, comma-separated; any number of dimensions); `from`, `to` (collection days, optional); `save` (`csv` or `pdf`, optional) | `cells[]`: the group codes, `households`, `persons`, `households_pct`, `persons_pct` (of the filtered total), or `lt5`; `rows` and `columns` margins; `denominator` (`households`, `persons` of the filtered total); `source` (`summary` or `register`); `ledger_no`; `refreshed_at`; `suppressed` count; labels in both languages for every code | 400 `bad_dimension`, `bad_code`, `too_many_groups`, `cannot_group`; 403 `not_allowed` and S58's lock refusals, `grant_right_missing`; 404 `area_not_found`; 429 `try_later` with `retry_after_seconds`; 504 `query_timeout` | A read. Audit `reports.totals` with dimension and filter codes and area ID; with `save`, audit `reports.totals_saved` with the same and the format |

- Filters within one dimension are joined by "or", across dimensions by "and". Percentages are of the filtered total, as the design says; the table states its denominator.
- `ledger_no` is the summary refresh mark for a summary answer and the ledger head read for a register answer; `refreshed_at` is its time.
- No parameter carries a name, number or free text, so the query string holds no personal data.

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error | Content |
| --- | --- | --- | --- | --- | --- | --- |
| Statistics | Side bar "Statistics" (the `stats` right) | Table shape and "Counting..." after 1 second | "No counted households match these filters." | "Statistics need a network connection." | Server sentence; timeout: "This table took too long. Narrow the place or remove a filter."; `try_later`: waits and retries once | Table, denominators, freshness, save buttons |

- **Filter builder**: Place (S61's area picker), then four groups (Household, Person, Added questions, Analysis groups) listing the dimensions of desktop-data-access section 4 with their options as tick lists. Chosen filters show as removable chips ("Gender: Female"). "Group rows by" and "Group columns by" pickers, each optional.
- **Table**: rows and columns with labels in the chosen language; each cell shows count and percentage; a toggle between households and people. "Not asked", "Not said" and "Unknown" are separate rows or columns in italics with a note under the table explaining each. Hidden cells read "fewer than 5". Under the table: "Out of N households and M people matching the filters", the source, and the freshness line.
- **Save**: "Save as CSV" and "Save as PDF" open the operating system's save dialog. The file repeats the filters in words, the denominators, the update number (the ledger number H; desktop-application section 11), the refresh time and the small-number note. CSV is UTF-8 with a byte-order mark.
- Keyboard: every picker, chip and button by Tab; Enter applies; the table is read row by row by screen readers. Keys under `stats.*`.

## Security and privacy

- Three locks (S58). Callers without `records` never receive a hidden value, before or after the cache: the cache key includes that right and the area set.
- Only aggregates leave this route; no household or person ID is returned. Collector dimensions only for admins and above (desktop-access-control section 3).
- Each query and each save is audited with codes and IDs only. Saved files hold aggregates; they are not row exports and need no purpose step (engineering default).
- The switch-on and index migrations run with the release login; the application login gains nothing.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Summaries switched on | Integration on a restore target fixture | Rebuild then compare: 0 differences; then two refresh runs keep 0 differences |
| Index revisions | CI migration lint and a restore-target rehearsal | One index per revision, concurrent, valid afterwards; 0 ALTER or DROP of an existing table or column |
| Totals equal brute force | Interface on `analytics-1l` | 200 random queries (0 to 2 groups, 0 to 5 filters, both levels): every cell equals a brute-force count (0 differences), on both paths |
| Path choice | Interface | Summary-only dimensions use `summary`; village, status, an added question or mixed summaries use `register` |
| Analysis groups | Interface | "Educated" equals the sum of its member codes; a region equals the sum of its districts; a code with no group counts under "no group" |
| Answer states | Interface | Not asked, not said and unknown are separate cells for a core and an added question |
| Small numbers | Unit and interface | Below taluk, without `records`: every 0 to 4 cell is `lt5`; a row with one hidden cell hides its next smallest; a column with one hidden cell hides its next smallest; on 50 random two-dimension crosses, a solver using the shown cells and margins recovers 0 hidden values; with `records` nothing hidden; at taluk and above nothing hidden |
| Cache | Interface | Same query within 10 minutes: one database query, also while 500 households arrive; a new summary mark: a new query; another caller's scope or right: never served; a save of a cached answer: 0 extra queries and 1 audit entry |
| Refresh on demand | Integration, injected clock | With no desk request for 24 hours, 6 refresh runs read only `report_demand` (0 ledger reads, 0 cell writes); one statistics request wakes it; 12,000 touched cells are caught up in 3 runs, 1 minute apart; summaries then equal the register (0 differences) |
| Stale summaries | Interface | Summaries 2 hours behind: a taluk query answers from the register with the newest counts; a statewide query answers from the summaries with their time and the catching-up words |
| Correction across districts | Interface | A household corrected from one district to another leaves the first district's cells and joins the second's within one refresh run, on both paths |
| Timeout and limits | Interface | A planted slow query ends at 20 seconds with `query_timeout`; a fifth heavy query gives `try_later` |
| Permissions | Generated (S23 pattern) | All roles, no `stats` right, a phone session, five special callers |
| Measurement | Command on `analytics-30l-desk` | Q31 to Q34 directly, then Q01 to Q21 and Q31 to Q34 through the route, 5 runs each, each equal to its brute-force result |
| Screen | Vitest and Playwright's Electron driver | Five states, building a cross by keyboard only, both languages, saved CSV opens with Kannada intact, PDF has the filters and note |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The comparison before switch-on shows differences | The switch stays off; `reports.rebuild_all` repairs and the comparison runs again; differences that remain are a severity 2 problem |
| An index build fails or is left invalid | The revision fails; the runbook retry removes only that invalid index; collection is unaffected |
| Q31 to Q34 miss their limit | Handled by rule 5 of ROADMAP's "How work proceeds" (PA-48): timings recorded, an open question raised, no table added silently |
| A summary lags the register | The answer says its refresh time; within one district the register answers once the lag passes 60 minutes |
| Nobody used the desktop for weeks | The refresh slept; the first statistics request wakes it and it catches up a bounded number of cells a minute; collection is untouched |
| The desk process cannot write `report_demand` | The answer is still given; the refresh stays asleep and summaries say their time; the error is logged once |
| A code list changes its groups | The next query uses the new map; past saved files keep their old figures and say so by their date |
| The heavy-query limit is reached | `try_later`; sync is unaffected because the desk process has its own pool |

## Acceptance criteria

- [A] Before `report_summaries_enabled` is set true, the comparison of every summary total with the register shows 0 differences, and two refresh runs later it still shows 0.
- [A] Each index revision creates exactly one index concurrently and the index is valid; the rehearsal on a restore target is recorded with its time.
- [A] 200 random queries on `analytics-1l` equal brute-force counts in every cell (0 differences), on both the summary and the register path.
- [A] Callers without `records` receive 0 values from 0 to 4 in tables below taluk level, and in every row and every column with one hidden cell a second cell is hidden, so a solver over 50 random crosses recovers 0 hidden values from the shown cells and margins; callers with `records` receive every value.
- [A] "Not asked", "not said" and "unknown" are distinct cells for a core and an added question; "educated" and a region equal their defined sums, and a code with no group is counted under "no group".
- [A] Each query writes 1 `reports.totals` audit entry and each save 1 `reports.totals_saved` entry, with codes only (privacy canary: 0 marked values).
- [A] Generated permission tests pass for every role, a caller without `stats`, a phone session and the five special callers.
- [A] Desktop screen checklist (S59) for Statistics: five states; English and Kannada with no hard-coded text and identical keys in both files; both themes; three text sizes and 200 percent zoom with nothing clipped; every control usable by keyboard with a visible focus; screen-reader names; contrast at least 4.5 to 1 by script; targets at least 32 by 32; screen map updated.
- [X] Q31 to Q34 through the route answer in under 5 seconds on each of 5 runs on `analytics-30l-desk`; a miss is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48), with an open question and no analysis table added. Stand-in: `analytics-1l` on the standard CI runner with the same limit. Gate G4.
- [X] Q01 to Q21 through the route answer in under 5 seconds on each of 5 runs, on the standby. Stand-in: `analytics-1l` and the compose `standby` profile. Gate G4.
- [F] The data team checks 10 tables against their own expectations on the test server, including one cross with hidden cells, and records the result. Gate G4.
- [A] With no desk request for 24 hours the summary refresh does 0 ledger reads and 0 cell writes across 6 runs; one statistics request wakes it, it catches up 12,000 touched cells in at most 3 runs of at most 5,000 cells, and summaries then equal the register (0 differences).
- [A] A repeated query within 10 minutes costs 1 database query while households keep arriving, a save of a cached answer costs 0 more, and with summaries more than 60 minutes behind a query within one district is answered from the register.
- [A] A household corrected from one district to another moves between the two districts' cells within one refresh run (both paths).
- [X] Each of Q31 to Q34, run directly on the database, answers in under 5 seconds on each of 5 runs and returns exactly its brute-force result. Stand-in: `analytics-1l` with `--desk-shares` on the standard CI runner, with the same limit; full size on a machine of the stated hardware or the hosted test environment. Gate G4.

## Completion conditions

- The contract's totals entry is built, with the dimension list, the timings and the indexes added.
- The switch-on runbook has been rehearsed on a restore target, and its record is in `docs/PROGRESS.md`.
- The measurement result, and the decision "no analysis table" or the open question's ID, is recorded in the contract.

## Documentation updates

- `docs/contracts/reports-v1.md`; OpenAPI snapshot; `routes.yaml`.
- `docs/data-dictionary.md` (indexes, config, `report_demand`). `docs/architecture/data-model.md` section 2 (summaries switched on) and section 11.
- `docs/architecture/screen-map.md` (desktop Statistics); `ops/runbooks/`; `docs/FIELD-VERIFICATION.md`.

## Handoff

- **S67** adds constituency dimensions to the same planner and draws maps from this route.
- **S68** builds charts, trends and PDF summaries on this route and the save pattern.
- **S70** repeats the timings with desk load on the hosted environment.
- Stand-ins left: synthetic analysis groups until D4; synthetic villages (D5).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: synthetic villages for village tables |
| D14 | Input with stand-in: stated hardware for the full timings |
| OQ-38 | Default adopted: the standby where the host gives one |
| OQ-36 | Answered: S58 gives `viewer` the `reports.filtered` cell for their districts; the collector dimension stays admins and above |

## Master plan sections implemented

- Part 22: Reports and filters, the small-number control, "Counting is done on the server", "Figures carry the time they were last refreshed".
- Part 10: summaries and added answers by code. PA-40; PA-42 (analysis groups kept with the desktop); PA-43 (Q31 to Q34).

## Progress notes

- [ ] 1 Summary switch-on runbook and rehearsal
- [ ] 2 Index migrations
- [ ] 3 Dimensions
- [ ] 4 Analysis groups and lives where
- [ ] 5 Answer states
- [ ] 6 Planner
- [ ] 7 Small numbers
- [ ] 8 Cache, and the refresh on demand
- [ ] 9 Route, registry, OpenAPI, contract
- [ ] 10 Q31 to Q34, measurement and the analysis-table rule
- [ ] 11 Statistics screen and saves
- [ ] 12 Tests, documents, FIELD-VERIFICATION rows
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48, PA-50): missed timings follow rule 5; retires S48's switched-off check.
- 2026-12-21, planning session, no code: Q31 to Q34 moved here from S48 (definitions, the synthetic groups file, the `--desk-shares` generator option and their limits), so the first release carries no desktop query; one [X] criterion appended; the saved file's "ledger number" is shown as "update number".
- 2026-12-21, planning revalidation (no code): summary refresh on demand (asleep while the desktop is unused, bounded catch-up), one-row table `report_demand`, the stale-summary rule, the cache keyed by the source mark, saves reuse the cache, the switch-on rebuild in the night window with the comparison on the standby, `lives district` removed from the progress line (PA-42 revised); tests and three criteria added.
