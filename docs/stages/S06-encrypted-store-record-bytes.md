# S06. Encrypted store, per-member database and record bytes

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-22. Everything that can be checked without CI passed: 16 of 21 [A] criteria. Open, because GitHub starts no CI job (PROGRESS, "Waiting for the owner"): A8, A9, A14, A16 and A18, which need a build, the emulator or the simulator, and with them the last part of activity 1. Nothing of this stage has run inside a phone's own system yet. The three [F] checks are FV-S06-01 to FV-S06-03.

## Goal and why it is needed

**Goal.** Each member has their own encrypted database on a phone, with its own key. A record store service keeps drafts, turns a draft once into final bytes with a SHA-256 hash at Save, writes both in one flushed transaction, and can never change or delete them. The app checks the cipher at every start and refuses to collect without one. A migration runner exists before any second structure does.

**Why.** "A record is written to encrypted storage on the phone the moment Save is tapped. It stays there, byte for byte" (Part 8). Without the cipher the key instruction silently does nothing, so the check is the only proof (Part 8, "Encryption check"). Two cases the plan is silent on, a phone used by two members and a lost key, could destroy unsent records (PA-22). The byte format must be fixed before the first record, because bytes are never converted.

Requirement codes delivered here: SY2, SY3 (both at the store level; SY2 is used on screen in S07, SY3 is completed by S16 and S17).

## Scope

**In scope.**
- The storage layer of [security.md](../architecture/security.md) section 5, in full: one SQLCipher file and key per member; the cipher check; full synchronous writes; one serialised writer; the key rules; setting aside a file that cannot be opened and carrying on in a fresh one (PA-47, [ADR-0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md)); the first-run marker; backup exclusion.
- Phone schema version 1: `draft`, `record`, `revision`, `receipt`, `phone_status`, with triggers that refuse changes to saved bytes.
- The migration runner, and the refusal to write to a newer structure.
- Record byte format 1, the question codes of the core form, the serialiser, the hash, shared test vectors.
- The record store service (no React Native imports): drafts, Save, identity, the household reference, reads, counts, change events, the move table of [sync-protocol.md](../architecture/sync-protocol.md) section 3 as data.
- Storage-full handling at the store level.
- The screen "Encryption not available" and the encryption gate.
- A second member on the same phone gets their own empty database; a count-only index of other members' unsent records.

**Out of scope.**
- Form screens, the Save button, the free-space warning before a form: [S07](S07-core-form-save.md).
- Sending, verifying and storing receipts: [S09](S09-sender-fault-harness-phase1.md). The `receipt` table is created here and first written there.
- Changing a saved record, the flags, the test of every allowed and refused move: [S16](S16-full-sync-engine.md).
- Sending the unsent records of a kept file that opens again: S16 (PA-47).
- Secured, trimming, reporting cipher version and unopenable files (`key_absent`, `file_unreadable`) at check-in: [S17](S17-checkins-secured-trim-reconciliation.md).
- Draft discard and the declined tally: S13. App lock, guarded sign-out, screenshot blocking: S19.
- The upgrade proof from an archived build: S21. The same manifest check on release builds: S29.

## Dependencies and inputs

**Earlier stages.**
- [S04](S04-design-system-gallery.md): screen scaffold, banner, main button, the language files and key-set check, the screenshot harness, used by the one screen here.
- [S05](S05-welcome-otp-sessions.md): the signed-in member ID; the device code and upload credential issued at first sign-in and held in the secure store; the root navigator with the start-up gate skeleton; the first sign-in event at which the key is made.

Reached through them: S01 (`expo-sqlite` with SQLCipher, `expo-secure-store`, `expo-crypto`, `expo-file-system`, the toolchain check screen, the CI emulator and simulator jobs, the two import rules).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The frozen form (D4) | Question codes taken from Part 7; lists the plan does not spell out get placeholder options |
| A physical phone for the file-copy and fingerprint checks | The CI emulator; the [F] rows wait for a person |
| A physical iPhone for the reinstall case | The CI iPhone simulator; the [F] row is run in S57 |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [security.md](../architecture/security.md) section 5. [sync-protocol.md](../architecture/sync-protocol.md) sections 1, 2, 3, 9 ("Also defined") and 12. [data-model.md](../architecture/data-model.md) sections 1, 7, 8 and 9.
- [system-overview.md](../architecture/system-overview.md) section 2. [screen-map.md](../architecture/screen-map.md): start-up gates, Entry. [design-system.md](../architecture/design-system.md) sections 5 and 10.
- [ADR-0011](../decisions/0011-encrypted-phone-storage.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md), [ADR-0024](../decisions/0024-local-store-per-member-database-key-handling-and-migration-runner.md).
- `.claude/rules/offline-sync.md`, `mobile-app.md`, `privacy-and-data.md`, `ui-i18n.md`. Master plan Part 8, "On the phone".

