# S45. Monitoring and alerts in full

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every row of the table "What is watched, and who is told" (Part 20) is a rule with a threshold kept in configuration, checked by the one worker or by the outside check, and sent to the people that row names. Each rule fires once when it turns bad, reminds, and clears. Each has a test that makes it fire. Nothing here claims that a hosted monitor exists: the outside service, the phone-call channel and the stores' consoles are [X] rows with runbook steps.

**Why.** Part 20 names ten things to watch; PA-29 drops its Phones row, leaving nine, and a fall in sync traffic across all phones is watched by the sync rule instead. Part 11 asks for measures of sync success, queue length, response time and database health. A dead server cannot report itself, and a failed backup or a broken ledger must reach people the same day (Part 15). The pilot ran on the baseline of S30 (PA-06); the opening needs the full table.

Requirement codes delivered here: OP4 (the monitoring and alerts part; production deployment readiness is completed in S54).

## Scope

**In scope.**

- The rule table below: signal, threshold, window, recipients, all as `config` rows beside S30's `alert.*` rows.
- One evaluation job in the worker on S30's alert sender, with alert state added: raise, repeat by S30's rule, clear.
- New signals: OTP delivery share, reported by the provider's delivery webhook and never polled, with the share of codes entered within 5 minutes and the send failures beside it (PA-35); crash share per build, slow-request share, queue delay, database storage and connections, a missed scheduled job.
- Routing to two groups: the technical team (S30's alert channel) and owners (S41's owner alert and digest). Server down, certificate expiry and spending also go to one named contact in the organisation (PA-50). No rule sends a notice to leaders (PA-29).
- A re-test of the refusal alarm of `security.md` section 10. S41 builds the refusal alarm (its activity 12); this stage re-tests it and adds no second rule.
- A re-test of every S41 alert kind whose source is raised here, and of S30's certificate and domain expiry alerts.
- Rule states in S30's `ops/daily-check`, and a command that sends a labelled test alert.
- The monthly spend check as a written manual step.

**Out of scope.**

- Logs, the diagnostics route, the privacy canary, the outside uptime check and heartbeats as first built: S30 (used and extended here).
- The owner alert kinds, the digest, push and the owner lock: S41. The status card screen: S42.
- The one-page procedure for each alert, and the routine calendar: [S46](S46-procedures-operations-documents.md).
- Alerts for the named data route and for export runs: S47 and S49 raise their own through S41.
- Load figures that prove the thresholds are sane at full size: S51.
- System pages for desk users: outline item A09, not part of the desktop application (PA-40).

## Dependencies and inputs

**Earlier stages.**

