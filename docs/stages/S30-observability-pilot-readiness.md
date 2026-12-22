# S30. Observability baseline and pilot readiness

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Before any real family is recorded, the technical team can see that the system is up, that sync is succeeding, that every nightly job ran, and what went wrong on a phone or the server, and none of it carries a name, a number or an answer. The app and the server post errors with an allow-list of fields to the census server's own diagnostics route. A check from outside, a heartbeat from each nightly job and one alert channel exist as configuration with placeholders, proven against a stand-in receiver. A CI canary fails the build if a marked synthetic value reaches a log, a diagnostics row, an audit row, an alert or a push payload. The breach page is drafted, a written route exists for a family's correction or erasure request during the pilot, and the G1 checklist is complete in `docs/FIELD-VERIFICATION.md`. Nothing here claims that a hosted check or alert exists: each is an [X] row.

**Why.** Real family data first exists in the pilot, and the pilot is judged on a balanced reconciliation every night, on first sign-ins and on phone speed (Part 18). The plan put error reports, the uptime check and the breach page in Stage 5; PA-06 moves them before the pilot. Part 11 asks for error reports "with personal details stripped", an outside uptime check and a measure of sync success. Part 9 asks for a one-page breach plan and a way for a family to have its record corrected or erased.

Requirement codes delivered here: OP4 in part (the baseline before the pilot; monitoring in full is S45, the procedures S46, deployment readiness S54).

## Scope

**In scope.**

- The fixed shape of a server log line, and server errors captured without their message text.
- `POST /v1/diagnostics`, the `diagnostic_event` table, the app's error reporter with its allow-list and its small waiting file.
- Four timings (Part 11) and phone-side sync failures reported as numbers, so the pilot records phone models and the slowest timings by itself (Part 16, test 15).
- The sync-success measure, stored once a minute.
- The alert sender and the five baseline alerts: sync success under 98 in 100 over 15 minutes; a reconciliation difference or a chain break (from S17); a nightly job that failed; TLS certificate expiry; domain expiry.
- Heartbeats from every nightly job; definitions of the outside uptime check and the outside heartbeat monitors, with placeholders; a stand-in receiver for CI.
- The privacy canary in CI.
- Operator commands `ops/diagnostics/report` and `ops/daily-check`.
- Documents: the breach page (draft), the interim route for families' requests, the monitoring set-up runbook.
- The G1 checklist: every [F] and [X] row of S01 to S30 present in FIELD-VERIFICATION, with a CI check.

**Out of scope.**

- The rest of the Part 20 table (backups older than 26 hours, database limits, OTP delivery, crash rate, spend; its Phones row is dropped by PA-29) and routing to owners: [S45](S45-monitoring-alerts.md).
- Alerts to owners, the daily digest and the owner lock: S41. The status card: S42 (it reads the measure built here).
- The breach page in final form and the other procedures: [S46](S46-procedures-operations-documents.md).
- Logging a family's request in the app, corrections and erasure: S38, S39.
- Reconciliation and the chain check themselves: S17. Backups and drills: S03, S44.
- Any screen that shows diagnostics, and any route that reads them. None is built, here or later.

## Dependencies and inputs

**Earlier stages.**

- [S03](S03-deployable-package-backup-scripts.md): the container image and compose stack; typed configuration with its live guards; `ops/smoke`; `ops/runbooks/first-deploy.md`; `ops/secrets-inventory.md`; the written access policy (named accounts, two-step sign-in, logged database access); the nightly off-site copy job and `backup_run`.
- [S17](S17-checkins-secured-trim-reconciliation.md): the `device_report` rows (app and system version, phone model, form and schema version, records waiting) and `phone_event` rows (failed receipts, store events); the nightly reconciliation and chain check with `reconciliation_run` and its report hook; the list of nightly jobs.
- [S29](S29-release-build-pipeline.md): the five request headers in the request context; the build archive with source maps; `tools/release/symbolicate`; `ops/release/builds.json`.
- [S22](S22-assignments-permission-matrix-check.md): the matrix files `actions.yaml` and `routes.yaml`, where the one new route is declared.
- [S23](S23-permission-retrofit-generated-tests.md): the generated tests and response scans, run over the new route.