## Implementation activities

1. **Prove the platform facts first**, on the CI emulator and simulator, through the toolchain check screen of S01: the key applies on the connection that exclusive transactions use; `PRAGMA cipher_version` answers; `synchronous` reads FULL on the writer; where the database folder is and that it can be excluded from backup; the secure-store option "after first unlock, this device only" works with the screen locked. Record each result in ADR-0024. If the key does not apply on a second connection, the writer keeps one keyed connection and issues `BEGIN EXCLUSIVE` itself; that then becomes the rule.
2. **Ports and adapters.** `Storage`, `KeyStore`, `FileSystem`, `Clock` and `Random` interfaces; Expo adapters; a Node adapter over a real SQLite file for headless tests (a test-only dependency, recorded in ADR-0028).
3. **Key and file manager.** Folder `census-db/` in persistent app storage. File `member-<member id>.db`. A member's files on this phone are numbered from 1 (`file_no`); there is a second only when an earlier one would not open (activity 4). Key: 32 bytes from the secure random source, stored as `dbkey.<member id>` for file 1 and `dbkey.<member id>.<file_no>` for a later file, so a fresh file never overwrites an earlier key (engineering default); not tied to a fingerprint. Open order: read key, open file, set key, ask cipher version, assert FULL synchronous, read structure version.
4. **Failure rules** (PA-47).
   - **Which errors set a file aside** (PA-51). Only SQLite's "not a database" and "corrupt" results, or a key that is definitely absent. Any other file error, such as a full phone or an I/O error, follows 4a at every start and never sets a file aside. A "corrupt" result during use is noted in the device index and acted on at the next start.
   - **4a, before a file is set aside.** Key store error: three tries, then the "restart the phone" message; nothing is created, renamed or deleted, and the device index notes that a restart was asked. If the key store (not the file) still answers with an error at a later start of the app, 4b applies, with the kind `key_absent` (engineering default). A key that is definitely absent, or a file that answers "not a database" or "corrupt" with its key, goes to 4b at once. If the key store cannot keep a new key, no fresh file is made and the restart message stays.
   - **4b, set aside and carry on.** One function, `onUnopenableFile(memberId, kind)`, the same for a missing key and a damaged file. The file, with its SQLite side files, is renamed to `member-<id>.set-aside-<file_no>.db`, the side files first and the main file last, so a stop between renames cannot leave a write-ahead log beside the fresh file (PA-51); its bytes are never changed and it is never deleted, overwritten or re-created. A fresh file with the next `file_no` and its own key opens, and collection carries on at once. The member sees the gate's third message once for each kept file (engineering default). The event (member ID, `file_no`, `key_absent` or `file_unreadable`, structure version) goes into the device index for S17's check-in. It runs only at the gate, for the member who is signed in, never in the background (engineering default). If the app stops half-way, the next start finds the kept names in the folder, finishes the renames before it opens anything, and opens the fresh one.
   - **4c, try again.** At every start the app tries each kept file again with the keys it holds. If one opens, it stays under its kept name, goes through the migration runner and has every record hash verified; the member goes on collecting in the current file, and S16 sends the kept file's unsent records. Until then nothing is written to it. Drafts in it stay in it (engineering default).
5. **First-run marker and backup exclusion.** A marker file in `census-db/`. Android: backup off and both extraction rules excluding everything; iPhone: the exclude-from-backup attribute on the folder. `tools/checks/backup-exclusion` reads the built Android manifest in CI.
6. **Schema version 1 and the migration runner**, as under Database changes.
7. **Byte format 1.** The schema, the code file, the serialiser and the vectors, as under Database changes. Write the decision record.
8. **Record store service**: `createDraft`, `putAnswer`, `putPlace`, `addPerson`, `removePerson`, `getDraft`, `listDrafts`, `eraseEmptyDraft`, `save(draftId, finalAnswers)`, `getRecord`, `listRecords`, `countWaiting`, `readRevision`, `verifyAllHashes`, `subscribe`. `moves.ts` holds the whole move table of sync-protocol section 3 as data; this stage performs only "(none) to Draft" and "Draft to Saved" and refuses the rest.
9. **Device index**: a small file in `census-db/` listing, for each member ID with a database on this phone, each of their files (`file_no`, file name, the count of records without a receipt, whether it is kept aside and with which kind, and whether it answered "corrupt" during use) and `ref_reserved_to` (below). A kept file's count stays as last known (PA-47). No names. The count is a cache: the record store rewrites it after every commit that moves a record into or out of Saved (Save here; a stored receipt and a resend in S09 and S17 call the same writer), and recomputes it from the member's file each time that file is opened, so a crash between the two leaves it stale only until the next open.
10. **The gate.** Wire the encryption check as the first start-up gate of S05's skeleton; build the screen in its four messages.
11. **Tests, rules file, documents.**

