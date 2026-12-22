# S65. Download manager and the encrypted local dataset

Phase 9: Exports (master plan Part 22; PA-41). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** On a bound computer, a desk user with an export right creates export series, starts runs, and watches the download manager pull each run's chunks two at a time, verify each SHA-256, apply them by ID to one encrypted SQLite dataset per member per computer, and resume from the first missing chunk after a crash, a shutdown or a lost network. After the last chunk the app computes the dataset check value, sends it, and shows the run verified (with H and the counts) or failed (with the reason, followed by a full run). The dataset opens only with a key derived from a local secret and a key part the server releases to a live desk session, so revocation makes it unopenable; a shrunk scope removes the old dataset at the next sign-in. End to end on `analytics-1l`, the computer's check value equals the server's.

**Why.** PA-41: weekly downloads that skip nothing and repeat nothing, "resumable", "verification that the exported dataset is complete", "export history", storage "locally". Design: [desktop-exports.md](../architecture/desktop-exports.md) section 4; local data rules: [desktop-application.md](../architecture/desktop-application.md) section 5 and ADR-0047.

Requirement codes delivered here: RP2 in part, as amended by PA-41 (download, local dataset, verification; S66 adds saved files); supports PA-41 and master plan Part 22.

## Scope

**In scope.**

- The local dataset: file, key derivation, the SQLite library choice with its criteria, local schema version 1.
- The download manager in the main process: two chunks at a time, verify, apply, resume, pause on idle lock and session end, retries.
- The local check value (S64's sum-based canonical form), completion, runs with 0 chunks, and the full run after a failure.
- Erasures applied at every opening: the household IDs erased since the dataset's last erasure mark arrive with the key-part answer and are blanked before anything is shown; and new columns for questions added by later form versions.
- Screens: Downloads (series list), Set up a download, History, Progress (run status).
- Scope shrink, series closure and revocation handling on the computer.
- Fault-injection tests and the end-to-end check on `analytics-1l`.
- The traffic rules of desktop-application section 10 for downloads (request counts, no timers, nothing while locked), plain words and defaults (section 11), and the office cases: disk full, antivirus, a damaged or missing file, an update or quit during a download, an expired grant, removing a computer's data; the Help page "Downloading".

**Out of scope.**

- Every server table, route and check: [S64](S64-export-engine-server.md).
- Saving files, purposes, watermarks, the save register and erasure notices for saved files: S66 (this stage leaves an empty `saved_file` table for it).
- Sign-in, computer binding, the key-part route and the idle lock itself: [S60](S60-desk-sign-in-computers-grants.md).
- Owners' view of runs: S69.

## Dependencies and inputs

**Earlier stages.**

- [S60](S60-desk-sign-in-computers-grants.md): desk sign-in and session refresh in the main process, the bound computer's ID, `GET /v1/desk/computers/{id}/key-part`, the idle lock (30 minutes) and session end (12 hours) events, `GET /v1/desk/me` with the grant's rights.
- [S61](S61-desk-records-browsing.md): the area tree and area picker, used on Set up a download.
- [S64](S64-export-engine-server.md): the seven export routes, the manifest and chunk format (gzip of a tar holding `households.csv` and `persons.csv`; SHA-256 over the uncompressed tar; generation header), the change kinds, the canonical check value and `tools/synthetic/desk/check-vectors.json`, the reference client, the interleaving generator.

Reached through them (TESTED before this stage starts): the desk process, grants and limits (S58); the Electron shell, the main-process API client with pinning, `safeStorage` use, the bridge, i18n, design tokens, Vitest and Playwright's Electron driver, the `desktop-app.md` rules (S59); `analytics-1l` (S48); the erasure function (S39).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Signed Windows and Mac builds (certificates, S59) | Unsigned development builds on the CI runners; the [F] rows wait |
| The hosted test environment (D14) | The local stack with the desk process; `analytics-1l` |
| A real slow office network | A fault proxy in the test suite (50 kbit/s, 1 second delay, 5 percent loss, cuts) |
| Kannada wording | Written in the session, marked awaiting a native reader |

## Read first

- [desktop-exports.md](../architecture/desktop-exports.md) sections 1 to 5 and 7; [desktop-application.md](../architecture/desktop-application.md) sections 4 to 6, 10 and 11; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 1 to 3, 6 and 7; [desktop-data-access.md](../architecture/desktop-data-access.md) section 1 (steps 8 and 9).
- [design-system.md](../architecture/design-system.md) sections 5, 9 and 10; [system-overview.md](../architecture/system-overview.md) section 3.
- ADR-0046, ADR-0047. Rules: `desktop-app.md` (S59), `ui-i18n.md`, `tests-ci.md`, `privacy-and-data.md`.

## Implementation activities

1. **Library choice** (engineering default), recorded in `apps/desktop/main/dataset/LIBRARY.md`. Criteria, all required: SQLCipher-compatible encryption (AES-256, a raw 32-byte key, no passphrase step); a release in the last 12 months; builds for the Electron version of S59 on Windows x64 and Mac arm64 and x64 in CI; WAL mode; permissive licence; a test showing a plain SQLite reader and a wrong key both fail to open the file. First candidate: `better-sqlite3-multiple-ciphers` in SQLCipher 4 mode; if it fails a criterion, the next candidate is tried and the result recorded. Runs in a worker thread of the main process.
2. **Key** `apps/desktop/main/dataset/key.ts`: local secret = 32 random bytes made on first use and kept only through `safeStorage` (name `dataset.<member_id>`); key part from S60's route; key = HKDF-SHA256 (input: local secret then key part; salt: the computer ID; info: `cc-desk-dataset-v1` and the member ID), 32 bytes. Held only in the main process; the buffer is zeroed when the dataset closes. Neither part, and never the key, is written to disk or logs or sent to the renderer.
3. **File and schema** `apps/desktop/main/dataset/schema.ts`: one file `datasets/<member_id>.ccd` in the app's data folder per member per computer; the tables below; `PRAGMA user_version` 1; migrations additive.
4. **Open and close**: the key-part request carries the dataset's erasure mark (the highest `erasure_list.position` it has applied, kept in `meta`); S60's key-part answer gains `erased_household_ids` (positions above the mark, households in the areas of the member's open series on this computer, at most 5,000, else `erasures_too_many` and the series start with `full`) and `erasure_mark` (the one server change of this stage). The server reads the IDs above the mark and the ledger head on the primary through the writing pool, then, after `replayed_to` that head, keeps those whose household lies in the series' areas through the reading login (`erasure_list` holds no area, and the desk login has no `household` grant: PA-51); if the standby has not caught up, the answer is `try_later` and the dataset stays closed. On opening, before any screen or save reads the dataset, those households are replaced by empty numbered rows and their persons blanked in one transaction, and the mark is stored; if that fails, the dataset stays closed. The key part is fetched only when the person opens Downloads or saves a file, or a started download resumes, at most once per sign-in or unlock, never on a timer; the dataset opens when it arrives; close on idle lock, session end, sign-out and quit. A refused key part (`computer_revoked`, `not_this_computer`, `grant_required`, `grant_right_missing`, `member_switched_off`, `frozen`) leaves the file closed and shows why. When sign-in answers `computer_revoked`, or `GET /v1/desk/me` shows a live grant without `export`, the dataset file is deleted without being opened (it cannot be opened, and holds nothing the server cannot send again), so a removed right leaves no rows on the computer. An expired grant (`grant_required` while `GET /v1/desk/me` shows the grant expired) keeps the file closed but in place, because a renewal continues the same series (S64). A file that is missing, not a dataset, or fails to open with a key part that the server released (damaged, or moved by antivirus software) is set aside unread and deleted, the series is marked to start with `full`, and the screen offers Download again. "Remove this computer" (S60) and Settings' "Remove downloaded data from this computer" (local only, works signed out) delete every dataset file of this Windows user.
5. **Series sync**: at sign-in (holders of an export right only) and on opening Downloads when the last read is over 5 minutes old, read `GET /v1/reports/export-series`; store series locally; a series the server shows `closed` with `scope_changed`, `grant_ended` or `computer_revoked` has its rows deleted in one transaction, then the file is vacuumed. A dataset file of an earlier computer ID of the same member is deleted at that sign-in.
6. **Run start**: "Get what's new" posts a run (`auto`; `full` when the series has no verified local data, after a failure, a local `chunk_corrupt` or a person's Start full download; S64 abandons any open run for `full`); `run_open` with a run ID resumes that run; the manifest is fetched and stored. Before any run with chunks, free disk space must be at least twice the estimate from the manifest's row counts (400 bytes per row, engineering default), else the run is not started and the status says how much space to free. After sign-in or unlock, a run the person started continues by itself from its first missing part, with a Pause button; nothing starts a run but the person. A run whose manifest has 0 chunks (nothing changed in scope, or an empty scope) fetches no chunk and goes straight to check and complete; the screen says "Nothing new" with the time and update number.
7. **Download manager** `apps/desktop/main/downloads/manager.ts`: a queue of missing chunk numbers (those not in `chunk_received` for the run), two in flight; each response's body is decompressed in memory, its SHA-256 checked against `X-Chunk-Sha256` and against any hash recorded for the same chunk and generation; row counts checked against the manifest. A mismatch discards the bytes and retries (3 tries, then the run fails `chunk_corrupt`).
8. **Apply** in one SQLite transaction per chunk: before a run's first chunk, each manifest column the dataset lacks (an added question of a later form version, `added_<code>`) is added to `household` or `person` by `ALTER TABLE ... ADD COLUMN`, null for rows already held (shown as not asked), recorded in `meta`; a column is never dropped. Then: upsert households and persons by ID into the run's target dataset; for each household in the chunk, delete its local persons not in the chunk; `left` deletes the household and its persons; an `erased` row or a row with status `erased` replaces the household with the empty numbered row and blanks its persons as served; record the run members with their change kind; insert the `chunk_received` row last. A higher erasure generation for a chunk already received is applied the same way.
9. **Targets**: an incremental run applies to the series' dataset in place and marks it `updating` until verified; a full run builds a new dataset generation and switches to it only when verified, so the last verified data stays readable meanwhile; the old generation is then deleted.
10. **Retries and pauses**: through S59's retry helper. Network loss: wait for the operating system to report the network back (no requests meanwhile), status "Waiting for network"; 5xx: back off 2, 4, 8 up to 60 seconds with spread; `try_later`: wait `retry_after_seconds`; 10 failures in a row: pause with "The server is not answering. Try again later." and a Continue button. Disk full or a file the computer will not let the app write (often antivirus): the chunk's transaction rolls back, the run pauses (not fails) with what to do, and Continue resumes at that part; idle lock or session end: stop taking chunks, drop any chunk in flight unapplied, close the dataset; resume after unlock or sign-in from the first missing chunk. `epoch_changed`: the run fails and a full run is offered. `run_abandoned`: the next run starts from the same watermark.
11. **Check and complete** `apps/desktop/main/dataset/check.ts`: per-district counts and the two sums over the target dataset, in S64's canonical form (each the sum modulo 2^256 of SHA-256 over `<id>,<version>`, so rows are read in any order and nothing is sorted); sent to `complete`; `verified` stores the watermark and counts; `failed` marks the series to fetch a full run next and starts it after the person confirms.
12. **Screens** (UI below), bridge calls, wording keys in `en.json` and `kn.json`; the line on S60's lock screen "Your download is paused at part n of m. It continues after you unlock."; the Help page "Downloading".
13. **Fault switches** for test builds only (`CC_DESK_FAULTS`, refused in packaged builds), the fault proxy, tests, documents.

## Files and modules

- `apps/desktop/main/dataset/` (`key.ts`, `schema.ts`, `open.ts`, `apply.ts`, `check.ts`, `worker.ts`, `LIBRARY.md`); `apps/desktop/main/downloads/` (`manager.ts`, `queue.ts`, `retry.ts`); `apps/desktop/main/reports/exports.ts`.
- `apps/desktop/preload/bridge.ts` (series, runs, status events); `apps/desktop/renderer/screens/exports/` (`SeriesList.tsx`, `NewSeries.tsx`, `SeriesHistory.tsx`, `RunStatus.tsx`); `apps/desktop/renderer/i18n/en.json`, `kn.json`.
- `apps/desktop/tests/dataset/`, `apps/desktop/tests/downloads/`, `apps/desktop/tests/e2e/exports.spec.ts`, `apps/desktop/tests/fault-proxy/`. Server: `server/app/modules/desk/computers.py` (the erasure list in the key-part answer) and its tests, nothing else.

## Database changes

Server: none. Local dataset, schema version 1 (in the encrypted file):

| Table | Columns | Keys |
| --- | --- | --- |
| `meta` | `key`, `value` text (`schema_version`, `member_id`, `computer_id`, `created_at`, `erasure_mark`, `added_columns`) | `key` |
| `series` | `series_id`; `scope` (JSON area IDs and names); `field_groups`; `status_filter`; `state` (`open`, `closed`); `close_reason`; `current_generation` integer; `dataset_state` (`empty`, `updating`, `verified`); `watermark_epoch`, `watermark_ledger_no`; `verified_at`; `households`, `persons`; `needs_full` | `series_id` |
| `run` | `run_id`, `series_id`, `kind`, `full_reason`, `epoch`, `w`, `h`, `chunk_count`, `target_generation`, `manifest` JSON, `state` (`waiting`, `downloading`, `checking`, `verified`, `failed`, `abandoned`), `failure_reason`, `local_check` JSON, `started_at`, `finished_at` | `run_id` |
| `chunk_received` | `run_id`, `n`, `sha256`, `erasure_generation`, `households`, `persons`, `applied_at` | (`run_id`, `n`) |
| `run_member` | `run_id`, `household_id`, `change` | (`run_id`, `household_id`) |
| `household` | `series_id`, `generation`, `household_id`, `version`, `status`, area IDs to village, `received_ledger_no`, `as_of_ledger_no`, the profile, named and contact columns of S64 (null when the group is absent), one `added_<code>` column per added question (activity 8) | (`series_id`, `generation`, `household_id`) |
| `person` | `series_id`, `generation`, `person_id`, `household_id`, `position`, `version`, the profile, named and contact columns | (`series_id`, `generation`, `person_id`); index (`series_id`, `generation`, `household_id`) |
| `code_list` | `list`, `code`, `label_en`, `label_kn`, `analysis_group` | (`list`, `code`) |
| `saved_file` | `save_id`, `series_id`, `run_id`, `created_at` (no rows written; S66 fills it) | `save_id` |

## API changes

One change: S60's `GET /v1/desk/computers/{id}/key-part` takes `erasure_mark` (integer, optional; 0 when absent) and answers also `erased_household_ids` and `erasure_mark` (activity 4); 422 `erasures_too_many`; 429 `try_later`; audit unchanged (IDs only). The app calls S64's seven routes, that route and `GET /v1/desk/me`, with `Idempotency-Key` on every POST, through S59's pinned client.

## UI and UX

Plain words (desktop-application section 11): the side bar says "Downloads"; a series is "a download", a run "an update", a chunk "a part", H "update number" (never "reference", which names a household). Keys stay under `exports.*`.

| Screen | Entry | Loading | Empty | Offline | Error | Content |
| --- | --- | --- | --- | --- | --- | --- |
| Downloads (series list) | Side bar "Downloads" (an export right) | Row shapes | "Nothing downloaded yet." with Set up a download | "Downloads need the internet. Your downloaded data opens when you are online." | Server sentence; locked dataset: "Your access has ended or this computer was removed, so the data on it cannot be opened."; damaged or missing file: "The downloaded data on this computer is missing or damaged. Antivirus software sometimes moves such files." with Download again | One row per download: areas, what it holds ("details", "names", "mobile numbers"), "Up to date as of 3:12 pm, 18 Dec (update number 4,51,203)", households and people, Get what's new; a line "Last updated 9 days ago" when over 7 days (worked out on the computer) |
| Set up a download | Downloads | Area tree shape | Not applicable | As above | `statewide_named_not_allowed` and the other server sentences | Areas: all the person's own areas already chosen (S61's picker to narrow); "Names" and "Mobile numbers" unticked, shown only when the grant allows them, each saying what it adds; "Only counted households" unticked; one button, "Set up and download", which creates the series and starts the first update |
| History | A download's row | Row shapes | "No updates yet." | As above | As above | Updates: full or "what's new", update number from and to, parts, state, started and finished, the reason if it failed; "Stop this download" (closes the series) |
| Progress (panel) | Get what's new; shown on the row | Not applicable | Not applicable | "Waiting for the internet" with the parts so far | "The check did not match, so everything must be downloaded again." with Download everything; paused cases each say what to do (free N GB, Continue) | Waiting; "Downloading part n of m" with a bar and Pause; Checking; "Up to date" with the time, update number and counts |

- Status words are the design's, in these plain forms: waiting, downloading part n of m, checking, up to date (with the time, update number and counts), failed or paused (with the reason and what happens next).
- Closing the window during a download asks "Stop the download? It continues from part n when you next open the app." Quitting is never blocked. An update installed by Restart now (S59) continues the download the same way.
- Keyboard: every row, button and picker by Tab; Enter opens; focus visible. Progress is announced to screen readers every 10 percent.

## Security and privacy

- The dataset is unreadable without both key parts; the key never leaves the main process; the renderer receives counts and states, never rows, in this stage.
- Revocation, a switch-off, an owner lock (PA-45) or the end of the grant stops the key part, so the file cannot be opened; nothing on the computer can override the server's answer.
- No row content, term, name or number is written to logs, crash reports or the status panel. Fault switches exist only in test builds.
- Only what a run delivered is stored (desktop-application section 5); coordinates never arrive (S64).
- A closed series' rows are deleted and the file vacuumed, so a shrunk scope leaves no old rows.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Library criteria | Vitest on Windows and Mac CI runners | The file fails to open with plain SQLite and with a wrong key (2 of 2); WAL on |
| Key | Vitest | Same parts give the same key; either part changed gives another; the key is never in the renderer or logs (scan) |
| Check value | Vitest, shared vectors | Equal to S64's vectors in 5 of 5 cases; the same value for the same rows read in two different orders |
| Erasures at opening | Playwright against the local server | A household erased on the server while the app was closed: at the next opening it is blank before the first screen draws (0 of its named values readable), with 1 key-part request; a second opening sends the new mark and receives 0 IDs |
| Erasure list by area | Interface, compose `standby` | With erasures in and out of the series' areas, only those inside are answered; `census_desk` is refused SELECT on `household`; with replay held back the answer is `try_later` and 0 IDs |
| Nothing new and new columns | Playwright against the local server | A 0-chunk run sends 0 chunk requests, verifies and shows "Nothing new"; after an added question, the next run adds its column, earlier rows read not asked, and 0 columns are dropped |
| Apply | Vitest with synthetic chunks | Upsert, person removal, `left`, `erased` and a higher generation each give the expected rows |
| Kill mid-chunk | Playwright Electron, fault `kill_after_rows:500` | After restart: no partial chunk; downloading resumes at the first missing chunk; run verifies |
| Network cut | Playwright with the fault proxy | 3 cuts during a run: status shows waiting; the run verifies; no chunk applied twice |
| Corrupt chunk | Fault proxy flips one byte | Detected, retried, verified; after 3 corrupt answers the run fails `chunk_corrupt` |
| Erasure between serves | Playwright against the local server | Chunk 2 fetched, the household erased through S39, chunk 2 fetched again after a kill: the new generation is applied, the row is empty and numbered, the run verifies |
| Idle lock and session end | Playwright, idle time shortened in a test build | Download pauses within 1 chunk, dataset closed; resumes after unlock |
| Revocation | Playwright | Computer revoked: the key part is refused and the file stays closed; the screen says why |
| Scope shrink | Playwright | Grant narrowed: at next sign-in the series is closed and 0 of its rows remain; export right removed: the dataset file is deleted unopened |
| End to end | Playwright on `analytics-1l`, state scope, owner | Full run verifies with the server's value; then writes by the interleaving generator and an incremental run verify too |
| Slow network | Fault proxy at 50 kbit/s with 5 percent loss | A 20-chunk run verifies |
| Screens | Vitest components, Playwright, CI localisation and contrast checks | Five states for each screen, both languages, keyboard path |
| Traffic | Playwright, request log of the local desk host | Without faults, a full run of m parts uses at most m + 8 requests; a run of 3 parts at most 10; the key part once per sign-in or unlock; 0 requests while locked, offline or closed; with `try_later` no request before `retry_after_seconds`; 10 failures in a row pause the run |
| Disk full and antivirus | Fault switches `disk_full_after_parts:5`, `file_locked`, `file_missing`, `file_damaged` | Disk full and a locked file pause and Continue finishes without fetching applied parts again; missing and damaged files are detected at open and the next run is full and verifies |
| Expiry and renewal | Playwright, local server, clock moved | Grant expires mid-run: the file stays and is not opened; after renewal the next run starts at the old watermark and verifies |
| Defaults | Component | Set up a download opens with all own areas, profile only and all statuses chosen; one press creates the series and starts the first run |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The app or computer crashes during a chunk | The transaction rolls back; the chunk is fetched again |
| The network drops for hours | Waits and retries; a run older than 7 days is abandoned by the server; the next run covers its window |
| A chunk arrives corrupted | Discarded and fetched again; three failures fail the run |
| The check value differs | Run failed; the person is offered a full download, which builds beside the old data |
| The disk fills | Checked before every run; a write failure rolls the part back, pauses the run, keeps the verified data and says how much to free; Continue resumes at that part |
| Antivirus moves, locks or damages the dataset | A locked file pauses the run with Continue; a missing or damaged file is set aside, the screen offers Download again, and the next update is full |
| The grant expires mid-download | The next part is refused; the file stays closed; after renewal the same download continues from its watermark |
| An update is installed or the app quits mid-download | The run continues from its first missing part after the next start and unlock |
| The person's access ends mid-download | The next chunk is refused; the dataset closes and stays unopenable; a removed computer or export right deletes the file |
| A restore on the server | `epoch_changed`; a full run replaces the dataset and the screen says why |
| `safeStorage` is unavailable | The dataset is not created; the screen says the computer's protected storage is needed |

## Acceptance criteria

- [A] A plain SQLite reader and a wrong key both fail to open the dataset file (2 of 2), and the key is found in 0 log lines, 0 renderer messages and 0 files.
- [A] After a kill in the middle of a chunk, the app resumes at the first missing chunk, applies 0 chunks twice, and the run verifies (3 of 3 kill points).
- [A] With 3 network cuts and a corrupted chunk, the run verifies; with 3 corrupt answers for one chunk, it fails `chunk_corrupt` and keeps the last verified data.
- [A] An erasure between two serves of a chunk leaves the household as an empty numbered row locally and the run still verifies.
- [A] End to end on `analytics-1l`, the computer's check value equals the server's for a full run and the next incremental run (2 of 2), and the watermark moves only then.
- [A] A revoked computer cannot open its dataset (key part refused), a narrowed grant leaves 0 rows of the closed series after the next sign-in, and a grant without `export` leaves 0 dataset files on the computer.
- [A] The idle lock pauses downloading within 1 chunk and closes the dataset; unlocking resumes it.
- [A] Desktop screen checklist (S59) for Downloads, Set up a download, History and Progress (the series list, new series, series history and run status): five states; English and Kannada with no hard-coded text and identical keys in both files; both themes; three text sizes and 200 percent zoom with nothing clipped; keyboard use with visible focus; screen-reader names; contrast at least 4.5 to 1 by script; targets at least 32 by 32; screen map updated.
- [X] A full statewide run on `analytics-30l`, downloaded and verified by the app on a Windows computer of the stated hardware, finishes in under 30 minutes. Stand-in: `analytics-1l` on the CI Windows runner, under 2 minutes. Gate G4.
- [F] On a signed build, on one Windows and one Mac computer, a member downloads a series, the network is pulled out mid-run and restored, and the run verifies; recorded with the computer and person. Gate G4.
- [A] Without faults, a full run of m parts uses at most m + 8 requests to the desk host, a 3-part run at most 10, the key part is fetched at most once per sign-in or unlock, and 0 requests are sent while locked, offline or closed.
- [A] No request is sent before a `try_later` answer's `retry_after_seconds`, and 10 failures in a row pause the run until the person presses Continue.
- [A] Disk full and a locked file pause the run and keep the verified data, and Continue finishes it with 0 parts fetched twice; a missing and a damaged file are each detected at open and followed by a full run that verifies (2 of 2).
- [A] When a grant expires mid-run the dataset file stays unopened, and after renewal the next run continues from the old watermark and verifies.
- [A] Set up a download opens with all the person's areas, the profile group and all statuses chosen, and one press starts the first run.
- [F] A person who is not technical sets up a download and later gets what's new, using only the screens and the Help page, and says what "Up to date as of" means. Gate G4.
- [A] A household erased on the server while the app was closed is blank in the dataset before any screen shows data at the next opening (0 named values readable), fetched with the key-part answer and no other request.
- [A] A run with 0 chunks sends 0 chunk requests, verifies and shows "Nothing new"; after an added question the next run adds its column (earlier rows not asked, 0 columns dropped); and the local check value is the same for two read orders of the same rows.

## Completion conditions

- `LIBRARY.md` records the library chosen, its version and each criterion's result.
- The fault switches are absent from a packaged build (a CI check of the bundle).
- The local schema is written in the data dictionary's desktop section.

## Documentation updates

- `docs/data-dictionary.md` (desktop local dataset, schema 1); `docs/architecture/screen-map.md` (desktop Exports screens).
- `docs/architecture/desktop-application.md` section 5 if a key detail is settled here; `.claude/rules/desktop-app.md` (the dataset never reaches the renderer except as S66 allows).
- `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows under G4.

## Handoff

- **S66** reads verified datasets and `run_member` to save files, fills `saved_file`, and adds erasure notices for saved files.
- **S70** includes the dataset file, key handling and fault switches in the desktop security test, and the full download in the hosted run.
- Stand-ins left: unsigned builds until the certificates (S59); the local stack until D14.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the local stack for the end-to-end and timing runs |
| OQ-37 | Owner and lawyer before G4: copies on officials' computers; the dataset is built as designed |
| OQ-38 | None here; the server's replay check makes chunks wait |

## Master plan sections implemented

- Part 22: Downloads "in parts that can resume" with a log; "Website or desktop application" (data stored on the computer, removal of access). Part 9: least access, encryption of data at rest.
- PA-41; ADR-0046; ADR-0047; desktop-exports section 4; desktop-application section 5.

## Progress notes

- [ ] 1 Library choice and LIBRARY.md
- [ ] 2 Key derivation
- [ ] 3 File and local schema
- [ ] 4 Open and close
- [ ] 5 Series sync, closure and old-file removal
- [ ] 6 Run start and disk check
- [ ] 7 Download manager and verification
- [ ] 8 Apply
- [ ] 9 Dataset generations
- [ ] 10 Retries and pauses
- [ ] 11 Check and completion
- [ ] 12 Screens and wording
- [ ] 13 Fault switches, proxy, tests, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): erased households filtered by area through the reading login.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): suspension replaced by switch-off and the owner lock for the key part.
- 2026-12-21, planning session, no code: the local check value uses S64's order-free sum; runs with 0 chunks ("Nothing new"); a column added for each question a later form version adds; erased household IDs since the dataset's mark arrive with the key-part answer and are blanked at opening (one server change to S60's route); H shown as "update number". Two criteria appended.
- 2026-12-21, planning revalidation (owner's message of 18:44: simple, no added load). Plain words and defaults on the screens; the key part fetched only when needed; series read at most once in 5 minutes; waiting for the network without polling; disk full and antivirus pause instead of failing; damaged or missing files; expired grants keep the file for renewal; quit and update mid-download; tests and criteria for each. The failure row "a write failure fails the run" now pauses it; no criterion was weakened. No code exists.