Reached through these (not extra dependencies): S01 (structured logging with the redaction rule, health routes, the error shape, the synthetic generator, CI emulator jobs); S02 (route registry, `config`, `job` and `job_schedule`, the worker, audit); S04 (the error state of a screen); S09 (server fault switches, the timing probes of the self-check screen); S16 (the sync run's result codes).


**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| An outside uptime and heartbeat service, and an alert service that phones two people (D14) | `tools/monitoring-standin/` in the compose stack: it records pings and alerts and raises a missed-heartbeat alert | G1 |
| Hosted test and live hosts, their TLS certificate, the domain's renewal date (D14) | The compose stack; certificates made per test with chosen expiry dates; a date in `config` | G1 |
| Store consoles for native crash rates (D2) | None needed: JavaScript errors come through the diagnostics route. The session enters the [X] row under G1 and goes on. | G1 |
| The lawyer's view on the breach page and on families' requests (D3) | The draft follows Part 9 and is marked "draft, awaiting legal review" | G1 |
| Names and phone numbers of who decides in a breach, and of the person families phone (D6) | Role words in the repository copy. Real names live only in the owners' private copy. | G1 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 6, 8 and 9; ADR-0031; ADR-0015.
- [security.md](../architecture/security.md) sections 6 and 9; [system-overview.md](../architecture/system-overview.md) section 2 (errors) and section 4.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 4, 6 and 11; [data-model.md](../architecture/data-model.md) section 2 (operations tables) and section 10.
- [test-strategy.md](../architecture/test-strategy.md) section 2 (privacy canary) and section 5. PA-06. Rules: `.claude/rules/privacy-and-data.md`, `ops.md`, `server-api.md`, `tests-ci.md`.

## Implementation activities

1. **Log line.** One line per request, as JSON, with exactly these keys: `ts`, `level`, `request_id`, `member_id`, `device_id`, `method`, `route` (the route template, never the address as sent), `status`, `ms`, `error_code`, and the five client values of S29. A worker line has `job`, `run_id`, `status`, `ms`. A schema test fails on any other key. Request and response bodies, query strings and header values other than the five are never logged.
2. **Server errors.** One handler for unhandled errors in the API and the worker. It records the error class, the database error code if any, and up to 30 stack frames (file, line, function). It never records the error message or local values, because database messages quote the offending value. It writes one `diagnostic_event` row with source `server` or `worker` and answers with the standard error shape.
3. **Table and route.** Migration for `diagnostic_event`; `POST /v1/diagnostics` (see API changes); route registry, OpenAPI snapshot and its `routes.yaml` entry on `own_data.use`.
4. **App reporter**, `services/diagnostics/`, plain TypeScript. It takes an error or a measure and builds an event from the allow-list only: it copies named keys and drops everything else, so a new field is never sent until someone adds it. It is called by the global error handler, by the screen error state (S04), and by the sync engine and the record store through an interface.
5. **Waiting file.** Events wait in `diagnostics-queue.json` in app storage: at most 50, oldest dropped, repeats of the same kind and code folded into one event with a count. It holds allow-listed fields only, so it holds no personal data. It is not a record under rule 1 and may be dropped. Events are posted after a successful check-in when a session is live. Nothing in collection, Save or sync waits for it or fails because of it.
6. **Timings and sync failures.** The reporter keeps, for each day, the slowest and the median of four timings (cold start, Add household opens, a step changes, Save completes) and posts them as one `timing` event a day. A sync run that fails on the phone adds to a `sync_run_failed` event with the engine's result code.
7. **Sync-success measure.** Each API process counts sync batch requests that ended well and those that ended in a server error or `try_later(busy)`, and writes one `measure` row a minute (only when the count is above zero) with code `sync.batch`. A worker job sums the last 15 minutes every minute.
8. **Alert sender**, `core/alerts/`: `send_alert(kind, counts)`. The payload is fixed: `kind`, `environment`, `time`, `counts` (numbers), `run_id`. No free text. The same kind is sent at most once in 30 minutes. The channel address is read by name from configuration.
9. **Baseline rules.** Sync success under the floor; S17's report hook wired to the sender (`reconciliation_difference`, `chain_break`); a nightly job that ended in failure; `expiry_check`, a daily job that reads the served certificate's end date and the domain date in `config`, alerting at 30, 14 and 7 days.
10. **Heartbeats.** A wrapper pings the job's own heartbeat address only after the job succeeds. Jobs: off-site copy, reconciliation, chain check, expiry check, and a five-minute "worker alive" ping. A dead server cannot report itself, so the missed ping is the alert, raised by the outside service.
11. **Stand-in receiver and definitions.** `tools/monitoring-standin/` (test and CI only) and `ops/monitoring/`: the uptime check (readiness route, every minute, alert after 2 failures), one heartbeat monitor per job with its period and grace, and the alert route to two phones. Names only.
12. **Canary**, `tools/canary/`: seed marked synthetic names, mobile numbers, OTP codes, tokens, PINs and answers; run the server suite, tier 1 and the emulator flows with capture on; scan the seven sinks under Tests. A self-test plants one leak per sink.
13. **Operator commands.** `ops/diagnostics/report` (counts by kind, code, build and phone model; stacks resolved with `symbolicate`) and `ops/daily-check` (the numbers under Tests). Each run by a person writes an audit entry, actor type "named technical person".
14. **Documents.** `ops/runbooks/data-breach.md` (draft), `pilot-family-requests.md`, `monitoring-setup.md`.
15. **G1 checklist.** `tools/docs/check-field-verification` compares every [F] and [X] criterion of the stage files with the register, in CI. Add the rows of this stage.
16. **Pre-pilot load check** (PA-35; engineering default). `tools/prepilot-load/`: a plain driver that sends synthetic households from S01's generator through the upload and check-in routes of the hosted test environment, which runs with its synchronous standby; never live. Four runs: `locks` (100 households a second for 10 minutes, the ledger service recording how long its lock was held and waited for), `nightcopy` (the same while S03's nightly copy runs), `trimwave` (every seeded phone checks in after the first secured marker, with S17's trim cap), `restorestorm-small` (a restore, then 300 seeded phones send 3,000 records again). On the CI stand-in each run must complete with 0 lost and 0 doubled records, and its timings are recorded, not gated; the absolute limits in the criteria are for the hosted run under G1 (PA-49). Results go in the run log. S51 repeats all four at full size.

## Files and modules

- `server/app/core/observability/` (log schema, error handler, measure writer, diagnostics route), `server/app/core/alerts/`, `server/app/worker/jobs/` (`sync_success_check`, `expiry_check`, heartbeat wrapper), `server/migrations/`, `server/tests/`.
- `apps/mobile/src/services/diagnostics/`, `apps/mobile/src/network/` (the post), call sites in the sync engine, record store and screen error state.
- `tools/canary/`, `tools/monitoring-standin/`, `tools/docs/check-field-verification`, `.github/workflows/` (canary job), the compose file (profile `monitoring`).
- `ops/monitoring/`, `ops/diagnostics/report`, `ops/daily-check`, `ops/env/` (new names), `ops/runbooks/` (three pages), `data/reference/permissions/routes.yaml` (one route entry).

## Database changes

**Server.** New table `diagnostic_event`. Rows are only added; the server login needs insert and select.

| Column | Type | Note |
| --- | --- | --- |
| `id` | uuid, primary key | The app's `event_id`, or made by the server |
| `source` | text | `app`, `server` or `worker` (check) |
| `kind` | text | `js_error`, `screen_error`, `store_error`, `migration_error`, `receipt_check_failed`, `cipher_missing`, `key_store_error`, `sync_run_failed`, `timing`, `server_error`, `measure` (check) |
| `code` | text, 64 at most | From a fixed list in code; letters, digits, dot, underscore |
| `count` | integer, default 1 | Folded repeats |
| `occurred_at`, `received_at` | timestamp with zone | Source clock; server clock |
| `member_id`, `device_id`, `record_id` | uuid, nullable | IDs only |
| `request_id`, `route`, `screen`, `error_name` | text, nullable | `screen` is a screen-map name, never a path with values |
| `frames` | jsonb, nullable | Up to 30 of file, line, column, function |
| `app_version`, `app_build`, `variant`, `platform`, `os_version`, `phone_model`, `schema_version`, `form_version` | text or integer, nullable | As the check-in holds them |
| `detail` | jsonb, nullable | Numbers only, keys fixed per kind (`slowest_ms`, `median_ms`, `ok`, `failed`) |

Indexes: (`received_at`); (`kind`, `code`, `received_at`); (`app_build`, `received_at`); (`device_id`, `received_at`). The server login cannot delete (Part 9). The per-phone daily `timing` rows stay; `timing` and `measure` rows (and S45's `session_health`) are pruned after 90 days by S02's retention function, which this migration grants DELETE on the table; no other kind is pruned (PA-35).

New `config` rows: `diag.events_per_device_hour` (60), `alert.sync_success_floor` (98), `alert.sync_window_minutes` (15), `alert.repeat_minutes` (30), `alert.expiry_days` (30, 14, 7), `ops.domain_expires_on` (date).

**Phone.** No table. The phone schema version is unchanged. The waiting file is outside the member database, so an error about the database can still be kept.

## API changes

| Item | Detail |
| --- | --- |
| Route | `POST /v1/diagnostics` |
| Class | `member`; action `own_data.use`, S23's derived row "a route serving only the caller's own data" (every role, scope own). No new action. The upload credential is not accepted (security.md section 4). |
| Request | `events`: 1 to 20 items, body 16 KB at most. Each: `event_id` (uuid v4), `kind`, `code`, `count`, `occurred_at`, and any of `screen`, `error_name`, `frames`, `record_id`, `detail`, `phone_model`, `schema_version`, `form_version`. Build and platform come from the five headers. |
| Handling | Unknown keys are dropped and counted, never stored. Items past 20 are dropped. A key named `message` is always dropped. `member_id` and `device_id` come from the session, never from the body. |
| Answer | `accepted`, `duplicate`, `dropped_fields` (numbers) |
| Errors | `too_large` (413), `rate_limited` (429, above 60 events per phone an hour), `invalid` (422, not JSON or no `events`), the session answers of S05 |
| Repeat key | `event_id`: a repeat changes nothing and counts as `duplicate` |
| Audit | None: it changes no state of the register and reads nothing |

Nothing reads diagnostics over the API. `ops/diagnostics/report` and `ops/daily-check` are commands in the server image.

## UI and UX

None. No screen is added or changed. The error state of every screen (S04) now calls the reporter; its wording is unchanged and it never shows a stack or a code to the member.

## Security and privacy

- Enforce the allow-list on the phone and again on the server. Never send or store an error message, a screen's text, an answer, a name, a mobile number, a token, a PIN, an OTP or a place name. Record IDs are allowed.
- Logs, diagnostics, alerts and heartbeats stay in India: the diagnostics route is the census server's own. A hosted error service abroad is rejected (ADR-0031). The outside uptime and heartbeat service receives a ping with no body.
- The alert payload is counts and IDs. A call or message from the alert service says only the kind.
- The stand-in receiver and the fault switches exist only when the environment is not live. The live server refuses to start with either configured, and refuses to start when the alert channel or a heartbeat name is missing.
- A person's run of a report command is audited. Reading rows directly follows S03's logged route.
- The breach page and the families' request page in the repository hold role words only: no person's name or number, and no family's detail. A request is referred to by household reference.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Log schema | Interface suite with capture | One line per request, the fixed keys only |
| Diagnostics route | Interface (pytest): good, bad, repeat, limits, special callers | As API changes |
| Server error capture | Interface: a test-only failing route, and a unique-key failure on a marked number | One row; class and frames; no message |
| Reporter allow-list | Jest, property test: 1,000 random error objects carrying marked values | Output keys are within the allow-list; 0 marked values |
| Waiting file | Jest and emulator: 60 errors offline, then network | 50 kept, posted after check-in, file emptied |
| Save is unaffected | Emulator: diagnostics host unreachable, 20 households saved and synced | All 20 Received |
| Measure and alert | Tier 1 with fault switches (S09) | Counts exact; one alert per window |
| Retention | pytest, seeded rows | `timing` and `measure` rows past 90 days pruned by S02's function; other kinds and younger rows kept |
| Heartbeats and expiry | Compose profile `monitoring` | As the criteria |
| Canary | CI job on fixture `canary-seed` | 0 hits in seven sinks: API logs, worker logs, `diagnostic_event`, `audit_event`, alert payloads, the phone's waiting file with the emulator log, push payloads (the scanner's interface; S41 connects its sink) |
| Daily check | Seeded stack | Prints: reconciliation result, chain result, heartbeats on time, age of the off-site copy, sync success over 24 hours, waiting records reported, errors by code and build, phone models with slowest timings (no phones-not-seen figure: PA-29) |

Fixtures: `canary-seed` (marked values from `tools/synthetic/ --canary`), `diag-events` (one valid event of each kind), certificates with 31, 29, 13 and 6 days left.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The diagnostics route is down or refuses | The phone keeps at most 50 events and tries after the next check-in. Collection and sync are untouched. |
| A new field is added to an error object | It is not sent until it is added to the allow-list on both sides |
| A phone floods the route | `rate_limited` after 60 events an hour; the rest wait or are dropped oldest first |
| The database itself is failing | The error is still written to the log line; the outside check and the missed heartbeats raise the alert |
| A nightly job dies without an error | No ping is sent; the outside monitor alerts after the grace period |
| The alert channel is unreachable | The sender retries three times and writes a `server_error` row; the outside uptime check does not depend on it |
| The certificate or the domain nears its end | Alerts at 30, 14 and 7 days; a missing domain date alerts daily |
| A marked value reaches any sink | The canary fails the build. On live this is severity 1 and the breach page applies. |

## Acceptance criteria

- [A] Every request of the interface suite produces exactly 1 log line with the fixed keys, and the schema test fails on an added key (1 planted case).
- [A] `POST /v1/diagnostics`: 20 valid events are stored; an unknown key and a `message` key are dropped and counted; a repeated `event_id` gives 1 row; a 17 KB body gives `too_large`; the 61st event in an hour gives `rate_limited`.
- [A] The five special callers (anonymous, switched off, a locked owner (`frozen`), replaced phone, upload credential) are refused, 5 of 5, and no row is written.
- [A] A forced server error writes 1 row with the class and frames and no message; a unique-key failure on a marked mobile number leaves 0 marked values in the row and the log.
- [A] The reporter's output keys are a subset of the allow-list in 1,000 of 1,000 property cases, with 0 marked values.
- [A] With 60 errors raised offline the waiting file holds 50; after the next check-in the server holds them and the file is empty.
- [A] With the diagnostics host unreachable, 20 households are saved and all 20 reach Received.
- [A] An event from the tagged build of S29 resolves to its source file and line with the archived source maps (1 of 1).
- [A] After 200 sync batches with 10 forced server faults, the summed measure rows read 190 and 10.
- [A] Sync success held under 98 in 100 for 15 minutes sends exactly 1 alert in 30 minutes to the stand-in receiver; held above, 0.
- [A] A planted reconciliation difference and a planted chain break each send 1 alert whose payload holds numbers and IDs only (schema test).
- [A] Each of the 5 heartbeat jobs pings after success (5 of 5); a failed job sends no ping; with one job disabled the stand-in raises exactly 1 missed-heartbeat alert within its grace period.
- [A] With the API stopped, the stand-in uptime check alerts within 150 seconds.
- [A] Certificates with 29, 13 and 6 days left give 1 alert each and one with 31 days gives 0; the domain date behaves the same; a missing date alerts.
- [A] One `timing` event a day per phone holds the slowest and median of the four timings; the emulator's values are recorded.
- [A] The canary finds 0 marked values in the seven sinks on a clean run and catches 7 of 7 planted leaks.
- [A] The live configuration refuses to start with the stand-in receiver or a fault switch set, and with the alert channel or a heartbeat name missing (4 of 4).
- [A] `ops/daily-check` prints its eight numbers on the seeded stack, exits with an error when reconciliation is unbalanced, and writes 1 audit entry.
- [A] The route is in the route registry, the OpenAPI snapshot and the matrix routes file; the contract check and the generated permission tests pass.
- [A] The three runbook pages hold the six parts the rules require (trigger, first fifteen minutes, steps, who decides, who is told, how recovery is confirmed), checked by script.
- [A] `check-field-verification` finds 0 [F] or [X] criteria of S01 to S30 without a row, and every input that OPEN-QUESTIONS Part D needs at G1 is listed as an IN-G1 row.
- [X] The outside uptime check watches the hosted test and live hosts, and stopping the test API raises a phone call to two people within 5 minutes. Stand-in: the receiver. Runbook: `monitoring-setup.md`, part A.
- [X] Each nightly job on the hosted hosts has a heartbeat monitor, and a job skipped on test raises an alert. Stand-in: the receiver. Runbook part B.
- [X] The expiry check reads the real certificate, and the domain's renewal date is entered. Stand-in: test certificates. Runbook part C.
- [X] Native crash rates for the pilot build can be read in the Play console, and in TestFlight if the Apple account exists. Stand-in: none, as JavaScript errors arrive through the diagnostics route; the session enters this row under G1 and goes on.
- [F] The lawyer and one owner have read the breach page draft, and the owners' private copy names who decides, with the 6-hour and 72-hour reports.
- [F] The person families phone holds the request form, and a test call to the number on the notice reaches them.
- [A] A retention run removes 100 percent of the seeded `timing` and `measure` rows older than 90 days and 0 younger rows or rows of any other kind (PA-35).
- [X] Pre-pilot `locks` on the hosted test environment with its synchronous standby: at 100 households a second the ledger lock is held under 15 ms and waited for under 500 ms at the 99th percentile. Stand-in: the compose stack with a standby container, 0 lost and 0 doubled, timings recorded, not gated. Gate G1 (PA-35).
- [X] Pre-pilot `nightcopy`: upload's 95th percentile during the nightly copy stays within 20 percent of the same run without it. Stand-in: the compose stack, 0 lost and 0 doubled, timings recorded, not gated. Gate G1 (PA-35).
- [X] Pre-pilot `trimwave`: with the trim cap, check-in's 95th percentile is under 1 second. Stand-in: the compose stack, 0 lost and 0 doubled, timings recorded, not gated. Gate G1 (PA-35).
- [X] Pre-pilot `restorestorm-small`: after a restore, 300 seeded phones send 3,000 records again; 0 lost, 0 doubled, and PostgreSQL counts 0 deadlocks. Stand-in: the compose stack. Gate G1 (PA-35).

## Completion conditions

- The breach page draft names: the trigger; the first fifteen minutes; who decides (owners); the report to CERT-In within 6 hours and to the Data Protection Board without delay, with details within 72 hours; how families are told; what can be stopped at this point of the build (switch a member off, end sessions, stop the API); and that the owner lock arrives in S41 and the extract freeze in S47. It is marked a draft; S46 finishes it.
- The families' request page says: the family phones the named person; the request is written on the form with the household reference, the kind (correct or erase), the date it is logged and its due date, 90 days after that date (the limit of master plan Part 9; target 15 days); the technical team is told by reference only; a correction is applied and an erasure carried out with the tools of S38 and S39 as soon as they are on live, and always inside the limit; at 60 days, if S38 and S39 are not yet on live, the technical team tells the owners (S39's Handoff says how they reach live); nobody edits the database by hand; each request is logged in the app once S39 is live.
- The G1 checklist in FIELD-VERIFICATION holds the lines "technical-team accounts are named, with two-step sign-in", "database access only by the logged route", "the breach page is drafted", "error reports carry no personal data (canary)", and "the off-site copy is encrypted to a key whose private half is off the database host".