- [S30](S30-observability-pilot-readiness.md): structured logs; `POST /v1/diagnostics`, `diagnostic_event` and its `measure` rows; the app reporter; the privacy canary; `send_alert` and its once-in-30-minutes rule; the baseline rules (sync success, reconciliation difference, chain break, a failed nightly job, certificate and domain expiry); the heartbeat wrapper and the five-minute worker ping; `tools/monitoring-standin/`; `ops/daily-check`; `monitoring-setup.md`.
- [S41](S41-owner-alerts-digest-push-freeze.md): the owner alert function (inbox security class, push as the bell), the daily digest, the alert kinds of Part 9, the alarms job `owners.alarms` with the reading, refusal and switch-off alarms, and the system-notice sender for leaders.
- [S43](S43-register-rebuild-phase4-acceptance.md): the tampered-ledger test and the 10,000-household synthetic set. Through S43 this stage also reads `reconciliation_run` and the chain check (S17), `backup_run` (S03) and the audit kinds of S33.
- [S44](S44-backups-restore-drills-migration-rehearsal.md): `backup_run` kinds `drill` and `restore_verify`, the weekly restore timer and the host timers in `ops/timers/`, which this stage watches.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The outside monitoring service account (uptime, heartbeats, phone-call alerts), part of D14 | S30's `tools/monitoring-standin/` in the compose stack, which records every ping and alert | G1 for the baseline; G2 for the full table |
| Phone numbers of the technical team on call (D6) | Placeholder names in `ops/env/`; the stand-in receiver | G2 |
| The named contact in the organisation for server down, certificate expiry and spending (D6, PA-50) | A test address in `ops/env/`, read by the stand-in receiver | G2 |
| The SMS providers' delivery reports | The stand-in OTP provider posts scripted delivery reports to the webhook | G2 |
| The stores' crash figures | The app's own unclean-exit count | G2 |
| The monthly budget figure (D14) | A placeholder amount in the spend-check page | G2 |
| The hosted database's size and connection limit | Values typed into `config` from the compose stack | G1 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 8 and 9; ADR-0031.
- [security.md](../architecture/security.md) sections 6 (PE8), 9 and 10. [system-overview.md](../architecture/system-overview.md) section 6 (the inbox and push).
- [sync-protocol.md](../architecture/sync-protocol.md) sections 4 and 11. [data-model.md](../architecture/data-model.md) section 10. [test-strategy.md](../architecture/test-strategy.md) section 2.
- Master plan Part 20 (the table), Part 11 (monitoring row), Part 21 failures 3, 4, 11 and 17.
- Rules: `.claude/rules/ops.md`, `server-api.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. **Rule registry.** `server/app/core/alerts/rules.py`, beside S30's sender: one entry per rule with its key, signal function, comparison, window, minimum volume, recipients and runbook page. S30's baseline rules move into it unchanged. Thresholds are read from `config` under `alert.<key>.*`; the defaults below are seeded by migration.
2. **Migration** for `alert_state`, `alert_event`, three columns on `otp_code`, two on `job_schedule`, and one more allowed kind on `diagnostic_event` (Database changes).
3. **Samplers.** S30's measure writer gains four codes, written as `measure` rows once a minute: `requests.minute` (total, server errors, over 1 second, counted by the API middleware), `db.size` and `db.connections` (read from PostgreSQL's own statistics views), `queue.oldest_due` (age of the oldest due row in `job`).
4. **OTP delivery** (PA-35). The provider's send now keeps its request ID on `otp_code`. One route, `POST /v1/signin/otp/delivery` (API changes), takes the provider's delivery report, which carries the request ID and a status and no mobile number, and writes the status to that row. Nothing is polled. The evaluation job computes three measures from `otp_code`: Part 20's delivered share, the share of codes used (a code lives 5 minutes, so a used code was entered within 5), and the sends the provider refused. The stand-in provider posts scripted reports to the route.
5. **Crash share.** S30's app reporter keeps three more whole numbers beside its daily timings, outside the record database: starts, unclean exits, and fatal errors reported. A flag is set at start and cleared when the app goes to the background cleanly; a flag still set at the next start is one unclean exit, which also counts native crashes. The counts are posted as one `session_health` event a day and then reset. Engineering default, because the plan gives the threshold and not the measure.
6. **Evaluation job**, every minute (it replaces S30's `sync_success_check` and keeps its behaviour): compute each signal, compare, and move `alert_state`. A rule must be bad for its whole window before it raises. While it stays bad it repeats by S30's `alert.repeat_minutes` (30); rules checked once a day repeat once a day. A clear is sent once, when the rule has been good for one full window.
7. **Routing.** Technical team: S30's `send_alert`, whose fixed payload (kind, environment, time, counts, run ID) is unchanged; the value and the threshold travel as counts, and the runbook page is looked up from the kind. Owners: S41's function, kinds "failed ledger check" and "failed backup" with a cause parameter; no new owner-facing kind is invented. The organisation's contact: a second address on S30's sender, read by name from configuration, for the rows that name it below; the same fixed payload (PA-50).
8. **No phones rule** (PA-29). Part 20's Phones row is dropped: no rule watches phones not seen or the records phones report as waiting, and nothing about phones goes to leaders. A fault that stops phones reaching the server at all (a bad build, a broken pin) would also have shown in that row, so `sync.success` gains a daily check of volume: it raises when the day's batch requests are under a quarter of the daily average of the 7 days before (engineering default). It counts requests only and names no phone or member. Data integrity is watched by reconciliation and the chain check.
9. **Scheduled-job watch.** Every `job_schedule` row and every host timer in `ops/timers/` carries an expected interval. A job with no successful finish inside its interval plus a grace period raises `job.missed`. Each later scheduled job gets S30's heartbeat wrapper, and the evaluation job and the weekly restore timer of S44 get a heartbeat of their own.
10. **Refusal alarm re-test.** S41 builds the refusal alarm of `security.md` section 10 (10 refusals in 10 minutes, or 30 in a day, by one account, over `access.refused` audit rows, sent to every owner and to the technical team through `send_alert`). This stage adds no rule for it; the alert suite re-tests it after this stage's changes.
11. **Operator commands** in the server image: `ops/daily-check` (S30) gains a section with every rule, its state and its last value; `ops/monitor/test-fire <rule>` sends a message of kind `test` along the rule's real route (audited, actor type "named technical person").
12. **Spend check.** `ops/monitoring/spend-check.md`: once a month, read the month's spend in each provider's console; if it is running a fifth over the budget, tell Avi and the organisation's contact the same day. The provider's own billing alert at 120 percent, sent to both, is a first-deploy runbook step; so is switching on the SMS provider's low-balance alert (PA-50).
13. **Alert suite** in `server/tests/monitoring/` and the nightly workflow; the documents listed below.

**The rules.** Defaults are engineering defaults unless the plan gives the number.

| Rule key | Watched (Part 20 row) | Raises when | Goes to |
| --- | --- | --- | --- |
| `server.down` | The server, from outside | 2 probes one minute apart fail (the plan's 2 minutes) | Technical team and the organisation's contact |
| `sync.success` (S30) | Sync | Under 98 in 100 batch requests succeed over 15 minutes; this stage adds a floor of 50 requests. Once a day, also when the day's batch requests are under a quarter of the daily average of the 7 days before (activity 8) | Technical team |
| `reconciliation_difference` (S30) | Reconciliation | Any difference in the newest `reconciliation_run` | Technical team (S30); owners added here |
| `chain_break` (S30) | The ledger chain | Any break | Technical team (S30); owners (S41) |
| `backup.age` | Backups | Over 26 hours since the last finished nightly copy | Technical team and owners |
| `backup.drill` | Backups | No passing `drill` row in 35 days; no passing `restore_verify` row in 8 days (technical team only) | Technical team and owners |
| `db.storage` | Database | Size over 80 percent of the configured limit | Technical team |
| `db.connections` | Database | Open connections over 80 percent of the limit for 5 minutes | Technical team |
| `requests.slow` | Database (slow requests) | Over 5 in 100 requests take more than 1 second across 15 minutes, with at least 200 requests | Technical team |
| `queue.delay` | Queue length (Part 11) | The oldest due job has waited over 10 minutes | Technical team |
| `otp.delivery` | OTP | Under 9 in 10 delivered over 30 minutes, with at least 20 sends | Technical team |
| `app.crash` | App | Unclean exits in more than 1 start in 100 over 24 hours for one build, with at least 200 starts | Technical team |
| `job.missed` | Heartbeats (S30) | Activity 9 | Technical team |
| Certificate and domain expiry (S30) | Added by release-and-operations section 8 | 30, 14 and 7 days before expiry | Technical team and the organisation's contact |
| Security kinds of S41 | Security | New-phone sign-in by an owner or super admin; the reading alarm; the refusal alarm; over 20 members switched off in an hour | Owners (the refusal alarm also the technical team, as S41 sends it) |
| Spend | Spend | A fifth over budget, by the monthly manual check | Avi and the organisation's contact |

## Files and modules

- `server/app/core/alerts/` (rules, evaluation, routing, state), `server/app/core/observability/` (measure codes, the request counter), `server/app/worker/jobs/` (evaluation), `server/app/modules/signin/` (provider interface, delivery route), `server/migrations/`, `server/tests/monitoring/`.
- `apps/mobile/src/services/diagnostics/` (session health).
- `ops/monitor/test-fire`, `ops/daily-check`, `ops/monitoring/` (definitions for the new monitors, `spend-check.md`), `ops/runbooks/monitoring-setup.md`, `.github/workflows/monitoring-nightly.yml`.

## Database changes

All additive. Data dictionary updated in the same commit.

- **`diagnostic_event`** (S30): the allowed values of `kind` gain `session_health`, with `detail` keys `starts`, `unclean_exits`, `fatal_errors`. The four new measure codes need no change: they are `measure` rows. No second measures table is added. `session_health` rows, like `timing` and `measure` rows, are pruned after 90 days by S02's retention function (PA-35).
- **`alert_state`**: `rule_key` text; `scope_id` text (an area ID, a build number, or `all`); `state` text (`ok`, `raised`); `since` timestamp; `last_value` numeric; `last_sent_at` timestamp. Primary key (`rule_key`, `scope_id`).
- **`alert_event`** (added to, never changed): `id` uuid; `rule_key`; `scope_id`; `kind` text (`raised`, `reminded`, `cleared`, `test`, `delivery_failed`); `value` numeric; `threshold` numeric; `recipients` text (`technical`, `owners`, `contact`); `at` timestamp. Index on (`rule_key`, `at` descending).
- **`otp_code`** (S05): new columns `provider_request_id` text, null, indexed; `delivery_status` text (`unknown`, `delivered`, `failed`; default `unknown`); `delivery_checked_at` timestamp, null (when the report arrived).
- **`job_schedule`** (S02): new columns `expected_every_seconds` integer and `grace_seconds` integer.
- **`config`**: the `alert.<key>.*` rows for every rule in the table, beside S30's.

Phone: no change to the record database and no change to the phone schema version.

## API changes

One new route (PA-35).

| Change | Detail |
| --- | --- |
| `POST /v1/signin/otp/delivery` | Class `public`, authenticated by the provider's shared secret in a header, compared in constant time (engineering default; the provider's signature where it offers one). Body: `request_id`, `status`; no mobile number is read or stored, and other fields are ignored. Repeat rule `natural`: a status only moves from `unknown`. Answer 204, also for an unknown request ID; 401 with a wrong secret, nothing written. Not audited; never logged with a number. In the registry and the OpenAPI snapshot. |
| `POST /v1/diagnostics` (S30), one more allow-listed kind | `session_health`, with `detail` keys `starts`, `unclean_exits`, `fatal_errors` (whole numbers, 0 to 10,000); the build comes from the five headers of S29. Any other key is dropped as before. Additive; older builds are unaffected. |
| `ops/daily-check`, `ops/monitor/test-fire` | Commands in the server image, not routes. |

## UI and UX

No new screen and no notice kind. The phones notice of the earlier text was dropped with its rule (PA-29): no rule here sends anything to leaders or about phones.

## Security and privacy

- An alert message holds a rule key, an environment name, numbers, a time and IDs. Never a name, a mobile number, an answer or a record's content. The privacy canary's sinks gain `alert_event`; S30's canary scans the stand-in receiver.
- Owners are reached only through S41, so the security class cannot be muted in the app.
- `session_health` carries three numbers and the build. No device identifier beyond what S30's diagnostics route stores.
- OTP delivery status is stored against the code's row, whose number is held only as S05 stores it. The status is never logged with a number. The delivery route takes no number, and its secret is listed in `ops/secrets-inventory.md`.
- `test-fire` is audited. No command or route can switch a rule off; a threshold change is a `config` change, audited as a setting changed. The live server still refuses to start with the stand-in receiver configured (S30).

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Each rule at its edge | Unit | At the threshold: no raise. One step past it for the whole window: one raise |
| Minimum volume | Unit | 1 failure in 10 attempts does not raise `sync.success` |
| Traffic fall | Interface, injected clock | After 7 days of 1,000 batch requests a day, a day of 240 raises `sync.success` once and a day of 300 does not; the message holds counts only |
| Fire every row | Interface, compose stack with the fault switches of S09 | Each of the 15 automatic rows raises, reaches exactly the recipients in the table, and clears when the fault is removed |
| Repeat and clear | Interface | A rule bad for 65 minutes sends 3 messages at the default 30-minute repeat; a daily rule sends 1 a day; each sends exactly 1 clear |
| Owners' route | Interface | A planted reconciliation difference, chain break, stale copy and overdue drill each give one owner alert to every owner and a digest line |
| S41 re-test | Interface | New-phone sign-in by an owner, the reading alarm and 21 switch-offs in an hour still alert every owner; 10 refusals in 10 minutes by one account still raise S41's refusal alarm to every owner and the technical team |
| Spend check | Unit, over the two pages | `spend-check.md` holds the monthly steps, the budget line, the threshold of a fifth over budget and who is told; `first-deploy.md` holds the steps for the billing alert at 120 percent and the SMS provider's low-balance alert |
| No phones rule | Interface | The rule table and the notice registry hold no rule or kind about phones seen or waiting records; with normal daily traffic, a world in which 30 phones have not reported for 10 days raises nothing |
| Dead worker | Interface | With the worker stopped, the stand-in reports the missed five-minute ping within its grace period |
| Channel down | Interface | S30's three retries run; an `alert_event` of kind `delivery_failed` is written; the rule stays raised, so the next evaluation sends it when the channel returns |
| OTP share, crash share | Unit and interface | Scripted statuses of 8 delivered in 10 raise; 3 unclean exits in 250 starts raise for that build only |
| Delivery route | Interface | Right secret sets the status by request ID; wrong secret 401 and nothing written; a number in the body is not stored; 0 provider status calls |
| Privacy | The canary of S30 | 0 marked values in alert messages, notices, `alert_event` and logs |
| Session health on the phone | Jest and one emulator flow | A force-stop is counted as one unclean exit; a normal background is not |

Fixtures: the permission world of S22; the 10,000-household set of S43; for each signal, the fault switches of S09 and the fault scripts in `tools/fault-injection/recovery/` (S43, S44).

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The server is unavailable (Part 18, Stage 5) | The outside check raises within 2 minutes; phones keep collecting; the procedure of S46 is followed; owners are told after an hour (Part 21, failure 4) |
| The database is down, so no rule can run | The outside check and the missed heartbeats raise instead |
| The alert channel is down | S30's retries; record `delivery_failed`; send again at the next evaluation; the owners' inbox route and the outside check are unaffected |
| A signal has too little volume to judge | No raise; `ops/daily-check` shows the rule as "not enough data" |
| The provider gives no delivery reports | The rule uses the share of codes entered correctly within 5 minutes, and its message says the measure is the fall-back |
| A rule flaps | It must be bad for a whole window to raise and good for a whole window to clear |
| The phone's clock is wrong | Counts carry no phone time; the server stamps receipt |

## Acceptance criteria

- [A] 15 of 15 automatic rule rows raise in the alert suite and reach exactly the recipients in the table; each clears after the fault is removed.
- [A] Each rule's edge test passes: 0 raises at the threshold, 1 raise one step past it.
- [A] The server stopped: the stand-in outside check raises within 2 minutes (measured, 10 runs).
- [A] Sync success forced to 97 in 100 over 15 minutes with 500 attempts raises once; 1 failure in 10 attempts raises nothing.
- [A] A reconciliation difference, a chain break, a copy 27 hours old and a drill 36 days old each give exactly 1 owner alert per owner and 1 digest line (4 of 4).
- [A] The three S41 security kinds still reach every owner after this stage's changes (3 of 3).
- [A] No rule reads phones' check-in reports for phones seen or records waiting, and nothing about phones goes to anyone: 0 such rule rows and 0 such notice kinds (PA-29).
- [A] OTP delivery at 8 in 10 over 30 minutes raises; at 9 in 10 it does not.
- [A] Unclean exits at 3 in 250 starts raise for that build number; a second build at 1 in 250 does not.
- [A] A scheduled job that misses its interval plus grace raises `job.missed` (1 of 1); with the worker stopped the stand-in reports the missed ping within 10 minutes.
- [A] The refusal alarm raises at the 10th refusal in 10 minutes by one account (built in S41).
- [A] Every threshold is a `config` row: changing one changes the rule's behaviour with no deploy, and writes an audit entry.
- [A] With the alert channel down for 10 minutes, 0 raised rules go unreported: each is delivered within 2 minutes of its return.
- [A] A rule that stays bad for 65 minutes sends 3 messages and, once good, exactly 1 clear.
- [A] `ops/daily-check` prints the state of every rule (15 of 15), and `ops/monitor/test-fire` sends a labelled test alert that reaches the stand-in receiver within 2 minutes.
- [A] The privacy canary finds 0 marked values in alert messages, notices, `alert_event`, `measure` rows and logs.
- [X] Each rule is test-fired on the hosted test environment and reaches a real phone of the technical team by call or message. Stand-in: `tools/monitoring-standin/`. Runbook: `monitoring-setup.md`, a new part C. Gate G2.
- [X] The outside service probes the live health route every minute from outside the hosting provider, and a 2-minute outage in a rehearsal is reported. Stand-in: none for the outside vantage point; the session enters this row under G2 and goes on. Gate G2.
- [X] The SMS providers' real delivery webhooks feed `otp.delivery`. Stand-in: scripted reports posted to the route. Gate G2.
- [X] The stores' consoles show the crash figure for the released build, and the daily glance compares it with the app's own count. Stand-in: none; the session enters this row under G2 and goes on. Gate G2.
- [A] After 7 days of 1,000 batch requests a day, a day of 240 raises `sync.success` once to the technical team and a day of 300 does not; the message names no phone or member (PA-29).
- [A] The spend check is written (activity 12): `ops/monitoring/spend-check.md` holds the monthly steps, the budget line (a placeholder until D14), the threshold of a fifth over budget and who is told, and `ops/runbooks/first-deploy.md` holds the steps that set the provider's billing alert at 120 percent and switch on the SMS provider's low-balance alert; the alert suite's check finds all 6 (6 of 6; PA-50).
- [A] The delivery route: 100 reports with the right secret set 100 statuses; 10 with a wrong secret set 0; a report naming a mobile number stores none of it; the suite makes 0 status requests to a provider; `ops/daily-check` shows the delivered share, the share of codes used and the refused sends together (PA-35).

## Completion conditions

- Every rule names a runbook page; a rule whose page does not exist yet is listed for S46.
- The defaults in the rules table are listed with the other adjustable numbers reviewed at each release gate (`security.md` section 10).
- Every [F] and [X] row above is in FIELD-VERIFICATION with its runbook step.

## Documentation updates

- `docs/data-dictionary.md`: two tables, the new columns and kind, the measure codes, the `alert.*` keys. [data-model.md](../architecture/data-model.md) section 2: the new tables (`alert_state`, `alert_event`).
- The OpenAPI snapshot: the `session_health` event.
- [release-and-operations.md](../architecture/release-and-operations.md) section 8: the signals as built. ADR-0031 if a default changed.
- `ops/runbooks/monitoring-setup.md` (part C: the new monitors and the test-fire round), `ops/monitoring/spend-check.md`, `ops/runbooks/first-deploy.md` (billing alert, low-balance alert), `ops/secrets-inventory.md` (new heartbeat names). `.claude/rules/ops.md`: the real commands. `docs/FIELD-VERIFICATION.md`.

## Handoff

- **S46** writes the page each rule points to, puts the spend check and the daily glance in the routine calendar, and names who is on call.
- **S47** and **S49** raise their owner alerts through S41; their scheduled jobs are watched by `job.missed` with no further work.
- **S51** checks that no rule raises falsely under the load targets and that `requests.slow` and `db.connections` raise when they should. **S52** attacks the refusal alarm. **S54** takes the go-live line that monitoring is on for live.
- Stand-ins left in place: the receiver, the scripted delivery statuses and the placeholder budget, each replaced by the first-deploy runbook at gates G1 and G2.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosting provider's limits, the outside monitoring service and the budget figure |
| D6 | Input with stand-in: who is on call and the owners |

## Master plan sections implemented

- Part 20: "What is watched, and who is told", the nine rows PA-29 leaves (its Phones row is dropped; a fall in sync traffic is watched by `sync.success`). Part 11: the monitoring row. Part 3: OP4.
- Part 15: the daily glance (signals for it). Part 9: the reading and refusal alarms reach people. Part 21: detection for failures 3, 4, 5, 6, 11 and 17.
- Part 18, Stage 5 items carried: "Full monitoring and alerts"; the failure scenario "The server is unavailable" (noticing it; recovery is S46's page, load behaviour is S51). The full list of Stage 5 items and their stages is in S46.

## Progress notes

- [ ] 1 Rule registry
- [ ] 2 Migration
- [ ] 3 Samplers
- [ ] 4 OTP delivery
- [ ] 5 Crash share
- [ ] 6 Evaluation job
- [ ] 7 Routing
- [ ] 8 No phones rule (PA-29)
- [ ] 9 Scheduled-job watch
- [ ] 10 Refusal alarm re-test
- [ ] 11 Operator commands
- [ ] 12 Spend check
- [ ] 13 Alert suite, wording and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-50): three alerts also reach the organisation's contact; low-balance alert.
- 2026-12-22: updated for PA-45 (owner's decisions of 2026-12-22): the freeze is now the owner lock.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the phones rule, its notice and its field check are dropped; 15 automatic rules; `sync.success` gains a daily check of volume, so a fault that stops phones reaching the server still raises (PA-29). Criteria 1, 7 and 15 rewritten in place; the [F] at position 21 (FV-S45-05) is replaced by the [A] for the daily volume check, so no criterion moves.
- 2026-12-21, planning session, no code: updated for PA-35 (owner's decisions of 2026-12-21): OTP delivery by webhook, three measures, diagnostics retention. One [X] rewritten, one [A] appended.
