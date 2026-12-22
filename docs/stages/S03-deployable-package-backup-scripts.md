# S03. Deployable package, production-like stack, backup and restore scripts

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-22. Everything that can be checked without CI passed. Open, because GitHub starts no CI job (PROGRESS, "Waiting for the owner"): A1 and A16, whose tests pass in a session, and A14, two hand-started runs. No environment exists; the four [X] rows wait for gate G1.

## Goal and why it is needed

**Goal.** The server is one container image that runs as the API, the worker and the migration job. A compose stack for local work and CI stands in for a host: PostgreSQL with PostGIS, and an S3-compatible store with object lock for files and for the off-site copy. A nightly-copy script writes an encrypted logical dump with a manifest, reads it back and records the run. A restore-and-verify script restores that copy into an empty database and proves counts, the last ledger number, its hash and the whole chain. A smoke test, a first-deploy runbook, a provider checklist, an access policy and a secrets inventory are written. One command, `provision`, takes a blank Linux server to the running, migrated, smoke-tested system (PA-50). Nothing here claims that a host exists.

**Why.** Part 18 Stage 1 asks for "test and live servers in India, backups on from the first day" and is accepted when "one backup has been restored". Hosting is an input with a stand-in (PA-02, D14), so the scripts are built and proven now and the real step is a runbook (PA-04, PA-16, [ADR-0030](../decisions/0030-deployment-packaging-backups-format-and-the-restore-target.md)). Phones later trim records on the strength of the off-site copy, so the manifest must name exactly what the copy holds ([sync-protocol](../architecture/sync-protocol.md), section 10).

Requirement codes delivered here: OP1 in part (backup and restore scripts, proven on the stand-in; completed in S44); OP4 in part (the deployable package and the first-deploy runbook; monitoring arrives in S30 and S45).

## Scope

**In scope.**
- One image with four commands: `api`, `worker`, `migrate`, `ops`.
- The compose stack and a deploy script that works on it: migrate, replace, smoke, put back.
- The live shape of [ADR-0054](../decisions/0054-one-plain-server-per-environment-and-the-handover-package.md): one plain Linux server per environment, a live compose file, `ops/deploy/provision`, and certificate renewal by a timer (PA-50).
- TLS that ends on a key the team holds: the API serves TLS itself; a script makes the live key and a spare and prints their two public-key hashes.
- `ops/env/` example files for development, test and live, with names only.
- The file-store interface with a local adapter and an S3-compatible adapter.
- The `backup_run` table.
- The nightly off-site copy: dump from an exported snapshot, manifest, encryption to a public key, upload, read-back checksum, `backup_run` row.
- The restore-and-verify script, proven in CI on every change and every night against the stand-in.
- `ops/smoke/` and a `status` command.
- Documents: `ops/provider-checklist.md`, `ops/access-policy.md`, `ops/secrets-inventory.md`, `ops/runbooks/first-deploy.md`.

**Out of scope.**
- Provisioning the hosted test and live environments: a runbook step and [X] rows for gate G1, not part of this stage's TESTED.
- The 90-day write-once lock, the weekly and monthly drills, the restore target's life, restore to a point in time, the monthly offline copy, migration rehearsal: [S44](S44-backups-restore-drills-migration-rehearsal.md).
- Signing and publishing the secured marker from the manifest: [S17](S17-checkins-secured-trim-reconciliation.md). Receipt keys: [S08](S08-sync-route-receipts-projector.md).
- The outside uptime check, job heartbeats and the alert channel: [S30](S30-observability-pilot-readiness.md). Alerts on the copy's age: [S45](S45-monitoring-alerts.md).
- Pinning in the app: [S26](S26-phone-binding-sessions-pinning-inbox.md). Profile photos in the file store: [S25](S25-onboarding-profile-photo-settings.md).
- App builds and the release checklist: [S29](S29-release-build-pipeline.md). The one-page procedures: [S46](S46-procedures-operations-documents.md). The portable export: [S49](S49-portable-export-data-dictionary.md).

## Dependencies and inputs

**Earlier stages.**
- [S02](S02-server-data-foundations.md): the migrations and the bootstrap script; the two logins; `ledger_head`, `ledger_entry`, `submission` and the verifiers `verify_chain` and `verify_submissions`; `job_schedule` and the worker; the audit writer with the `technical` actor; the readiness checks; the helper that appends synthetic submissions.