## Documentation updates

- `docs/data-dictionary.md` (`diagnostic_event`, the `config` keys). The OpenAPI snapshot (one route).
- `ops/runbooks/data-breach.md`, `pilot-family-requests.md`, `monitoring-setup.md`; `ops/secrets-inventory.md` (alert channel, heartbeat addresses, the monitoring account, each with two holders); `ops/env/` example names.
- `.claude/rules/privacy-and-data.md` and `tests-ci.md`: the canary command, and "never log an error message". `.claude/rules/server-api.md`: the log keys.
- `docs/FIELD-VERIFICATION.md`: the eight [X] and two [F] rows. ADR-0031 if a detail changed.

## Handoff

- **S31** receives the reporter inside the pilot build, the canary and `ops/daily-check`. **S32** uses the daily check, the report command, the breach draft and the families' request page every day of the pilot.
- **S41** connects its push sink to the canary. **S42** reads the `measure` rows for sync health. **S45** adds the remaining Part 20 rules and recipients on the sender built here, and a heartbeat for each later job. **S46** finishes the breach page. **S53** adds self-check results to the diagnostics route for the device protocol.
- Stand-ins left in place: the stand-in receiver (outside services at G1, by `monitoring-setup.md`); test certificates (the real certificate at G1); role words in the two pages (real names in the owners' private copy at G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosting account and the outside monitoring service |
| D3 | Input with stand-in: the lawyer's view on the breach page and families' requests; the draft follows Part 9 |
| D6 | Input with stand-in: who decides in a breach and who families phone; role words until named |
| D15 | Owner decision before gate G3: how long diagnostics rows are kept is settled with retention; PA-35 already fixes 90 days for `timing`, `session_health` and `measure` rows |

## Master plan sections implemented

- Part 11: "Monitoring" (error reports from app and server with personal details stripped, an outside uptime check, a measure of sync success).
- Part 9: "Where data sits" (error reports stripped); "Breach plan" (draft); "People's requests" (the interim route); logs without personal details.
- Part 20: "What is watched", rows for the server from outside, sync, and reconciliation and the ledger chain (to the technical team), plus certificate and domain expiry.
- Part 16: test 15 (the pilot records phone models and the slowest timings). Part 21: failures 2, 3 and 4 (detection). PA-06.

## Progress notes

- [ ] 1 Log line
- [ ] 2 Server errors
- [ ] 3 Table and route
- [ ] 4 App reporter
- [ ] 5 Waiting file
- [ ] 6 Timings and sync failures
- [ ] 7 Sync-success measure
- [ ] 8 Alert sender
- [ ] 9 Baseline rules
- [ ] 10 Heartbeats
- [ ] 11 Stand-in receiver and definitions
- [ ] 12 Canary
- [ ] 13 Operator commands
- [ ] 14 Documents
- [ ] 15 G1 checklist
- [ ] 16 Pre-pilot load check (driver written; run on the stand-in)
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): load timings recorded on the stand-in; the limits stay under G1.
- 2026-12-22: updated for PA-45, PA-46 (owner's decisions of 2026-12-22): no update values or update error in reports, five headers; the owner lock named.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the daily check prints eight numbers, without phones not seen; it reads `device_report` and `phone_event` (PA-29, PA-32).
- 2026-12-21, planning session, no code: updated for PA-35 (owner's decisions of 2026-12-21): timing and measure rows pruned after 90 days; one criterion appended.
- 2026-12-21: updated for PA-35 (owner's decisions of 2026-12-21): the pre-pilot load check and its four G1 rows; S51 repeats them at full size.