## Files and modules

- `apps/mobile/src/storage/`: `ports.ts`, `expo/` (adapters), `node/` (test adapter), `key-manager.ts`, `database.ts` (open, writer queue), `migrations/` (`runner.ts`, `0001-initial.ts`), `device-index.ts`, `first-run.ts`.
- `apps/mobile/src/services/record-store/`: `store.ts`, `serialise.ts`, `hash.ts`, `ids.ts`, `reference.ts`, `moves.ts`, `types.ts`, tests.
- `apps/mobile/src/screens/entry/encryption-gate.tsx`; `apps/mobile/src/i18n/en.json`, `kn.json`.
- `data/reference/record-format/`: `format-1.schema.json`, `vectors/` (synthetic), `README.md`. `data/reference/forms/core-codes-v1.json`.
- `tools/checks/backup-exclusion`; the CI-only build profile `no-cipher`; Maestro flows beside S04's.

## Database changes

**Server.** None.

**Phone, structure version 1** (`PRAGMA user_version = 1`), in each member's database.

| Table | Columns | Rules |
| --- | --- | --- |
| `draft` | `record_id` text, primary key (the household UUID); `base_rev` integer (0 for a new household); `form_version` integer; `step` text; `answers` text (JSON: household answers by code, and `persons`, an ordered list of `{id, answers}`); `place` text (JSON); `consent_at` text; `created_at`, `updated_at` text | Removed only inside Save, by `eraseEmptyDraft` (no answers), and by S13's discard |
| `record` | `id` text, primary key; `reference` text, unique; `state` text, one of `saved`, `received`, `held`, `secured`, `trimmed`; `latest_rev` integer; `received_rev` integer, null; `form_version` integer; `head_name` text; `village_id` text; `first_saved_at`, `last_saved_at` text; `stuck`, `change_not_sent` integer 0 or 1; `hold_reason`, `server_status`, `trim_at` text, null | A trigger refuses every delete. `state` changes only through `moves.ts`. "Sending" is never stored. |
| `revision` | `record_id` text; `rev` integer; primary key on both; `bytes` blob, not null; `hash` text, not null; `form_version` integer; `saved_at` text | Triggers refuse every update and every delete |
| `receipt` | `record_id` text; `rev` integer; `payload_hash` text; `ledger_no` integer; `ledger_epoch` integer; `server_time` text; `key_id` text; `signature` text; `answer` text; `stored_at` text; primary key on `record_id`, `ledger_epoch`, `ledger_no` | Triggers refuse every update and delete |
| `phone_status` | `key` text, primary key; `value` text | Keys now: `device_code`, `ref_counter`, `last_place`, `byte_format`. Later stages add keys, not columns. |

A Draft is a `draft` row with `base_rev` 0 and no `record` row. Index: `record(state, first_saved_at)`.

**Save**, `save(draftId, finalAnswers)`, one exclusive transaction: read the draft for its IDs, place, persons and form version; build the bytes once from `finalAnswers`, which the caller makes (S07 passes the draft's answers as they are, with the `consent` block and `at_home`; from S12, the form engine's final answer set of S11: text normalised, hidden questions absent, soft-check flags added); hash them; for revision 1 take the next `ref_counter` and form the reference (device code, a hyphen, the counter in four or more digits); insert `record` and `revision`; delete the draft; commit.