Reached through S02 (not an extra dependency): S01's typed configuration, health routes, CI and synthetic generator.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| A hosting account in India with managed PostgreSQL, a standby and continuous backup (D14) | The compose stack | G1 |
| A second storage account for the off-site copy | A second bucket on the stand-in store, with its own access key and object lock on | G1 |
| The body that owns the accounts (D2) | Placeholder owner names in the checklist and inventory | G1 |
| Two named key holders and the real backup key pair (D6) | A key pair made inside each CI run and thrown away | G1 |
| The domain and a TLS certificate | A certificate signed in the CI run over a throwaway key; the host name `api.example.org` | G1 |
| Named personal accounts for the technical team | The access policy with roles "technical lead" and "second technical person" | G1 |

## Read first

- [release-and-operations](../architecture/release-and-operations.md), sections 3, 6, 7 and 11. [ADR-0030](../decisions/0030-deployment-packaging-backups-format-and-the-restore-target.md), [ADR-0054](../decisions/0054-one-plain-server-per-environment-and-the-handover-package.md), [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md), [ADR-0019](../decisions/0019-defaults-for-open-decisions-and-stand-ins-for-inputs.md).
- [security](../architecture/security.md), section 7. [sync-protocol](../architecture/sync-protocol.md), section 10. [data-model](../architecture/data-model.md), sections 3 and 9.
- [test-strategy](../architecture/test-strategy.md), section 1 (what [X] means) and the Recovery row of section 2.
- Master plan Part 15 (layers 1 to 3, "also backed up", who is responsible), Part 11 (hosting, file store, deliberately left out), Part 9 (database layer, the technical team, where data sits), Part 19 (environments).
- `.claude/rules/ops.md`, `database.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. **Settings.** Add to the typed configuration, each with its flags: `DATABASE_URL_APP`; `DATABASE_URL_RELEASE` (read by `migrate` only); `FILE_STORE_KIND`, `FILE_STORE_ENDPOINT`, `FILE_STORE_BUCKET`, `FILE_STORE_ACCESS_KEY`, `FILE_STORE_SECRET_KEY`; `OFFSITE_ENDPOINT`, `OFFSITE_BUCKET`, `OFFSITE_ACCESS_KEY`, `OFFSITE_SECRET_KEY`; `BACKUP_PUBLIC_KEY`; `BACKUP_SCRATCH_DIR`; `TLS_KEY_FILE`, `TLS_CERT_FILE`; `DB_POOL_API`, `DB_POOL_WORKER`. Write the three example files with these names and no values.
2. **Image** (`ops/image/Dockerfile`): the pinned Python of ADR-0028, the server installed from its lockfile, the PostgreSQL client tools of the server's major version, and the encryption tool. It runs as a non-root user with a read-only file system apart from the scratch folder. One entry script takes `api`, `worker`, `migrate` or `ops <command>`. No setting has a value inside the image. The tag is the commit; the digest is recorded by CI.
3. **Compose stack** (`ops/compose/compose.yaml`, local and CI only): `db` (PostgreSQL with PostGIS, same major version as ADR-0028, initialised by S02's bootstrap script), `store` (S3-compatible, engineering default MinIO pinned by digest, with a `files` bucket and an `offsite` bucket that has object lock on and a different access key), `migrate`, `api`, `worker`. The last three use the same image digest. `api` and `worker` receive only `DATABASE_URL_APP`.
4. **TLS.** The `api` command serves TLS from `TLS_KEY_FILE` and `TLS_CERT_FILE` and refuses plain connections on test and live. `ops/tls/make-keys` makes the key and a spare and prints the SHA-256 of each public key (the two values the app pins in S26). `ops/tls/renew-check` proves that a new certificate over the same key keeps the same hash.
5. **Deploy script** (`ops/deploy/deploy`), the real deployment for a server, used on the stack and on every host with the compose file it is given (PA-50): take an image digest; run `migrate`; stop if it fails; replace `api` and `worker`; run the smoke test; on failure put the previous digest back. It records both digests. When the failed version added a migration, the old image runs on the newer schema and answers ready (S02).
6. **File-store interface** (`server/app/core/files/`): `put(key, bytes, content_type)`, `get(key)`, `exists(key)`, `link(key, seconds)`. Keys are random IDs made by the server, never a name or a number. The S3-compatible adapter gives links that expire (default 300 seconds, `config` key `files.link_seconds`). The local-folder adapter is for unit tests and gives no links. Add a `file_store` readiness check.
7. **Migration** for `backup_run`, with the data dictionary.
8. **Nightly copy** (`ops <command>` `backup nightly-copy`; code in `server/app/core/ops/backup.py`), by the steps under "The nightly copy".
9. **Restore-and-verify** (`ops restore verify --manifest <key> --private-key-file <path> --target <address>`), by the steps under "Restore and verify".
10. **Schedule.** A `job_schedule` row `backup.nightly_copy`, daily at 01:30 Indian time (engineering default), enabled only when `OFFSITE_BUCKET` is set. The worker job calls the same code as the command.
11. **Status and smoke.** `ops status` prints numbers only: schema revision, ledger head number and epoch, the time of the last audit checkpoint, the last `backup_run` of each kind, pool sizes and the database's connection limit. `ops/smoke/run` calls, from outside, both health routes over TLS, checks every readiness check by name, the standard error shape on an unknown route, and that plain HTTP is refused. Where it is given a database address it also runs `ops status` and fails if the pools plus 5 exceed the connection limit.
12. **CI.** A `stack` job on every change, and the same job on a nightly schedule: build the image, start the stack, deploy, append 500 synthetic submissions and 200 audit rows, run the nightly copy, run restore-and-verify, run the fault cases under Tests, run the smoke test. A scan of the image's layers for secrets.
13. **Documents:** the provider checklist, the access policy, the secrets inventory and the first-deploy runbook, as described under Security and privacy and Documentation updates.
14. **Live server by script** (PA-50).
    - `ops/compose/live.yaml`: `api`, `worker` and `migrate` from one image digest, and no database and no store. `api` and `worker` read one environment file; the release login is in a second, root-only file that `migrate` alone reads.
    - `ops/deploy/provision`, run on a blank Ubuntu LTS server: installs the container runtime; makes the service user; installs the system timers in `ops/timers/` for the scheduled jobs that run outside the worker (certificate renewal now, S44's later); checks the environment file by name; runs S02's bootstrap script when an admin address is given for that one run, and never stores it; then migrate, deploy, smoke. A second run changes nothing.
    - `ops/tls/renew`, run daily by its timer: asks the certificate authority (ACME) for a certificate when there is none yet or under 30 days are left, with the held key, never a new one; runs `renew-check`; the `api` takes it up with no stop. Port 80 answers only the authority's challenge, and only during a renewal. (Engineering defaults.)
    - In CI the blank server is a fresh Ubuntu LTS system inside the job, with the stack's `db` and `store` beside it for the managed ones, and the certificate authority is a local ACME test server (engineering defaults).

**The nightly copy.** Each step either succeeds or ends the run as failed.

| Step | What happens |
| --- | --- |
| 1 | Check the scratch folder has free space for twice the last copy. Open a repeatable-read transaction with the application login and call `pg_export_snapshot()`. |
| 2 | Inside that transaction read the manifest facts: ledger epoch, highest ledger number and its entry hash, the row count of every table, households by status, the schema revision, the server versions. |
| 3 | Run `pg_dump` in custom format with `--snapshot` set to that snapshot, so the dump and the facts describe the same moment. Close the transaction. |
| 4 | Encrypt the dump to `BACKUP_PUBLIC_KEY` (engineering default: `age` with an X25519 recipient). Only the public key is on the host. Compute the SHA-256 of the plain dump and of the encrypted file. |
| 5 | Upload the encrypted file to `OFFSITE_BUCKET` as `nightly/<environment>/<date>/<run id>/dump.pgc.age`. |
| 6 | Read the stored object back in full and compare its SHA-256 with step 4. |
| 7 | Only then write `manifest.json` beside it, read it back and compare. A manifest exists only for a copy that was read back. |
| 8 | Insert the `backup_run` row (`verified` or `failed`). Remove the scratch files on every exit path. |

**The manifest** (`manifest.json`, format version 1): `format_version`; `environment`; `run_id`; `snapshot_at` (server time); `ledger_epoch`; `highest_ledger_no`; `highest_entry_hash`; `row_counts` (every table by name); `households_by_status`; `schema_revision`; `postgres_version`; `postgis_version`; `dump_object_key`; `dump_bytes`; `dump_sha256` (the stored, encrypted object); `plain_sha256`; `encryption` (scheme and the public key's fingerprint); `image_digest`. It holds counts, hashes and versions only.

**Restore and verify.** (1) Refuse unless the manifest's `environment` equals the target's and the target database is empty. (2) Fetch the manifest and the object; compare the object's SHA-256. (3) Decrypt with the private key file given on the command line. (4) Prepare the target with S02's bootstrap script, restore with the release login and no owner mapping, then apply the grants script. (5) Compare every row count and the households by status with the manifest. (6) Compare the highest ledger number and its entry hash. (7) Run `verify_chain` over the whole ledger and `verify_submissions`. (8) As the application login on the restored copy, confirm a DELETE on `submission` is refused. (9) Insert a `restore_verify` row in the source's `backup_run`. (10) Drop the target database.

## Files and modules

- `ops/image/Dockerfile`, `ops/image/entry`, `ops/compose/compose.yaml`, `ops/compose/live.yaml`, `ops/deploy/deploy`, `ops/deploy/provision`, `ops/timers/`, `ops/tls/`, `ops/smoke/run`.
- `ops/env/development.env.example`, `test.env.example`, `live.env.example` (replacing S01's single example file).
- `ops/provider-checklist.md`, `ops/access-policy.md`, `ops/secrets-inventory.md`, `ops/runbooks/first-deploy.md`.
- `server/app/core/files/` (`interface.py`, `local.py`, `s3.py`), `server/app/core/ops/` (`backup.py`, `restore.py`, `status.py`, `cli.py`), `server/app/worker/jobs/nightly_copy.py`, `server/migrations/versions/` (one revision).
- `server/tests/files/`, `server/tests/recovery/`, `.github/workflows/` (the `stack` job and its nightly schedule).

## Database changes

**`backup_run`** (new). Rows are added, one at the end of each run; none is changed or removed.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key; the run ID in object keys and the manifest |
| `kind` | text | `nightly_copy` or `restore_verify` (S44 adds more) |
| `environment` | text | Not null |
| `started_at`, `finished_at` | timestamp with zone | Not null |
| `result` | text | `verified` or `failed` |
| `checksum` | text | SHA-256 of the stored object; null when the run failed before upload |
| `manifest_key` | text | The manifest's object key; null when none was written |
| `detail` | jsonb | Codes and numbers only: the step that failed and its code; for a verified copy the epoch and highest ledger number, as a convenience. The manifest stays the authority. |

- Index on (`kind`, `finished_at` descending). Grants: SELECT and INSERT for the application login.
- New `config` keys: `files.link_seconds` 300; `backup.scratch_factor` 2.
- New `job_schedule` row: `backup.nightly_copy`.

Phone database: none.

## API changes

None. No route starts, lists or serves a backup or a file in this stage. `GET /v1/health/ready` gains the check `file_store`.

## UI and UX

None.

## Security and privacy

- **Keys.** The backup private key is never on the database host, in the image, in the repository or in a CI log; the host holds only the public key. The TLS key and its spare are made by `ops/tls/make-keys`; the spare is held offline by the two key holders. Each environment has its own keys.
- **Logins.** Only the `migrate` command receives the release login. The copy is taken with the application login, which can read and cannot delete.
- **Environments.** Development, test and live. A restore is refused when the copy's environment differs from the target's, so live data can never be restored to test (PA-13). The restore target's full rules are S44's.
- **`ops/access-policy.md`** (Part 9, the technical team): named personal accounts only, no shared sign-in; two-step sign-in on the hosting, storage, domain, SMS, build and store accounts; database access only through a logged route, with the provider's access log switched on; each use of an `ops` command is an audit entry with actor type `technical` and the operator's account name. Each line is a checklist item for G1.
- **`ops/provider-checklist.md`:** region in India for servers, database, file store and copies; the PostgreSQL major version and PostGIS; no superuser needed after the bootstrap step; restore to a point in time; a standby in another zone that loses no committed transaction on failover (otherwise a failover is handled as a restore: the API and worker stay stopped until the ledger epoch is raised, S17); a private network for the database with no public address; encrypted disks; write-once storage in a second account; TLS ending on a key the team holds; the certificate chains of test and live trusted by Android 7.0's system store (API 24, the app's floor), or their root shipped as a trust anchor in the app's network security configuration (engineering default; a chain Android 7.0 does not trust would stop those phones syncing); a connection limit above the two pools plus 5. The checklist also asks whether the host gives a readable standby that accepts read-only queries, and records the answer (the desktop application reads it from S58 where it exists: OQ-38, ADR-0048), and asks that the connection limit leave room for the desk process's two small pools.
- **`ops/secrets-inventory.md`:** one row per secret or account: name, what it is for, where the value lives, the two holders (placeholders until D6), how it is rotated, the stage that creates it. Rows now: the two database logins, the provider admin account, file-store and off-site keys, the backup key pair, the TLS key and spare. Placeholder rows for what later stages create and for the items Part 15 lists as "also backed up": receipt keys (S08), SMS accounts (S05, S24), app signing keys and both store accounts (S29), push credentials (S41), the domain and the hosting account's recovery details.
- **Never log or write to `backup_run`:** row content, a key, an address with a password. Scripts print counts, hashes, durations and IDs.
- **File store.** Private buckets; an anonymous read is refused; links expire in minutes; object keys carry no personal data.

## Tests

Run by pytest inside the `stack` job against the compose stack. Fixtures: `seeded_stack` (500 synthetic submissions and 200 audit rows from S02's helper), `ci_backup_keys` (a key pair made in the run), `tampered_object`, `stale_manifest`.

| Test | Expected |
| --- | --- |
| Image | The three services report the same image digest; the process is not root; the layer scan finds no secret |
| Deploy | Two deploys in a row need no manual step. A deploy whose `migrate` fails leaves the earlier `api` answering 200. A deploy whose smoke test fails puts the earlier digest back, also when it had added a migration: the old image answers readiness 200. |
| Start-up | `api` refuses to start on test and live without a TLS key; `api` started with `DATABASE_URL_RELEASE` set refuses |
| Nightly copy | A `verified` row; the manifest's highest ledger number, hash and counts equal a query made inside the same snapshot; 50 submissions appended while the dump runs are not counted in the manifest and not in the restored copy |
| Read-back | With `tampered_object` (one byte changed in the store between upload and read-back): the run is `failed`, no manifest is written |
| Upload failure | The store is stopped mid-upload: `failed`, scratch files removed, the next run succeeds |
| Restore and verify | Counts, households by status, highest ledger number and hash all equal; `verify_chain` and `verify_submissions` pass; DELETE refused on the copy; the target is dropped |
| Restore faults | Wrong private key: fails at decryption. `stale_manifest` (a count changed): fails at the count comparison. A manifest from another environment: refused before anything is fetched. A non-empty target: refused. |
| File store | Put then get returns the same bytes on both adapters; a link works and stops working after its expiry; an anonymous request is refused; the `offsite` bucket reports object lock on |
| TLS | The smoke test connects over TLS and the served key's hash equals the one `make-keys` printed; `renew-check` shows the same hash for a renewed certificate; plain HTTP is refused |
| Smoke and status | Smoke passes on a healthy stack and fails, naming the check, when the store is stopped; `ops status` prints no row content |
| Hygiene | The CI log of the whole job holds no key and no database password (scan with the run's own secrets as needles) |
| Provision (PA-50) | On the blank system: running, migrated, smoke passed, with no manual step. A second run: same image digest, same containers, same files, 0 changes. A name missing from the environment file: it stops before migrating and names it. |
| Renewal (PA-50) | The timer's unit, started with a certificate near its end, installs a new one from the test authority under steady requests: same key hash, 0 failed requests |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A deployment's migration fails | The script stops; the previous version keeps serving; additive migrations keep the old image working |
| The new version fails its smoke test | The previous image digest is put back and the failure is recorded. If a migration had been applied, the schema stays and the old image is ready on it (PA-51) |
| The nightly copy fails or its checksum differs | Recorded as `failed`, never as done; no manifest; the secured marker (S17) cannot move |
| The run dies before its row is written | No `verified` row exists for that night; S45 alerts on the copy's age |
| The scratch folder is full | The run stops at step 1 with code `no_space` |
| The off-site store is unreachable | `failed` with the step's code; the next night's run is independent |
| Someone points a restore at another environment or a non-empty database | Refused before any data is fetched |
| The host changes its TLS key at renewal | Not allowed: the checklist requires a key the team holds; `renew-check` proves the hash before a certificate is installed |
| A required setting is missing on the host | The server refuses to start and names it (S01) |
| A certificate renewal fails | The old certificate stays in use; the timer tries again the next day; S45 alerts before the end date |

## Acceptance criteria

- [A] CI builds one image, and `api`, `worker` and `migrate` in the stack all run from the same digest as a non-root user.
- [A] Two deploys in a row on the stack pass with 0 manual steps, each ending in a passing smoke test.
- [A] A deploy with a failing migration leaves the previous `api` answering 200 on both health routes; a deploy with a failing smoke test, one that added a migration included, restores the previous digest, and the old image answers readiness 200 on the newer schema (PA-51).
- [A] A nightly copy of the seeded stack ends `verified`; its manifest's highest ledger number, entry hash and every row count equal the values read inside the dump's own snapshot.
- [A] 50 submissions appended during the dump are in neither the manifest's counts nor the restored copy.
- [A] With one byte of the stored object changed, the run is recorded `failed` and 0 manifests are written.
- [A] One backup is restored: restore-and-verify on that copy reports equal counts for every table, the same highest ledger number and hash, a chain that verifies from entry 1, and every submission hash matching. (Plan line "one backup has been restored", on the stand-in.)
- [A] The four restore fault cases (wrong key, changed manifest, other environment, non-empty target) are each refused at the step named.
- [A] On the restored copy a DELETE on `submission` as the application login is refused.
- [A] The file-store tests pass on both adapters; a link stops working after its expiry; an anonymous read is refused.
- [A] The `api` serves TLS on the key made by `make-keys`, refuses plain HTTP, and a renewed certificate on the same key has the same public-key hash.
- [A] `GET /v1/health/ready` lists `file_store`, and answers 503 naming it when the store is stopped.
- [A] The scan finds 0 secrets in the image layers and 0 in the job's log.
- [A] The `stack` job has a nightly schedule, and the scheduled workflow passes when started by hand twice in a row, each run making and restoring a fresh copy; both runs are linked in Progress notes. (The stage does not wait for two nights.)
- [A] The three example files hold names only, and every setting the server declares appears in them (checked by a test).
- [X] Test and live are provisioned by `ops/runbooks/first-deploy.md` against the provider checklist, all in Indian regions, and both answer the health routes over TLS from a phone on mobile data. Proven now by the deploy and smoke tests on the stack. Gate G1.
- [X] On the hosted test environment the nightly copy has run on 2 consecutive nights with `verified` rows, and one copy has been restored and verified there. Proven now on the stack. Gate G1.
- [X] Every line of `ops/access-policy.md` and the custody rows of `ops/secrets-inventory.md` is ticked with a named person. Stand-in: placeholder roles. Gate G1.
- [X] From outside the private network the database port cannot be reached. Stand-in: the checklist line. Gate G1.
- [A] On a blank Linux machine in CI, `ops/deploy/provision` goes from empty to migrated and smoke-tested with 0 manual steps, and a second run changes nothing (PA-50).
- [A] The certificate renewal timer renews against a local test authority on the same key: the public-key hash is unchanged and 0 requests fail (PA-50).

## Completion conditions

- The four documents exist and contain no value of any secret.
- The real commands for the stack, the copy, the restore and the smoke test are in `.claude/rules/ops.md`.
- No document or commit says that an environment exists; the [X] rows are entered in `docs/FIELD-VERIFICATION.md`.
- The encryption tool and the store image chosen are recorded in ADR-0030 as engineering defaults.

## Documentation updates

- `docs/data-dictionary.md`: `backup_run`, the two `config` keys, the schedule row.
- `ops/runbooks/first-deploy.md` (new): a numbered checklist of the steps left to a person (PA-50): 1 the hosting account and a blank server, by the provider checklist; 2 the managed database; 3 the object storage and the second account; 4 the DNS record; 5 the secrets, by name, in the environment files; 6 the SMS provider's low-balance alert; 7 the organisation's named contact for alerts; 8 run `provision`; 9 switch on the nightly copy and run the first restore-and-verify; 10 record each step in `docs/FIELD-VERIFICATION.md`.
- `ops/provider-checklist.md`, `ops/access-policy.md`, `ops/secrets-inventory.md` (new).
- `.claude/rules/ops.md`: commands; the rule that a manifest exists only after read-back. ADR-0030: the tools chosen.
- `docs/FIELD-VERIFICATION.md`: the four [X] rows. No OpenAPI change beyond the readiness check name; no screen-map change.

## Handoff

- **S09** receives the stack that its fault harness and Phase 1 acceptance run against, and the proven restore for the plan's "one backup has been restored".
- **S17** receives verified `backup_run` rows and manifests; it signs the secured marker only from a manifest, and adds the epoch and resend rules. Until a real off-site store exists the marker stays at zero on live.
- **S25** receives the file-store interface and the `files` bucket. **S26** receives the two public-key hashes and `renew-check`.
- **S29** and **S30** receive the stack, the inventory and the access policy. **S31** receives the deploy script and smoke test for its restore drill and pilot build.
- **S44** receives the copy and restore scripts, `backup_run`, the `offsite` bucket with object lock, and the checklist; it adds the lock, the drills and the restore target, adds its timers to `ops/timers/`, raises the manifest to `format_version` 2 with two more fields (readers accept 1), and on the weekly night starts this nightly copy from a host timer so the weekly check runs on the plain dump before it is deleted. **S46** finishes the runbook pages and rotation steps. **S58** adds the desk process to `live.yaml`, `provision` and the checklist, and **S70** proves them for every process (PA-50).
- **Stand-ins left in place:** the compose stack for hosting (D14, G1); CI-made backup and TLS keys (real keys and holders at G1, D6); placeholder holders in the inventory (G1); the second bucket for the second account (G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the compose stack; the provider is chosen against the checklist before G1 |
| D2 | Input with stand-in: placeholder account owners; needed at G1 |
| D6 | Input with stand-in: placeholder key holders and technical people; needed at G1 |

## Master plan sections implemented

- Part 18, Stage 1: "test and live servers in India, backups on from the first day"; "one backup has been restored".
- Part 15: layers 2 and 3 as scripts and checklist lines; "also backed up, because losing them stops the project"; the first restore.
- Part 11: hosting; the file store; "deliberately left out" (no orchestrator, PA-16).
- Part 9: database layer (private network, encrypted disks); backups layer (a key kept apart from the database, held by two people); the technical team (named accounts, a logged route); where data sits.
- Part 19: environments. Part 16: test 13 (the restore, on the stand-in).

## Progress notes

- [x] 1 Settings and example files
- [x] 2 Image
- [x] 3 Compose stack
- [x] 4 TLS key, spare and renew check
- [x] 5 Deploy script
- [x] 6 File-store interface and adapters
- [x] 7 Migration for `backup_run`
- [x] 8 Nightly copy
- [x] 9 Restore-and-verify
- [x] 10 Schedule and worker job
- [x] 11 Status and smoke
- [x] 12 CI `stack` job and nightly schedule
- [x] 13 Documents
- [x] 14 Live compose file, `provision`, certificate renewal
- [x] tests written and run; actual results recorded below
- [x] each [A] criterion checked and its result recorded (A1, A14 and A16 wait for CI)
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION (FV-S03-01 to 04)
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. All run in a session on a clean clone of 766aa5d: the server suite, 278 passed; `tools/checks/stack-tests`, 42 and 9 passed in 2 minutes 22 seconds; 0 failed, 0 skipped. `open` waits for CI.

- A1 | open | In a session, not CI: one image, read from the resolved compose file for all three services and from the running `api` and `worker`; user 10001; the root folder read-only | `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A2 | pass | Another image, then the first one again: 2 of 2 deployments end in a passing smoke test, 0 manual steps | `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A3 | pass | The failing migration replaced nothing: the same containers answer and the smoke test passes. The failing smoke test, with a migration added: the earlier digest is back and the whole smoke test passes at schema 9999, which it does not know | `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A4 | pass | Highest ledger number, entry hash, every row count and the households by status equal those counted in a database made from the dump | `uv run pytest tests/recovery` | 766aa5d | none | 2026-12-22
- A5 | pass | 25 appended just before the dump and 25 beside it: the manifest and the restored copy hold 20, the source 70. On the stack 50 more while 500 are copied | `uv run pytest tests/recovery`; `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A6 | pass | `failed`, step `read_back`, code `checksum_differs`; 0 manifests | `uv run pytest tests/recovery` | 766aa5d | none | 2026-12-22
- A7 | pass | `verified`: counts of every table, the highest number and hash, the chain from entry 1 and every submission hash; the target is gone. Also with an admin that is no superuser | `uv run pytest tests/recovery`; `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A8 | pass | 4 of 4: wrong key at `decrypt`, changed manifest at `counts` or `ledger_head`, other environment and non-empty target at `target` | `uv run pytest tests/recovery` | 766aa5d | none | 2026-12-22
- A9 | pass | Refused to `census_app`; a copy whose login may delete fails at the step `rights` | `uv run pytest tests/recovery` | 766aa5d | none | 2026-12-22
- A10 | pass | Both adapters; a link of 2 seconds answers 403 after 3; an address without a signature answers 403, bucket and object | `uv run pytest tests/files` | 766aa5d | none | 2026-12-22
- A11 | pass | The served key has the hash that `make-keys` wrote; no answer without TLS; the renewed certificate has the same hash | `uv run pytest --numprocesses 0 tests/stack`; `uv run pytest tests/blank` | 766aa5d | none | 2026-12-22
- A12 | pass | 503 naming `file_store` with the store stopped; ready again after its start | `uv run pytest --numprocesses 0 tests/stack` | 766aa5d | none | 2026-12-22
- A13 | pass | 0 in the image layers; 0 of 22 secrets in the 54 lines of the job and the 291 of the containers | `tools/checks/stack-tests` | 766aa5d | none | 2026-12-22
- A14 | open | The schedule stands in `ci.yml`, nightly. GitHub starts no job, and runs a schedule only from the default branch | `.github/workflows/ci.yml` | 766aa5d | none | 2026-12-22
- A15 | pass | 3 files, names only; every declared setting stands in each | `uv run pytest tests/core/test_example_environment.py` | 766aa5d | none | 2026-12-22
- A16 | open | In a session, not CI: a blank Ubuntu 26.04 system to migrated and smoke-tested, 0 manual steps; the second run says 0 changes | `uv run pytest tests/blank` | 766aa5d | none | 2026-12-22
- A17 | pass | The renewal against the test authority while more than 100 requests are made: 0 fail, the hash is unchanged | `uv run pytest tests/blank` | 766aa5d | none | 2026-12-22

