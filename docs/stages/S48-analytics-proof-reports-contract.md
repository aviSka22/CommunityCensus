# S48. Proof for later analytics and the reports contract

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** On a database of 30 lakh synthetic people, the queries the later desktop application will need answer in a few seconds, mostly from report summary tables, while sync at the smoke-load level is not slowed. The proof covers totals by every dimension of Part 22, any two crossed, trends by day, a filter on an added question, record search, a resumable one-district named list and audit search over tens of millions of rows. The interface for reports and desk exports is written as `docs/contracts/reports-v1.md`; its paths are reserved in the route registry and closed to every role. The summary tables exist and their refresh job is built, but the job stays off in production until S63. The reports module answers nothing.

**Why.** The backend is built once for the whole system, and the later application must join it with no reshaping (Part 10, "Built now, so the analytics application needs no restructuring" and "The rule for change"). The plan requires the proof before the opening, and the contract to be written at the same time (Part 10, "Proof before the opening"; Part 11, interface rules; Part 18, Stage 5).

Requirement codes delivered here: none; supports Part 10 "Proof before the opening", Part 22, and Part 16 test 8 (with S51).

## Scope

**In scope.**

- The synthetic data set `analytics-30l`: 30 lakh people in 6 lakh households, 10,000 members, at least 3 crore audit rows, loaded through the server's own receiving code.
- Three report summary tables beside `daily_total`, filled from the register with the shared "counted" filter; the refresh job and the full rebuild job, switched off in production by configuration.
- The query set of 38 queries (below), Q01 to Q30 each tied to a row of Part 22 and Q31 to Q38 to the desktop's needs (PA-43), with timings.
- The change-feed check (PA-43, ADR-0045): every register-changing event names its household and writes version rows with its ledger number, and the state as of a ledger number H can be rebuilt from version rows.
- The sync-interference run: the smoke-load level with and without the query set, against the primary and against a readable standby.
- `docs/contracts/reports-v1.md`: reserved paths, inputs, outputs, paging, the area limit, the small-number rule, freshness, desk exports by series, runs and chunks over a ledger window (PA-41, ADR-0046), record search logging, and the indexes S63 must add.
- The reserved paths in `routes.yaml` and the OpenAPI snapshot, mapped to the reserved actions of S22 (four of the plan and five for the desktop, PA-43), closed to every role, with generated tests.
- A one-lakh "proof-smoke" profile that runs in CI on every change to the reports module.

**Out of scope.**

- Any report, filter, chart, search or download screen or working route: the desktop application (S58 to S69).
- Switching on the summary refresh job in production, and the report indexes as migrations: S63.
- The named data request route and its extract script: [S47](S47-named-data-request-weekly-sheet.md). The portable export and its run on this data set: [S49](S49-portable-export-data-dictionary.md).
- Full load targets, the full-size rebuild timing and the hosted load run: [S51](S51-load-performance-testing.md).
- Completing the data dictionary: S49. Maps of single households: never (Part 22).

## Dependencies and inputs

**Earlier stages.**

- [S34](S34-daily-totals-basic-overview.md): `daily_total`, the collection-day rule (`overview/day.py`), the cell-recompute pattern and its marker in `job_schedule.state`, `GET /v1/overview` (the one path the contract records as built), the fixture pattern `overview-10k`.
- [S37](S37-duplicate-finding-review.md): the name key and `name_key_version` on `household` and `person`, used for record search; the scoring job and backfill, run on the data set so it has realistic candidates.

