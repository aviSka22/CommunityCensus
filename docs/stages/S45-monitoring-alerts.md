# S45. Monitoring and alerts in full

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every row of the table "What is watched, and who is told" (Part 20) is a rule with a threshold kept in configuration, checked by the one worker or by the outside check, and sent to the people that row names. Each rule fires once when it turns bad, reminds, and clears. Each has a test that makes it fire. Nothing here claims that a hosted monitor exists: the outside service, the phone-call channel and the stores' consoles are [X] rows with runbook steps.

**Why.** Part 20 names ten things to watch. Part 11 asks for measures of sync success, queue length, response time and database health. A dead server cannot report itself, and a failed backup or a broken ledger must reach people the same day (Part 15). The pilot ran on the baseline of S30 (PA-06); the opening needs the full table.

Requirement codes delivered here: OP4 (the monitoring and alerts part; production deployment readiness is completed in S54).

## Scope

**In scope.**

- The rule table below: signal, threshold, window, recipients, all as `config` rows.
- One evaluation job in the worker, with alert state: raise once, remind, clear.
- New signals: OTP delivery share, crash share per build, slow-request share, queue delay, database storage and connections, a missed scheduled job.
- Routing to four groups: the technical team (S30's alert channel), owners (S41's owner alert and digest), leaders of an area and the named super admin (inbox notices).
- The refusal alarm of `security.md` section 10, if no earlier stage built it.
- A re-test of every S41 alert kind whose source is raised here, and of S30's certificate and domain expiry alerts.
- Operator commands to list rule states and to send a labelled test alert.
- The monthly spend check as a written manual step.

**Out of scope.**

- Logs, the diagnostics route, the privacy canary, the outside uptime check and heartbeats as first built: S30 (used and extended here).
- The owner alert kinds, the digest, push and freeze: S41. The status card screen: S42.
- The one-page procedure for each alert, and the routine calendar: [S46](S46-procedures-operations-documents.md).
- Alerts for the named data route and for export runs: S47 and S49 raise their own through S41.
- Load figures that prove the thresholds are sane at full size: S51.
- System pages for desk users: the analytics application (A09).

## Dependencies and inputs

**Earlier stages.**

- [S30](S30-observability-pilot-readiness.md): structured logs; `POST /v1/diagnostics` and `diagnostic_event`; the privacy canary; the outside uptime check; the heartbeat from each nightly job; the one alert channel and its stand-in receiver; the sync-success measure; the certificate and domain expiry alerts.
- [S41](S41-owner-alerts-digest-push-freeze.md): the owner alert function (inbox security class, push as the bell), the daily digest, the alert kinds of Part 9, and the system-notice sender for leaders.
- [S43](S43-register-rebuild-phase4-acceptance.md): the tampered-ledger test and the 10,000-household synthetic set. Through S43 this stage also reads `reconciliation_run` and the chain check (S17), `checkin` (S17), `backup_run` (S03, S44 extends it), the named super admin (S42) and the audit kinds of S33.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The outside monitoring service account (uptime, heartbeats, phone-call alerts), part of D14 | S30's stand-in receiver in the compose stack, which records every alert it is sent | G1 for the baseline; G2 for the full table |
| Phone numbers of the technical team on call (D6) | Placeholder names in `ops/env/`; the stand-in receiver | G2 |
| The SMS providers' delivery reports | The stand-in OTP provider returns scripted delivery statuses | G2 |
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

