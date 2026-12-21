# S51. Load and performance testing

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** On a database pre-loaded with 30 lakh synthetic people, on stated hardware shaped like the intended host, the server meets the load targets of [release-and-operations.md](../architecture/release-and-operations.md) section 10: 100 submissions a second for 10 minutes with no errors and 95 in 100 answers under 1 second; 10,000 phones checking in within an hour; the basic overview under 2 seconds while that load runs. A full rebuild from the off-site copy and a register rebuild from submissions each finish within 4 hours at that size. Phones returning after a 30-minute outage arrive spread out, with nothing lost or doubled. The connection pools fit the database's limit, and an exhausted pool answers "try later" instead of hanging. Monitoring raises nothing falsely under the targets and raises when it should. The sizing is written down, and every speed fix found is made and re-measured. CI runs the smoke level on every change; the full run on the hosted test environment is an [X] runbook step. "The server carries 10,000 members" is a hypothesis until these runs measure it (PA-35): every route is recorded at the 50th, 95th and 99th percentile and the maximum, and the added runs of activity 12 measure the ledger lock with a synchronous standby, the nightly copy, the trim wave, a restore storm, an inbox storm, an aged database, 8 hours and deadlocks. Load follows the check-in moments of PA-33, never a check-in per save.

**Why.** Part 16 test 8: "The server holds at 10,000 members". Part 18, Stage 5 is accepted only when "the load targets are met" and "a full rebuild from the off-site copy completes within 4 hours". Part 21, failure 4: the load test is a prevention, and "phones return spread over time". Part 20: server sizes are set after the pilot measures real load. Audit findings TRB-14 and REL-08 ask for stated hardware, a pre-loaded database and the pool checked against the connection limit.

Requirement codes delivered here: none; Part 16 test 8 (with S08's smoke level and S48's report queries), and the Stage 5 items "Speed work" and "Fixes from testing" for the server.

## Scope

**In scope.**

