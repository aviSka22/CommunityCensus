# S08. Server sync route, signed receipts and the register projector

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**TESTED** 2026-12-23. All 15 [A] criteria pass; `ci.yml` run 51297229059 and `phone.yml` run 51297229024 are green with every job on 56edfd8, and nothing of this stage changed after it. The nightly run of the same suites waits for the default branch (PROGRESS, "Waiting for the owner").

## Goal and why it is needed

**Goal.** `POST /v1/sync/batch` takes up to 20 records from a phone and handles each in its own transaction: it hashes the bytes it received, stores the submission and its ledger entry, runs projector version 1 inside a savepoint to write the register and history rows, commits, and only then returns an Ed25519-signed receipt. A repeat returns the same receipt. A record that arrives on the upload credential alone (after an expired session, for example), from a switched-off member or a locked owner or from a phone that is no longer bound is stored, receipted and held (PA-34). Nothing is refused for its content.

**Why.** "What counts as a successful sync" (Part 8): the server hashes the exact bytes, commits submission and ledger entry in one transaction, and only then issues a signed receipt. The register is built from stored submissions and must be rebuildable by the same function (Part 10; [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md)). Sending twice must be harmless (SY6). The plan's promise that a switched-off phone can still upload needs the credential's route (PA-19).

Requirement codes delivered here: SY5 and SY6 (server side), QL1 in part (every arrival adds a version row; S43 gives the proof).

## Scope