Reached through them (TESTED before this stage starts): the register, the ledger, `audit_event` and its indexes, the audit writer and checkpoints, `config`, `job`, `job_schedule` (S02); the receiving service and projector (S08); form versions and added questions (S10); areas with fixed IDs, synthetic hoblis and villages, and the empty `assembly_id` and `lok_sabha_id` columns (S14); the reserved actions `reports.filtered`, `records.search`, `download.named`, `audit.search` and the five desktop ones `export.records`, `export.named`, `export.contact`, `desk.grant`, `desk.audit` (S22) and the generated permission tests (S23); the shared counted filter (S27); `tools/audit/search` and the 1,000,000-row audit volume pattern (S33); the synthetic generator (S01); the compose stack (S03); the Locust smoke level (S08).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The hosted test environment (D14) | The local production-like stack of S03 on stated hardware (at least 4 cores, 16 GB memory, 100 GB free disk: a large CI runner, a rented machine or the hosted test environment), recorded with the results. Until one is in hand, the full-proof rows, which are [X], pass against `analytics-1l` on the standard runner with the same limits; the full proof is run before G2. |
| A readable standby from the host (Part 10 assumption; D14) | A streaming replica in a compose profile `standby`; if a session cannot run it, the primary is used, which is the worse case, and this is recorded |
| Real hobli and village lists (D5) | S14's synthetic list below the real 31 districts and 240 taluks |
| Constituency links on villages | Synthetic `assembly_id` values written only into the proof database, marked synthetic; never loaded on live |
| The desktop application's written requirements (PA-40 to PA-43 and `docs/architecture/desktop-*.md`) | The Part 22 tables, row by row |
| Named reviewers of the contract (D6) | The [F] row waits; the coverage table in the contract is checked by script now |

## Read first

