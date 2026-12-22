# S44. Backups in full, restore drills and migration rehearsal

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The five backup layers of Part 15 are complete as scripts, schedules and runbook steps. A weekly restore-and-verify and the full monthly drill run on a schedule, write their time and result to `backup_run`, and appear on the status card. A point-in-time restore, a full rebuild from the off-site copy, the monthly offline copy and a migration rehearsal on a restore target are each one command, proven on the local production-like stack. Nothing here claims that a hosted backup exists: every hosted step is an [X] row with its runbook step.

**Why.** "A backup that has never been restored is a hope and not a backup" (Part 15). Phones trim records on the strength of the off-site copy (Part 8), so a copy that cannot be restored would lose saved records. Targets: lose no more than 5 minutes of data; be running again within 4 hours.

Requirement codes delivered here: OP1 (started in S03 under PA-04, completed here).

## Scope

**In scope.**

- The restore target (PA-13): create, use, destroy, sweep. Its rules are under Security and privacy.
- The nightly off-site copy completed: a fuller manifest, the 90-day write-once lock set and read back on every object, expiry after the lock.
- The weekly automatic restore-and-verify and the monthly full drill, with a register rebuild in the monthly drill (Part 16, test 13), and planted-fault tests.
- Point-in-time restore, full rebuild from the off-site copy, and the fall-back when the latest copy is unusable.
- The reopen step after any real restore: chain verified, erasure list applied again, ledger epoch raised, phones asked to resend.
- The monthly offline copy, with the last three kept.
- Migration rehearsal on a restore target, the restore point marked before a live migration, and the release-gate check.
- Drill results to the status card; failed runs to the owners' "failed backup" alert.

What is proven where:

| Layer (Part 15) | Built here | Proven by a session and CI [A] | Needs the hosted account [X] or a person [F] |
| --- | --- | --- | --- |
| 1 Standby database | Runbook step; the server reconnects by itself when the database moves, because the standby loses no committed transaction (provider checklist); a failover that did lose one is handled as a restore | Connection dropped and restored, no restart | A forced failover on the hosted database |
| 2 Continuous backup | The procedure and script around a restore to a chosen minute | Against the stand-in's change-log archive | The provider's own restore to a minute |
| 3 Nightly off-site copy | Lock, expiry, manifest, weekly check, monthly drill | Against the S3-compatible store with object lock | The lock in the real second account; a drill with a key holder |
| 4 Monthly offline copy | Script, read-back, keep-three rule | Against a folder standing in for the drive | A real drive handed to an owner |
| 5 Phones | Resend after a restore, end to end | Headless phones resend above the floor | None |

**Out of scope.**

- Alert rules for the copy's age, an overdue drill and missed heartbeats: [S45](S45-monitoring-alerts.md).
- The one-page form of each procedure (who decides, who is told), and custody of the other keys and accounts: [S46](S46-procedures-operations-documents.md).
- The portable export inside the offline copy and the drill: [S49](S49-portable-export-data-dictionary.md).
- Timings at full size (30 lakh people) and the 4-hour limit: [S51](S51-load-performance-testing.md).
- The register rebuild tool and the status card screen: S43 and S42 (used here, not changed).
- Profile photos: they are not in the backup. After a full rebuild members add a photo again and the app shows initials (accepted loss, engineering default).
- Provisioning the hosted environments: the first-deploy runbook of S03, gate G1. The closure archive: C01.

## Dependencies and inputs

**Earlier stages.**

