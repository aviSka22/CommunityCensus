# S17. Check-ins, the secured marker, trimming and nightly reconciliation

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** `POST /v1/sync/checkin` follows a run's batches, at the moments of PA-33 only ([ADR-0040](../decisions/0040-household-first-sync-and-check-in-reports.md)): the phone reports its versions, counts, newest receipt, declined tallies and its events (failed receipts, store events, records trimmed above a floor), and the server keeps that member file's latest report, replaced only by a higher counter, with each event inserted once by its phone-made ID (PA-32, PA-33); a kept file that would not open is carried in the same request by its number and unsent count (PA-47); the server answers, as changes since the phone's markers, with server time, the signed secured marker, every signed resend instruction the phone has not applied, later statuses of the phone's own records, the minimum build for new collection, the test group and reference-data versions. The server publishes the marker only from a verified backup manifest. The phone marks receipted records Secured and, after 7 days of server time, trims them through the one guarded path that may remove record bytes. After a restore the server raises the ledger epoch and phones send again what they hold above the floor. Each night the server reconciles receipts, submissions and ledger entries per phone and in total, verifies the ledger chain, and records the result for the technical team.

**Why.** "When the phone may let go of a record" and "Daily reconciliation" (Part 8); "The database is restored to an earlier point" (Part 8 failure cases). A marker loosely timed or unsigned could cover records the backup lacks (SYN-02, [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md)). The pilot needs a balanced reconciliation every night, so it moved here (PA-06, TRA-08). Phone models and versions are needed by the pilot and upgrade tests (TRB-01, SEC-02(h)). Part 18, Stage 2 lists "Secured, trimming, check-ins". Only the latest report is kept, because every reader needs only that and the rare events, while a row per contact would grow faster than the households themselves (PA-32, [ADR-0039](../decisions/0039-lean-server-load.md)).