**Where each key comes from at Save.** The store and the device: `format`, `record_id`, `rev`, `reference`, `member_id`, `device_id`, `app`, `saved_at`. The draft: `form_version`, `place`, each person's `id` and their order, and from S15 `location` (until then the fixed `{"reason": "rule_off"}` of S07). `finalAnswers`, which the caller builds: `answers`, each person's `answers` by person ID, `consent` (S07's fixed block; from S13 the time of the first answer and the notice version shown), `flags` and `at_home`. A question asked and not answered, which S11 and sync-protocol section 2 call present and empty, is written as `null`.

**The reference never repeats** (PA-47). The device code is read from S05's secure-store entry `device.<member id>`, not only from the member's file. Before a Save would use a counter value above the member's `ref_reserved_to` in the device index, the next 10 values are reserved there and the index is flushed. A new file for the same member starts its counter at `ref_reserved_to`. A crash or a lost file can leave a gap in the counter, never a repeat. `save` resolves only after the commit has returned with FULL synchronous. A second `save` for the same ID finds no draft and returns the stored revision.

**Byte format 1** (the document a later reader needs; exact rules in the decision record).

| Key | Value |
| --- | --- |
| `format` | 1 |
| `record_id`, `rev`, `reference`, `form_version` | Household UUID (version 4), revision from 1, the reference, the form version |
| `member_id`, `device_id` | The collector and the phone binding, as S05 holds them |
| `app` | `{"build": whole number, "version": text}` |
| `saved_at` | The phone's clock in UTC, `YYYY-MM-DDTHH:MM:SSZ` |
| `consent` | `{"at": time, "notice_version": whole number}`. The two consent answers and the respondent are answers, under their codes; the collector is `member_id`. |
| `place` | `{"district_id", "taluk_id", "hobli_id", "village_id"}` |
| `answers` | Household answers by question code |
| `persons` | Ordered list of `{"id": UUID, "answers": {...}}`; empty when the members step was not asked |
| `location` | `{"lat_ud", "lon_ud", "accuracy_m", "at"}` in whole microdegrees and metres, or `{"reason": code}` with `rule_off`, `no_reading`, `no_signal_indoors`, `permission_refused`, `entered_later` or `met_elsewhere` (S15; PA-39) |
| `flags` | Sorted list of soft-check codes |
| `at_home` | `yes` or `no` (the answer to "Where are you meeting this family?", asked first; PA-39) |

- Canonical form: UTF-8 with no byte-order mark; object keys sorted by code point; no white space; non-ASCII written as itself; only the escapes JSON requires; whole numbers only, no exponent.
- Text is put into NFC, trimmed and has runs of spaces collapsed, once, at Save. Nothing else is changed.
- Values by type: a choice is its option code; several choices are a sorted list; a number is whole; a date is `YYYY-MM-DD`; date of birth or age is `{"birth_date": date}` or `{"age": whole number}`; yes or no is `yes` or `no`; a mobile number is ten digits as text.
- Not asked: the key is absent. Asked and not answered: the key is present with `null`. "Not said" is an option code, `not_said`.

**Question codes, version 1** (`core-codes-v1.json`; codes are never reused). Household: `consent_count`, `consent_contact` (yes or no); `sub_community`; `sub_community_other` (text, asked with Other); `head_name`; `mobile`; `ration_card` (`antyodaya`, `bpl`, `apl`, `none`, `not_said`); `income_band`; `house_ownership` (`own`, `rented`); `house_type`; `land`; `respondent` (a person ID). Member: `name`; `relation`; `gender`; `birth`; `lives_where` (`here`, `elsewhere_karnataka`, `outside_karnataka`); `marital_status`; `education`; `studying` (`yes`, `no`); `study_class` (the class levels; asked only when `studying` is `yes`; Part 7, "Studying now, and class"); `work`; `own_mobile`. The file gives each code its scope and type, and every option code Phase 1 uses. Options for income, house type, land, relation, gender, marital status, education, class (`study_class`) and work are short lists marked `placeholder` until the form is frozen (D4); when frozen, education should include "never went to school" and run in order, and income and land should be fixed, non-overlapping bands, so the counts the desktop shows mean something (PA-42; a matter of list content for D4, no change to the form's mechanics); sub-communities are `sc01` to `sc26` and `other`.

**Migration runner.** Reads `user_version`; if it is above the build's constant, opens nothing for writing and reports "newer". Otherwise, for each step: check free space (twice the file size plus 10 MB); checkpoint; copy the file to `member-<id>.db.pre-v<n>`; migrate in one exclusive transaction; run `verifyAllHashes`; on any failure close, put the copy back and report; remove the copy only after verification. Steps add tables and columns only. The structure version and the byte-format version are build constants.

## API changes

None.

## UI and UX

One screen, named in the screen map "Encryption not available", reached only from the first start-up gate. Works offline (W).

| Message | Shown when | Button |
| --- | --- | --- |
| This app cannot protect records on this phone, so it will not collect | No cipher version | Try again |
| The storage of this phone did not answer. If the phone is full, free some space. Then restart the phone. Nothing was changed. | Key store error after three tries, or a file error that is not "not a database" or "corrupt" (PA-51) | Try again |
| Earlier work on this phone could not be opened. It has been kept. You can carry on. Your leader will be told. (PA-47) | A member's file could not be opened and a fresh one is ready | Continue |
| This app is older than the records on this phone. Update the app. Nothing was changed. | Newer structure than the build knows | Try again |

- States: loading is the scaffold with the logo while the check runs, never a blank screen; error is the messages above, each saying what was kept safe; success passes to the next gate with no screen; empty does not apply; offline needs no strip, because nothing here uses the network.
- No message names a file, a key or a technical term. Keys under `gate.encryption.*`, `gate.keyStore.*`, `gate.setAside.*`, `gate.newerData.*`. S18 moves the fourth message to its Update screen.

## Security and privacy

- Enforce: no collection without a cipher version; one file and key per member; nothing deletes, overwrites or recreates a database, a key, a draft or the upload credential; a file that will not open is only renamed and kept (PA-47); no remote wipe; no key sent anywhere.
- The device index and the first-run marker hold member IDs, file names and counts only.
- The database, its migration copies and any file kept because it could not be opened are outside Android backup, device transfer and iCloud backup.
- Never log or report: a key, record bytes, an answer, a name, a number. Errors carry a code, the member ID and the structure version.
- No function exports records to a file or another app.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Serialiser | Jest; 40 vectors in `vectors/` (Kannada conjuncts, NFC and NFD input, joiners, `null` and absent, negative microdegrees) | Bytes and hashes equal the vectors exactly |
| Order independence | Jest property test, 1,000 runs | The same answers entered in any order give the same bytes |
| Save is atomic | Node adapter; a fault after each statement of Save | Either the record and revision exist and the draft is gone, or only the draft exists |
| Killed during Save | A Node child process saving in a loop on a real file, killed 200 times at random moments | After reopening, every record has its revision, every hash verifies, no half record |
| Bytes cannot change | Raw SQL through the adapter | Update and delete on `revision` and `receipt`, and delete on `record`, are refused by triggers |
| Double Save | Two `save` calls at once | One record, one revision, the same answer twice |
| Storage full | Adapter returns "disk full" on the insert | Typed error `storage_full`; the draft is unchanged |
| Key rules, before a file is set aside | Jest with a fake key store | Error: three tries, nothing created, renamed or deleted; message two. Still an error at a later start: the file is set aside. Disk full and I/O error on opening the file, at 3 starts in a row: message two, nothing renamed, and the file opens once the error is gone (PA-51). |
| Key rules, set aside and carry on (PA-47) | Jest with a fake key store, for a missing key and for a damaged file with a write-ahead log beside it; killed after each step and between the renames; "corrupt" returned during use | The file is renamed with the same checksum, its key entry is unchanged, a fresh file with its own key opens, a Save works, its counter starts at `ref_reserved_to`, the device index records the event, message three is shown once. After a kill the next start ends in the same state, and no old side file lies beside the fresh file. "Corrupt" during use: noted, and set aside at the next start only. Key returns: the kept file opens and every hash verifies; the current file is unchanged. |
| Reference counter | Node adapter; a crash after the reservation and before Save; a new file for the same member | No reference repeats; at most one gap of 10 or fewer |
| Second member | Node adapter, then Maestro on the emulator | Member B's store is empty; member A's file and key are byte-identical before and after; the index shows A's count |
| Migration runner | A test-only step to version 2, with 500 records | Success: all hashes verify and the copy is removed. Failure half-way: the file equals its earlier checksum. Low space: not started. Newer file: checksum unchanged and message four. |
| Cipher present | Emulator, preview build; the file pulled with `adb` | Plain `sqlite3` cannot open it; the toolchain check shows a cipher version |
| Cipher absent | Emulator, CI-only `no-cipher` build, nightly | Message one is shown and Add household cannot be reached |
| Backup exclusion | `tools/checks/backup-exclusion` on the built manifest | Backup off; both extraction rules exclude all |
| iPhone reinstall | Simulator: install, sign in, uninstall, install | With no marker the app reports a first run; a left-over key is reused, never overwritten |
| Key options | Jest on the adapter call | Not tied to biometrics; "after first unlock, this device only" |
| Screen | Component tests and the screenshot matrix | The checklist of design-system section 10 |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The app is killed during Save | The transaction completed or it did not; the member sees the saved record or the draft |
| The phone is full | The write fails cleanly; the draft is intact; the caller gets `storage_full` |
| The build has no SQLCipher | Collection never opens; message one |
| The key store errors | Three tries, then ask for a restart; no file is created or renamed. Still an error at a later start: as the next row |
| The phone is full or an I/O error occurs when the file is opened | Message two, at every start until it passes; the file is never set aside for it (PA-51) |
| The key is gone, or the file will not open with its key | The file is set aside byte for byte, a fresh one opens and collection carries on; the member is told; the event waits for the check-in (S17); the kept file is tried again at every start (PA-47). It is never replaced or deleted. |
| A fingerprint is added or removed | Nothing changes; the key is not tied to it |
| A structure change fails | The copy is put back; the app reports and collects on the old structure if it can |
| The file is newer than the app | Nothing is written; message four |
| Another member signs in | They get their own file; the first member's file is not opened for them |

## Acceptance criteria

- [A] All 40 vectors pass in the TypeScript serialiser; the same answers in 1,000 random orders give identical bytes.
- [A] A record saved through the store has a `revision` whose SHA-256, recomputed from the stored bytes, equals the stored hash (10,000 synthetic households, 0 mismatches).
- [A] Update and delete on `revision` and `receipt`, and delete on `record`, are each refused by the database itself (5 of 5 attempts).
- [A] A fault after each statement of Save, and 200 process kills during Save, leave 0 half-written records.
- [A] Two simultaneous `save` calls for one draft produce exactly 1 record and 1 revision.
- [A] 10,000 saves give 10,000 distinct references with no gap in the counter.
- [A] A "disk full" error during Save returns `storage_full` and the draft's answers are unchanged.
- [A] On the CI emulator the database file pulled from the phone cannot be opened without the key.
- [A] On the CI-only build without SQLCipher the app shows the "Encryption not available" screen and Add household cannot be reached.
- [A] With the key store returning an error, before a restart was asked, no file is created, renamed or deleted (folder listing equal before and after).
- [A] With the key absent and a file present, and again with the key present and the file damaged: the file still exists with the same checksum, the device index records the event, and message three is shown; when the key is supplied again the file opens and every hash verifies (PA-47).
- [A] After a second member signs in, the first member's file and key are byte-identical and the second member's store lists 0 records.
- [A] The runner: a failed step restores a file whose checksum equals the one before; a successful step verifies every hash before removing the copy; a newer file is not written to.
- [A] The built Android manifest has backup off and excludes the database folder from cloud backup and device transfer.
- [A] The key is stored with "after first unlock, this device only" and without a biometric requirement (asserted on the adapter call).
- [A] On the iPhone simulator, after uninstall and reinstall, the app reports a first run.
- [A] The record store and its tests import nothing from React Native (lint rule).
- [A] Screen checklist for "Encryption not available": five states as described; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; works offline.
- [F] On a physical Android phone, a database file copied off the phone cannot be opened without the key.
- [F] On a physical Android phone, adding and then removing a fingerprint leaves 20 saved records readable.
- [F] On a physical iPhone, after delete and reinstall the app starts as a first run. Checked with S57's iPhone rows. Gate G3.
- [A] A file that cannot be opened is set aside and collection carries on, for a missing key and for a damaged file (2 of 2): the file is renamed with the same checksum, no key entry is overwritten, a fresh file opens, a household is saved in it, its first reference follows `ref_reserved_to`, and other members' files are unaffected (PA-47).
- [A] Reference counter: after a crash between the reservation and Save, and again with a new file for the same member, no reference repeats and at most one gap of 10 or fewer appears (PA-47).
- [A] A full disk and an I/O error on opening set 0 files aside (folder listing equal over 3 starts), and after a kill between any two renames the next start leaves every side file under its kept name and 0 old write-ahead logs beside the fresh file (PA-51).

## Completion conditions

- The byte format decision record is written and marked stable; the Python side (S08) can be written from it and the vectors alone.
- Activity 1's results are recorded in ADR-0024, including any that differ from what was expected.
- No code path in the repository issues `DELETE` or `UPDATE` against `revision`, and none issues `DROP` (lint check added).

## Documentation updates

- `docs/decisions/`: a new record, "Record byte format, version 1", extending [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md); ADR-0024 gains the platform results; ADR-0028 the test adapter.
- `docs/data-dictionary.md`: a "Phone database" part with the five tables and the structure version.
- [data-model.md](../architecture/data-model.md) section 8: confirm the columns; note that `sync_attempt`, `declined_tally` and `inbox_item` arrive later through the runner.
- [screen-map.md](../architecture/screen-map.md): confirm the row "Encryption not available".
- `.claude/rules/offline-sync.md`: the writer rule as proven, the runner's command, the lint checks. `docs/FIELD-VERIFICATION.md`: the three [F] rows.

## Handoff

- **S07** receives the store's functions, the code file, the gate, `storage_full`, and a free-space reading from the `FileSystem` port.
- **S08** receives the byte format document, the schema and the vectors, from which projector version 1 is written and tested.
- **S09** receives `readRevision`, `countWaiting`, the `receipt` table, the Node adapter and the move table; it adds `sync_attempt` through the runner.
- **S10** receives the runner, the code file and the format document. **S13** adds discard and `declined_tally`.
- **S16** completes and tests every move in `moves.ts`, and sends from a kept file that opened again (PA-47). **S17** adds the one guarded trim path and reports cipher version, files that could not be opened and structure version at check-in.
- **S18** shows the other member's count from the device index and moves message four. **S19** relies on the first-run marker and on nothing being deleted at sign-out. **S21** proves the runner from the archived Phase 1 build. **S29** reuses the manifest check.
- Stand-ins left in place: placeholder option lists and sub-community names (D4, replaced by form versions from S10; final content before G1); Kannada awaiting review (G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: the Part 7 questions with the three additions give the codes; placeholder options until the form is frozen (before G1) |
| OQ-16 | Input with stand-in: Kannada for the gate messages is written in the session and awaits a native reader |
| OQ-28 | Answered with option B (PA-47): a file that cannot be opened is set aside and collection carries on in a fresh file |

## Master plan sections implemented

- Part 8: "On the phone" (storage, encryption check, the key, saving, phone backups); "How sending works" (identity); failure cases: crash during Save, the phone is full (store level), the app is updated with records waiting (the runner).
- Part 9: phone storage layer (encrypted database, key in the secure store, only the member's own records). Part 10: IDs come from the phone and stay for life.
- Part 3: SY2, SY3. Part 18, Stage 1: "Encrypted storage with the start-up check"; "The app refuses to collect when encryption is absent"; failure scenarios "app killed during Save" and "a build without encryption".

## Progress notes

- [ ] 1 Platform facts proven and recorded (read in the libraries' source and tried on their own cipher code; the lines of the toolchain check wait for the emulator and the simulator)
- [x] 2 Ports and adapters
- [x] 3 Key and file manager
- [x] 4 Failure rules
- [x] 5 First-run marker and backup exclusion
- [x] 6 Schema version 1 and the migration runner
- [x] 7 Byte format 1, code file, vectors, decision record
- [x] 8 Record store service and the move table
- [x] 9 Device index
- [x] 10 The gate and its screen
- [x] 11 Tests, rules file, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. All run in a session on a clean clone: 1,047 tests of the app, 452 of the server and `tools/`; 0 failed, 0 skipped. `open` waits for CI. "The phone" in these tests is a folder of real SQLite files on this computer; Node's SQLite has no cipher, so a stand-in refuses a wrong key.

- A1 | pass | 40 of 40 vectors, bytes and hash; 1,000 random orders, 1 result | `npx jest src/services/record-store/serialise` | e40d65a | none | 2026-12-22
- A2 | pass | 10,000 households, 0 mismatches | `npx jest src/services/record-store/ten-thousand` | e40d65a | none | 2026-12-22
- A3 | pass | 5 of 5 refused; and 7 more ways to lose or change a row, such as an insert that replaces | `npx jest src/storage/migrations/initial` | e40d65a | none | 2026-12-22
- A4 | pass | A stop, an I/O error and a full phone after each step of Save; 203 kills of a process during Save: 156 records saved, 47 drafts kept, 0 half records | `npx jest src/services/record-store/store src/services/record-store/kill` | e40d65a | none | 2026-12-22
- A5 | pass | 1 record, 1 revision, the same answer twice | `npx jest src/services/record-store/store -t "two taps"` | e40d65a | none | 2026-12-22
- A6 | pass | 10,000 different references, 0001 to 10000 with no gap | `npx jest src/services/record-store/ten-thousand` | e40d65a | none | 2026-12-22
- A7 | pass | `storage_full`; the draft is unchanged, whichever step meets the full phone | `npx jest src/services/record-store/store -t "phone is full"` | e40d65a | none | 2026-12-22
- A8 | open | Not run on an emulator. The check of the copied files refuses a file without a key, and accepts one made with the library's own cipher code built on Linux | `tools/phone/member-files`; `uv run pytest ../tools/checks/test_locked_files.py` | e40d65a | none | 2026-12-22
- A9 | open | No such build made. In Jest, over the app's real routes, a phone without a cipher shows message one at every link and collects nothing | `e2e/android/no-cipher.yaml`; `npx jest src/navigation src/services/local-store` | e40d65a | none | 2026-12-22
- A10 | pass | 3 tries, then message two; the folder is the same before and after | `npx jest src/storage/member-files -t "silent key store"` | e40d65a | none | 2026-12-22
- A11 | pass | 2 of 2: same checksum, the event in the index, message three once; with the key back the file opens and every hash verifies | `npx jest src/storage/member-files src/services/local-store src/navigation` | e40d65a | none | 2026-12-22
- A12 | pass | File and key the same byte for byte; the second member's store lists 0. Its look on the emulator goes with A8 | `npx jest src/storage/member-files src/services/record-store/store -t "second member"` | e40d65a | none | 2026-12-22
- A13 | pass | 500 records: 5 kinds of failure give back the file with its checksum; every hash verified before the copy goes; a newer file is not written to | `npx jest src/storage/migrations/runner src/storage/member-files` | e40d65a | none | 2026-12-22
- A14 | pass | Both built apps, preview and development: nothing goes into a backup or a transfer | `phone.yml`, `tools/checks/backup-exclusion <apk>` | 2d428e7 | 51114863109 | 2026-12-22
- A15 | pass | Both, on every call of the adapter | `npx jest src/storage/expo/adapters` | e40d65a | none | 2026-12-22
- A16 | open | Not run on a simulator. In Jest a phone that keeps its keys and loses its files is a first run | `e2e/ios/reinstalled.yaml`; `npx jest src/services/auth src/navigation` | e40d65a | none | 2026-12-22
- A17 | pass | The lint rule refuses it, and a fixture proves the rule | `npm run lint`; `npx jest eslint/boundaries` | e40d65a | none | 2026-12-22
- A18 | open | In Jest: the six pictures of the gate in 16 cells each: every text a key, every control named, every target 48 or more. The screenshots wait for the emulator | `npx jest src/screens src/dev/capture`; `tools/phone/screens phone` | e40d65a | none | 2026-12-22
- A19 | pass | 2 of 2: same checksum, its key entry unchanged, a fresh file with a key of its own, a household saved in it with a reference above `ref_reserved_to`, other members unaffected | `npx jest src/storage/member-files src/services/local-store src/services/record-store/store` | e40d65a | none | 2026-12-22
- A20 | pass | After a stop between the reservation and Save: no repeat, no gap. A new file: no repeat, one gap of 7 (4 to 10) | `npx jest src/services/record-store/store -t "the reference"` | e40d65a | none | 2026-12-22
- A21 | pass | 0 set aside in 3 starts for each error, the folder the same; after a stop at any step of the renames, every side file has its kept name and 0 old logs are beside the fresh file | `npx jest src/storage/member-files` | e40d65a | none | 2026-12-22

Engineering choices made here, each open to change:

- The names differ from the plan in four places. There is no `ids.ts`: an ID is `random.uuid()`. The screen is `EncryptionGate.tsx`, like its neighbours. The store also has `putProgress` (step, meeting place, time of consent) and `lastPlace`, which S07 needs. `StartFailed` of S05 is gone: the gate's message two says the same.
- The app reaches the store through `src/services/local-store`, which is what the gate asks and what opens the right file at a sign-in.
- The database's own triggers also refuse an insert that replaces a record, a revision or a receipt, and a change of a record's ID or reference. Without them `REPLACE` removed a row and no delete trigger was asked.
- The lint rule `eslint/kept-records.mjs` refuses more than the completion condition asks: also `receipt` and `record`, replacing inserts, and a table name that comes from elsewhere.
- A member whose sign-in entry has no device counts as not signed in: without a device code no reference can be made.
- The logo stands on the gate only while it looks. Beside a message at 200 percent it pushed the words off a small phone.
- The 40 vectors are written by the toolchain page too, because the phone's engine brings its own Unicode tables.
- The test of the app's own screens expected something to press on every page. The gate's first page only waits, so it is named there, and must show that it is at work instead. Commit cf4d341 was pushed with that test failing (16 of 1,045); 7f50454 repaired it.

What the session saw, in a browser like S04's and not on a phone, in Kannada, Light, at Normal and at 200 percent on 320 points; also Dark at the largest size. The five points are in this order: right screen; nothing overlapping or hidden; every glyph drawn; main button visible; wording as this stage says.

| Screen | Normal | 200 percent |
| --- | --- | --- |
| Encryption not available: looking, message one, message two also while it tries again, message three, message four | pass, pass, pass, pass, pass | the same, after a repair: see the logo above |

Session log (newest first):

- 2026-12-22: two faults from the independent review repaired, each with a test that failed before: a stop while a failed change of the structure is put back (DEF-02, 2c99a78), and a folder that could not be read (DEF-07, df88eaa).
- 2026-12-22: sign-off review (PA-51): only "corrupt" or "not a database" sets a file aside; rename order.
- 2026-12-22: updated for PA-47 (owner's decisions of 2026-12-22): a file that will not open is set aside; collection carries on in a fresh one.
- 2026-12-21: updated for PA-39 (owner's decisions of 2026-12-21): `at_home` comes from the first question; location reason `met_elsewhere`.