- [S03](S03-deployable-package-backup-scripts.md): the container image; the compose stack with PostGIS and the S3-compatible store with object lock; the nightly copy script (dump from an exported snapshot, manifest, encryption to a public key, read-back checksum); the restore-and-verify script; the `backup_run` table; `ops/provider-checklist.md`; `ops/secrets-inventory.md`; `ops/smoke`.
- [S43](S43-register-rebuild-phase4-acceptance.md): the register rebuild tool and the tampered-ledger test. Through S43 this stage also uses the chain check, reconciliation, secured marker, epoch and resend instruction (S17), the erasure function and its write-once list (S39), the owners' "failed backup" alert (S41) and the status card's read of `backup_run` (S42).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| A hosting account with managed PostgreSQL, a standby and restore to a minute (D14) | The compose stack, with a change-log archive profile | G1 |
| A second storage account with a write-once lock | The S3-compatible store with object lock | The account at G1 (S03); its lock is this stage's G2 row, unless the owner brings it forward to before the pilot (OPEN-QUESTIONS Part A) |
| Two named key holders and the real backup key pair (D6) | A key pair made inside each CI run, never committed | G1 |
| An owner to hold the offline drive, and an encrypted drive | A folder mounted as the drive | G2 |
| A second technical person | The runbook steps, run by the CI scripts | G2 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 6, 7 and 9; ADR-0030.
- [data-model.md](../architecture/data-model.md) sections 3 (ledger, erasure), 4 and 9.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 10 and 11.
- [test-strategy.md](../architecture/test-strategy.md) sections 1, 2 (Recovery row) and 6; [security.md](../architecture/security.md) sections 7 and 9.
- [plan-amendments](../plan-amendments.md) PA-04 and PA-13. Rules: `.claude/rules/ops.md`, `database.md`, `privacy-and-data.md`.

## Implementation activities

1. **Restore target.** `ops/restore-target/create`, `destroy` and `sweep`. The server's typed configuration refuses a database name that starts with `restore_`.
2. **Manifest.** S03's manifest holds the highest ledger number and its entry hash, households by status, a row count for every table (so `person`, `submission` and `audit_event`), the schema revision, the PostgreSQL and PostGIS versions and the public key's fingerprint. Add only the two fields it lacks, read inside the same exported snapshot as the dump: `dump_format_version` (the `pg_dump` version and its archive format version) and `erasure_list_length` (the number of entries in `erasure_list`). The manifest's `format_version` becomes 2; every reader also accepts 1, which lacks the two fields (engineering default).
3. **Lock and expiry.** Set a 90-day retention on each copy and manifest, read it back, and record `locked_until`. A retention job removes copies whose lock has ended, so erased details do not outlive the lock (Part 10). Engineering default: copies are removed when the lock ends. The job never removes the newest 7 verified copies, and it touches only nightly copies and their manifests, never an erasure-list or resend-instruction object (PA-51).
4. **Verification library** in `server/app/core/ops/`: compare a database with a manifest; verify the whole chain (S17's check); re-hash every stored submission; check every audit checkpoint; apply and confirm the erasure list. Its output is counts and hashes only.
5. **Migration** for `backup_run` (see Database changes).
6. **Monthly drill**, `ops/drill/run`, in the eleven steps below, run in the order listed: step 11, added later, runs after step 7.
7. **Weekly restore-and-verify**, `ops/drill/weekly`, run inside S03's nightly copy on the night it falls (engineering default: the night to Sunday). That night a system timer (`ops/timers/`) of the app server that S03's `provision` sets up (ADR-0054, PA-50) runs `ops/drill/weekly` at 01:00, which starts the nightly copy itself, because the check needs a restore target and the worker must not control containers; the worker's 01:30 run finds the `nightly_copy` row started that Indian day and makes no second copy (engineering default). After the copy's `backup_run` row is written (S03 step 8) and before its scratch files are removed, the job runs drill steps 4 to 10 on the plain dump in the scratch folder. A failed check never changes the copy's own row. Nothing else keeps a plain dump, and the scratch files are still removed on every exit path; if the job is killed, `sweep` removes what it left in the scratch folder. On CI it runs every night with the CI key.
8. **Restore to a minute.** A compose profile `pitr` that archives the change log; `ops/restore/pitr --to <time>` restores into a restore target for a rehearsal, or prepares the new primary in an incident, and then writes its `restore` run.
9. **Reopen**, `ops/restore/reopen`: the API and the worker stay stopped after a restore until, in this order: table, column and sequence grants, function owners and triggers equal those of a database migrated from empty (PA-51); the chain is verified; the epoch is raised with the floor from this restore's `restore` run, which records the head the restore left (S17's function: the first ledger write after the restore, never reusing an epoch); the erasure list is applied, so its new ledger entries are of the new epoch; reconciliation has run; and the smoke test passes.
10. **Full rebuild**, `ops/restore/full-rebuild`: a new empty database from the off-site copy, migrations to head, verification, then reopen. Options: `--copy previous` and `--from-drive <path>`. It writes a `restore` run with the copy's manifest head before reopen.
11. **Offline copy**, `ops/offline-copy/make` and `retire`.
12. **Migration rehearsal**, `ops/migration-rehearsal/run`, `ops/restore-point/mark`, and the CI release-gate check.
13. **Alerts and the card.** A failed run of any kind below raises S41's "failed backup" alert once; the status card query takes the newest finished `drill` row.
14. **Fault fixtures and the recovery suite** in `server/tests/recovery/`, and the nightly CI workflow.
15. **Runbook steps** for five pages, the provider checklist lines, and the FIELD-VERIFICATION rows.