- The pre-loaded database: S48's `analytics-30l` recipe, built once and kept as a local synthetic dump so each run starts from the same state.
- Stated hardware: resource limits on the compose stack that model one small application server and a small managed database.
- Load scenarios in `tools/load/` (Locust, the server's own record code): sustained upload, check-in hour, readers (overview, map figures, taluk card), a mixed busy hour, outage return, a step-up run to find the breaking rate.
- The synthetic phone fleet: 10,000 members with bound devices and sessions, seeded through the server's own services on non-live environments only.
- Pool sizing: the check that every pool fits the connection limit; a pool wait limit that answers 503 `try_later`.
- Full-size timings: S44's full rebuild, S43's register rebuild, the nightly jobs, S47's extract script; S49's export time recorded beside them.
- Alert behaviour under load for S45's rules.
- The measures and runs added by PA-35 (activity 12) and their pass marks, which are engineering defaults.
- The desk loop (PA-43): the busy-hour run repeated with the desktop's queries and one export run beside it (activity 12, profile `desk`).
- Speed work and fixes found, each re-measured.
- The sizing record, the hosted runbook, CI jobs, results summaries.

**Out of scope.**

- The report queries on 30 lakh people and their interference with sync: [S48](S48-analytics-proof-reports-contract.md) (reused here, not repeated).
- Export and verify within 2 hours: [S49](S49-portable-export-data-dictionary.md) owns that criterion; this stage only records the time beside the others.
- OTP flooding and every scripted attack: S52. Phone speed, the soak test and the device protocol: S53 (and S21).
- The alert rules themselves: S45. The backup and rebuild tools: S44 and S43 (timed here, not changed, unless a speed fix is needed).
- Provisioning the hosted environments: S03's first-deploy runbook. The go-live line on load: S54.

## Dependencies and inputs

**Earlier stages.**

- [S44](S44-backups-restore-drills-migration-rehearsal.md): `ops/restore/full-rebuild`, the restore target, `ops/drill/weekly`, `backup_run` with per-step durations; the nightly copy completed (S03's script with the fuller manifest).
- [S47](S47-named-data-request-weekly-sheet.md): `ops/extract/run` and `ops/extract/rehearse`, the `extract-world` pattern; timed here on the largest district.
- [S48](S48-analytics-proof-reports-contract.md): the `analytics-30l` recipe and loader, the recorded hardware, `tools/analytics-proof/interference` as the starting point, the compose profile `standby`.
- [S49](S49-portable-export-data-dictionary.md): `ops/export/run` and `ops/export/verify`, whose time on the pre-loaded database is recorded.
- [S45](S45-monitoring-alerts.md): the rule registry, `alert_event` and the rules `requests.slow` and `db.connections`, which must stay quiet under the passing load run.

Reached through them (TESTED before this stage starts): the pool setting `DB_POOL_API`, the ledger head-row lock, `try_later` (S02); the compose stack, `ops status`, `ops/smoke/run`, the nightly copy (S03); sessions and `POST /v1/signin/refresh` (S05); `POST /v1/sync/batch`, `sync_lock_wait_ms`, `tools/load/locustfile.py`, `tools/synthetic/format1.py`, the CI job `load-smoke` (S08); the fault switches including `delay` (S09); the headless engine and its waits (S16); `POST /v1/sync/checkin` and reconciliation (S17); the `measure` rows and the privacy canary (S30); `GET /v1/overview` (S34); `GET /v1/map/figures` and the taluk card (S35); the register rebuild (S43); `ops/monitor/test-fire` (S45).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The hosted test environment at its chosen size (D14) | The compose stack with the stated limits below | G2 |
| A machine of the stated size (8 cores, 32 GB memory, 200 GB free disk) for the full-size runs: a large CI runner started by `load-full.yml`, a rented machine, or the hosted test environment | Profile `scaled` on the standard runner. Every full-size row is [X]: it passes against `scaled` for TESTED (as test-strategy section 2 says of the full load run) and at full size before G2 | G2 |
| The pilot's measured peak load (S32) | The busy-day assumption of Part 11: 50,000 submissions a day with evening bursts | G2 |
| The provider's terms for load tests on hosted systems | Runbook step: read them and give any notice the provider asks for before the hosted run | G2 |
| Real hobli and village lists (D5) | S48's synthetic lists below the real 31 districts and 240 taluks | G1 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 6, 7, 8 and 10. [test-strategy.md](../architecture/test-strategy.md) sections 2 (Load, Recovery), 3 and 4.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 4, 6 and 7. [system-overview.md](../architecture/system-overview.md) sections 4 and 5. [data-model.md](../architecture/data-model.md) sections 4 and 10.
- ADR-0004, ADR-0025, ADR-0028, ADR-0030, ADR-0031. Master plan Part 11 (size and load), Part 16 test 8, Part 18 Stage 5, Part 20, Part 21 failures 4 and 5.
- Rules: `.claude/rules/tests-ci.md`, `ops.md`, `database.md`, `server-api.md`, `privacy-and-data.md`.

## Implementation activities

1. **Stated hardware.** A compose override `ops/compose/sized.yaml`: the application server (API and worker together) limited to 2 CPUs and 4 GB; the database to 2 CPUs and 8 GB, with its settings in `ops/compose/postgres-sized.conf`; the load generator outside both limits. Engineering default, from "one small application server and a small managed database" (section 10). `tools/load/hardware` records CPU model, cores, memory, disk, the limits and every PostgreSQL setting into the results.
2. **Pre-loaded database.** `tools/load/preload`: builds `analytics-30l` by S48's recipe, then writes a synthetic dump to a local cache folder outside the repository; later runs restore from it and check the ledger head hash. Refuses on live.
3. **Phone fleet.** `tools/load/seed-phones --count 10000`, run inside the server image: active members with assignments spread over the 240 taluks, one bound device each, a session and an upload credential, made by the server's own services (no OTP, so the address limits of security.md section 10 are not touched). Secrets go to a temporary file read by Locust and deleted at the end of the run. Refuses when the environment setting is `live`.
4. **Scenarios** in `tools/load/scenarios/`, each a Locust user class with the client headers of S01 and gzip bodies:
   - `upload`: records from `format1.py`; batch sizes drawn from 1 to 20 (half single records); 3 in 100 are repeats that must answer `already_held`; 2 in 100 batches on the upload credential alone (held).
   - `checkin`: one check-in per phone with its counts and markers, and a second from one phone in ten, each replacing that phone's report (PA-32); arrivals in the hour shaped as an evening burst, half of them in 10 minutes (engineering default). Check-ins come only from PA-33's moments (opening, Sync now, a push, the daily background one); `upload` sends batches with no check-in before them.
   - `readers`: 200 leader sessions calling `GET /v1/overview` (state, district, taluk callers), `GET /v1/map/figures` and the taluk card at about one call each per 10 seconds (engineering default).
   - `return`: each phone holds 5 waiting records and follows section 6's waits (30 seconds, 2 minutes, 10 minutes, then hourly, each with up to a fifth random offset), the 30-second timeout and batch halving. 50 headless engines of S16 take part, so the real engine is in the run.
   - `stepup`: upload rate raised by 25 records a second every 2 minutes until p95 reaches 1 second or an error appears.
5. **Run harness** `tools/load/run --profile <name>`: starts the sized stack, restores the pre-loaded dump, seeds the fleet, runs the scenario, then checks the database: one submission per sent record, reconciliation 0 differences, chain verifies. Writes a JSON results file (CI artefact, never committed) and a Markdown summary of numbers only, with the 50th, 95th and 99th percentile and the maximum for every route (PA-35).
6. **Pool sizing.** Typed setting `API_PROCESSES` (default 2, from "more than one app server", Part 21) and `DB_POOL_TIMEOUT_SECONDS` (default 5; engineering defaults). A pool wait past the timeout answers 503 `try_later` with `retry_after_seconds` 30, never a hang. `ops status` and `ops/smoke/run` change their check to: `API_PROCESSES` × `DB_POOL_API` + `DB_POOL_WORKER` + 5 at most the connection limit.
7. **Diagnosis.** `pg_stat_statements` in the sized stack only (normalised statements, no values), read by `tools/load/top-statements` into the summary. Not added on hosted systems unless the provider checklist lists it.
8. **Full-size timings** `tools/load/timings`: on the pre-loaded database run S03's nightly copy, S44's `full-rebuild` from that copy through reopen, S43's register rebuild with its comparison, S17's reconciliation and chain check, `totals.recompute_all`, `tools/audit/verify`, S47's extract on the largest district, and S49's export and verify; record each duration from `backup_run`, `export_run` and job results.
9. **Alert check.** During the passing mixed run, read `alert_event`. Then a planted slow period (S09 switch `delay` of 1,500 ms on 1 request in 10, at 2 requests a second for 20 minutes) and a held-connections period (a tool holding connections above 80 percent of the limit for 7 minutes) to see `requests.slow` and `db.connections` raise and clear.
10. **Speed work.** Each limit missed becomes a fix: a query rewrite, an additive index, a pool or setting change, a batch commit change. Each is re-measured with before and after numbers in the summary. A fix never weakens a criterion or a durability step (one transaction per record and the receipt after COMMIT stay as S08 built them).
11. **CI.** `load-smoke` (S08) stays. Its rate, 200 records a second for 2 minutes, is above the full target of 100 a second for 10 minutes on purpose: a short burst at twice the rate checks headroom on a small database, while the long run on the pre-loaded database proves the sustained target. A new job `load-smoke-extra` on every change to `server/app/modules/sync/`, `overview/`, `map/` or `core/db/`, and nightly: 1,000 check-ins in 2 minutes, the readers at the same rate on `overview-10k`, the pool-timeout case. A manually started workflow `load-full.yml` runs the full profiles on a large runner.
12. **Added runs** (PA-35; engineering defaults; on the sized stack with S48's compose profile `standby`, a synchronous standby): `locks`, the ledger service's held and waited times, recorded on non-live environments only, at 100 households a second; `nightcopy`, `upload` while S03's nightly copy runs; `trimwave`, every phone's check-in after the first marker, with the trim cap; `restorestorm`, a restore then 10,000 phones sending about 100,000 records again (a scaled run in S30 for the pilot, full here); `inboxstorm`, 10,000 inbox fetches in 60 seconds; `aged`, the `mixed` profile on a database aged with six months of by-products as the retention function leaves them, run for 8 hours with the API and worker memory sampled each minute; `deadlocks`, PostgreSQL's deadlock count read after every run; `desk` (PA-43), the `mixed` profile with S48's `tools/analytics-proof/interference --desk` running beside it (Q31 to Q38, and Q35 chunks of one statewide export run in a loop, 3 at once), its queries on the standby where the run has one, else on the primary, compared with the `mixed` run without it.
13. **Documents.** `ops/sizing.md` (the sizing record); `ops/runbooks/load-test-hosted.md`; `docs/test-records/load/` summaries; FIELD-VERIFICATION rows.

## Files and modules

- `tools/load/` (`preload`, `seed-phones`, `run`, `hardware`, `timings`, `top-statements`, `scenarios/`, `profiles.yaml` with the `desk` profile), `server/app/core/db/` (pool timeout and the 503 answer), `server/app/core/config/` (two settings), `ops/status`, `ops/smoke/run`.
- `ops/compose/sized.yaml`, `ops/compose/postgres-sized.conf`, `ops/env/*.example` (two names), `ops/sizing.md`, `ops/runbooks/load-test-hosted.md`, `ops/provider-checklist.md` (one line).
- `.github/workflows/ci.yml` (`load-smoke-extra`), `.github/workflows/load-full.yml`, `server/tests/load/` (pool timeout, seed refusal), `docs/test-records/load/`.
- Any module a speed fix touches, named in its commit and in the summary.

## Database changes

No new table or column. A speed fix may add an index by an additive migration, with the data dictionary in the same commit and the migration lint passing. No existing table or column is changed.

Phone database: none.

## API changes

No new route or field. From S02 on, every route may answer 503 `try_later` with `retry_after_seconds`; this stage makes an exhausted pool produce it within `DB_POOL_TIMEOUT_SECONDS`. The sync route keeps answering a slow ledger lock with `try_later(busy)` per item (S08). The OpenAPI snapshot is unchanged unless a route lacked its documented 503.

## UI and UX

None.

## Security and privacy

- Synthetic data only. `preload` and `seed-phones` refuse when the environment setting is `live`; the hosted run is on the test environment only. Live data never reaches a load run.
- Seeded tokens and credentials are synthetic, kept in a temporary file outside the repository, deleted after the run, never logged or committed.
- Results, summaries and statement lists hold numbers, route names and normalised statements only, never a value; the privacy canary scans them.
- `pg_stat_statements` keeps no parameter values. No query is logged with its parameters.
- The cached dump is synthetic and stays on the run machine; it is never uploaded to a shared store.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Pool timeout | Interface, pool of 1 held by a test | The next request answers 503 `try_later` within 6 seconds; nothing stored half-way |
| Seed refusal | Unit | `seed-phones` and `preload` refuse under the live setting |
| Sizing check | Unit and `ops/smoke/run` | Fails when processes × pool + worker pool + 5 exceeds the limit |
| Smoke levels | CI (`load-smoke`, `load-smoke-extra`) | S08's level holds; 1,000 check-ins and the readers meet the limits below |
| Profile `scaled` | The stand-in for every full-size row: the same rates and the same error, p95, correctness and reconciliation limits, on S48's `analytics-1l` pre-loaded database on the standard CI runner; limits that depend on size (the two 4-hour rebuilds, the nightly jobs, the extract) are a thirtieth of the full-size ones. Results are marked `scaled`. | Each [X] row below passes against it |
| Sustained upload | `tools/load/run --profile upload` on the pre-loaded database | The criterion below |
| Check-in hour | Profile `checkin` | As below |
| Readers under load | Profile `readers` with `upload` | As below |
| Mixed busy hour | Profile `mixed` | All limits at once; the worker keeps up |
| Outage return | Profile `return` | All records arrive spread out; none lost or doubled |
| Step-up | Profile `stepup` | The breaking rate recorded |
| Added runs (PA-35) | Profiles `locks`, `nightcopy`, `trimwave`, `restorestorm`, `inboxstorm`, `aged`, and the deadlock count | The pass marks below |
| Desk loop | Profile `desk` against profile `mixed` | Sync p95 within 10 percent of the run without it and under 1 second; 0 errors (the desk-loop criterion) |
| Full-size timings | `tools/load/timings` | Each limit below |
| Alerts | Alert check of activity 9 | 0 false raises; two rules raise and clear |
| Canary | CI | 0 marked values in results, summaries and tool logs |

Fixtures: `analytics-30l` (S48 recipe) and its cached dump; `overview-10k` (S34); the 10,000-phone fleet; the CI key pair of S44 for the copy.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| A target is missed | The stage stays IMPLEMENTED; the fix is made and re-measured; the criterion is never weakened |
| The pool is exhausted | 503 `try_later` within the pool timeout; phones wait and send again; nothing is lost |
| The ledger lock is slow under load | `try_later(busy)` for that item (S08); the rest of the batch goes on |
| The server is unavailable, then returns | Phones keep collecting; their random offsets spread the return; the step-up result shows the headroom |
| The worker falls behind | `queue.delay` raises; figures show their true older time (S34) |
| A rebuild exceeds 4 hours | Severity 2 fix before G2; the measured steps show where the time goes |
| A fix needs a table reshaped | Raised as an open question for the owner, not worked around (Part 10, the rule for change) |

## Acceptance criteria

- [A] CI keeps S08's smoke level (200 records a second for 2 minutes, 0 errors, p95 under 1 second), and `load-smoke-extra` passes: 1,000 check-ins in 2 minutes and the readers on `overview-10k`, each with 0 server errors and p95 under 1 second.
- [X] The pre-loaded database holds 30,00,000 people (±1 percent) and 6,00,000 households; after a restore from the cached dump the ledger head hash equals the recorded one and the chain verifies. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] Sustained upload on the pre-loaded database with the stated limits: 100 records a second for 10 minutes (60,000 records); 0 server errors, 0 `try_later` answers, p95 under 1 second; afterwards 0 records lost, 0 doubled, reconciliation 0 differences. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] Check-in hour: 10,000 of 10,000 phones check in within 60 minutes, one in ten of them twice, with the evening burst; 0 server errors; p95 under 1 second; 10,000 `device_report` rows at the end, one per phone (PA-32). Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] While the sustained upload runs, `GET /v1/overview` for state, district and taluk callers, `GET /v1/map/figures` and the taluk card each answer with p95 under 2 seconds. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] Mixed busy hour (upload, check-ins and readers together): every limit above holds; `queue.oldest_due` stays under 10 minutes; each `totals.refresh` run finishes within 5 minutes; the overview equals the brute-force count within 10 minutes of the upload stopping. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] Outage return: after 30 minutes down, 10,000 phones holding 50,000 waiting records deliver all within 75 minutes of readiness; 0 lost, 0 doubled; 0 server errors after readiness; p95 under 1 second; the 50 headless engines end with every record Received. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] Pools: the sizing check passes with the recorded settings; peak open connections in the mixed run stay at or under 80 percent of the limit; with the pool exhausted on purpose, 100 of 100 waiting requests answer 503 `try_later` within 6 seconds and none waits 30 seconds. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] The step-up run's breaking rate and its first failing limit are in `ops/sizing.md`, with the hardware, settings and the margin over 100 records a second. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] S44's full rebuild from the off-site copy of the pre-loaded database completes, verifies and reopens within 4 hours on the stated limits, with each step's time recorded. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] S43's register rebuild from submissions on the pre-loaded database finishes within 4 hours (engineering default, the recovery target of section 7) and equals the live register with 0 differences. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] At full size the nightly copy finishes within 2 hours, and reconciliation, the chain check, `totals.recompute_all` and `tools/audit/verify` each within 1 hour (engineering defaults). Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [X] S47's extract script on the largest district finishes within 15 minutes (engineering default) and its row count equals that district's Active households; S49's export and verify times are recorded beside it. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2.
- [A] Under the passing mixed run (profile `scaled` in CI) `alert_event` has 0 `raised` rows; the planted slow period raises `requests.slow` once and the held-connections period raises `db.connections` once, each cleared after the cause ends.
- [A] Every speed fix has before and after numbers in `docs/test-records/load/`, and the privacy canary finds 0 marked values in every results file and summary.
- [X] On the hosted test environment, the sustained upload, check-in hour, readers under load, mixed busy hour and outage return meet the same limits. Stand-in: the sized compose stack. Runbook: `load-test-hosted.md`. Gate G2.
- [X] A full rebuild from the hosted test environment's own off-site copy of the pre-loaded database completes within 4 hours. Stand-in: the local run above. Gate G2.
- [X] `ops/smoke/run` passes the sizing check against the real connection limits of the test and live databases. Stand-in: the sized stack. Gate G2.
- [F] A named technical person compares the pilot's measured peak with `ops/sizing.md` and records the live size chosen, with the date (Part 20). Gate G2.
- [X] Ledger lock at 100 households a second with the synchronous standby: held under 15 ms and waited under 500 ms at the 99th percentile. Stand-in: profile `scaled` with `standby`; full size as above. S30 runs the scaled pre-pilot version of this check; this is the full-size run (PA-35).
- [X] Upload at the 99th percentile under 2 seconds, with 0 requests reaching the 30-second timeout. Stand-in: profile `scaled` with `standby`; full size as above. Gate G2.
- [X] During the nightly copy, upload's 95th percentile stays within 20 percent of the same run without it. Stand-in: profile `scaled` with `standby`; full size as above. S30 runs the scaled pre-pilot version of this check; this is the full-size run (PA-35).
- [X] Trim wave: with the trim cap, check-in's 95th percentile is under 1 second. Stand-in: profile `scaled` with `standby`; full size as above. S30 runs the scaled pre-pilot version of this check; this is the full-size run (PA-35).
- [X] Restore storm, scaled: after a restore, a thirtieth of 10,000 phones send a thirtieth of about 100,000 records again within 3 hours; 0 lost, 0 doubled. Stand-in: profile `scaled`. S30 runs the scaled pre-pilot version of this check; this is the full-size run (PA-35).
- [X] Restore storm, full: 10,000 phones send about 100,000 records again within 3 hours; 0 lost, 0 doubled. Stand-in: profile `scaled` with `standby`; full size as above. Gate G2.
- [X] Inbox storm: 10,000 fetches in 60 seconds with the 95th percentile under 2 seconds. Stand-in: profile `scaled` with `standby`; full size as above. Gate G2.
- [A] PostgreSQL counts 0 deadlocks after every run of this stage, the scaled runs in CI included (PA-35; required before gate G1 through S02's and S08's lock-order tests).
- [X] The 8-hour run on the aged database meets every limit above, and API and worker memory in the last hour is within 10 percent of the first (flat). Stand-in: profile `scaled` with `standby`; full size as above. Gate G2.
- [X] Desk loop (PA-43): the full load run is repeated with S48's `interference` tool also running Q31 to Q38 and one statewide export run (Q35 chunks in a loop, 3 at once), and sync's 95th percentile stays within 10 percent of the run without it and under 1 second, with 0 errors. Stand-in: the local production-like stack with the compose standby, as the other full-size rows of this stage. Gate G2.