1. **Rule registry.** `server/app/core/monitoring/rules.py`: one entry per rule with its key, signal function, comparison, window, minimum volume, recipients and runbook page. Thresholds are read from `config` under `monitor.<key>.*`; the defaults below are seeded by migration.
2. **Migration** for `metric_sample`, `alert_state`, `alert_event` and two columns on `otp_code` (Database changes).
3. **Samplers**, run by the worker every minute: requests counted by the API middleware into per-minute rows (total, server errors, over 1 second); database size and open connections read from PostgreSQL's own statistics views; age of the oldest due row in `job`.
4. **OTP delivery.** The SMS provider interface gains `fetch_delivery_status`. A worker job asks for the status of codes sent in the last 30 minutes and writes it to `otp_code`. No new route. The stand-in provider returns scripted statuses.
5. **Crash share.** The app keeps three whole numbers in its small preferences store (not the record database): starts, unclean exits, and fatal errors reported. A flag is set at start and cleared when the app goes to the background cleanly; a flag still set at the next start is one unclean exit, which also counts native crashes. The counts travel as one diagnostics event at the next contact and are then reset. Engineering default, because the plan gives the threshold and not the measure.
6. **Evaluation job**, every minute: compute each signal, compare, and move `alert_state`. A rule must be bad for its whole window before it raises. It raises once, reminds at its interval (default 6 hours), and writes a clear when it is good for one full window.
7. **Routing.** Technical team: one message to S30's channel with rule key, environment, value, threshold, time and runbook page. Owners: S41's function, kinds "failed ledger check" and "failed backup" with a cause parameter; no new owner-facing kind is invented. Leaders and the named super admin: an inbox system notice of kind `monitor.phones_rising` with the taluk's ID and two counts, worded on the phone.
8. **Phones rule.** Daily, per taluk: phones not seen for 3 days (Part 21, failure 1) and the sum of waiting records reported at check-in. The rule raises when either number has risen on 3 daily runs in a row and is 5 or more (engineering default for "keep rising").
9. **Scheduled-job watch.** Every `job_schedule` row and every host timer in `ops/timers/` carries an expected interval. A job with no successful finish inside its interval plus a grace period raises `monitor.job.missed`. The worker, the evaluation job and the weekly restore timer of S44 each ping the outside heartbeat.
10. **Refusal alarm.** If `security.md` section 10's refusal alarm (10 refusals in 10 minutes, or 30 in a day, by one account) is not already built, add it as a rule over `access.refused` audit rows, sent to owners and the technical team.
11. **Operator commands** in the server image: `ops/monitor/status` (every rule, its state, last value) and `ops/monitor/test-fire <rule>` (sends a message marked TEST along the rule's real route; audited, actor type "named technical person").
12. **Spend check.** `ops/monitoring/spend-check.md`: once a month, read the month's spend in each provider's console; if it is running a fifth over the budget, tell Avi the same day. The provider's own billing alert at 120 percent is a first-deploy runbook step.
13. **Alert suite** in `server/tests/monitoring/` and the nightly workflow; the notice wording keys in both languages; the documents listed below.

**The rules.** Defaults are engineering defaults unless the plan gives the number.

| Rule key | Watched (Part 20 row) | Raises when | Goes to |
| --- | --- | --- | --- |
| `server.down` | The server, from outside | 2 probes one minute apart fail (the plan's 2 minutes) | Technical team |
| `sync.success` | Sync | Under 98 in 100 attempts succeed over 15 minutes, with at least 50 attempts | Technical team |
| `phones.rising` | Phones | Activity 8 | Leaders of the taluk; the named super admin |
| `reconciliation.difference` | Reconciliation | Any difference in the newest `reconciliation_run` | Technical team and owners |
| `ledger.chain` | The ledger chain | Any break | Technical team and owners |
| `backup.age` | Backups | Over 26 hours since the last finished nightly copy | Technical team and owners |
| `backup.drill` | Backups | No passing `drill` row in 35 days; no passing `restore_verify` row in 8 days (technical team only) | Technical team and owners |
| `db.storage` | Database | Size over 80 percent of the configured limit | Technical team |
| `db.connections` | Database | Open connections over 80 percent of the limit for 5 minutes | Technical team |
| `requests.slow` | Database (slow requests) | Over 5 in 100 requests take more than 1 second across 15 minutes, with at least 200 requests | Technical team |
| `queue.delay` | Queue length (Part 11) | The oldest due job has waited over 10 minutes | Technical team |
| `otp.delivery` | OTP | Under 9 in 10 delivered over 30 minutes, with at least 20 sends | Technical team |
| `app.crash` | App | Unclean exits in more than 1 start in 100 over 24 hours for one build, with at least 200 starts | Technical team |
| `job.missed` | Heartbeats (S30) | Activity 9 | Technical team |
| `tls.expiry`, `domain.expiry` | From S30 | 21 and 30 days before expiry | Technical team |
| Security kinds of S41 | Security | New-phone sign-in by an owner or super admin; the reading alarm; over 20 members switched off in an hour | Owners |
| Spend | Spend | A fifth over budget, by the monthly manual check | Avi |

## Files and modules

- `server/app/core/monitoring/` (rules, samplers, evaluation, routing), `server/app/worker/` (three jobs), `server/app/core/client_info/` or the request middleware of S30 (per-minute counts), `server/app/modules/signin/` (provider interface), `server/migrations/`, `server/tests/monitoring/`.
- `apps/mobile/src/services/session-health/`, `apps/mobile/src/i18n/` (notice keys), the notice-kind registry of S26.
- `ops/monitor/`, `ops/monitoring/spend-check.md`, `ops/monitoring/outside-checks.md` (what to set up in the outside service), `.github/workflows/monitoring-nightly.yml`.

## Database changes

All additive. Data dictionary updated in the same commit.

- **`metric_sample`**: `name` text; `bucket_start` timestamp with zone (one minute); `value` numeric; `count` integer; `scope` text, null (an app build number or a route group). Primary key (`name`, `scope`, `bucket_start`). Rows older than 35 days are removed by a worker job; the table holds counts only. If S30 already keeps its sync-success measure in a per-minute table, extend that table instead and record the choice in Progress notes.
- **`alert_state`**: `rule_key` text; `scope_id` text (an area ID, a build number, or `all`); `state` text (`ok`, `raised`); `since` timestamp; `last_value` numeric; `last_sent_at` timestamp. Primary key (`rule_key`, `scope_id`).
- **`alert_event`** (added to, never changed): `id` uuid; `rule_key`; `scope_id`; `kind` text (`raised`, `reminded`, `cleared`, `test`, `delivery_failed`); `value` numeric; `threshold` numeric; `recipients` text (`technical`, `owners`, `leaders`); `at` timestamp. Index on (`rule_key`, `at` descending).
- **`otp_code`** (S05): new columns `delivery_status` text (`unknown`, `delivered`, `failed`; default `unknown`) and `delivery_checked_at` timestamp, null.
- **`job_schedule`** (S02): new columns `expected_every_seconds` integer and `grace_seconds` integer.
- **`config`**: the `monitor.*` rows.

Phone: no change to the record database and no change to the phone schema version.

## API changes

No new route.

| Change | Detail |
| --- | --- |
| `POST /v1/diagnostics` (S30), one more allow-listed event | Kind `session_health`: `starts`, `unclean_exits`, `fatal_errors` (whole numbers, 0 to 10,000), with the build headers of S29. Any other field is dropped as before. Additive; older builds are unaffected. |
| `ops/monitor/status`, `ops/monitor/test-fire` | Commands in the server image, not routes. |

## UI and UX

No new screen. The inbox item screen "Announcement or notice" (S26) words one new notice kind, `monitor.phones_rising`: "Phones in {taluk} have not synced: {count} not seen for 3 days, {waiting} records waiting." It opens the inbox item, as the screen map's table says for an alert. Keys `notice.monitor.phonesRising.title` and `.body` in both languages, Kannada marked awaiting review. A build that does not know the kind shows S26's general notice wording.

## Security and privacy

- An alert message holds a rule key, an environment name, numbers, a time and IDs. Never a name, a mobile number, an answer or a record's content. The privacy canary scans the stand-in receiver's log and `alert_event`.
- A notice to leaders names a taluk and counts only. It never names a member, and never carries an owner's or super admin's number (PE8).
- Owners are reached only through S41, so the security class cannot be muted in the app.
- `session_health` carries three numbers and the build. No device identifier beyond what the diagnostics route already stores.
- OTP delivery status is stored against the code's row, whose number is already held only as S05 stores it. The status is never logged with a number.
- `test-fire` is audited. No command or route can switch a rule off; a threshold change is a `config` change, audited as a setting changed.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Each rule at its edge | Unit | At the threshold: no raise. One step past it for the whole window: one raise |
| Minimum volume | Unit | 1 failure in 10 attempts does not raise `sync.success` |
| Fire every row | Interface, compose stack with the fault switches of S09 | Each of the 16 automatic rows raises, reaches exactly the recipients in the table, and clears when the fault is removed |
| Once only | Interface | A rule bad for 3 hours gives 1 raise and 0 reminders at the default interval; after 7 hours, 1 reminder |
| Owners' route | Interface | A planted reconciliation difference, chain break, stale copy and overdue drill each give one owner alert to every owner and a digest line |
| S41 re-test | Interface | New-phone sign-in by an owner, the reading alarm and 21 switch-offs in an hour still alert every owner |
| Leaders' notice | Interface and emulator | Only leaders whose area holds the taluk, and the named super admin, receive it; a leader of another taluk does not |
| Dead worker | Interface | With the worker stopped, the stand-in heartbeat service reports the miss within 5 minutes |
| Channel down | Interface | Sending is retried; an `alert_event` of kind `delivery_failed` is written; the alert is sent when the channel returns |
| OTP share, crash share | Unit and interface | Scripted statuses of 8 delivered in 10 raise; 3 unclean exits in 250 starts raise for that build only |
| Privacy | The canary of S30 | 0 marked values in alert messages, notices, `alert_event` and logs |
| Session health on the phone | Jest and one emulator flow | A force-stop is counted as one unclean exit; a normal background is not |

Fixtures: the permission world of S22; the 10,000-household set of S43; `tools/fault/` switches for each signal.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The server is unavailable (Part 18, Stage 5) | The outside check raises within 2 minutes; phones keep collecting; the procedure of S46 is followed; owners are told after an hour (Part 21, failure 4) |
| The database is down, so no rule can run | The outside check and the missed heartbeats raise instead |
| The alert channel is down | Retry with a growing wait; record `delivery_failed`; the owners' inbox route is unaffected |
| A signal has too little volume to judge | No raise; the rule's state says "not enough data" in `ops/monitor/status` |
| The provider gives no delivery reports | The rule uses the share of codes entered correctly within 5 minutes, and its message says the measure is the fall-back |
| A rule flaps | It must be bad for a whole window to raise and good for a whole window to clear |
| The phone's clock is wrong | Counts carry no phone time; the server stamps receipt |

## Acceptance criteria

- [A] 16 of 16 automatic rule rows raise in the alert suite and reach exactly the recipients in the table; each clears after the fault is removed.
- [A] Each rule's edge test passes: 0 raises at the threshold, 1 raise one step past it.
- [A] The server stopped: the stand-in outside check raises within 2 minutes (measured, 10 runs).
- [A] Sync success forced to 97 in 100 over 15 minutes with 500 attempts raises once; 1 failure in 10 attempts raises nothing.
- [A] A reconciliation difference, a chain break, a copy 27 hours old and a drill 36 days old each give exactly 1 owner alert per owner and 1 digest line (4 of 4).
- [A] The three S41 security kinds still reach every owner after this stage's changes (3 of 3).
- [A] `monitor.phones_rising` reaches the taluk's leaders and the named super admin, and 0 members outside that area; its payload holds 0 names and 0 mobile numbers.
- [A] OTP delivery at 8 in 10 over 30 minutes raises; at 9 in 10 it does not.
- [A] Unclean exits at 3 in 250 starts raise for that build number; a second build at 1 in 250 does not.
- [A] A scheduled job that misses its interval plus grace raises `job.missed`; with the worker stopped the heartbeat miss is reported within 5 minutes.
- [A] The refusal alarm raises at the 10th refusal in 10 minutes by one account (whichever stage built it).
- [A] Every threshold is a `config` row: changing one changes the rule's behaviour with no deploy, and writes an audit entry.
- [A] With the alert channel down for 10 minutes, 0 alerts are lost: each is delivered after it returns.
- [A] The notice shows correctly in the screenshot matrix: 2 languages, 2 themes, 3 text sizes and 200 percent scale, with no hard-coded text and a screen-reader name on every control.
- [A] The privacy canary finds 0 marked values in alert messages, notices, `alert_event`, `metric_sample` and logs.
- [X] Each rule is test-fired on the hosted test environment and reaches a real phone of the technical team by call or message. Stand-in: the receiver in the compose stack. Runbook: `ops/monitoring/outside-checks.md`. Gate G2.
- [X] The outside service probes the live health route every minute from outside the hosting provider, and a 2-minute outage in a rehearsal is reported. Gate G2.
- [X] The SMS providers' real delivery reports feed `otp.delivery`. Stand-in: scripted statuses. Gate G2.
- [X] The stores' consoles show the crash figure for the released build, and the daily glance compares it with the app's own count. Gate G2.
- [F] The named super admin and one taluk leader read the phones notice in Kannada on a real phone and say what they would do next. Gate G2.

## Completion conditions

- Every rule names a runbook page; a rule whose page does not exist yet is listed for S46.
- The defaults in the rules table are recorded in `security.md` section 10's configuration list or beside it, as reviewed at each gate.
- Every [F] and [X] row above is in FIELD-VERIFICATION with its runbook step.

## Documentation updates

- `docs/data-dictionary.md`: three tables, the new columns, the `monitor.*` keys.
- The OpenAPI snapshot: the `session_health` event. `docs/architecture/screen-map.md`: the notice kind in "What a notice opens".
- [release-and-operations.md](../architecture/release-and-operations.md) section 8: the signals as built. ADR-0031 if a default changed.
- `ops/monitoring/outside-checks.md`, `ops/monitoring/spend-check.md`, `ops/runbooks/first-deploy.md` (billing alert, outside service). `.claude/rules/ops.md`: the real commands. `docs/FIELD-VERIFICATION.md`.

## Handoff

- **S46** writes the page each rule points to, puts the spend check and the daily glance in the routine calendar, and names who is on call.
- **S47** and **S49** raise their owner alerts through S41; their scheduled jobs are watched by `job.missed` with no further work.
- **S51** checks that no rule raises falsely under the load targets and that `requests.slow` and `db.connections` raise when they should. **S52** attacks the refusal alarm. **S54** takes the go-live line that monitoring is on for live.
- Stand-ins left in place: the receiver, the scripted delivery statuses and the placeholder budget, each replaced by the first-deploy runbook at gates G1 and G2.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosting provider's limits, the outside monitoring service and the budget figure |
| D6 | Input with stand-in: who is on call, the owners and the named super admin |

## Master plan sections implemented

- Part 20: "What is watched, and who is told", all ten rows. Part 11: the monitoring row. Part 3: OP4.
- Part 15: the daily glance (signals for it). Part 9: the reading and refusal alarms reach people. Part 21: detection for failures 3, 4, 5, 6, 11 and 17.
- Part 18, Stage 5 items carried: "Full monitoring and alerts"; the failure scenario "The server is unavailable" (noticing it; recovery is S46's page, load behaviour is S51). The full list of Stage 5 items and their stages is in S46.

## Progress notes

- [ ] 1 Rule registry; 2 migration; 3 samplers; 4 OTP delivery; 5 crash share
- [ ] 6 evaluation job; 7 routing; 8 phones rule; 9 scheduled-job watch; 10 refusal alarm
- [ ] 11 operator commands; 12 spend check; 13 alert suite, wording and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): none yet.