**The monthly drill: steps and what is compared.**

| # | Step | Compared or recorded |
| --- | --- | --- |
| 1 | Choose last night's off-site copy and its manifest | Age under 26 hours, else the run fails with `copy_too_old` |
| 2 | Fetch the object | Its SHA-256 equals the manifest's and the `backup_run` row's |
| 3 | Decrypt with the backup private key, brought by a key holder for the run | Decryption succeeds; the key is never written to disk |
| 4 | Restore into a new restore target | Restore ends without error |
| 5 | Compare with live at the copy's moment (the manifest) | Household count by status, person count, submission count, every table's row count, the highest ledger number and its hash: all equal |
| 6 | Compare with live now | Live's entry at that number has the same hash; live's head is not lower |
| 7 | Verify the restored copy | Every entry hash and link from entry 1; every submission's hash; every audit checkpoint |
| 11 | Rebuild the register from the restored copy's submissions with S43's `tools/register/rebuild --target <restore target> --compare` (Part 16, test 13, monthly; runs after step 7) | 0 differences in `household`, `person` and their history tables, apart from S43's `now_readable` class, which is listed for the technical team and does not fail the drill; the counts go into `backup_run.checks` |
| 8 | Apply the erasure list from write-once storage | 0 personal fields remain for any listed ID, and every listed household is Erased |
| 9 | Record | Seconds per step and in total, each result, who ran it; the status card shows the time and result |
| 10 | Destroy the target | Container and volume gone; the time written to `backup_run` and the audit trail |

The weekly run (activity 7) is steps 4 to 10, not step 11, on that night's plain dump while S03's nightly copy still holds it in its scratch folder, plus the read-back checksum of the stored object (S03 step 6). It needs no private key, because the key is held only by the two key holders (release-and-operations section 7). It therefore proves the dump restores and verifies; decryption with the holders' key is proven monthly.

## Files and modules