## Completion conditions

- `ops/sizing.md` holds: hardware, limits, PostgreSQL settings, process and pool numbers, each measured figure, the breaking rate, and the monthly review line (Part 20).
- Every missed limit has a closed fix or an open severity-rated finding; none is open at severity 1 or 2.
- The hosted runbook is complete and every [X] and [F] row is in FIELD-VERIFICATION.

## Documentation updates

- `ops/sizing.md` (new); `ops/runbooks/load-test-hosted.md` (new); `ops/provider-checklist.md`: the connection limit at least processes × pool + worker pool + 5.
- `ops/env/*.example`: `API_PROCESSES`, `DB_POOL_TIMEOUT_SECONDS`. `.claude/rules/ops.md`: the load commands and the sizing check. `.claude/rules/tests-ci.md`: the `load-smoke-extra` job.
- [release-and-operations.md](../architecture/release-and-operations.md) section 10: measured results beside the targets (targets unchanged). The routine calendar of S46: monthly size review.
- `docs/data-dictionary.md` if a fix adds an index. `docs/test-records/load/`. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S52** runs its attacks on a server whose sizing and limits are recorded. **S53** takes the speed fixes into its release candidate and uses the hosted test environment by `load-test-hosted.md`. **S54** takes the go-live lines "load targets met" and "a full rebuild within 4 hours".
- **S57** repeats nothing here; the server is shared by both platforms.
- Stand-ins left: the sized compose stack for the hosted run (D14, G2); the busy-day assumption until the pilot's peak is read (G2); synthetic hoblis and villages (D5).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosted test environment and its size; the sized compose stack until G2 |
| D5 | Input with stand-in: synthetic hoblis and villages in the pre-loaded database |

