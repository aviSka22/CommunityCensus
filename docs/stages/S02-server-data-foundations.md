# S02. Server data foundations: database, ledger, route registry, worker

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-22. Everything that can be checked without CI passed. Open, because GitHub starts no CI job (PROGRESS, "Waiting for the owner"): criterion A20, the CI step that refuses changed migrations. Its check itself passes in a session.

## Goal and why it is needed

**Goal.** The PostgreSQL and PostGIS database is built by forward-only migrations run with a release login. The server's own login cannot delete a row, empty a table or change structure. Submissions, the ledger and the audit trail accept additions only, and tests that try to break this fail. A ledger service hands out numbers under the head-row lock. An audit writer, a route registry that is closed by default, a repeat-key helper, a configuration table and one worker with a job table are ready for every later stage.

**Why.** Part 10: submissions as received and the ledger are never altered, and the register is built from them. Part 9, database layer: the server's login cannot delete, and history and ledger accept additions only. QL1: no role can delete a record. Routes exist from S05, long before roles do in S22, so a registry that is closed by default covers that gap ([ADR-0025](../decisions/0025-server-foundations.md)). A phone removes a record's details on the strength of a ledger number, so numbers must commit in order (data-model section 3).

Requirement codes delivered here: QL1 in part (the database half: no login the server uses can delete; the register's versions arrive in S08 and the proof in S43). Supports SY5 and SY6 (the ledger and the repeat-key helper).

## Scope

**In scope.**
- Alembic, SQLAlchemy 2 and psycopg 3. Hand-written, additive migrations whose downgrade raises an error.
- Two database logins, `census_release` and `census_app`, neither a superuser, and a bootstrap script for the one step a provider's admin account does.
- Tables: `ledger_head`, `ledger_entry`, `submission`, `household`, `person`, `audit_event`, `audit_checkpoint`, `idempotency_key`, `config`, `job`, `job_schedule`, and shells of `member` and `device`.
- Append-only enforcement by privileges and by triggers, with refusal tests run as the application login.
- The ledger service (allocation under the head-row lock, entry hash, epoch column) and the chain verifier.
- The erasure design decided: the flag, the columns, the trigger's one exception and a placeholder function that refuses.
- The audit writer with actor types, and the audit checkpoint job every 5 minutes; the lock order of PA-35 (audit lock before ledger lock).
- The retention function for by-products and its daily job (PA-35; [data-model](../architecture/data-model.md) section 3).
- The route registry with classes `public`, `member` and `device-upload`; an undeclared route fails CI and is refused at run time.
- The repeat-key helper; the typed reader of the `config` table; the worker loop and scheduler.
- `docs/data-dictionary.md` started, with a CI check against the real schema.
- The migration test pattern: empty to head, and from an earlier revision with data to head, as a non-superuser.

**Out of scope.**
- The container image, the compose stack, backup and restore scripts, `backup_run`: [S03](S03-deployable-package-backup-scripts.md).
- The columns of `member` and `device` beyond the shell, `session`, `otp_code`, the member caller resolver: [S05](S05-welcome-otp-sessions.md).
- The sync route, receipts, `receipt_log`, the projector, `household_version`, `person_version`, hold rules: [S08](S08-sync-route-receipts-projector.md).
- Reference tables (forms, sub-communities): [S10](S10-versioned-form-definitions.md). `area`: [S14](S14-place-lists-pickers.md); the area columns of `household` never get a foreign key to it.
- Raising the ledger epoch, the nightly chain check and reconciliation: [S17](S17-checkins-secured-trim-reconciliation.md).
- Role and area rows, and the fourth route class `role`: [S22](S22-assignments-permission-matrix-check.md).
- The body of the erasure function and `erasure_list`: [S39](S39-withdrawals-erasure-family-requests.md). The name key: [S37](S37-duplicate-finding-review.md).
- Alerts when a job fails: [S30](S30-observability-pilot-readiness.md).

## Dependencies and inputs

**Earlier stages.**
- [S01](S01-repo-toolchain-ci.md): the server skeleton and module folders; typed configuration with its three flags; the error catalogue and standard error shape; the readiness check list; the `server` CI job with PostgreSQL and PostGIS; the contract commands; `tools/dev/db-up`; the synthetic generator.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| A hosted PostgreSQL in India (D14) | The PostgreSQL with PostGIS that `tools/dev/db-up` and the CI service start |
| The provider's admin account that creates logins and the PostGIS extension | `server/migrations/bootstrap/`, run once by the container's own admin in CI and in development; on a host it is a step of the first-deploy runbook (S03) |
| Named technical people for the audit trail's third actor type | The `OPERATOR_ID` setting, set to a synthetic account name in tests |

## Read first

- [data-model](../architecture/data-model.md), sections 1 to 5 and 9 to 11. [ADR-0025](../decisions/0025-server-foundations.md), [ADR-0006](../decisions/0006-submissions-and-ledger-are-never-altered.md), [ADR-0007](../decisions/0007-no-deletion-versions-erasure.md).
- [security](../architecture/security.md), sections 6 (route registry), 9 (audit) and 10 (numbers). [sync-protocol](../architecture/sync-protocol.md), sections 1, 4 and 7.
- [system-overview](../architecture/system-overview.md), section 4. [test-strategy](../architecture/test-strategy.md), section 2.
- Master plan Part 10, and Part 9 (database layer, the audit trail).
- `.claude/rules/database.md`, `server-api.md`, `access-audit.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. **Database access.** SQLAlchemy 2 with psycopg 3 in `app/core/db/`: one engine per login, a session per request, a transaction helper. The pool size is a typed setting (default 10; checked against the host's connection limit in S03).
2. **Bootstrap script** (`server/migrations/bootstrap/`): creates `census_release` (owns the schema, may create objects), `census_app` (may connect and use the schema) `census_erasure` (no login; will own the erasure function) and `census_retention` (no login; owns the retention function), creates the PostGIS extension, and sets default privileges. It is the only step that needs an admin account. It is safe to run twice. S58 adds the two desk logins to it (PA-50).
3. **Alembic** set up to connect only as `census_release`, with the downgrade of every revision raising an error. A pre-check stops with a plain message when PostGIS or a login is missing. **A committed revision is frozen** (PA-51): `server/migrations/versions.lock` (engineering default name) holds the SHA-256 of every revision file, a new revision adds its line, and CI fails on an edited, renamed or deleted revision, on a changed or removed line, and on a second head.
4. **Revision 0001:** `member` and `device` shells, `ledger_head` with its one row, `ledger_entry`, `submission`, their grants and triggers. **Revision 0002:** `household`, `person`, indexes. **Revision 0003:** `audit_event`, `audit_checkpoint`, `idempotency_key`, `config`, `job`, `job_schedule`, seed rows. Three revisions, so that the from-data test has an earlier schema to start from.
5. **Append-only triggers** on `submission`, `ledger_entry`, `audit_event` and `audit_checkpoint`: refuse UPDATE, DELETE and TRUNCATE, with the one exception in activity 8. A trigger on `ledger_head` refuses a second row, a delete, a number that does not rise by exactly one and an epoch that falls.
6. **Ledger service** in `app/modules/ledger/`: `append(event_type, subject_id, content_hash, actor)` inside the caller's transaction, by the rule under Database changes, taking the shared audit lock before the head row (PA-35). An event-type registry in code; this stage registers `audit.checkpoint`, and `submission.received` for S08.
7. **Chain verifier:** `verify_chain(from_no, to_no)` recomputes every entry hash and link and returns the first bad number or none. `verify_submissions` checks each stored hash against its bytes and its ledger entry. `verify_audit_checkpoints` recomputes each checkpoint. S17 schedules them nightly.
8. **Erasure design.** The trigger on `submission` allows one change only: `erased` false to true with `payload` replaced, `erased_at` and `erasure_request_id` set, and every other column unchanged, and only when the current user is `census_erasure`. Create `erase_household(request_id uuid)` owned by `census_erasure`, security definer, executable by `census_app`, with a body that raises `erasure_not_available`. S39 writes the body. No other code path may blank bytes. **Retention** (PA-35, engineering default for the mechanism): `prune_byproducts()` owned by `census_retention`, security definer, executable by `census_app`, deletes only what its fixed body lists, by the windows of data-model section 3: `idempotency_key` rows and `job` rows `done` or `failed` older than 30 days here; `push_send`, the `timing`, `session_health` and `measure` rows of `diagnostic_event`, and `already_counted_check` once those tables exist (a missing table is skipped). It returns counts per table; the job `ops.retention` writes one audit entry `retention.pruned` with them. `census_retention` holds DELETE on `idempotency_key` and `job` only; each later stage that creates a listed table grants it DELETE on that table. No append-only table is listed.
9. **Audit writer** in `app/core/audit/`: `write(action, subject, outcome, reason_code, detail)`; it takes the actor from the request context (member), the worker (system) or `OPERATOR_ID` (technical). Each action declares its allowed detail keys; an undeclared key raises in tests.
10. **Audit checkpoint job**, every 300 seconds, by the rule under Database changes.
11. **Route registry** in `app/core/routes/`: the `declare` call, the gate every route passes, the start-up walk (which also refuses to start on live when a `test_only` route is mounted), the CI test. Declare S01's two health routes as `public`.
12. **Repeat-key helper** in `app/core/idempotency/`, and the registry rule that a write route with no repeat rule fails CI.
13. **Configuration table reader** in `app/core/settings/`: typed getters, a 60-second cache, a code registry of keys with type, default and bounds, and `tools/ops/config-set` for the technical team.
14. **Worker** in `app/worker/`: the loop, the scheduler tick, retries (waits of 1, 5, 30 and 60 minutes, the last repeated for a job that allows more attempts; after `max_attempts` attempts the job is `failed`), the stale-lock rule. Started as `python -m app.worker`.
15. **Readiness checks** added to S01's list: `database`, `schema` (fails only when the database is behind the code: its revision is one the code knows and is not the head; a newer revision, which the code does not know, passes, because migrations only add; PA-51), `logins`, `ledger_head`, `config`. At start the server also refuses to run if its login is a superuser or holds DELETE on `submission`, and on live when `synchronous_commit` is off for its login (PA-51).
16. **Data dictionary** and `tools/datadict/check`; the migration tests; the documentation updates.

## Files and modules

- `server/migrations/` (`env.py`, `versions/0001` to `0003`, `bootstrap/roles.sql`, `bootstrap/grants.sql`).
- `server/app/core/db/`, `core/audit/`, `core/routes/`, `core/idempotency/`, `core/settings/`; `server/app/modules/ledger/` (`service.py`, `events.py`, `verify.py`); `server/app/worker/` (`loop.py`, `schedule.py`, `jobs/audit_checkpoint.py`).
- `server/tests/db/` (privileges, triggers, ledger, audit, migrations), `server/tests/core/` (registry, repeat key, settings, worker).
- `tools/datadict/`, `tools/ops/config-set`, `tools/synthetic/` (a helper that appends synthetic submissions through the ledger service).
- `docs/data-dictionary.md` (new).

## Database changes

Types in words. Every time is a timestamp with zone, set by the server. Every hash is SHA-256 as 64 lower-case hex characters.

| Table | Columns | Rules |
| --- | --- | --- |
| `ledger_head` | `id` small integer, primary key, always 1; `epoch` integer, starts 1; `last_no` big integer, starts 0; `last_entry_hash` text, starts as 64 zeros | One row. Updated only by the ledger service. |
| `ledger_entry` | `ledger_no` big integer, primary key; `epoch` integer; `event_type` text; `subject_id` uuid, null for a checkpoint; `content_hash` text; `previous_hash` text; `entry_hash` text, unique; `actor_type` text: `member`, `system` or `technical`; `actor_id` uuid, null unless a member; `at` timestamp | Added, never changed. Index on `subject_id`. |
| `submission` | `id` uuid, primary key, made by the server; `record_id` uuid, unique (the household ID from the phone); `rev` integer, 1 or more; `payload` bytes; `payload_hash` text; `device_id` uuid, references `device`; `member_id` uuid, references `member`; `form_version` integer, null when the bytes name none; `received_at` timestamp; `ledger_no` big integer, unique, references `ledger_entry`; `erased` boolean, default false; `erased_at` timestamp, null; `erasure_request_id` uuid, null | Added, never changed, except by the erasure function. Check: `erased`, or the SHA-256 of `payload` equals `payload_hash`. |
| `household` | `id` uuid, primary key, from the phone; `reference` text; `status` text: `active`, `held`, `duplicate`, `withdrawn`, `erased`; `hold_reason` text, null; `version` integer; `village_id`, `hobli_id`, `taluk_id`, `district_id` uuid; `sub_community` text (a code) and `sub_community_other` text; `head_name` text; `name_key` text, null until S37's derivation step fills it (the only name key the register stores; S11's comparison key is computed when needed); `mobile` text; `ration_card_type`, `income_band`, `house_tenure`, `house_type`, `land_band` text (codes); `location` PostGIS point, null; `location_accuracy` integer (metres), null; `collected_by` uuid, references `member`; `device_id` uuid; `organisation_id` uuid, null; `collected_at` timestamp (the phone's clock) and `received_at` timestamp; `consent_contact` boolean; `respondent_person_id` uuid; `form_version` integer; `added_answers` jsonb, by question code; `ledger_no` big integer (the event last applied) | Written only by the projector (S08). No delete. Codes carry no foreign key: an unknown code is stored, never refused. Area columns never get a foreign key either: an unknown area ID is stored, never refused (sync-protocol section 1, principle 4; S14). |
| `person` | `id` uuid, primary key, from the phone; `household_id` uuid, references `household`; `position` integer; `status` text; `version` integer; `name` text; `name_key` text, null until S37's derivation step fills it; `relation`, `gender`, `lives_where`, `marital_status`, `education`, `studying`, `study_class`, `work` text (codes); `birth_date` date, null; `age_stated` integer, null; `mobile` text, null; `added_answers` jsonb | As `household` |
| `audit_event` | `id` big integer, identity, primary key; `at` timestamp; `actor_type` text; `actor_id` uuid, null; `actor_label` text, null (the technical person's account name); `action` text; `subject_type` text, null; `subject_id` uuid, null; `device_id` uuid, null; `request_id` text, null; `outcome` text: `ok`, `refused` or `failed`; `reason_code` text, null; `detail` jsonb, null | Added, never changed. IDs, codes and numbers only. Indexes on (`subject_id`, `at`) and (`actor_id`, `at`). |
| `audit_checkpoint` | `ledger_no` big integer, primary key, references `ledger_entry`; `first_event_id`, `last_event_id` big integer; `row_count` integer; `rows_hash` text; `previous_content_hash` text; `content_hash` text; `at` timestamp | Added, never changed |
| `idempotency_key` | `id` big integer, identity; `caller_key` text; `route` text (method and path template); `idem_key` text, 8 to 64 characters; `request_hash` text; `status_code` integer, null; `response` json, null; `created_at`, `completed_at` timestamps | Unique on (`caller_key`, `route`, `idem_key`). Rows older than 30 days are pruned by the retention function (PA-35); nothing else deletes. The check-in writes none (PA-33). |
| `config` | `key` text, primary key; `value` jsonb; `value_type` text: `integer`, `text`, `boolean`; `description` text; `updated_at` timestamp; `updated_by` text | Changed only by `tools/ops/config-set`; each change is an audit entry |
| `job` | `id` big integer, identity; `kind` text; `payload` jsonb (IDs only); `run_at` timestamp; `state` text: `queued`, `running`, `done`, `failed`; `attempts` integer; `max_attempts` integer, default 5; `unique_key` text, null; `locked_at` timestamp, null; `last_error_code` text, null; `created_at`, `finished_at` timestamps | Index on (`state`, `run_at`). Unique on `unique_key` while queued or running. Rows `done` or `failed` for over 30 days are pruned by the retention function (PA-35). |
| `job_schedule` | `name` text, primary key; `kind` text; `every_seconds` integer, null; `daily_at` time in Indian time, null; `enabled` boolean; `last_slot` timestamp, null | Exactly one of the two timing columns is set |
| `member` (shell) | `id` uuid, primary key; `created_at` timestamp | S05 adds the rest |
| `device` (shell) | `id` uuid, primary key; `member_id` uuid, references `member`; `created_at` timestamp | S05 adds the rest |

**Indexes of Part 10, created now.** `household`: (`district_id`, `status`), (`taluk_id`, `status`), (`village_id`, `status`), (`collected_by`, `collected_at`), (`mobile`), (`name_key`). `person`: (`household_id`), (`name_key`). `submission`: `ledger_no` and `record_id` are already unique. Report indexes wait for the desktop application.

**Register columns.** The columns are the sketch of Part 10 plus one coded column for each core question of Part 7. S06 fixes the question codes and S08 maps them. If S06 names a core question with no column here, S08 adds the column by an additive migration. Every `household` column that S08's unreadable row does not fill is nullable, `reference` and `collected_at` included: that row holds only the ID, status, hold reason, version, collector, device, received time and ledger number (PA-51).

**Grants to `census_app`.** SELECT and INSERT on every table. UPDATE only on `ledger_head`, `household`, `person`, `member`, `device`, `idempotency_key`, `config`, `job`, `job_schedule`. DELETE, TRUNCATE, REFERENCES and TRIGGER on nothing; no CREATE on the schema. Default privileges give later tables SELECT and INSERT only, so each later migration must state any UPDATE grant.

**The ledger rule** (data-model section 3; never a sequence). `append` does these steps in the caller's transaction:
1. Take the shared audit lock of the checkpoint rule below (a no-op if this transaction holds it), then `SELECT epoch, last_no, last_entry_hash FROM ledger_head WHERE id = 1 FOR UPDATE`. Lock order (PA-35): the audit lock always before the ledger lock, so a sync item that appends and then audits, and the checkpoint, which holds the audit lock and then appends, never deadlock.
2. The new number is `last_no + 1`; the previous hash is `last_entry_hash`; `at` is the database clock, cut to microseconds.
3. `entry_hash` is the SHA-256 of this fixed text (engineering default): the line `ledger-entry-v1`, then one line each for `ledger_no`, `epoch`, `event_type`, `subject_id`, `content_hash`, `previous_hash`, `actor_type`, `actor_id` and `at`. Numbers are decimal, IDs are lower-case with hyphens or empty when null, and `at` is UTC written as `YYYY-MM-DDTHH:MM:SS.ffffffZ`. Lines are joined by a line feed.
4. Insert the entry; update the head row to the new number and hash.

The lock is held until the caller commits, so entries commit in number order and no reader can see entry `n+1` before `n`. Callers do their slow work first and append last. A transaction that rolls back uses no number.

**The audit checkpoint rule** (security section 9). The audit writer takes a shared, transaction-level advisory lock on one fixed key. The checkpoint job takes the same lock exclusively, so no audit row can commit behind a checkpoint. In one transaction it reads the rows with an ID above the last checkpoint's `last_event_id`, in ID order. `rows_hash` is the SHA-256 over one line per row: every column, with `detail` as sorted-key JSON. `content_hash` is the SHA-256 over the line `audit-checkpoint-v1`, the previous checkpoint's `content_hash` (64 zeros for the first), the first and last ID, the count and `rows_hash`. It then calls `append` with `audit.checkpoint` and inserts the `audit_checkpoint` row. With no new rows it writes nothing.

**Seed rows.** `job_schedule`: `audit.checkpoint`, every 300 seconds, enabled; `ops.retention`, daily at 04:00 Indian time (engineering default), enabled. `config`: `worker.poll_seconds` 5, `worker.stale_lock_minutes` 15, `audit.checkpoint_seconds` 300, `repeat_key.min_length` 8.

Phone database: none.

## API changes

No new route. Changes that apply to every route from now on:

- **Route registry.** Every route is declared once: `class` (`public`, `member` or `device-upload`), `write` (true or false), `repeat` (`key`, `natural` with a written reason, or `none` for a read), `audit` (the action written on success, or `none` with a reason), `reads_named_record` and `test_only` (default false). A `test_only` route exists only in development and test: it is mounted nowhere else, and the server refuses to start on live if one is mounted (S09 uses the flag for `PUT` and `DELETE /v1/test/faults`). The gate runs before the handler.
- **Closed by default.** `public` passes. `member` and `device-upload` ask a caller resolver. This stage ships both resolvers closed: every such route answers 401 `sign_in_required` until S05 supplies the member resolver and S08 wires the upload credential. A route with no declaration answers 403 `not_allowed`, and the test `test_every_route_is_declared` fails the build.
- **Health routes of S01:** declared `public`, read, no audit. `GET /v1/health/ready` gains the checks of activity 15.
- **Repeat key.** A write route declared `repeat: key` needs the header `Idempotency-Key` (8 to 64 characters). The helper inserts the key row first and stores the answer in the same transaction as the work. Same key and same body: the first answer is returned and nothing runs twice. Same key, different body: 409 `repeat_key_reused`. No key: 400 `repeat_key_required`. A second request arriving while the first is still running waits for it and then gets its answer. The caller key is the member, the device, or for a `public` route a keyed hash of the network address.
- **Codes added to the catalogue,** each with a Kannada and an English sentence: `sign_in_required` (401), `not_allowed` (403), `repeat_key_required` (400), `repeat_key_reused` (409), `try_later` (503, with `retry_after_seconds`).
- The OpenAPI snapshot changes only by the header and the new codes.

## UI and UX

None.

## Security and privacy

- **Enforce.** Neither login is a superuser. The application login holds no DELETE or TRUNCATE on any table and cannot change structure. The release login is used only by the migration job and its address is never given to the API or the worker.
- **Enforce.** Append-only tables are locked twice, by privileges and by triggers. The only path that may blank stored bytes is the erasure function, which refuses until S39.
- **Enforce.** A route with no declaration is refused. A class is the only gate until S22, so no `member` route may return another member's data.
- **Log** in the audit trail: every change to `config`; every refusal by the gate (`access.refused`, with the route template and reason code); every run of a technical-team tool, with `actor_type` `technical` and the operator's account name.
- **Never store in `audit_event`:** a name, a mobile number, an answer, a code, a token or free text. A mobile number that is not a member's is stored only as a keyed hash (used from S05). The `detail` allow-list enforces this.
- **Never log:** record bytes, `payload`, a stored answer of the repeat-key table, a database address with its password.
- **Never keep in `job.payload`:** anything but IDs, codes and numbers.

## Tests

All run by pytest against a real PostgreSQL with PostGIS, in the session and in the `server` CI job. Fixtures: `synthetic_submissions(n, seed)` (appends through the ledger service), `two_logins` (a connection as each login), `marked_values` from S01.

| Test | Expected |
| --- | --- |
| Logins | Neither `census_app` nor `census_release` is a superuser. Migrations from an empty database to head pass as `census_release`. |
| Refusals as `census_app` | For each of `submission`, `ledger_entry`, `audit_event`, `audit_checkpoint`: UPDATE, DELETE and TRUNCATE are refused. For all 13 tables: DELETE and TRUNCATE are refused. CREATE TABLE, ALTER TABLE, DROP TABLE and disabling a trigger are refused. The test lists every attempt and its error. |
| Trigger without privileges | As `census_release`, UPDATE and DELETE on the four append-only tables are still refused by the trigger |
| Ledger order | 10 writers append 1,000 entries each while a reader polls: every read sees the numbers 1 to its maximum with no gap; the final chain has 10,000 entries, no duplicate, and verifies |
| Rollback | A transaction that appends and then fails leaves no entry and the head unchanged |
| Tamper | Changing one stored field of entry 500 (with triggers disabled by an admin in the test) makes `verify_chain` return 500 |
| Submission check | Inserting a submission whose hash does not match its bytes is refused by the database |
| Erasure placeholder | Calling `erase_household` as `census_app` raises `erasure_not_available`; a direct UPDATE of `payload` is refused |
| Audit writer | Each actor type writes its row; an undeclared detail key raises; no column is named for a personal field; the four marked values appear in no row |
| Checkpoint | 5,000 audit rows written by 8 writers while checkpoints run: every row is covered by exactly one checkpoint, and `verify_audit_checkpoints` passes; changing one audit row makes it fail and name the checkpoint |
| Registry | An undeclared fixture route fails `test_every_route_is_declared` and answers 403; a `member` fixture route answers 401; a write route with no repeat rule fails the build; a `test_only` fixture route is mounted in test, and a start configured as live with it mounted is refused |
| Repeat key | Same key twice: one effect, the same answer. Different body: 409. Missing: 400. Two at once: one effect. |
| Retention | Seeded rows on both sides of each window: only `idempotency_key` and finished `job` rows past 30 days go; queued and running jobs, every other table and the append-only tables keep every row; one `retention.pruned` audit entry per run; `census_app` still cannot DELETE |
| Lock order | Checkpoints every second while 8 writers append ledger entries and then write audit entries, for 10 minutes: 0 deadlocks, chain and checkpoints verify |
| Settings | A missing declared key fails the `config` readiness check; a change through `config-set` is seen within 60 seconds and writes one audit entry |
| Worker | A due job runs once; a failing job (default `max_attempts` 5) is retried after 1, 5, 30 and 60 minutes and then marked `failed`; a job left `running` past the stale limit is run again; a restart mid-slot queues no second job for the same slot |
| Migration from data | Build revision 0001, load `synthetic_submissions(200)`, migrate to head: counts and every hash are unchanged and the chain verifies |
| Frozen migrations | Fixtures: one byte of a committed revision changed, a revision renamed, one deleted, a second head: the check fails on each. A new revision with its own line passes. |
| Data dictionary | `tools/datadict/check` passes; with one column removed from the document it fails |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A transaction fails after taking a ledger number | It rolls back; the number is not used; the next append takes it |
| Two requests append at once | The second waits on the head-row lock; numbers stay in commit order |
| Code tries to update or delete an append-only row | The database refuses; the request fails with `internal_error`; nothing changes |
| The worker dies in the middle of a job | The job stays `running`; after the stale limit it is run again; every job handler must be safe to repeat |
| The worker is down | Audit rows keep being written; the next checkpoint covers them all |
| A migration is run with the application login | It fails on privileges before any change |
| PostGIS is missing | The migration pre-check stops and names the bootstrap step |
| A `config` key is missing after a deploy | Readiness answers 503 `not_ready`, naming the `config` check |
| The same write arrives twice | One effect; the first answer is returned |

## Acceptance criteria

- [A] From an empty database, the bootstrap script and then the migrations build the schema; the migrations run as `census_release`, and a query shows 0 superusers among the two logins.
- [A] As `census_app`, 100 percent of the listed attempts are refused: UPDATE, DELETE and TRUNCATE on the 4 append-only tables, DELETE and TRUNCATE on all 13 tables, and 4 kinds of structure change.
- [A] With privileges granted on purpose in the test, the triggers alone still refuse UPDATE and DELETE on the 4 append-only tables.
- [A] 10,000 entries appended by 10 concurrent writers form one chain with no gap and no duplicate, and a concurrent reader never sees a gap in 1,000 or more reads.
- [A] A rolled-back append leaves 0 entries and an unchanged head.
- [A] Changing any one stored field of one ledger entry makes `verify_chain` fail and name that entry's number.
- [A] The database refuses a submission whose bytes do not match its hash.
- [A] `erase_household` raises `erasure_not_available`, and no statement run as `census_app` can change `submission.payload`.
- [A] The audit test passes for the 3 actor types; 0 of the 4 marked values appear in `audit_event`; an undeclared detail key is rejected.
- [A] 5,000 audit rows written during running checkpoints are each covered by exactly 1 checkpoint; a changed audit row is detected.
- [A] An undeclared route fails the build and answers 403 `not_allowed`; a `member` route answers 401 `sign_in_required`; a write route with no repeat rule fails the build; a start configured as live with a `test_only` route mounted is refused.
- [A] The four repeat-key cases pass, including two identical requests at once giving 1 effect.
- [A] The worker runs a due job exactly once, retries a failing one 4 times (after 1, 5, 30 and 60 minutes; 5 attempts in all, the default `max_attempts`) before marking it failed, and re-runs a stale one.
- [A] Migration from revision 0001 with 200 synthetic submissions to head keeps every count and hash, as a non-superuser.
- [A] `tools/datadict/check` passes on the real schema and fails when a table or column is missing from `docs/data-dictionary.md`.
- [A] `GET /v1/health/ready` answers 200 with this stage's checks passing, 503 when the database is at an older revision than the code, and 200 when it is at a newer, additive one (PA-51).
- [A] The server refuses to start when its database login is a superuser or holds DELETE on `submission`, and on live when `synchronous_commit` is off (3 of 3; PA-51).
- [A] One retention run prunes 100 percent of the seeded `idempotency_key` rows and finished `job` rows older than 30 days, 0 rows younger, 0 queued or running jobs and 0 rows of any other table, and writes exactly 1 `retention.pruned` audit entry (PA-35).
- [A] With checkpoints every second and 8 writers appending ledger entries that then write audit entries for 10 minutes, PostgreSQL counts 0 deadlocks and the chain and checkpoints verify (PA-35).
- [A] CI compares the hash of every committed migration file with the committed lock file and fails on an edited, a renamed and a deleted revision and on a second head (4 of 4 fixtures; PA-51).

## Completion conditions

- The two-login rule, the append-only rule and the ledger rule are in `.claude/rules/database.md` as built.
- No table uses a design that would need reshaping for the desktop application, checked against the table "Built now" in Part 10.
- The erasure design is recorded in the data dictionary: the flag, the marker, the one function.
- Every Kannada sentence added to the error catalogue is marked as awaiting review.

## Documentation updates

- `docs/data-dictionary.md` (new): all 13 tables, the grants, the triggers, the two hash rules, the retention function and its list.
- `server/openapi/v1.json`: the `Idempotency-Key` header and the new codes.
- `.claude/rules/database.md`: the commands for bootstrap and migration, the default-privileges rule, the lock file. `.claude/rules/server-api.md`: how to declare a route and a repeat rule. `.claude/rules/access-audit.md`: how to declare an audit action and its detail keys.
- `docs/architecture/data-model.md` section 2: confirm that the Operations group lists `audit_checkpoint`.
- No screen-map change. No [F] or [X] row for `docs/FIELD-VERIFICATION.md`.

## Handoff

- **S03** receives the migrations to run as a job, the two logins, the bootstrap script, the verifier it calls after a restore, the `job_schedule` table for the nightly copy, and the readiness checks.
- **S05** receives the `member` and `device` shells to complete, the registry and its member resolver hook, the repeat-key helper, the audit writer with the keyed-hash rule, and the `config` reader for its limits.
- **S08** receives `submission`, `household`, `person`, the ledger service with `submission.received`, the device-upload resolver hook, and the smoke-load expectation that every submission passes the head-row lock.
- **S10, S14** receive the migration pattern and the data dictionary check. **S17** receives the verifiers, the epoch column and the scheduler. **S22** receives the registry to extend with class `role`. **S33** receives the audit writer and the checkpoints. **S39** receives the erasure placeholder and the trigger's exception.
- **Stand-ins left in place:** both caller resolvers closed (S05, S08); the erasure function refusing (S39); `OPERATOR_ID` as a synthetic name (real named accounts at G1, by the access policy of S03).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-09 | Default adopted: Alembic, SQLAlchemy 2 with psycopg 3, a job table, ledger numbers under the head-row lock (ADR-0025) |
| OQ-08 | Default adopted: adjustable numbers live in the `config` table |
| D14 | Input with stand-in: the local PostgreSQL with PostGIS |

## Master plan sections implemented

- Part 10: what is stored and the rule for changing it (submissions, ledger, register, operations); the sketch of the central tables; design choices (IDs, area columns, indexes); changing the database's structure; built now for the desktop application.
- Part 9: the database layer; the audit trail (who, what, when, which device, IDs only, append-only, chained to the ledger).
- Part 11: background jobs kept in PostgreSQL; interface rules (every write carries a unique key).
- Part 3: QL1. Part 16: tests 1, 2 and the "attempted delete with the server's own database login" of test 9.
- Part 18, Stage 1: "Submissions and ledger on the server".

## Progress notes

- [x] 1 Database access
- [x] 2 Bootstrap script
- [x] 3 Alembic set up
- [x] 4 Revisions 0001 to 0003
- [x] 5 Append-only triggers
- [x] 6 Ledger service
- [x] 7 Chain verifier
- [x] 8 Erasure design and placeholder
- [x] 9 Audit writer
- [x] 10 Audit checkpoint job
- [x] 11 Route registry
- [x] 12 Repeat-key helper
- [x] 13 Configuration table reader
- [x] 14 Worker
- [x] 15 Readiness checks and the start-up refusal
- [x] 16 Data dictionary, its check, migration tests, documents
- [x] tests written and run; actual results recorded below
- [x] each [A] criterion checked and its result recorded (A20 waits for CI)
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION (none in this stage)
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. All run in a session on a clean clone, against PostgreSQL 18 with PostGIS from the pinned image: 244 tests passed, 0 failed. `open` waits for CI.

- A1 | pass | Built from empty as `census_release`; 0 superusers among the four roles; the application and admin logins are refused as migrators | `uv run pytest tests/db/test_migrations.py` | b506d00 | none | 2026-12-22
- A2 | pass | 41 of 41 attempts refused with "insufficient privilege": UPDATE on the 4 append-only tables, DELETE and TRUNCATE on all 13, 11 changes of structure or role | `uv run pytest tests/db/test_refusals.py` | b506d00 | none | 2026-12-22
- A3 | pass | 8 of 8 refused by the triggers with the rights granted; 12 of 12 as `census_release` | `uv run pytest tests/db/test_refusals.py` | b506d00 | none | 2026-12-22
- A4 | pass | 10,000 entries by 10 writers: numbers 1 to 10,000, 0 duplicates, the chain verifies; 0 gaps in 1,000 or more reads | `uv run pytest tests/db/test_ledger.py` | b506d00 | none | 2026-12-22
- A5 | pass | 0 entries left, head unchanged, the next append takes the number | `uv run pytest tests/db/test_ledger.py` | b506d00 | none | 2026-12-22
- A6 | pass | 10 of 10 columns of entry 500 changed one at a time: `verify_chain` names 500 each time | `uv run pytest tests/db/test_ledger.py` | b506d00 | none | 2026-12-22
- A7 | pass | Refused by the check `submission_bytes_match_hash` | `uv run pytest tests/db/test_refusals.py` | b506d00 | none | 2026-12-22
- A8 | pass | `erasure_not_available`; every UPDATE of `submission` as `census_app` refused, also with the right granted; 8 of 8 wrong changes refused to `census_erasure` too | `uv run pytest tests/db/test_refusals.py` | b506d00 | none | 2026-12-22
- A9 | pass | 3 of 3 actor types; 0 of 4 marked values stored; undeclared keys and wrong kinds refused, 6 of 6 | `uv run pytest tests/db/test_audit.py` | b506d00 | none | 2026-12-22
- A10 | pass | 5,000 rows by 8 writers, each covered by exactly 1 checkpoint; 10 of 10 forged changes found and the checkpoint named | `uv run pytest tests/db/test_audit.py` | b506d00 | none | 2026-12-22
- A11 | pass | The undeclared fixture route is named by the build test and answers 403; `member` and `device-upload` answer 401; a write without a repeat rule cannot be declared; live with a `test_only` route refuses to start | `uv run pytest tests/core/test_routes.py` | b506d00 | none | 2026-12-22
- A12 | pass | 4 of 4; two at once: 1 effect, and the second was seen waiting for the first | `uv run pytest tests/core/test_repeat_key.py` | b506d00 | none | 2026-12-22
- A13 | pass | 100 jobs, 5 workers: each once; waits of 1, 5, 30 and 60 minutes, `failed` after attempt 5; a stale job run again | `uv run pytest tests/core/test_worker.py` | b506d00 | none | 2026-12-22
- A14 | pass | 200 submissions stored at 0001; at the head every row, hash and entry identical, the chain verifies | `uv run pytest tests/db/test_migrations.py` | b506d00 | none | 2026-12-22
- A15 | pass | 0 differences; 7 of 7 wrong documents found | `tools/datadict/check` | b506d00 | none | 2026-12-22
- A16 | pass | 200; 503 at revision 0002, naming `schema` in the log; 200 at a newer one with a table more | `uv run pytest tests/core/test_start.py` | b506d00 | none | 2026-12-22
- A17 | pass | 3 of 3 refused; both programs stop with exit code 2 and say why | `uv run pytest tests/core/test_start.py` | b506d00 | none | 2026-12-22
- A18 | pass | 2 of 2 old keys and 4 of 4 old finished jobs gone; every other row of the 13 tables kept; 1 audit entry | `uv run pytest tests/db/test_retention.py` | b506d00 | none | 2026-12-22
- A19 | pass | 600 seconds, 8 writers, a checkpoint every second: 295,025 entries, 583 checkpoints, 0 deadlocks; chain and checkpoints verify | `CENSUS_LOCK_ORDER_SECONDS=600 uv run pytest --numprocesses 0 tests/db/test_lock_order.py` | b506d00 | none | 2026-12-22
- A20 | open | In a session, not CI: 6 of 6 fixtures refused, the four named ones among them; the committed files unchanged. The CI step is written and has not run | `uv run pytest tests/db/test_migrations.py`; `uv run python -m migrations.frozen` | b506d00 | none | 2026-12-22

Engineering choices made here, each open to change:

- `idempotency_key.response` is `json`, not `jsonb` as first planned: `jsonb` gives the fields back in another order, and a repeat must get the first answer byte for byte.
- A refusal at the gate is written with the actor `system`, because the caller is not known. If the row cannot be written, the refusal stands and the log says so.
- One checkpoint reads at most 20,000 rows, and the job goes on until none is left. Every writer waits while a checkpoint reads, so after a long pause nobody waits for all of it at once.
- The trigger on `ledger_head` allows a higher epoch only together with the next number, so S17 raises the epoch through the ledger service.
- One request a minute reads the settings table again; the others go on with the values they know. Waiting could lock up the connection pool under load.
- The `Idempotency-Key` header and the answers 400, 401, 403 and 409 stand in the contract on the routes that use them. No released route does yet, so the snapshot gained only the codes.
- `verify_submissions` compares inside PostgreSQL, so the bytes of the records do not travel.
- The lock-order test runs for 10 seconds on a push and for 10 minutes once a week and by hand (`CENSUS_LOCK_ORDER_SECONDS`), because CI minutes are short (PA-48).
- `ops/env/example.env` stays one file with a part for each program until S03 builds the environments.
- `tools/dev/db-prepare` (not in the file list above) builds a development database by the two steps of a real host, because the server now refuses the admin login. `pytest-xdist` is new among the development libraries: it runs the server's tests side by side.

Session log (newest first):

- 2026-12-22, repair: the repeat key kept a plain SHA-256 of the request for 30 days. For the request of a sign-in code the body is the mobile number alone, so a reader of the table could have tried every number. It is a keyed hash now; the test in `server/tests/signin/test_otp.py` failed before. No real data existed. Found by the planning of S09 to S21.
- 2026-12-22: built, activities 1 to 16. The bootstrap step was also tried once with an admin that is no superuser, as a hosted database has, in a second container with password logins: it ran twice, both logins worked, and neither could delete.

- 2026-12-22: sign-off review (PA-51): frozen migrations, readiness only when behind, nullable household columns, `synchronous_commit` check.
- 2026-12-21, planning session, no code: the route registry's `client` field, `wrong_client` and the mount test, added earlier today, moved to S58 so that the phone app's stages stay as the owner approved them (desktop kept separate, owner's message of 2026-12-21 18:44); that criterion had no result.
- 2026-12-21: updated for PA-33, PA-35 (owner's decisions of 2026-12-21): lock order, retention function and job, check-in uses no repeat key.