Engineering choices made here, each open to change:

- `GET /v1/health/ready` names the failed checks in `error.fields` of its 503 (`path` is the check, `reason` is `check_failed`). A test of S02 had wanted no name in the answer; no document asked for that, and the criterion here asks for the name, so the test now requires it.
- `FILE_STORE_BUCKET` is a folder when `FILE_STORE_KIND` is `local`, and `local` is refused outside development.
- `IMAGE_DIGEST` is one more setting than activity 1 lists; the deploy script writes it, and the manifest carries it.
- Two revisions instead of one: 0004 makes `backup_run`; 0005 gives `census_app` SELECT on sequences, which `pg_dump` needs. 0004 was already pushed, so it stays as it is.
- The stand-in store is Versity's S3 gateway, not MinIO, whose image can no longer be pulled (ADR-0030).
- The stack's settings and throwaway keys lie outside the repository folder, in `~/.cache/communitycensus-stack/`, because the secret scan found them inside it.
- The copy holds the schemas owned by a `census_` role. The PostGIS image brings others, and a provider may too.
- The restore's target password comes from `PGPASSWORD`, never from the command line. `ops/backup/restore-verify` (not in the file list above) is the one command a key holder runs; it keeps the private key in memory only.
- `provision` takes Docker and certbot from Ubuntu's own packages, so that Ubuntu's security updates cover them. CI proves it on Ubuntu 26.04.
- The bootstrap step lets a provider's admin switch to `census_app`, because the restore check looks at the copy as that login. A test runs the whole way with an admin that is no superuser. It also found that a provider's own extensions made an empty target look full.

Session log (newest first):

- 2026-12-22: built, activities 1 to 14, in the order 1, 2, 4, 6, 7, 3, 5, 8 to 12, 14, 13.
- 2026-12-22: sign-off review (PA-50, PA-51): live compose file, `provision`, renewal timer, first-deploy checklist, rollback after a migration.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): no update signing key in the secrets inventory.