Requirement codes delivered here: SY3 (the one trim path), SY8 (versions reported and replayed); data for SY9 (the phone's own last contact), MA4 (what phones report as waiting, for the area totals; when a phone reported is shown to no one: PA-29) and OP2 (reconciliation and chain results).

## Scope

**In scope.**
- `POST /v1/sync/checkin` (sync-protocol section 4): fields, markers, paging of statuses, the `device_report` table (the latest report of each member file on a phone, replaced at each check-in) and the `phone_event` table (what needs attention, never replaced); the check-in in S16's `afterBatches` slot. No stored answer and no repeat key (PA-33): the file ID and counter, event IDs and acknowledgements, the housekeeping rules of sync-protocol section 4, the cap on `trim_due`.
- After a sign-in, the phone's listing of households held after an expired session, the release hook and the `household.released` event; the release rule itself is S26's (PA-34; engineering default, OQ-35).
- The own-record status list from registered register events, with a reason code; `cleared` when a later status is reversed.
- The secured marker: published from the manifest after read-back, signed, `offsite` or `standin` source; the stand-in rule with its CI check.
- Phone: marker check, Received or Held to Secured, the trim guard and the trim step (the stub; `household_key`; erased records keep no name).
- The epoch raise and signed resend instruction; phone reset of records above the floor; report of trimmed records above it.
- Reference-data delta fetch (forms, places) inside the run, replacing S10's and S14's fetch at app open; test group (OQ-19); minimum build for new collection.
- Declined tallies stored on the server (OQ-11). Cipher version, rooted flag, and files that could not be opened, each with its file number and unsent count (PA-47), reported (security section 5).
- Nightly reconciliation and chain check, `reconciliation_run`, the report hook and `ops/reconcile/show`.
- Completing the Part 8 failure-table list begun in S16.

**Out of scope.**
- The status card: S42. Alerts to the technical team from the report hook: S30, S45. Owners' alert for a failed ledger check: S41.
- Screens showing last contact, Secured, Trimmed and statuses: [S18](S18-home-my-entries-settings-shell.md). Status events themselves: S37 (duplicate), S38 (released, returned, corrected), S39 (withdrawn, erased).
- The inbox marker in the answer: S26 (PA-32). The unread count is the phone's own and is never sent (PA-30). The latest build and the store links: S29 (PA-46). The member's roles and their hash in the answer, so the roles route is called only when the hash changes: S24 adds them (PA-33).
- The restore procedure and reopening: S44; before S44, a restore of live follows S31's runbook part F. The register rebuild: S43.

## Dependencies and inputs

**Earlier stages.**
- [S03](S03-deployable-package-backup-scripts.md): `backup_run`, the manifest (`ledger_epoch`, `highest_ledger_no`, `dump_sha256`, `environment`), the file-store adapters, the restore-and-verify script, the nightly copy job.
- [S10](S10-versioned-form-definitions.md): `GET /v1/reference/forms` (marker, pages, `test_group`), `member.form_test_group`, the phone's `form_state` and definition store, its app-open fetch.
- [S14](S14-place-lists-pickers.md): `GET /v1/reference/places` (`list_id`, version, pages), `places.db` with `place_meta`, its app-open fetch.
- [S16](S16-full-sync-engine.md): `applyMove` and its evidence kinds, `afterBatches`, the run loop, the generator, `failure-table.yaml`.
- [S13](S13-drafts-consent-resume.md): `declined_tally`, which the check-in reports.
- [S15](S15-location-duplicate-warnings.md): `household_key`, which the trim step keeps on the phone.

Reached through them: S02 (ledger service, `ledger_head.epoch`, `verify_chain`, `verify_submissions`, `verify_audit_checkpoints`, `job` and `job_schedule`, audit, repeat-key helper, `config`); S05 (sessions, `device` columns); S06 (`record`, `revision`, `receipt`, `phone_status`, the runner, `verifyAllHashes`, device index with `file_no`, kept files); S08 (`receipt_log`, `sign_text`, keys, resolver); S09 (trusted keys, fault switches, replay).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| A real off-site store and host (D14) | The compose stack's `offsite` bucket; markers from it carry source `standin`; live publishes no marker until the runbook sets `OFFSITE_STORE_VERIFIED` ([X], G1) |
| Live receipt keys (D6) | CI-made pairs (S08) |
| Status events of later stages | Test-only events registered by the suite |
| A reference phone | The emulator; the [F] row waits for a person |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 3, 4, 5, 7, 9, 10, 11 and 13. [security.md](../architecture/security.md) sections 4, 5 and 7. [data-model.md](../architecture/data-model.md) sections 2, 3, 5, 8 and 10. [release-and-operations.md](../architecture/release-and-operations.md) (backups).
- [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md), [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md), [ADR-0030](../decisions/0030-deployment-packaging-backups-format-and-the-restore-target.md). `data/reference/receipt/README.md`.
- `.claude/rules/offline-sync.md`, `database.md`, `server-api.md`, `ops.md`. Master plan Part 8, Part 15 (layer 5, phones).

## Implementation activities

1. **Server migration**: `device_report`, `phone_event`, `secured_marker`, `resend_instruction`, `reconciliation_run`, `household_release`, `config` and `job_schedule` rows (below); grants (UPDATE on `device_report` only); data dictionary.
2. **Signed texts** in `receipts.py` beside S08's: `census-secured-v1` (`secured_up_to`, `ledger_epoch`, `source`, `published_at`, `key_id`) `census-resend-v1` (`ledger_epoch`, `floor`, `issued_at`, `key_id`) and `census-held-v1` (`server_time`, then one line per record the server holds, `record_id` and `payload_hash` in record order, `key_id`), lines joined as S08's; vectors added to `data/reference/receipt/`.
3. **Marker publisher** job `sync.publish_marker` (publishes nothing while `markers_paused` is set, activity 7): take the newest `verified` `nightly_copy` row with no marker; fetch its manifest; require the manifest's `environment` to match, its `dump_sha256` to equal the row's checksum, and its `ledger_epoch` to equal the head's; sign and insert. Source `offsite` only when `OFFSITE_STORE_VERIFIED` is true, else `standin`; on live with it false, publish nothing. A marker never goes down within an epoch.
4. **Stand-in marker** `tools/ops/standin-marker --up-to N`: exists only when `SECURED_STANDIN_ENABLED` is true; live refuses to start with it. Source `standin`, no backup.
5. **Epoch raise** `ops/sync/raise-epoch --restore <run id> --reason <code>`: the first ledger write after any restore, while the API and the worker stay stopped. The floor is the head the restore left, read from the restore's own record and never typed or read from the head at raise time: for a restored copy its manifest's highest ledger number; for a restore to a point in time the last entry at or before the chosen time (the `restore` run of `backup_run`, added here: `ops/sync/record-restore --manifest <key>` writes it from a copy's manifest before the API or worker starts, and S44's restore commands write it for every restore they make). A lower floor would strand records; a higher one would accept receipts the restore lost. The command refuses if `receipt_log` holds a receipt above the floor (the API ran before the raise). No epoch is ever used twice: every signed resend instruction is also kept as an object in the off-site store of S03's second account; the command reads them all first, puts back into `resend_instruction` any that the restore removed, and takes as the new epoch one above the highest found there or in the database; it refuses if the store cannot be read. It writes the new signed instruction to the off-site store, then, in one transaction: raises `ledger_head.epoch`; appends ledger entry `ledger.epoch_raised` (content hash over the floor); inserts the `resend_instruction`; audits with actor type technical. The erasure list (S39), reconciliation and the smoke test run only after it, and then the API and the worker start (S44's reopen; before S44, S31's runbook part F) (PA-25). (Changed: the floor can be lower than that head, and is 0 after a loss that nobody told, PA-64.)
6. **Status events** `status_events.py`: `register(event_type, status, reason_fn)`. The list for a caller: the member's households (collector index), their ledger entries of registered types above the phone's marker, newest status per record, with `reason_code` from `reason_fn`, at most `checkin.status_page` per answer. A marker of an older epoch counts as the lowest of its number and the floors of the resend instructions since its epoch, so a status lost in a restore and written again above the floor reaches the phone (PA-25). Statuses: `released`, `returned`, `duplicate`, `withdrawn`, `corrected`, `erased`, and `cleared` (a reversed status).
7. **Check-in route** `checkin.py` (API changes); replaces the member file's `device_report` row with this report in one statement (insert or update on its key), does the same for each entry of `kept_files[]` (PA-47: only `counts`, `received_at` and `report_counter` of that file's row change, so its last versions and declined totals stay), writes one `phone_event` row for each event in `events[]` (store events, failed receipts, records trimmed above a floor), passes any `held_listed` households to the release hook (activity 15), and assembles only the changed parts. No row per contact is kept (PA-32). PA-33 rules: the report replaces the stored one in one statement only when its `report_counter` is higher (`INSERT ... ON CONFLICT (file_id, file_no) DO UPDATE ... WHERE device_report.report_counter < excluded.report_counter`); the answer carries the stored counter. Each event is inserted with its phone-made ID (`ON CONFLICT DO NOTHING`) and its ID returned in `events_ack`. Nothing of the answer is stored. `trim_due` beyond `checkin.trim_cap` is ignored, so one answer names at most that many. For the records the phone lists as due to trim, it answers `held`: the signed list of those it holds at that revision and hash in `submission`. If one whose receipt is of the current epoch is missing, the server has lost entries without an epoch raise: `config` `markers_paused` is set so the publisher publishes none, and audit `ledger.behind_phone` is written only when the flag changes (S30 alerts on it as severity 1); the technical team then treats it as a restore, and `raise-epoch` clears the pause. (Changed: the answer's signed `held` list is left out while a restore check has failed, PA-67.)
8. **Phone migration** (phone schema version plus one, through S06's runner): `phone_status` gains `file_id` (a random UUID made in the migration) and `report_counter` (0), both copied to S06's device index, the counter before each report is sent, so a fresh file opened beside a kept one takes the same `file_id` with the next `file_no` and goes on from that counter (PA-47; engineering default); table `phone_event_out` (`event_id` text primary key, `kind`, `detail`, `made_at`, `acked_at`); `record` gains `server_status_reason` text, `server_status_ledger_no` integer, `resend_rev` integer, `trimmed_at` text; table `trim_permit` (`record_id` text, primary key); the delete trigger on `revision` is replaced by one that allows a delete only when `trim_permit` holds the record, the record is `secured`, and its `trim_at` is at or before `phone_status.server_time`. The update trigger and the `record` delete trigger stay absolute. (Changed: both are made at the first check-in, PA-65.)
9. **Phone check-in** `services/sync/checkin.ts` in `afterBatches`, when S16 finds a check-in moment due, one request for each member with a file in S06's device index, whether or not it has records to send, also while nobody is signed in, each on their own credential (PA-63), for whoever is not signed in once a day (PA-68) (session for the signed-in member, upload credential for others), so every file receives its resend instructions and markers. A member's kept files add no request (PA-47): `kept_files[]` names each by `file_no` with its unsent count from the device index; for one that has opened, its due records, events and held records join the same lists, `markers` holds the lowest marker among the member's open files, and the answer is applied to each open file in turn, leaving out the instructions that file already has (engineering default). Build the report from the store and device (`expo-device` model and `isRootedExperimentalAsync`; cipher version from S06; free space; in one local transaction raise `report_counter` and move the failed-receipt count, `trimmed_above_floor` and new store events into `phone_event_out` rows, resetting the first two; unacknowledged events, and acknowledged ones on a verified resend instruction while under 8 days old; at most `trim_cap` of `trim_due`; after a sign-in, `held_listed[]`, the member's records held `no_live_sign_in` by ID and hash); send; apply the answer in one exclusive transaction, resend instructions first (activity 12), then the marker (activity 10), then `events_ack` (set `acked_at`; rows over 8 days after it are deleted), then the rest, each only when it moves forward (a higher marker, a newer status, the next epoch): `server_time` and phone time, `min_collect_build`, `min_collect_now`, `form_test_group`, reference versions, `last_contact_at` to `phone_status`; statuses to `record.server_status` (Held to Received through `applyMove` on `released`); repeat while `statuses_more`, at most 10 times. The answer's `ledger_epoch` is never written: the phone's epoch starts at 1 (S09) and rises only through verified resend instructions, so a phone that joins after a restore applies every instruction at its first check-in.
10. **Marker on the phone** `secured.ts`: verify the signature against trusted keys, the epoch equals the phone's, the number does not go down, and the source is `offsite` unless the build constant `ACCEPT_STANDIN_MARKER` is true (development and preview only). Then each Received or Held record whose current receipt has that epoch, or an older epoch and a ledger number at or below the floor of every resend instruction since (activity 12), and whose ledger number is at or below the marker, moves to Secured with `trim_at` = answer's server time + `checkin.trim_days`. (Changed: the days never count from before the marker's own signed time, PA-66.)
11. **Trim** `trim.ts`, after each applied answer: for each Secured record with `trim_at` at or before the last heard server time, no `change_not_sent` flag and no open draft, that the same answer's verified `held` list names with its received revision's hash (no record is trimmed unless the server has just confirmed, signed, that it holds it), one exclusive transaction: insert `trim_permit`; delete its revisions; set `household_key.mobile` to null; if `server_status` is `erased`, also set `record.head_name` and `household_key.head_name` to null; `applyMove` to Trimmed with `held_verified` evidence; set `trimmed_at`; delete the permit. A due record the verified list leaves out moves to Saved (`held_missing`) and is sent again. Nothing else ever inserts a permit (lint). (Built stricter: a household with `change_not_sent` is asked about too, once a week, and is never trimmed.)
12. **Resend on the phone** `resend.ts`: apply the answer's instructions oldest first. Each must verify and name the epoch one above the phone's; otherwise it and every later one are ignored, the phone keeps its epoch, and no marker of a newer epoch secures anything (the device's report shows the phone behind). For each instruction, one transaction: every Received, Held or Secured record whose receipt epoch is older and ledger number above the floor moves to Saved (`resend_verified`) with `resend_rev` = `received_rev`; trimmed records above the floor go to `phone_status.trimmed_above_floor`; the instruction's epoch and floor are added to `phone_status.epoch_floors`; the epoch rises by one; the secured marker resets to 0; the status marker takes the new epoch and the lower of its number and the floor. S09's sender sends `resend_rev` when set and clears it on the new receipt; old receipts stay as history. S09's `receipt-check.ts` gains the floor rule of sync-protocol section 5: a receipt of an older epoch passes when `epoch_floors` holds an instruction for every later epoch up to the phone's and its ledger number is at or below the floor of each (PA-25), so a reply lost before a restore is accepted when it comes back as `already_held`. (Built wider: at every restore the phone names all trimmed households that it cannot believe any more.)
13. **Reference data in the run**: after the answer, call S10's form fetch when `forms_marker` exceeds `form_state.marker`, and S14's place fetch when the list version differs; remove both app-open fetches. Only with a session.
14. **Reconciliation** job `sync.reconcile`, daily at 03:00 Indian time (after the 01:30 copy; engineering default): totals and per device, `submission` = `receipt_log` = `submission.received` ledger entries; each `device_report` row: its newest receipt exists in `receipt_log` for that device, and its receipted count (received, held, secured, trimmed) is not above the receipts issued to that device and member; `verify_chain` over the whole ledger; `verify_submissions` and `verify_audit_checkpoints` since the last run; lists of phones with `phone_event` rows since the last run (store events, failed receipts, records trimmed above a floor). One `reconciliation_run` row; hook `on_reconciliation_result(run)` writes audit `reconciliation.difference` or `ledger.chain_break` and a log line (S30 adds the alert). `ops/reconcile/show` prints the last run (counts and IDs only).
15. **Release after a sign-in** (PA-34; engineering default, OQ-35): a session check-in passes its `held_listed` to `release_after_expiry(member, device, listed)`, a no-op here that S26 fills; the ledger event `household.released` (reason code, actor) and its register step (status `active`, a version row) are registered here, with `released` in the status list, for S26 and S38 to use. **The release step always writes a source row** in `household_release`, in the event's own transaction, those after an expired session and S38's restore job included (a leader's own decision has its source row in S38's `held_review`); the event's content hash is taken over the source row, so S43's rebuild can derive it again (PA-51).
16. **Tests, failure-table list, documents.**

## Files and modules

- `server/app/modules/sync/` (`checkin.py`, `markers.py`, `resend.py`, `status_events.py`, `reconcile.py`, `receipts.py`), `server/app/worker/jobs/` (two jobs), `server/migrations/versions/`, `server/tests/sync/`; `ops/sync/raise-epoch`, `ops/sync/record-restore`, `ops/reconcile/show`, `tools/ops/standin-marker`; `data/reference/receipt/`.
- `apps/mobile/src/services/sync/` (`checkin.ts`, `secured.ts`, `trim.ts`, `resend.ts`, `statuses.ts`, `reference-run.ts`), `src/storage/migrations/` (one step), `src/config/build-constants.ts`; `tools/fault-injection/suite/`, `failure-table.yaml`.

## Database changes

**Server** (append-only by grants and triggers, except `device_report`). `backup_run` (S03) gains the kind `restore`: `detail` holds the epoch and last ledger number the restore left.

| Table | Columns | Rules |
| --- | --- | --- |
| `device_report` | `file_id` uuid and `file_no` integer (1 for the first file; PA-47), primary key together; `member_id`, `device_id` uuid, indexed together; `report_counter` big integer (PA-33); `auth_mode` text; `received_at` timestamp; `phone_time` text; `app_version` text; `app_build` integer; `platform`, `os_version`, `model`, `cipher_version` text; `schema_version`, `byte_format`, `form_version_in_use` integer; `rooted` boolean, null; `counts` jsonb (by state and flag); `highest_receipt_epoch` integer; `highest_receipt_no` big integer; `free_space_mb` integer; `declined` jsonb (village ID to count, the totals as they stand); `markers_in` jsonb | One row per member file, its latest report only, replaced only by a higher counter (the one table here with UPDATE granted). `file_id` stands for the member's files on this phone; `file_no` keeps a kept file and the current one apart (PA-47). A row made from a `kept_files[]` entry alone holds only the IDs, `counts` with the unsent number, the counter and the time; the other report columns are null. Index (`received_at`). `received_at` serves reconciliation, the technical team and S56's version counts; it is never shown as a member's activity (PA-29). |
| `phone_event` | `id` uuid (the phone's event ID; inserted once); `member_id`, `device_id` uuid; `received_at` timestamp; `kind` text `store_event`, `failed_receipts` or `trimmed_above_floor`; `detail` jsonb (S06's kind `key_absent` or `file_unreadable`, with the `file_no`; the failed-receipt count; record IDs) | Written only when a report names one; never replaced. Index (`received_at`), (`device_id`, `received_at`) |
| `secured_marker` | `id` uuid; `ledger_epoch` integer; `secured_up_to` big integer; `source` text `offsite` or `standin`; `backup_run_id` uuid, null; `published_at` timestamp; `key_id`, `signature` text | Unique (`ledger_epoch`, `secured_up_to`, `source`) |
| `resend_instruction` | `id` uuid; `ledger_epoch` integer, unique; `floor` big integer; `issued_at` timestamp; `reason_code` text; `key_id`, `signature` text | |
| `reconciliation_run` | `id` uuid; `started_at`, `finished_at` timestamp; `result` text `balanced`, `difference` or `failed`; `ledger_epoch` integer; `head_no` big integer; `totals` jsonb; `device_differences`, `phone_differences`, `store_events`, `lost_above_floor` jsonb (IDs and counts); `chain_ok`, `submissions_ok`, `checkpoints_ok` boolean; `chain_first_bad` big integer, null | |
| `household_release` (PA-51) | `id` uuid; `household_id` uuid; `reason_code` text (`signed_in_again` here; later stages add theirs); `released_by` uuid, null when no person acted; `device_id` uuid, null; `released_at` timestamp; `ledger_no` big integer, unique | The stored source of each `household.released` event that is not a leader's own decision (S38's `held_review` holds those). Append-only. IDs and codes only. Index (`household_id`) |

`config`: `app.android.min_collect_build` 0, `app.ios.min_collect_build` 0, `app.android.min_collect_now` and `app.ios.min_collect_now` false (PA-51), `checkin.status_page` 200, `checkin.trim_days` 7, `checkin.trim_cap` 500 (engineering default; sent to the phone in the answer). `job_schedule`: `sync.publish_marker` every 900 seconds; `sync.reconcile` daily 03:00. Settings: `OFFSITE_STORE_VERIFIED`, `SECURED_STANDIN_ENABLED`.

**Phone**: activity 8; new `phone_status` keys `server_time`, `server_time_at_phone`, `last_contact_at`, `secured_up_to`, `secured_epoch`, `epoch_floors`, `status_marker`, `min_collect_build`, `min_collect_now`, `form_test_group`, `trimmed_above_floor`. What a trimmed stub keeps: the `record` row (reference, head's name unless erased, village, state, received revision, dates, statuses) and its `receipt` rows.

## API changes

**`POST /v1/sync/checkin`**. Class `device-upload` (S23 maps it to `own_data.use`). Repeat rule `natural` (PA-33): no `Idempotency-Key` and no stored answer; a repeat replaces no newer report and inserts no event twice, and is answered afresh. Not audited: the member file's `device_report` row and any `phone_event` rows are its record.

- **Request**: `app_version`, `app_build`, `platform`, `os_version`, `model`, `schema_version`, `byte_format`, `form_version_in_use`, `cipher_version`, `rooted`, `counts`, `highest_receipt` (`epoch`, `ledger_no`), `file_id`, `file_no`, `report_counter`, `kept_files[]` (`file_no`, `unsent`; empty for almost every phone; PA-47), `events[]` (`event_id`, `kind`, `detail`), `held_listed[]` (`record_id`, `payload_hash`), `declined[]` (`village_id`, `count`, totals as they stand), `free_space_mb`, `trim_due[]` (`record_id`, `rev`, `payload_hash` of each Secured record whose trim time has come), `phone_time`, `markers` (`ledger_epoch`, `secured_up_to`, `status` as `epoch` and `ledger_no`, `forms`, `places_version`).
- **Answer** 200: `server_time`; `ledger_epoch`; `secured` (signed marker) if newer than the phone's; `resend[]`, every signed resend instruction whose epoch is above the phone's, oldest first (all are kept in `resend_instruction`); `held` (signed), the due records the server holds; `statuses[]` (`record_id`, `status`, `reason_code`, `ledger_no`), `status_marker`, `statuses_more`; `min_collect_build`, with `min_collect_now` (from `config`; true only for a build that damages data, which skips the grace period; PA-34) and no date, because S18's grace period starts when the phone first hears of the minimum (PA-51); `form_test_group`; `reference` (`forms_marker`, `places` as `list_id` and `version`); `report_counter` (stored); `events_ack[]`; `trim_cap`. On the upload credential alone the answer holds only `server_time`, `ledger_epoch`, `secured`, `resend[]`, `held`, `report_counter` and `events_ack[]` (engineering default: the credential reads nothing), and `held_listed` releases nothing.
- **Errors**: 401 `sign_in_required`; 403 S05's state answers; 422 `invalid_request`; 400 `bad_marker`. Declared in the registry and the OpenAPI snapshot.

Operator commands are not routes.

## UI and UX

None. S18 shows last contact, Secured and Trimmed as "Sent", the trimmed summary and statuses; S06's gate is unchanged.

## Security and privacy

- Enforce: a marker only from a manifest read back and matched; signatures on marker and resend; no marker on live without `OFFSITE_STORE_VERIFIED`; no stand-in marker accepted by the production variant (CI bundle check); trim only through the permit; trim time from server time only.
- The check-in carries counts, codes, versions and IDs; never names, numbers or answers. Declined tallies are counts per village. The credential gets no statuses or reference data.
- Never log: tokens, the upload credential, the private signing key. Reconciliation output holds counts, numbers and IDs only.
- A file that could not be opened is reported by its number, kind and unsent count only, and listed by reconciliation (PA-47).

## Tests

Tier 1 and pytest against the compose stack; fixtures `sync_world`, `queue-500`, seeded backups from S03:

| Named test | Expected |
| --- | --- |
| `checkin-contents` | After 20 check-ins the member file has exactly 1 `device_report` row, equal to the phone's latest counts, versions, model and newest receipt; a store event reported once stays in `phone_event` after the later check-ins |
| `marker-from-manifest` | Marker equals the manifest's highest number; a failed copy, a checksum mismatch, another environment or a changed epoch publish none |
| `marker-checks` | Unsigned, wrong key, old epoch, lower number, or `standin` on the production constant: ignored; spare key accepted |
| `trim-timing` | Server time +6 days 23 hours: not trimmed; +7 days: trimmed; stub keeps name, village, reference, receipt; 0 revisions; mobile in `household_key` null |
| `no-marker-no-trim` | Marker 0: 0 Secured, 0 Trimmed after 60 days of server time |
| `clock-forward-no-trim` | Phone clock +30 days with no contact: 0 trimmed |
| `trim-guard` | A raw delete on `revision` without a permit, for a non-Secured record, or before `trim_at`: refused by the trigger |
| `change-not-sent-kept` and `erased-stub` | The flagged record is not trimmed; an erased record trims with no head's name anywhere on the phone |
| `restore-and-resend` | 300 sent, copy at 200, 100 more; restore; raise epoch at the floor: 100 resent at their receipted revision, server holds 300 with equal hashes; trimmed records above the floor reported by ID and listed by reconciliation |
| `joined-after-copy` (PA-51) | A member and a phone first signed in after the off-site copy, with 5 received and 5 waiting households; the server is rebuilt from the copy and the epoch raised. Before the new sign-in the phone's requests fail and count against no record. After the number is entered again (from S24: invited again) and a new OTP sign-in, S05 makes the phone row with the ID and `device_code` the phone holds, and keeps its member ID as the row's own or a former one; the 5 received go back to Saved and all 10 arrive under the same `record_id`s. The same with the member signed in on a new phone first: the old phone's later sign-in puts its member ID in `former_ids`, and its 10 arrive |
| `old-epoch-after-resend` | A receipt of the old epoch above the floor no longer marks a record sent |
| `reply-lost-then-restore` | A record's reply is lost; the server is restored to a copy that holds its entry; the epoch is raised with the floor above that entry: the record is sent again, answered `already_held` with its old-epoch receipt, becomes Received, and is Secured by the next new-epoch marker; 0 records stay Saved |
| `two-restores-offline` | A phone offline across two restores holds a record whose entry is above the first floor and below the second: both instructions arrive oldest first, the record is sent again and is never Secured on its old receipt; with the first instruction withheld, the phone keeps its epoch and secures 0 records; a status written again above the floor reaches the phone |
| `floor-is-head` | After a restore, `raise-epoch` takes the floor from the restore's record, even when an entry was written before the raise; a receipt issued after the restore makes it refuse; no record at or below the floor is sent again or stranded |
| `same-copy-twice` | One copy restored twice, the second time after records arrived in the new epoch: the two raises name different epochs, the first instruction is put back from the off-site store, and a record received between them is sent again |
| `held-before-trim` | The ledger loses its last entries with no raise (a failover that dropped commits), and separately a restore whose floor keeps a receipt the restored history lacks: a due record the server does not hold is never trimmed, moves to Saved and is sent again; markers pause and `ledger.behind_phone` is written; a forged or unsigned `held` list trims 0 records |
| `restore-shared-phone` | A second member's Received records on a shared phone, never signed in again, are sent again after a restore through that member's credential |
| `status-list` | Registered test events: released moves Held to Received; withdrawn and erased carry reason codes; 450 statuses in 3 pages; another member's records never listed; credential answers hold none |
| `kept-file-report` (PA-47) | A member with a kept file holding 7 unsent records and a current file: 1 request, 2 `device_report` rows (`file_no` 1 and 2), the first with 7 unsent and its earlier declined totals; after 20 check-ins still 2 rows; when the kept file opens and sends, its count falls to 0 and its records are secured by the same marker, still with 1 request per check-in |
| `declined-repeat` | The same totals sent twice change nothing on the server |
| `report-counter`, `events-once`, `behind-phone-audit`, `trim-cap`, `forward-only`, `held-listing` (PA-33, PA-34) | As their criteria below |
| `reference-delta` | A new form version and a place change are fetched in the run; unchanged versions make 0 fetch calls |
| `reconciliation` | Balanced on the seed; a submission without its receipt row, a phone reporting more than issued, and a tampered ledger row (triggers disabled in the test) each give `difference` or a chain break that night |
| `standin-guards` | Live refuses `SECURED_STANDIN_ENABLED`; live with `OFFSITE_STORE_VERIFIED` false publishes 0 markers; the production bundle holds `ACCEPT_STANDIN_MARKER` false |

Interface tests for the route (good, bad marker, repeat, session, credential, anonymous). Tier 2 on the emulator: `secure-and-trim` with a test-only fault switch `server_time_offset_days` on S09's route; an upgrade over the trim-guard migration with 200 records, all hashes verified.

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| The nightly copy fails or is not verified | No new marker; phones keep every record in full |
| The server is restored to an earlier point | Epoch raised; phones resend above the floor; trimmed ones are reported by ID |
| A forged or old-epoch marker arrives | Ignored; nothing is secured |
| The phone clock is far ahead | Nothing trims without server time |
| The check-in fails | The batches have already gone; nothing is moved; it runs at the next moment |
| A late or repeated check-in | The newer report stays; each event is stored once; the answer is worked out afresh |
| Reconciliation finds a difference or a chain break | A `difference` row, audit and log the same night; S30 alerts |
| The worker is down | Sync is unaffected; jobs run when it returns |

## Acceptance criteria

- [A] After 20 check-ins each of 3 seeded phones has exactly 1 `device_report` row, equal to the phone's own latest counts, versions, model and newest receipt, and a store event reported once is still in `phone_event` (3 of 3).
- [A] Markers are published only from verified manifests: 0 from a failed copy, a mismatched checksum, another environment or a moved epoch (4 of 4 refused).
- [A] Each of 5 bad markers (unsigned, unknown key, old epoch, lower number, stand-in on the production constant) secures 0 records; a spare-key marker is accepted.
- [A] No record is trimmed before its marker and 7 days of server time, and every Secured record is trimmed at 7 days, in 1,000 seeded runs of the generator with clock jumps.
- [A] A trimmed record keeps head's name, village, reference and receipt and 0 revisions; an erased one keeps no head's name in `record` or `household_key`.
- [A] The trim guard refuses 3 of 3 raw deletes outside the permit.
- [A] `restore-and-resend` brings back 100 of 100 records with equal hashes, and reconciliation then balances.
- [A] The status list pages 450 statuses in 3 answers, never lists another member's record, and carries a reason code for withdrawn and erased.
- [A] Reconciliation reports balanced on a clean seed and catches each of 3 planted faults the same night, naming the device or the ledger number.
- [A] Live refuses the stand-in marker setting, publishes 0 markers without `OFFSITE_STORE_VERIFIED`, and the production bundle cannot accept a stand-in marker.
- [A] The route is in the registry as `device-upload`, in the OpenAPI snapshot, with good, bad and repeat interface tests.
- [A] `failure-table` finds 15 of 15 rows of the Part 8 table mapped as below, with no row unnamed.
- [X] On live, the marker moves only after the hosted off-site copy is verified (G1, with S03's [X] row).
- [F] On the reference phone, a record secured with the server's time offset trims 7 days later and its summary shows.
- [A] `reply-lost-then-restore`: after a restore whose floor is above a record's lost reply, the record becomes Received on its old-epoch receipt and then Secured by a new-epoch marker; an old-epoch receipt above the floor marks 0 records sent (PA-25).
- [A] `two-restores-offline`: a record lost in the first of two restores while its phone was offline is sent again and Secured only on its new receipt, a withheld instruction leaves 0 records secured, and the lost status reaches the phone; `floor-is-head`: the floor is the head the restore left, and a receipt issued after the restore makes the raise refuse; `same-copy-twice`: two raises never share an epoch; `held-before-trim`: a due record the server does not hold is sent again, never trimmed, and markers pause; `restore-shared-phone`: another member's records are sent again (PA-25).
- [A] `report-counter`: a check-in with a lower counter, sent after a newer one, changes 0 columns of `device_report` and is answered with the stored counter; 100 check-ins write 0 `idempotency_key` rows (PA-33).
- [A] `events-once`: an event sent 5 times makes 1 `phone_event` row; after its acknowledgement the failed-receipt count is 0 and `trimmed_above_floor` empty, and after a restore the acknowledged event of 3 days ago is sent again and stored (PA-33).
- [A] `behind-phone-audit`: 50 check-ins that each find the missing entry write 1 `ledger.behind_phone` entry; `trim-cap`: 5,000 due records are named over 10 answers, each holding at most 500 (PA-33).
- [A] `forward-only`: an answer with a lower marker, an older status or an epoch other than the next changes 0 phone rows (PA-33).
- [A] `held-listing`: after a sign-in the first session check-in lists the member's 20 households held `no_live_sign_in` by ID and hash (20 of 20), a credential check-in lists 0, and a `household.released` event moves a seeded Held household to `active` with 1 version row and 1 `household_release` row, from which the event's content hash is derived again with 0 differences, and reaches the phone as `released` (PA-34, PA-51).
- [A] `kept-file-report`: with one kept and one current file, 20 check-in moments make 20 requests and leave exactly 2 `device_report` rows keyed `file_no` 1 and 2, the kept one with its unsent count of 7 and its earlier declined totals unchanged; its store event is in `phone_event` once with the `file_no`; after it opens and sends, its unsent count is 0 (PA-47).
- [A] `joined-after-copy`: for a member and a phone first signed in after the off-site copy, 10 of 10 households (5 received before, 5 waiting) are on the rebuilt server after a new OTP sign-in, with equal hashes, 0 `stuck`, 0 left Saved, the phone's ID and `device_code` kept, and its member ID the row's own or in `former_ids`; the same 10 of 10 when the member signed in on a new phone first (PA-51).

## Completion conditions

- `data/reference/receipt/README.md` documents the three signed texts with vectors; the phone and server pass them.
- **Failure-table map** (master plan Part 8), kept in `failure-table.yaml`:

| Part 8 row | Stage and test |
| --- | --- |
| App crashes during a form | S13 `kill-each-step` |
| App crashes during Save | S06 "killed during Save"; S16 `kill-during-save` |
| Network drops or switches during upload | S09 `network-drop-during-upload`; S16 `drop-every-30s` |
| The same batch is sent twice | S08 repeat; S09 `same-batch-twice` |
| The server is down | S09 `server-down`; S16 `server-down-30-minutes`, `return-spread` |
| The server commits but the reply is lost | S09 `reply-lost-after-commit`; S16 `edit-after-lost-receipt` |
| The database is restored to an earlier point | S17 `restore-and-resend`, `joined-after-copy`, `old-epoch-after-resend`, `reply-lost-then-restore`, `two-restores-offline`, `floor-is-head`, `same-copy-twice`, `held-before-trim`, `restore-shared-phone` |
| The phone restarts or the battery dies | S09 `kill-during-upload`; S16 tier 2 kills |
| The app is updated with records waiting | S06 runner tests; S21 upgrade test |
| The phone is full | S06 storage full; S13 `storage-full-mid-form`; S16 `storage-full-on-receipt` |
| The phone's clock is wrong | S16 `clock-jump`; S17 `clock-forward-no-trim` |
| The member signs out | S19 `sign-out-waiting` |
| The member is switched off with records waiting | S08 hold tests; S09 `held-on-credential`; S27 lifecycle tests |
| The app is uninstalled or its data cleared | Cannot be designed away: S19 sign-out wording; S50 training |
| The phone is lost, stolen or broken before sync | Cannot be designed away: S19 nudges; S26 credential upload; S27 lost-phone mark; the paper tally (S50 training). The leader's view of unsent counts was dropped (PA-29) |

## Documentation updates

- `docs/data-dictionary.md`: six tables, `config`, the phone columns and keys. [data-model.md](../architecture/data-model.md) section 2: confirm that the Operations group lists `secured_marker` and `resend_instruction`; add `household_release`.
- OpenAPI snapshot: the route. ADR-0022: the two signed texts. `.claude/rules/offline-sync.md`: the trim permit; credential answers. `.claude/rules/ops.md`: `raise-epoch`, `reconcile/show`, the stand-in rule.
- `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S18** shows last contact, statuses, Secured and Trimmed and the update guard from `phone_status`. **S22, S23** map the route. **S24** adds own assignments to the run; **S26** fills `release_after_expiry`; **S38**'s restore job writes `household_release` rows too, which **S43** reads; **S26** adds `inbox_marker` to the answer (PA-32); **S29** adds the latest build and the store links.
- **S30** wires `on_reconciliation_result` to alerts and reads `device_report` and `phone_event`; **S56** counts phones per form version from `device_report` and adds one step to the check-in route that records a test-group phone's testing version once (`form_try`); **S34** sums its waiting counts, kept files included, into area totals; no stage reads reports to show a member's activity (PA-29); **S37, S38, S39** register status events and reason codes with `status_events.register`; **S41** alerts owners on a chain break; **S42** shows the runs; **S43, S44** use `raise-epoch` and reconciliation. **S43** adds the nightly anchor check (engineering default) as a step of `sync.reconcile` after `verify_chain` (`server/app/modules/ledger/anchors.py`), three columns on `reconciliation_run` (`anchors_ok`, `anchors_checked`, `anchor_first_bad`) and the cause `anchor_mismatch` on S41's `ledger_check_failed` alert.
- Stand-ins left: markers of source `standin` on development and test; live marker held at 0 until `OFFSITE_STORE_VERIFIED` (G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D12 | Default adopted: phones trim only after Secured plus 7 days |
| D14 | Input with stand-in: the compose store stands in for the off-site store until G1 |
| OQ-11 | Default adopted: declined tallies travel and are stored as counts per village |
| OQ-19 | Resolved by default: the form test group is set on the server and told in the check-in |
| OQ-28 | Answered with option B (PA-47): the check-in reports the event and each kept file's number and unsent count |

## Master plan sections implemented

- Part 8: "When the phone may let go of a record"; "Daily reconciliation"; "Sign-in expired" (check-in on the credential); failure cases: database restored, wrong clock (trim). Part 15: layer 5 (phones). Part 10: ledger checks.
- Part 3: SY3, SY8; data for SY9, OP2. Part 18, Stage 2: "Secured, trimming, check-ins"; Stage 3 pilot readiness (reconciliation, PA-06).

## Progress notes

- [ ] 1 Server migration
- [ ] 2 Signed texts and vectors
- [ ] 3 Marker publisher
- [ ] 4 Stand-in marker
- [ ] 5 Epoch raise
- [ ] 6 Status events
- [ ] 7 Check-in route
- [ ] 8 Phone migration and trim guard
- [ ] 9 Phone check-in
- [ ] 10 Marker on the phone
- [ ] 11 Trim
- [ ] 12 Resend on the phone
- [ ] 13 Reference data in the run
- [ ] 14 Reconciliation
- [ ] 15 Release hook after a sign-in
- [ ] 16 Tests, failure-table list, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22, from S06: the guarded trim also needs a change in `apps/mobile/eslint/kept-records.mjs`, which refuses `DELETE` from `revision` and every `DROP TRIGGER`; allow it only in the migration step and `trim.ts`.
- 2026-12-22: sign-off review (PA-51): `joined-after-copy` gains the new-phone-first case.
- 2026-12-22: sign-off review (PA-51): member added after the copy; release source row; minimum without a date.
- 2026-12-22: updated for PA-44, PA-46, PA-47 (owner's decisions of 2026-12-22): `objection` and update-channel fields removed; kept files and `file_no` in the report. One criterion appended.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the server keeps each member file's latest check-in report (`device_report`, replaced) and `phone_event` rows instead of a `checkin` row per contact; reconciliation reads them; no data for a leader's view of phones (PA-29, PA-32); S26 adds only the inbox marker to the answer (PA-30). Criterion 1 rewritten in place.
- 2026-12-21, planning session, no code: updated for PA-33, PA-34 (owner's decisions of 2026-12-21): check-in after batches, counter report, events, cap, held listing after sign-in. Five criteria appended.