- `ops/restore-target/`, `ops/drill/`, `ops/restore/`, `ops/offline-copy/`, `ops/migration-rehearsal/`, `ops/restore-point/`, `ops/timers/` (the timers of the weekly run and the daily `sweep`, installed by S03's `provision`; PA-50), `ops/backup/` (manifest, lock, expiry).
- `ops/runbooks/restore-drill.md`, `restore-point-in-time.md`, `full-rebuild-from-off-site-copy.md`, `monthly-offline-copy.md`, `migration-rehearsal.md` (the Steps and "How recovery is confirmed" parts; S46 finishes each page).
- `server/app/core/ops/` (verification library, `backup_run` writer), `server/migrations/`, `server/tests/recovery/`, `tools/fault-injection/recovery/` (planted faults, beside S43's scripts), the compose file (profile `pitr`), `.github/workflows/recovery-nightly.yml`.

## Database changes

`backup_run` (created in S03; additive changes only):

- `kind` text, allowed values extended to: `nightly_copy`, `restore_verify`, `drill`, `pitr_rehearsal`, `full_rebuild`, `offline_copy`, `offline_copy_retired`, `migration_rehearsal`, `restore_point`, `target_sweep`. S17's kind `restore` (the epoch and last ledger number a restore left) is written by every restore command here, from the manifest or the point-in-time target, before the API or worker starts; S17's `raise-epoch` reads its floor from it.
- New columns: `phase` text (`started`, `finished`); `run_id` uuid shared by the two rows of one run; `duration_seconds` integer; `copy_object_key` text; `manifest_ledger_no` bigint; `manifest_ledger_hash` text; `locked_until` timestamp; `checks` jsonb (check name to pass or fail and the numbers compared, never row content); `target_id` text; `target_destroyed_at` timestamp; `actor_type` text and `actor_id` (system, or a named technical person); `migration_revision` text; `medium_label` text; `failure_code` text.
- Rows are only added: one at the start and one at the end, so a run that dies is visible as a start with no end.
- Index on (`kind`, `phase`, time descending). Data dictionary updated in the same commit.

No phone change.

## API changes

None. No route starts, reads or serves a backup. The status card route of S42 is unchanged.

## UI and UX

None. The status card (S42) shows the drill time and result from `backup_run`.

## Security and privacy

- **The restore target and its life.** An empty PostgreSQL with PostGIS of the live major version, started for one run. On live it runs on the operations host, which is the app server that S03's `provision` sets up (ADR-0054), inside the live account and private network, on an encrypted volume made for the run, listening on a private address only. It has no public address and no DNS name, and no API or worker is ever pointed at it. Test and preview builds talk only to the test host, so they cannot reach it. Its password is random, made for the run and never written. The same script destroys it on every exit path. Its hard limit is 24 hours (engineering default). `sweep` runs after every run and daily, and a leftover writes a failed `target_sweep` row. If the operations host lacks three times the database's size in free space, the runbook's alternative is a provider-made short-lived instance in the same account, under the same rules.
- Live data is never restored to the test or development environment. Every restore script refuses when the source and destination environments differ.
- The backup private key is never on the database host, in the off-site account, in CI for live, or in a log. The decrypted dump exists only on the target's volume.
- After any restore the erasure list is applied before the system reopens (Part 10). `reopen` enforces it.
- Scripts log counts, hashes, durations and IDs. Never row content.
- Every run by a person is an audit entry with actor type "named technical person".

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Lock | Interface, against the stand-in store | Delete and overwrite of a locked copy are refused; a copy whose lock has ended can be removed |
| Drill, clean run | Recovery suite, nightly CI | All eleven steps pass on the 10,000-household set of S43 |
| Drill, planted faults (`tools/fault-injection/recovery/`) | Recovery suite | Copy missing; copy older than 26 hours; one byte changed; wrong key; one household row removed after restore; one ledger entry altered; erasure list unreadable; one register answer changed after restore (S43's `damage-register`, caught by step 11): each fails with its own code |
| Weekly check inside the nightly copy | Recovery suite | Runs after the copy's row is written; with the check made to fail the copy's row stays `verified`; 0 plain dump files remain after a pass and a fail, and after a killed check once `sweep` has run; the worker's run that night makes no second copy |
| Target life | Recovery suite | No target left after a pass, a fail or a killed run; `sweep` finds a planted leftover |
| Erasure after restore | Recovery suite | A family erased after the copy was made is blank and Erased again after step 8, with a new ledger entry of the new epoch, and in no count; a record received after the copy is sent again; `reopen` refuses before it |
| New member and phone after the copy | Recovery suite, headless phone | After a full rebuild and an OTP sign-in, S05 and S24 make the missing rows with the member ID, phone ID and `device_code` the phone holds; every waiting and received household arrives |
| Grants after a restore | Recovery suite | 0 differences from a database migrated from empty; one planted missing grant makes `reopen` refuse |
| Restore to a minute | Recovery suite, profile `pitr` | Head equals the last entry at or before the chosen time; headless phones resend above the floor |
| Full rebuild and fall-back | Recovery suite | Rebuild verifies; a corrupted latest copy is refused and the previous night's is used on the operator's flag |
| Offline copy | Recovery suite | Read-back matches; after four runs three copies remain |
| Migration rehearsal | Recovery suite and the release workflow | A failing migration fails the rehearsal and leaves the main database unchanged |
| Environment guard | Unit | A restore from live into test is refused |
| Privacy | The canary of S30 over all script output | 0 hits |

Fixtures: the synthetic 10,000-household set with every status (S43), seeded; the CI key pair; the fault scripts.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The copy is missing, old, damaged or will not decrypt | The run fails with a code; a failed row; owners alerted; the previous night's copy is tried by the runbook; an extra drill follows the fix (Part 21, failure 6) |
| Counts or hashes differ, or the chain breaks | Fail; treated as an incident the same day (Part 15) |
| The run dies part-way | A start row with no end; `sweep` destroys and reports the leftover target |
| The erasure list cannot be read | Stop. The system does not reopen. |
| A restore moves the ledger head back | The epoch rises and phones resend everything above the floor; nothing is lost that a phone still holds |
| Every copy newer than the secured marker is unusable | Severity 1. Restore the newest usable copy; phones report trimmed records above the floor by ID; those houses, except any on the erasure list, are visited again from the paper tally; owners are told the same day |
| A migration goes wrong on live | Restore to the marked point or fix forward; submissions are never altered (Part 21, failure 14) |
| The operations host runs out of space | The script checks free space first and refuses to start |

## Acceptance criteria

- [A] Lock: 2 of 2 attempts (delete, overwrite) on a locked copy are refused with the store's own administrator credentials, and `backup_run` holds `locked_until` 90 days ahead.
- [A] Expiry: a copy whose lock has ended is removed by the retention job; one whose lock has not ended is not (2 of 2). With every lock ended the newest 7 verified copies stay, and 0 erasure-list or resend-instruction objects are touched (PA-51).
- [A] The monthly drill passes all eleven steps in nightly CI on the 10,000-household set, and the S42 status route returns that run's time and result.
- [A] 8 of 8 planted faults fail the drill with the expected code, and each raises exactly one "failed backup" alert to every owner.
- [A] After 20 runs (clean, failed and killed) `sweep` finds 0 targets; a planted leftover is found and reported in 1 of 1 case.
- [A] Erasure: before step 8 the erased family's fields are present in the restored copy; after it 0 remain and the household is Erased, with a new ledger entry, in no count; `reopen` refuses before it (1 refusal).
- [A] Weekly restore-and-verify runs inside the nightly copy from its schedule on the stand-in, passes, and finishes in under 15 minutes on the 10,000-household set; afterwards 0 plain dump files remain and that night has exactly 1 `nightly_copy` run.
- [A] Restore to a minute on the stand-in: the restored head is the last entry at or before the chosen time; the data lost is 5 minutes or less; the epoch rises by 1; 200 records held by headless phones above the floor arrive again with 0 lost and 0 doubled.
- [A] Full rebuild on the stand-in completes and verifies, with its time recorded; with the latest copy corrupted, the previous night's is used and verifies.
- [A] Offline copy: read-back checksums match; after 4 runs exactly 3 copies remain and 1 `offline_copy_retired` row exists.
- [A] A release that contains a new migration fails the release workflow without a passing `migration_rehearsal` row for that revision; a failing migration leaves the main database's row counts and ledger head unchanged.
- [A] `restore_point` rows hold the ledger head number and hash taken at the mark.
- [A] A restore whose source is live and whose destination is test or development is refused (1 of 1), and the server refuses to start on a `restore_` database (1 of 1).
- [A] The privacy canary finds 0 marked values in the output of every script here.
- [A] The nightly recovery workflow has a nightly schedule and passes when started by hand three times in a row; the runs are linked in Progress notes (as S03; the stage does not wait for three nights).
- [X] The 90-day lock holds in the real second storage account: a delete by an account administrator is refused. Stand-in: the S3-compatible store. Runbook: `first-deploy.md`, backup section. The master plan completes backups (OP1) in its Stage 5; before the pilot, S03's verified nightly copy and S31's restore of a live copy into a restore target are what exists. Gate G2.
- [X] The hosted monthly drill passes all eleven steps on live with a key holder present, and the time shows on the status card. Stand-in: nightly CI. Runbook: `restore-drill.md`. Before the pilot, S31's restore of a live copy into a restore target is the restore drill the plan's Stage 3 asks for. Gate G2, then monthly.
- [X] The provider's restore to a chosen minute into a restore target in the live account loses 5 minutes or less. Stand-in: profile `pitr`. Runbook: `restore-point-in-time.md`. Gate G2.
- [X] A forced failover of the hosted database: the API answers readiness again within 10 minutes (engineering default) and 0 receipted records are missing. Stand-in: the connection-drop test. Gate G2.
- [X] A migration rehearsal on a live restore target passes before the first release that changes tables. Stand-in: the release workflow. Gate G2.
- [F] The second technical person completes a restore alone from the runbook, with the time recorded (Part 18, Stage 5). Gate G2.
- [F] The first monthly offline copy is on a real encrypted drive, held by an owner who holds no key; the hand-over is recorded. Gate G2.
- [A] One member and one phone added after the copy: after a full rebuild and an OTP sign-in (the number invited again), the rows hold the phone's own member ID, phone ID and `device_code`, and all their waiting and received households arrive, 0 stuck (PA-51).
- [A] After a restore, table, column and sequence grants, function owners and triggers equal those of a database migrated from empty (0 differences), checked before `reopen` lets the API start; with one planted difference `reopen` refuses (PA-51).

## Completion conditions

- Every command a runbook page names exists and was run by the recovery suite.
- The provider checklist has lines for: restore to a minute for at least 14 days back (engineering default for "recent weeks"); a lock that an administrator cannot shorten; free space for a restore target.
- Every [F] and [X] row above is in FIELD-VERIFICATION with its runbook step.

## Documentation updates

- `docs/data-dictionary.md`: the `backup_run` changes.
- `ops/runbooks/`: the five pages named above. `ops/provider-checklist.md`. `ops/secrets-inventory.md`: the "prove the pair" step for the backup key.
- The release checklist of S29: a link to the rehearsal and the restore point.
- `.claude/rules/ops.md`: the real commands. `docs/FIELD-VERIFICATION.md`. [release-and-operations.md](../architecture/release-and-operations.md) section 7 if a detail changed.

## Handoff

- **S45** reads `backup_run` by kind for the 26-hour and overdue-drill rules, and adds a heartbeat for the weekly timer.
- **S46** finishes the five runbook pages, writes the page for "both primary and latest backup unusable" on the fall-back built here, and lists the weekly check and the monthly drill with its rebuild step in the routine calendar.
- **S49** adds the export to `offline-copy/make` and export-verify as a drill step. **S51** times the full rebuild at full size. **S54** takes the go-live line "backups running, a restore drill passed, the second technical person proven". **C01** runs the drill on the final state.
- Stand-ins left in place: the S3-compatible store, the CI key pair, the `pitr` profile and the drive folder, each replaced by the first-deploy runbook at gate G1.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosting provider, its standby, restore to a minute and write-once storage |
| D6 | Input with stand-in: the two key holders and the owner who holds the drive |

## Master plan sections implemented

- Part 15: where the data lives; the monthly restore drill; routine (nightly, monthly). Part 9: the backups layer.
- Part 10: changing the database's structure; erasure applied again after a restore. Part 8: a database restored to an earlier point.
- Part 16, test 13 (the restore drill, the point-in-time restore and, monthly, the register rebuild of step 11). Part 21, failures 5, 6 and 14. Part 3, OP1.
- Part 18, Stage 5 items carried: OP1; the scripts for "a timed full rebuild from the off-site copy" (the 4-hour limit at full size is in S51); "the second technical person completes a restore alone"; failure scenarios "the database is corrupted", "a backup is unusable" and "a database change goes wrong".

## Progress notes

- [ ] 1 Restore target
- [ ] 2 Manifest
- [ ] 3 Lock and expiry
- [ ] 4 Verification library
- [ ] 5 Migration
- [ ] 6 Monthly drill
- [ ] 7 Weekly restore-and-verify
- [ ] 8 Restore to a minute
- [ ] 9 Reopen
- [ ] 10 Full rebuild
- [ ] 11 Offline copy
- [ ] 12 Migration rehearsal and restore point
- [ ] 13 Alerts and the card
- [ ] 14 Fault fixtures and suite
- [ ] 15 Runbook steps
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-50, PA-51): new members after a restore, grants check, clean-up floor.