## Master plan sections implemented

- Part 16, test 8 (100 submissions a second for 10 minutes, 10,000 check-ins within an hour, the basic overview under load; the report queries are S48's). Part 11: size and load; server target. Part 20: server sizes set after the pilot, reviewed monthly.
- Part 18, Stage 5: "Fixes from testing" and "Speed work" for the server; tests "the load test" and "a timed full rebuild from the off-site copy"; accepted when "the load targets are met" and "a full rebuild from the off-site copy completes within 4 hours"; failure scenario "The server is unavailable" (the return under load).
- Part 21, failures 4 and 5 (recovery time at full size). Part 15: be running again within 4 hours.

## Progress notes

- [ ] 1 Stated hardware; 2 pre-loaded database; 3 phone fleet
- [ ] 4 Scenarios; 5 run harness; 6 pool sizing and timeout
- [ ] 7 Diagnosis; 8 full-size timings; 9 alert check
- [ ] 10 Speed work; 11 CI jobs; 12 added runs; 13 documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): the desk loop added to scope, activity 12 (profile `desk`) and tests.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the check-in hour counts one report row per phone, with one phone in ten checking in twice so that the replacement is tested (PA-32).
- 2026-12-21, planning session, no code: updated for PA-33, PA-35 (owner's decisions of 2026-12-21): percentiles, lock, copy, trim, restore, inbox, aged, deadlock runs. Nine criteria appended.