**In scope.**
- The route exactly as [sync-protocol.md](../architecture/sync-protocol.md) section 4: per-item transactions, the five steps, the four answers, one answer per item in order.
- The device-upload caller resolver (S02's hook): a live session or the upload credential.
- Receipt signing (security section 7): the signed text, key IDs, per-environment keys, the spare, a key-pair tool, shared test vectors.
- `receipt_log`, `household_version`, `person_version`; two arrival columns on `submission`; `flags` and `at_home` on `household`.
- Projector version 1 for byte format 1 (S06) into `household`, `person` and the version tables, inside a savepoint; failure holds the household as `unreadable`.
- The hold rules skeleton of sync-protocol section 7; `after_close` reserved.
- The erasure-list check hook, answering "not erased" until S39.
- The `already_held` alert rule, recorded as an audit entry.
- The CI smoke load at the level of test-strategy section 4.

**Out of scope.**
- The phone sender, receipt checks on the phone, fault switches, request fixtures: [S09](S09-sender-fault-harness-phase1.md).
- The form-version check in the projector: [S10](S10-versioned-form-definitions.md). Register columns for byte values that have none yet: consent time and notice version (S13); location reason and time (S15); any Part 7 answer that S12's check finds without one (S12).
- `POST /v1/sync/checkin`, the secured marker, resend instructions, reconciliation: [S17](S17-checkins-secured-trim-reconciliation.md). Gzip from the phone, adaptive batches: [S16](S16-full-sync-engine.md) (the server accepts gzip now).
- Permission rows for the route: S22 and S23. The held list for leaders: S27; release: S38. Alert delivery to the technical team: S30, S45.
- The erasure list and function: S39. The register rebuild from zero: S43. Full load test: S51.

## Dependencies and inputs

**Earlier stages.**
- [S02](S02-server-data-foundations.md): `submission`, `household`, `person`, the ledger service and `submission.received`, the append-only triggers and the erasure exception, the route registry and the closed device-upload resolver, the audit writer, `config`, the data dictionary check.
- [S05](S05-welcome-otp-sessions.md): `member.state`, `member.frozen`, `member.former_ids`, `device.binding_state`, `device.upload_credential_hash`, the session read, the member-entry script, the state answer codes.
- [S06](S06-encrypted-store-record-bytes.md): byte format 1 (its decision record, JSON schema and test vectors), from which the projector is written.

Reached through them: S01 (OpenAPI snapshot and contract check, error shape, `server` CI job, synthetic generator).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Live receipt key pair and offline spare held by two named people (D6) | Key pairs made by `tools/keys/receipt-keypair` inside each CI run and on each developer's stack; [X] row at G1 |
| The host's secret store (D14) | The environment file of the local stack (names in `ops/env/`) |
| Real devices and members | Synthetic members and devices from `tools/people/add-member` and the load fixture |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 1, 2 (bytes), 4, 5, 7, 9 and 12. [security.md](../architecture/security.md) sections 4 and 7. [data-model.md](../architecture/data-model.md) sections 2 to 5.
- [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md), [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md), [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), and S06's record byte format decision record.
- [test-strategy.md](../architecture/test-strategy.md) sections 2 and 4 (smoke-load level). `.claude/rules/offline-sync.md`, `database.md`, `server-api.md`, `privacy-and-data.md`.
- Master plan Part 8 ("What counts as a successful sync", "How sending works", failure cases), Part 10 (register, history, life of a record).

## Implementation activities

1. **Migration**: `receipt_log`, `household_version`, `person_version`, the two `submission` columns, the two `household` columns, triggers and grants, `config` rows; data dictionary.
2. **Format 1 reader** `server/app/modules/sync/format1.py`: parse and validate the bytes against S06's schema; a Python writer for tests in `tools/synthetic/format1.py`. Both pass all of S06's vectors byte for byte.
3. **Projector version 1** `server/app/modules/sync/projector/v1.py`: a pure function from (submission row, parsed bytes) to household, person and version rows. A registry keyed by byte-format version; an unknown format raises.
4. **Receipt signer** `server/app/modules/sync/receipts.py`: the signed text below, Ed25519 by the `cryptography` library (recorded in ADR-0028), key ID, `sign_text` reused by S17 for markers. `tools/keys/receipt-keypair` prints a new pair: the private half to a file the operator names, the public half and key ID to the screen.
5. **Key settings**: `RECEIPT_SIGNING_KEY` (secret, base64 of the 32-byte seed). Start is refused when it is missing, and on live when its public key is the published RFC 8032 test key or one listed in `data/reference/receipt/test-public-keys.json`.
6. **Device-upload resolver**: a valid access token whose session is live, member active and unfrozen and device bound gives mode `session`; otherwise a valid `X-Upload-Credential` gives mode `credential` with that device's member; otherwise the session's state answer, or 401 `sign_in_required`. It writes nothing to the device row on a request (PA-29, PA-32): the versions are set at sign-in (S05) and reported at each check-in (S17).
7. **Batch handler** in `server/app/modules/sync/batch.py`, by the order under API changes.
8. **Hold rules** `server/app/modules/sync/holds.py`: a function of the caller and its state at arrival, returning a reason or none, in this order: `not_bound_phone` (first, so a lost or replaced phone's households always wait for a leader, even when the member is also off: PA-44), `member_inactive` (switched off, or a locked owner, which is S05's `member.frozen`: PA-34, PA-45), `no_live_sign_in` (the credential alone, as after an expired session). `unreadable` comes from the projector; `after_close` is reserved and never returned.
9. **Erasure hook** `server/app/modules/sync/erasure_hook.py`: `erased_receipt(record_id)` returns none until S39 provides the list.
10. **Vectors**: `data/reference/receipt/` with `README.md` (the signed text), `vectors.json` (receipts signed with the RFC 8032 test key: good ones, and ones with a wrong hash, ID, key and signature), `test-public-keys.json`. S09 checks them in TypeScript.
11. **Smoke load** `tools/load/` (Locust, using `tools/synthetic/format1.py` to make records) and a CI job `load-smoke`.
12. **Tests and documents.**

## Files and modules

- `server/app/modules/sync/` (`routes.py`, `batch.py`, `format1.py`, `projector/`, `receipts.py`, `holds.py`, `erasure_hook.py`, `resolver.py`), `server/migrations/versions/` (one revision), `server/tests/sync/`.
- `tools/keys/receipt-keypair`, `tools/synthetic/format1.py`, `tools/load/locustfile.py`; `data/reference/receipt/`; `.github/workflows/ci.yml` (job `load-smoke`).

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `submission` (adds) | `auth_mode` text `session` or `credential`, not null for new rows; `arrival_hold_reason` text, null | Set at insert, never changed. They make the projector's input complete, so a rebuild gives the same rows. |
| `household` (adds) | `flags` text array, not null, default empty (the byte format's sorted flag codes, as received); `at_home` boolean, null when the bytes hold none (true when the answer to "Where are you meeting this family?" is their home; PA-39) | Written only by the projector, like the rest of the row (S02). S02 grants UPDATE on the table. |
| `receipt_log` (new) | `id` big integer identity; `record_id` uuid, unique; `rev` integer; `payload_hash` text; `ledger_no` big integer, unique; `ledger_epoch` integer; `server_time` timestamp; `key_id` text; `signature` text (base64); `answer` text `received` or `held`; `hold_reason` text, null; `member_id`, `device_id` uuid; `issued_at` timestamp | Append-only by grants and trigger. One row per submission. |
| `household_version` (new) | `household_id` uuid; `version` integer; primary key on both; `ledger_no` big integer; `event_type` text; `at` timestamp; `data` jsonb (the household row as written, by column) | Append-only. The erasure function may blank personal keys in `data` (same exception as `submission`, used from S39). |
| `person_version` (new) | `person_id` uuid; `version` integer; primary key on both; `household_id` uuid; `ledger_no`, `event_type`, `at`, `data` as above | As `household_version` |

- Indexes: `receipt_log (device_id, issued_at)`, `household_version (ledger_no)`, `person_version (household_id)`.
- Grants to `census_app`: SELECT and INSERT only on the three new tables.
- `config` rows: `sync_max_items` 20, `sync_max_item_bytes` 262144, `sync_lock_wait_ms` 5000, `sync_busy_retry_seconds` 30.

**Projector version 1 mapping** (format 1 codes from S06 to S02 columns). `household`: `id` record ID; `reference`; `status` `active`, or `held` with `hold_reason`; `version` 1; the four place IDs; `sub_community`, `sub_community_other`, `head_name`, `mobile`; `ration_card` to `ration_card_type`, `income_band`, `house_ownership` to `house_tenure`, `house_type`, `land` to `land_band`; `location` from whole microdegrees to a PostGIS point (SRID 4326) and `location_accuracy`, or null with a reason; `collected_by` and `device_id` from the submission; `collected_at` from `saved_at`; `received_at`; `consent_contact` yes to true; `flags` as received; `at_home` yes to true and no to false; `respondent_person_id`; `form_version`; `added_answers` holds answers under codes that are not core codes; `ledger_no`. `person`: one row per entry of `persons`, `position` from 1 in list order, the member codes to S02's columns of the same name (`name`, `relation`, `gender`, `lives_where`, `marital_status`, `education`, `studying`, `study_class`, `work`), `birth` to `birth_date` or `age_stated`, `own_mobile` to `mobile`. Every written row gets version 1 and a version row with event type `submission.received`. `consent_count` must be `yes`; anything else is unreadable. Values with no column yet (the consent time and notice version, the location reason and time) stay only in the stored bytes; S13 and S15 add those columns and the rebuild fills them.

Phone database: none.

## API changes

**`POST /v1/sync/batch`**. Class `device-upload`. Repeat rule `natural`: the household ID is the key, and a repeat answers `already_held` with the stored receipt. Audit `none` for stored records, because each is a ledger entry with its member as actor; the cases below are audited. Body JSON, `Content-Encoding: gzip` accepted (decompressed size limited to 6 MB).

- **Headers**: `Authorization: Bearer <access token>` and/or `X-Upload-Credential`; the S01 client headers.
- **Request**: `items[]` (1 to 20), each `record_id` (uuid), `rev` (integer from 1), `payload_hash` (64 lower-case hex), `payload` (base64 of the bytes). More than 20, or a malformed list: 422 `invalid_request`, nothing handled.
- **Answer** 200: `server_time`; `items[]` in request order, each `record_id`, `answer` (`received`, `held`, `already_held`, `try_later`), `reason` (for `held` and `try_later`), `receipt` (for the first three), `original_answer` and `hold_reason` (for `already_held`, from `receipt_log`, and only to the member who sent the first copy; PA-55), `retry_after_seconds` (for `try_later`).
- **Receipt**: `record_id`, `rev`, `payload_hash`, `ledger_no`, `ledger_epoch`, `server_time`, `key_id`, `signature`.
- **Request errors**: 401 `sign_in_required`; 403 the state answers of S05 when only a refused session was sent; 413 `too_large`; 422 `invalid_request`.

**Each item, in its own transaction** (sync-protocol section 4):
1. Decode; an item over `sync_max_item_bytes`: `try_later(too_large)`. Hash the decoded bytes; a different hash: `try_later(hash_mismatch)`, audit `sync.hash_mismatch`, nothing stored.
2. `erased_receipt(record_id)` returns a receipt: answer `received` with it; nothing stored.
3. A submission with this `record_id` exists: `already_held` with the logged receipt. Audit `sync.already_held_alert` when the device differs from the first, or `rev` is lower, or `rev` is equal with a different hash. An exact repeat raises nothing.
4. The bytes name a `member_id` that is neither the caller's nor in the caller's `former_ids`, or a `device_id` other than the caller's: `try_later(sign_in)`, audit `sync.identity_mismatch`, nothing stored. The phone sends each member's records under that member's own session or credential. A record under a former ID (a member entered again after a restore, S05; PA-51) is stored with the caller's present ID in `submission.member_id`; its bytes are unchanged.
5. Otherwise: parse and project in memory (slow work first); decide the hold reason; append the ledger entry (`submission.received`, subject the record ID, content hash the payload hash, actor the member) under the head-row lock, which S02's service takes after the audit lock (lock order, PA-35); insert the submission with that ledger number; SAVEPOINT; write the register and version rows; on any projector error roll back to the savepoint and write a household row with only its ID, `status` `held`, `hold_reason` `unreadable`, collector, device, times and ledger number, plus its version row, and audit `sync.unreadable`; build and sign the receipt; insert `receipt_log`; COMMIT. The answer leaves the server only after COMMIT has returned.
6. A unique-key clash on `record_id` at insert (two requests at once): roll back and answer as step 3. A lock wait over `sync_lock_wait_ms`: `try_later(busy)` with `retry_after_seconds` from `sync_busy_retry_seconds`, which S16's next run waits for.

**The signed text, version 1** (engineering default; also in `data/reference/receipt/README.md`): UTF-8 lines joined by a line feed, no final line feed: `census-receipt-v1`, `record_id` (lower case with hyphens), `rev`, `payload_hash`, `ledger_no`, `ledger_epoch` (decimal), `server_time` (UTC `YYYY-MM-DDTHH:MM:SS.ffffffZ`), `key_id`. The signature is Ed25519 over those bytes, in standard base64. `key_id` is the first 16 lower-case hex characters of the SHA-256 of the raw 32-byte public key. The held answer is not inside the signed text: it changes only the member's label, never whether a record is sent.

## UI and UX

None.

## Security and privacy

- Enforce: the upload credential is accepted here and by S17's check-in only; it reads nothing. A request with neither a valid session nor a valid credential stores nothing.
- Enforce: a stored submission is never changed; register rows change only through the projector; the private key lives only in the secret store and is never logged or returned.
- Never log: the payload, the decoded bytes, a token or the credential. Logs carry the record ID, the answer and milliseconds.
- Audit: hash mismatch, identity mismatch, the `already_held` alert, unreadable. IDs and codes only.

## Tests

All pytest against a real PostgreSQL with PostGIS. Fixtures: `sync_world` (5 synthetic members, each with a bound device, a session and a credential), `format1_records(n, seed)`, the CI key pair and spare.

| Test | Expected |
| --- | --- |
| Good item | `received`; one submission, one ledger entry, one receipt row, one household and its version row; the receipt verifies with the public key |
| Repeat | The same batch twice: the second answers `already_held` with byte-identical receipts; counts unchanged |
| Lost reply | Commit, discard the answer, resend: `already_held`, same receipt |
| `already_held` alert cases | Exact repeat: no audit. Higher rev: no audit. Lower rev, equal rev with another hash, another device: 1 audit each |
| Hash mismatch, too large | `try_later` with the reason; nothing stored |
| Atomic items | 20 items, item 7 with a bad hash: 19 stored, 1 `try_later`, answers in order |
| Projector failure | Bytes that parse but break the mapping, and bytes that do not parse: stored, receipted, `held(unreadable)`, audited |
| Holds | Session: `received`. Credential alone: `held(no_live_sign_in)`. Switched-off member on credential: `held(member_inactive)`. Replaced device on credential: `held(not_bound_phone)`. A locked owner's (`frozen`) session refused, credential accepted, `held(member_inactive)`. Expired session, credential: `held(no_live_sign_in)` |
| Lock order | 10 writers with audited items (hash mismatch, unreadable) while the audit checkpoint runs every second, 5 minutes: 0 deadlocks |
| Identity mismatch | Bytes naming another member: `try_later(sign_in)`, nothing stored. Bytes naming the caller's former ID: `received`, collected by the caller |
| Erasure hook | A fake list holding the ID: `received` with the stored receipt, nothing new |
| Concurrency | 10 requests with the same record at once: 1 submission, 10 identical receipts; 10 writers of 1,000 records each: the chain verifies with no gap |
| Projector | All S06 vectors project to the expected rows, `flags`, `at_home`, `studying` and `study_class` included; the same input twice gives equal rows (pure) |
| Receipt vectors | `vectors.json` regenerates identically; a receipt signed with the spare verifies by its key ID |
| Key guard | Live start refused with no key and with a test key |
| Auth | Anonymous 401; an expired session with no credential 401; the credential on a `member` fixture route refused |
| Smoke load | Locust, 50 synthetic devices, batches of 20: 20 records a second for 2 minutes with 0 errors; then the rate is raised step by step and the highest one reached is recorded, not gated (PA-49) |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| The server fails before COMMIT | Nothing stored, no number used, no answer; the phone sends again |
| The server commits and the reply is lost | The next send gets `already_held` with the same receipt |
| The projector fails | The submission, ledger entry and receipt stand; the household is held `unreadable` |
| One item of 20 is bad | That item gets its own answer; the other 19 are stored |
| The same ID arrives from another phone | The first copy stands; `already_held`; an alert entry |
| The ledger lock is slow | `try_later(busy)` with `retry_after_seconds` for that item; the rest go on |
| The session has expired, or the member is switched off or is a locked owner | The phone sends on the credential; stored, receipted, held (PA-34) |
| The receipt key is missing | The server does not start |

## Acceptance criteria

- [A] A good item is answered `received` with a receipt that verifies against the environment's public key, and the database then holds exactly 1 submission, 1 ledger entry, 1 receipt row, 1 household and 1 household version for it.
- [A] Sending the same batch of 20 twice gives 20 byte-identical receipts and 0 new rows on the second send.
- [A] A batch of 20 with one bad hash stores 19 and answers each item in order.
- [A] A projector failure on 1 item leaves its submission, ledger entry and receipt in place and the household held `unreadable`; 0 items are refused for content.
- [A] The four hold cases give `received`, `held(no_live_sign_in)`, `held(member_inactive)` and `held(not_bound_phone)` (4 of 4), each with a signed receipt.
- [A] The `already_held` alert is written for the 3 alert cases and for 0 exact repeats.
- [A] 10 concurrent sends of one record give 1 submission; 10,000 records from 10 writers leave a chain with 0 gaps that `verify_chain` accepts.
- [A] Projector version 1 maps every S06 vector to the expected rows, and running it twice on the same input gives equal rows.
- [A] The receipt vectors regenerate byte for byte, and a receipt signed with the spare key verifies by its key ID.
- [A] The live server refuses to start without a receipt key or with a test key (2 of 2).
- [A] Smoke load in CI: 20 records a second for 2 minutes, 0 errors, 95 in 100 answers under 1 second; the highest rate reached is recorded and not gated (PA-49).
- [A] The route is in the registry as `device-upload` and in the OpenAPI snapshot; its interface tests cover good, bad and repeat input.
- [X] The live receipt key pair is made, its private half is in the host's secret store, and the spare's private half is held offline by two named people (CI keys stand in now; G1).
- [A] On the credential, a locked owner's (`frozen`) 20 records answer `held(member_inactive)` and an expired session's 20 records answer `held(no_live_sign_in)` (40 of 40), each with a signed receipt (PA-34, PA-45).
- [A] 10 writers sending audited items while the audit checkpoint runs every second for 5 minutes cause 0 deadlocks, and the chain verifies (PA-35).
- [A] Bytes naming a former ID of the caller are `received` and collected by the caller's present ID; bytes naming any other member are `try_later(sign_in)` with nothing stored (2 of 2; PA-51). A `try_later(busy)` item carries `retry_after_seconds`.

## Completion conditions

- The signed text and the vectors are written down so that S09 can check a receipt from the vectors alone.
- No code outside the projector writes `household` or `person` (a CI search).
- The device-upload resolver is no longer closed; S02's closed stand-in is removed.

## Documentation updates

- `docs/data-dictionary.md`: the three tables, the two `submission` columns and the two `household` columns, the mapping of projector version 1, the `config` rows.
- `server/openapi/v1.json`: the route, its answers and codes. ADR-0028: the Ed25519 library and Locust. ADR-0022: the signed text and key-ID rule under "What follows from it".
- `.claude/rules/offline-sync.md`: the item order and the rule "sign inside, answer after COMMIT". `ops/secrets-inventory.md`: `RECEIPT_SIGNING_KEY` and the spare, holders as placeholders. `docs/FIELD-VERIFICATION.md`: the [X] row.

## Handoff

- **S09** receives the route, the receipt vectors and public keys, and the hook points for its fault switches in `batch.py`.
- **S10** adds the form-version check to the projector. **S13 and S15** add register columns and mappings (S12 only where its check finds a gap); the rebuild fills them.
- **S16** completes the engine against this route. **S17** receives `sign_text`, `receipt_log` for reconciliation and the resolver for check-in.
- **S22, S23** receive the route as `device-upload` for `household.enrol`. **S27, S38** receive held households. **S30, S45** turn the audit entries `sync.unreadable` and `sync.already_held_alert` into alerts. **S39** fills the erasure hook. **S43** reruns the projector from zero. **S51** runs the full load.
- Stand-ins left in place: CI and developer key pairs (G1); the erasure hook answering "not erased" (S39).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: the two people who hold the spare key; CI-made pairs until G1 |
| D14 | Input with stand-in: the host's secret store; the local environment file until G1 |
| OQ-18 | Default adopted: only the member's or phone's state, or an unreadable record, holds a record (sync-protocol section 7) |

## Master plan sections implemented

- Part 8: "What counts as a successful sync" (server half); "How sending works" (batches, partial failure, sent twice, accept and flag); failure cases: server commits but reply lost, same batch twice, switched-off member's uploads held.
- Part 10: submissions as received, ledger, register built from submissions, history versions; life of a record (Held). Part 9: sessions (the upload credential). Part 16: test 2, the smoke level of test 8.
- Part 3: SY5, SY6, QL1 (part). Part 18, Stage 1: "Save, send and verified receipt" (server); "Submissions and ledger on the server".

## Progress notes

- [x] 1 Migration
- [x] 2 Format 1 reader and test writer
- [x] 3 Projector version 1
- [x] 4 Receipt signer and key tool
- [x] 5 Key settings and guard
- [x] 6 Device-upload resolver
- [x] 7 Batch handler
- [x] 8 Hold rules
- [x] 9 Erasure hook
- [x] 10 Receipt vectors
- [x] 11 Smoke load and CI job
- [x] 12 Tests and documents
- [x] tests written and run; actual results recorded below
- [x] each [A] criterion checked and its result recorded
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. The tests are in `server/tests/sync` unless a path says otherwise; run in a session with `uv run --locked pytest`, and the whole suite with them: 829 tests of the server and `tools/`, 0 failed, 0 skipped, and the container stack's checks. A7 and A14 were run at their full size on a13739d. All seven jobs of `ci.yml` are green on a13739d (run 51149152517).

- A1 | pass | 1 row in each of the five tables, the signature good with the public key | `test_batch.py -k good_record` | 82b5d67 | none | 2026-12-22
- A2 | pass | 20 of 20 receipts identical byte for byte, 0 new rows | `test_batch.py -k very_same_receipts` | 82b5d67 | none | 2026-12-22
- A3 | pass | 19 stored, 1 `try_later(hash_mismatch)`, 20 answers in order | `test_batch.py -k 19_nothing` | 82b5d67 | none | 2026-12-22
- A4 | pass | Submission, ledger entry and receipt stay, the household held `unreadable`; 0 refused for content. In the review 2,946 odd records were each stored once with a receipt | `test_batch.py test_failures.py` | 82b5d67 | none | 2026-12-22
- A5 | pass | 4 of 4, in 7 cases, each signed | `test_who_sends.py -k why_it_is_held` | 82b5d67 | none | 2026-12-22
- A6 | pass | 3 of 3 alert cases, 0 for exact repeats | `test_batch.py -k first_copy_stands` | 82b5d67 | none | 2026-12-22
- A7 | pass | 1 submission and 10 identical receipts; 10,000 records from 10 writers in 133 seconds on a busy machine, 0 gaps, and `verify_chain` accepts the chain | `test_many_at_once.py`, with `CENSUS_SYNC_RECORDS_PER_PHONE=1000` | 82b5d67 | none | 2026-12-22
- A8 | pass | 40 of 40 vectors give the expected rows, and the same rows when run again. 27 of them hold no consent and are unreadable as they stand; they are tested with a yes added | `test_projector.py -k vector` | 82b5d67 | none | 2026-12-22
- A9 | pass | The committed files are made again byte for byte; a receipt of the spare is good by its key ID | `test_receipts.py ../tools/keys/test_receipt_vectors.py` | 82b5d67 | none | 2026-12-22
- A10 | pass | 2 of 2 | `tests/core/test_configuration.py -k receipt_key` | 82b5d67 | none | 2026-12-22
- A11 | pass | On GitHub's machine: 20 records a second for 120 seconds, 0 errors, 95 in 100 answers within 130 ms, the slowest 181 ms. It held 40, 80 and 160 a second in the same way; asked for 320 it reached 194 | CI job `load-smoke`, run 51149152517 | a13739d | none | 2026-12-22
- A12 | pass | `device-upload` in the registry and in the snapshot; good, bad and repeated input tested | `test_batch.py test_body.py`; `tools/openapi/write-snapshot --check` | 82b5d67 | none | 2026-12-22
- A13 | pass | 40 of 40 held for the right reason, each signed | `test_who_sends.py -k twenty_records` | 82b5d67 | none | 2026-12-22
- A14 | pass | 300 seconds of arrivals from 10 writers with a checkpoint each second: 0 deadlocks, the chain verifies | `test_many_at_once.py`, with `CENSUS_SYNC_LOCK_ORDER_SECONDS=300` | 82b5d67 | none | 2026-12-22
- A15 | pass | 2 of 2; `busy` carries its wait | `test_batch.py -k "former_id or somebody_else"`, `test_failures.py` | 82b5d67 | none | 2026-12-22

An independent review tried 63 changes of the code against the tests and found 4 faults, 1 of severity 2 (a list without an end was read to its end) and 3 of severity 3, and 6 gaps in the tests. All are repaired and were checked again.

Engineering choices made here, each open to change:

- A request may wait 20 seconds in all for a thread, a connection and locks; the time in which its body arrives is not counted. After that a record is answered `busy`. The body itself must be there within 60 seconds. With 100 phones and a locked ledger the last answer took 25 seconds, before the phone gives up at 30.
- Bytes that cannot be read are held, unless they still name another member or phone: then `try_later(sign_in)`. A fault of the server in one record is `busy` for that record alone; a lost database makes the rest of the list busy without a try.
- The reader takes only what format 1 writes itself (key order, no spaces) and refuses nothing for its form of Unicode. An unknown code or place is stored; a value of the wrong kind is unreadable. An answer without a column goes to `added_answers` as it came.
- The projector writes with one statement while the ledger is locked: 13 ms for a family of six on a busy machine, 1.9 seconds for the largest record that fits (4,300 people, 254 KB).
- A record that another member sends again gets its receipt and nothing about its state (PA-55).
- The published test keys are known by hash in every environment, and only that list is in the image. `tools/keys/receipt-keypair` works without a network and never writes over a file.
- The load test counts an answer's time from the moment its batch was due, so a slow server cannot hide behind a late request. After the gate it doubles the rate in steps of 20 seconds.

For later stages: **S16** a list of the 20 largest records is 7 MB and the route takes 6, so the phone halves a list on 413. **S43** the purity rule must exempt `projector/write.py`. **S51** 8 of the 12 round trips of a record happen under the ledger's lock. **S51, S52** `core/db/engine.py` limits only the time to connect: a database that accepts and never answers keeps a request; while the ledger stands still, sending can hold all 10 connections for 20 seconds, and signing in waits; the other routes have no limit on the time of a body.

Session log (newest first):

- 2026-12-22: built in a worktree, reviewed, and joined after S07. IMPLEMENTED.
- 2026-12-22, from S06: the Python writer of activity 2 exists already, `tools/synthetic/format1.py`; it made S06's vectors, and its test holds it to them. The reader and its validation are still to be built.
- 2026-12-22: sign-off review (PA-51): a former member ID is accepted; busy answers carry a wait.
- 2026-12-22: sign-off review (PA-49): CI smoke load gated at 20 records a second; `at_home` phrase corrected.
- 2026-12-22: updated for PA-44 (final review): a lost or replaced phone's hold reason is checked first.
- 2026-12-22: updated for PA-45 (owner's decisions of 2026-12-22): `frozen` now means a locked owner; holds are unchanged.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the upload resolver writes nothing to the device row on a request (PA-29, PA-32).
- 2026-12-21, planning session, no code: updated for PA-34, PA-35 (owner's decisions of 2026-12-21): suspended and expired-session holds on the credential; lock order. Two criteria appended.