- Master plan Part 10 ("Built now", "The rule for change", "Proof before the opening"), Part 11 (interface rules, last bullet), Part 22 (all), Part 16 test 8.
- `docs/architecture/data-model.md` sections 2, 3, 5, 9 and 11; `system-overview.md` sections 4 and 5; `security.md` sections 6 (reserved actions) and 9; `test-strategy.md` sections 2 (Load) and 4 (smoke-load level); `release-and-operations.md` section 10.
- `docs/decisions/0044-the-desktop-application.md` (it replaces `0012`), `0045`, `0046`, `0025`, `0026`. `docs/architecture/desktop-data-access.md` sections 2 and 3, `desktop-exports.md` sections 2 to 5.
- Rules: `database.md` (additive only; no deletes by the application login), `server-api.md` (reports module empty; no personal data in a URL), `access-audit.md`, `tests-ci.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: the three summary tables, the `config` rows and the two `job_schedule` rows (below), with the data dictionary in the same commit. No existing table or column is changed.
2. **Age band** as one SQL expression and one Python function in `server/app/modules/reports/age_band.py`, with shared cases: age at the collection day from `birth_date`, else `age_stated`; five-year bands `a00_04` to `a80_plus`, and `unknown` (engineering default).
3. **Summary recompute** `recompute_summary_cells(cells)` for (hobli or taluk, day) cells, reusing S34's day rule and the counted filter. Rows are upserted; a combination that disappears is set to 0, never deleted.
4. **Jobs** `reports.refresh` (every 10 minutes, marker in `job_schedule.state`, same ledger-walk as S34) and `reports.rebuild_all` (on demand: recompute every cell into a temporary table, compare, repair). Both return at once, doing nothing, while `report_summaries_enabled` is false.
5. **Generator profile** `analytics-30l` in `tools/synthetic/` (seeded; distribution below) and the one-lakh profile `analytics-1l`.
6. **Loader** `tools/analytics-proof/load`: builds record bytes with the generator and passes them, in batches of 1,000, to the server's own receiving service (the code behind the sync route, without HTTP), so submissions, ledger, register and history are real. Then it runs S37's backfill, S34's recompute, `reports.rebuild_all`, and writes the audit rows by the audit writer's bulk path followed by the checkpoint job. It ends with the chain check and reconciliation, which must pass.
7. **Query set** `tools/analytics-proof/queries.yaml` and `sql/`: each entry has an ID, the Part 22 row it proves, its source (summary, register or audit), its parameters and its expected-result check against a brute-force count.
8. **Proof indexes** `tools/analytics-proof/indexes.sql`: candidate indexes the queries need, applied to the proof database only and listed in the contract for S63. None is a migration here.
9. **Runner** `tools/analytics-proof/run --target primary|standby`: warms once, runs each query 5 times, records milliseconds, row counts and the result check; writes a JSON results file (a CI artefact, never committed) and a Markdown table.
10. **Sync interference** `tools/analytics-proof/interference`: S08's Locust smoke level for 2 minutes alone, then again with 4 workers looping queries Q01 to Q21; once with the queries on the primary and once on the standby. An option `--desk` adds Q31 to Q38 and a loop of Q35 chunks, 3 at once, for S51's desk loop (PA-43).
11. **Resumable named list** `tools/analytics-proof/named-list`: writes one district's named rows in parts of 10,000 to a scratch folder with a stored cursor; a kill after part 2 and a restart give the same rows and checksum as one clean pass. Scratch files hold synthetic data only and are deleted by the tool.
12. **Reserved paths**: the reports module mounts the eleven paths of the contract; each is declared in `routes.yaml` with its reserved action and `reserved: true`; the handler body only raises `not_available`. OpenAPI snapshot with `x-reserved: true`.
13. **Contract** `docs/contracts/reports-v1.md`, and `tools/analytics-proof/check-contract`, which compares the contract's path table with `routes.yaml` and the OpenAPI snapshot.
14a. **Desktop proof** (PA-43): Q31 to Q38 in the query set, and `tools/analytics-proof/change-feed`, which checks on `analytics-1l` that every register-changing event in the applier registries names the household as subject and has version rows with its ledger number, and that the state as of H rebuilt from version rows equals the register at H (a copy taken at H).
14. **CI**: `analytics-proof-smoke` on `analytics-1l` on every change to `server/app/modules/reports/` or the proof tools; the full proof is a documented command, run in a session or by a manually started workflow on a large runner.

**The data set `analytics-30l`** (engineering default, from one seed): 6,00,000 households and 30,00,000 people (±1 percent) over 31 districts, 240 taluks and S14's synthetic hoblis and villages; collected over 90 days; statuses Active 93, Held 3, Duplicate 2, Withdrawn 1, Erased 1 percent; 10,000 members with assignments; form version 1 for the first 60 days and version 2 after, adding one household question and one person question; 2 percent of households planted as duplicates; about 8 percent of people living elsewhere in Karnataka, nine in ten of them with a district in `lives_district`; version 2 also gives synthetic analysis groups to the education options and to the three Bengaluru districts (PA-42); at least 3,00,00,000 audit rows spread over the catalogued actions.

**The query set** (IDs used in the criteria):

| IDs | What | Source |
| --- | --- | --- |
| Q01 to Q04 | Households and people by district, by taluk in a district, by hobli in a taluk, by village in a hobli (with the small-number rule) | Summary; register for villages |
| Q05 | By assembly constituency, through the village links | Register and area |
| Q06 to Q12 | By sub-community, ration card type, age band, gender, education, occupation, economic status (income and land bands) | Summary |
| Q13 | Collector report for one taluk | Collector summary |
| Q14 | Trends by day: 90 days by district | `daily_total` and summary |
| Q15 to Q20 | Six crosses of two dimensions (sub-community by district; gender by age band; education by gender in a taluk; ration card by sub-community in a district; occupation by income band; age band by education) | Summary |
| Q21 | Filter on the added household question, by taluk, with no new column | Register (`added_answers`) |
| Q22 to Q25 | Record search by name key, mobile number, village (first page) and household reference | Register |
| Q26 | One-district named list, keyset pages of 1,000 | Register |
| Q27 to Q30 | Audit search by actor and month, by subject, by action and day, and counts by action for a week | `audit_event` |
| Q31 to Q34 | Desktop (PA-43): statewide counts combining household and person dimensions (district by gender for BPL households; education group by sub-community; people living in Bengaluru by home district, through `lives_district_id` and the analysis groups; taluk by age band for one income band) | Register join |
| Q35 to Q37 | Desktop: one export chunk of 2,000 households and their people as of a ledger number H, from the version rows: in a full run; in an incremental run; after an erasure in between | Version rows |
| Q38 | Desktop: the change feed: households named by ledger entries in (W, H] for a week of 1 lakh changes, with their scope as of W and H | `ledger_entry`, version rows |

## Files and modules

- `server/app/modules/reports/` (`age_band.py`, `summaries.py`, `reserved_routes.py`), `server/app/worker/jobs/reports.py`, `server/migrations/`, `server/tests/reports/`.
- `data/reference/permissions/routes.yaml` (eleven reserved entries).
- `tools/synthetic/` (profiles `analytics-30l`, `analytics-1l`); `tools/analytics-proof/` (`load`, `queries.yaml`, `sql/`, `indexes.sql`, `run`, `interference`, `named-list`, `check-contract`, `change-feed`).
- `docs/contracts/reports-v1.md` (new). The compose file (profile `standby`). `.github/workflows/analytics-proof.yml`.

## Database changes

All three summary tables are written by the worker only; the application login has no DELETE on them. Counts are of counted rows only (S27 filter).

| Table | Columns | Keys and indexes |
| --- | --- | --- |
| `report_household_summary` (new) | `district_id`, `taluk_id`, `hobli_id` (null for wards without a hobli) uuid; `day` date; `sub_community`, `ration_card_type`, `income_band`, `land_band` text codes; `households`, `people` integer, not null, default 0; `refreshed_at` timestamp with zone | Unique on all key columns with nulls not distinct; indexes on (`district_id`, `day`) and (`taluk_id`, `day`) |
| `report_person_summary` (new) | `district_id`, `taluk_id`, `hobli_id` uuid; `day` date; `sub_community`, `gender`, `age_band`, `education`, `work` text codes; `persons` integer; `refreshed_at` | As above |
| `report_collector_summary` (new) | `member_id`, `taluk_id` uuid; `day` date; `households`, `people` integer; `refreshed_at` | Unique on (`member_id`, `taluk_id`, `day`); index on (`taluk_id`, `day`) |

- **`config`**: `report_summaries_enabled` false (true only on the proof and CI databases); `report_refresh_seconds` 600; `proof_query_limit_ms` 5000; `proof_search_limit_ms` 2000; `proof_page_limit_ms` 1000 (engineering defaults).
- **`job_schedule`**: `reports.refresh` every 10 minutes; `reports.rebuild_all` not scheduled (run by command).
- No change to `household`, `person`, `audit_event` or any other existing table. Proof indexes live in `indexes.sql`, not in a migration.

Phone database: none.

## API changes

No working route. Eleven reserved paths, each declared with its action, all of which S22 created with `enabled: false` and every cell `none`. Every caller is refused by the one check with 403 `not_allowed`; the handler, if ever reached, raises 404 `not_available`. The full inputs and outputs are in the contract.

| Reserved path | Reserved action | Purpose in the contract |
| --- | --- | --- |
| `GET /v1/reports/totals` | `reports.filtered` | Counts by up to two dimensions, with filters and an area; paged cells; `refreshed_at` |
| `GET /v1/reports/trends` | `reports.filtered` | Counts by day for an area |
| `GET /v1/reports/collectors` | `reports.filtered` | Collector report for an area |
| `POST /v1/reports/records/search` | `records.search` | Search terms in the body, never the URL; paged results |
| `GET /v1/reports/records/{household_id}` | `records.search` | One record; audit `record.read_named` |
| `POST /v1/reports/export-series` | `export.records`; `export.named` and `export.contact` by field group | Defines a desk export series (PA-41, ADR-0046) |
| `POST /v1/reports/export-series/{id}/runs` | As the series | Creates a run over the ledger window (W, H] |
| `GET /v1/reports/exports/{run_id}` | As the series | The run's manifest and chunk list |
| `GET /v1/reports/exports/{run_id}/chunks/{n}` | As the series | One chunk, as of H, streamed |
| `POST /v1/reports/exports/{run_id}/complete` | As the series | The desktop's check value; verifies the run and moves the watermark |
| `GET /v1/reports/audit` | `audit.search` | Audit search by actor, subject, action and time; IDs only |

The contract also names `GET /v1/overview`, built in S34, as the one path behind them that answers in the first release (Part 11).

## UI and UX

None. No screen, row or wording key is added.

## Security and privacy

- The reserved paths are closed for every role and the five special callers; the reserved actions stay `enabled: false`. Switching any on is a desktop stage's work (S58).
- The proof database holds synthetic data only. It is never built on live or from a live backup.
- Results files hold query IDs, timings and counts, never a name, number or answer; the privacy canary of S30 scans them.
- The scratch files of the named-list proof are synthetic, kept in a temporary folder, and deleted by the tool.
- The contract carries the plan's controls for the later application: the small-number rule below taluk level (a cell under 5 hidden for viewers without named-data rights), named-data rights for record search with every record opened logged, the request route's controls for named lists (S47), the desk export controls of PA-41 and ADR-0047 (a confirmed desk export right, field groups by their own rights, a purpose and a watermark), no statewide named data by default, and search terms never in a URL.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Age band | Unit, shared SQL and Python cases | Same band in both for at least 10 cases (birth date, stated age, birthday on the collection day, unknown) |
| Summaries equal the register | Interface on `overview-10k` and `analytics-1l` | Every dimension total equals a brute-force count from the register: 0 differences |
| Refresh after changes | Interface | A release from Held, a duplicate mark, a withdrawal and a corrected place move the right cells within one run; a vanished combination reads 0 |
| Switched off | Interface | With `report_summaries_enabled` false both jobs do nothing and write nothing |
| Killed run | Integration | A refresh killed mid-run repeats the same range and gives the same cells |
| Reserved paths | Generated (S23) | 11 paths, every role in and out of area, the five special callers: all refused; 0 handler calls |
| Contract check | Script in CI | Contract, `routes.yaml` and the OpenAPI snapshot list the same 11 reserved paths |
| Migrations | CI migration lint | No ALTER or DROP of an existing table or column in this stage's revision |
| Proof-smoke | CI, `analytics-1l` | Every query, Q31 to Q38 included, returns its expected result; timings recorded as a trend |
| Change feed | `change-feed` on `analytics-1l` | Every event type in the register-event and projector registries names the household and writes version rows with its ledger number; the state as of H rebuilt from version rows equals a register copy taken at H; a fixture event that changes a person row without a version row is caught (PA-43) |
| Export chunks as of H | `run` on `analytics-1l` | Q35 to Q37 equal the register copy at H, also when an erasure falls between two runs (PA-41) |
| Full proof | Command on `analytics-30l` | The criteria below |

Fixtures: `overview-10k` (S34), `analytics-1l`, `analytics-30l`, the Locust smoke script (S08).

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A query is too slow | Try a summary or a proof index; record what worked in the contract. The criterion is not weakened. |
| A query needs an existing table reshaped | Recorded as a failure of the stage and raised as an open question for the owner; not worked around (Part 10, the rule for change) |
| Queries slow sync | The stage stays IMPLEMENTED; the measured slowdown and the standby result are recorded and put to the owner |
| No readable standby can run | Queries are measured on the primary, the worse case, and this is recorded; the [X] row repeats on the host |
| The refresh job is switched on in production by mistake | It costs worker time but changes no count; the CI check on seeds and environment examples prevents it from shipping on |
| The loader fails part-way | It resumes from the last committed batch; the chain check and reconciliation must still pass at the end |
| A summary drifts from the register | `reports.rebuild_all` repairs it and reports the count |

## Acceptance criteria

- [X] `analytics-30l` holds 30,00,000 people (±1 percent), 6,00,000 households, 31 districts, 240 taluks, 10,000 members and at least 3,00,00,000 audit rows; the ledger chain verifies and reconciliation shows 0 differences. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [X] Each of Q01 to Q21 answers in under 5 seconds on each of 5 runs on the primary, with the hardware recorded, and returns exactly the brute-force result. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [X] Each record search Q22 to Q25 answers in under 2 seconds on each of 5 runs and returns exactly the brute-force rows. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [X] Q26: the largest district is read in keyset pages of 1,000, each page in under 1 second; and the resumable named list, killed after part 2 and restarted, gives the same row count and checksum as a clean pass. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [A] Q21 filters on a question added in form version 2 with no new column and no migration.
- [X] Each audit search Q27 to Q30 over at least 3 crore rows returns its first page in under 5 seconds. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [X] Sync interference: with the query loop running on the primary, the smoke-load level has 0 errors and its 95th percentile is within 10 percent of the run without queries and under 1 second; the same with the loop on the standby. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [A] On `analytics-1l` and `overview-10k` every summary total equals the register count (0 differences), and the four change cases move the right cells within one refresh run.
- [X] `reports.rebuild_all` on `analytics-30l` finishes within 30 minutes (engineering default) and a following run repairs 0 cells. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.
- [A] With `report_summaries_enabled` false, both jobs write 0 rows; the migration's seed row is false, and a CI check fails if any seed or environment example sets it true.
- [A] The 11 reserved paths are refused to every role and the five special callers (generated tests pass), and 0 requests reach a handler body.
- [A] `check-contract` finds 0 differences between the contract, `routes.yaml` and the OpenAPI snapshot; every row of Part 22's "What it may provide" table is mapped in the contract to a reserved path or marked "not an interface" (0 unmapped).
- [A] No migration of this stage alters or drops an existing table or column (migration lint passes).
- [A] The privacy canary finds 0 marked values in the results files and tool logs.
- [X] The full proof is repeated on the hosted test environment with the host's readable standby, and meets the same limits. Stand-in: the local stack and profile `standby`. Gate G2.
- [F] The contract is read line by line and agreed by the second technical person and one owner, named in the record with the date (D6). Gate G2.
- [A] Change feed (PA-43): on `analytics-1l`, every event type in the register-event and projector registries names the household as subject and writes version rows with its ledger number (0 exceptions), and the state as of a chosen H rebuilt from version rows equals a register copy taken at H (0 differences).
- [X] Each of Q31 to Q34 answers in under 5 seconds and each of Q35 to Q37 in under 2 seconds on each of 5 runs, and Q38 in under 5 seconds, each returning exactly the brute-force result. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2.

## Completion conditions

- The contract records the measured timings, the hardware, the PostgreSQL settings and the proof indexes S63 must add as migrations.
- The data-set recipe (profile, seed, loader command, time taken) is recorded, so S49 and S51 can rebuild the same database.
- The reports module contains no handler that returns data (a search in CI).

## Documentation updates

- `docs/data-dictionary.md`: the three summary tables and the `config` and `job_schedule` rows.
- The OpenAPI snapshot and `routes.yaml`: the eleven reserved paths. `docs/contracts/reports-v1.md` (new).
- `docs/architecture/data-model.md` section 2: the new tables (the three summary tables); section 11: the summary tables and that their job is off until S63. `system-overview.md` section 4 if a detail changed.
- `.claude/rules/server-api.md`: the contract's path and "reserved paths answer nothing". `.claude/rules/database.md`: report indexes wait for S63.
- `docs/stages/after-first-release-outline.md`: S58 to S69 cite the contract. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S49** runs the portable export and `ops/export/verify` on `analytics-30l` by the recorded recipe.
- **S51** uses the recipe as its pre-loaded database and the interference tool as a starting point for the full load run.
- **S58 to S69** build against `reports-v1.md`; **S63** switches on `reports.refresh` in production and adds the proof indexes as migrations.
- Stand-ins left: the local stack and compose standby (hosted run, G2); synthetic hoblis, villages and constituency links (D5; constituency links are S67's).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the local production-like stack and a compose standby until the host and its readable standby exist |
| D5 | Input with stand-in: synthetic hoblis and villages below the real taluks |
| D6 | Input with stand-in: the named reviewers of the contract |

## Master plan sections implemented

- Part 10: "Built now, so the analytics application needs no restructuring" (fast totals, filters on added questions, record search, downloads, who may see what, heavy reports that never slow sync); "The rule for change"; "Proof before the opening"; expected size.
- Part 11: interface rules (reports paths reserved and described; only the basic overview built). Part 22: what it may provide; keeping it fast.
- Part 16: test 8 (the report-query share). Part 18, Stage 5: "the proof for later analytics, and the written interface for reports and downloads"; test "the future report queries on 30 lakh made-up people"; accepted when "the report queries answer in a few seconds without slowing sync".

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Age band
- [ ] 3 Summary recompute
- [ ] 4 Refresh and rebuild jobs, switched off by configuration
- [ ] 5 Generator profiles
- [ ] 6 Loader
- [ ] 7 Query set
- [ ] 8 Proof indexes
- [ ] 9 Runner
- [ ] 10 Sync interference
- [ ] 11 Resumable named list
- [ ] 12 Reserved paths
- [ ] 13 Contract and its check
- [ ] 14a Desktop proof: Q31 to Q38 and the change-feed check
- [ ] 14 CI workflows
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): scope, read-first, files, tests and progress notes brought in line with Q31 to Q38, the change-feed check and the eleven reserved paths; `interference --desk` for S51.
