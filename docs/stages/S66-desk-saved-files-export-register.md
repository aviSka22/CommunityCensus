# S66. Saving files, the export register and erasure follow-through

Phase 9: Exports (master plan Part 22; PA-41). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with an export right saves a verified dataset, or one run of it, to a file on their computer or a pen drive. Before a byte reaches the chosen place, the server records the save: who, which series and run, field groups, format, protection, purpose, row counts and the SHA-256 of every file part, under a save ID. The save ID is the file's watermark: in its name, in a column of every row and in the Excel document properties. Files are Excel, password-protected with Excel's own encryption, or CSV with a byte-order mark inside an AES-256 encrypted ZIP; a plain file needs a stated reason. The password is generated and shown once. When a household in a saved file is later erased, the server raises a notice for that save; the desktop shows it on Home until the holder deletes the file and says so. Every 30 days the desktop reminds the holder of files still held. A one-page procedure says how to carry files on encrypted pen drives and what to do when one is lost.

**Why.** Part 22 asks for Excel and CSV for rows, a stated purpose, a watermark, a log, and a checksum kept on the server "to trace a leak and to prove what the original said"; it records that one Excel sheet holds 1,048,576 rows. PA-41 replaces the 72-hour expiry and the one-district limit with a purpose and a server-recorded watermark for every saved file. The DPDP Act's erasure duty reaches copies the organisation controls (desktop-access-control section 6), so erasure must follow into saved files as far as the organisation can.

Requirement codes delivered here: none; supports PA-41 and master plan Part 22.

## Scope

**In scope.**

- Tables `desk_file_save` and `desk_file_erasure_notice`; the job that fills the notices from `household.erased` ledger events.
- `POST /v1/reports/exports/{run_id}/saves`, `GET /v1/reports/saves/notices`, `POST /v1/reports/saves/{id}/deleted`.
- The coded lists of save purposes and plain-file reasons, in both languages.
- The desktop's file writer: Excel (sheets of at most 1,000,000 data rows; password-protected by default), CSV parts of at most 1,048,576 lines with a byte-order mark inside an AES-256 ZIP, or plain with a reason; labels from the code lists in the chosen language; analysis-group columns; the watermark in three places.
- The screens "Save to a file" and "Saved files" (the export register on this computer); the Home cards for erasure notices and the 30-day reminder.
- The procedure page `ops/runbooks/desk/saved-files-and-pen-drives.md` in S46's page form.
- Simple use (desktop-application section 11): one Save dialog with defaults, Excel laid out for people, one workbook per district for large saves, a password that can be typed, where each file opens, the Help page "Saving and opening protected files"; notices read without polling (section 10).

**Out of scope.**

- Export series, runs, chunks and their checks on the server: S64. Downloading, the local dataset and its key: [S65](S65-desk-downloads-local-dataset.md).
- Saving a filtered part of a dataset: not offered (engineering default); the holder makes a narrower series instead (S64).
- PDF summaries of aggregates: S68. Parquet or database files: never (desktop-exports section 6).
- The owners' view of every holder's saves, unconfirmed deletions and the digest lines: S69. A lost computer, breach reporting and the lawyer's view: S69 and OQ-37.
- Changing, recalling or wiping a file that has left the app: impossible; only its watermark and checksum remain (Part 22).

## Dependencies and inputs

**Earlier stages.**

- [S65](S65-desk-downloads-local-dataset.md): the encrypted local dataset per series with its verified runs, `run_member`, the empty local table `saved_file` left for this stage, the local schema version and its migration; the run states shown to the person; the Exports area and its run history, from which "Save to a file" is opened.

Reached through them (TESTED before this stage starts): `export_series`, `desk_export_run`, `desk_export_chunk`, the run manifest and the dataset check value with its counts per district (S64); the desk session, `desk_computer`, the idle lock and `safeStorage` secrets (S60); the Electron shell, the typed bridge between renderer and main process, the desktop language files and the end-to-end harness (S59); `desk_grant` and its rights, the desk process, `routes.yaml` with `client: desk`, the desk actions `export.records`, `export.named`, `export.contact` (S58, S22); `erase_household` and the `household.erased` event (S39); the audit catalogue and its coverage checks (S33); the runbook page form and `tools/docs/check-runbooks` (S46); the generated permission tests (S23); the privacy canary (S30). Earlier in the roadmap but not through these dependencies: Home and its card area (S61); if S61 is not TESTED when this stage starts, the two cards show at the top of Exports until it is.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The committee's list of save purposes, in the lawyer's terms (OQ-37) | `data/reference/desk/save-purposes.yaml`, engineering default, marked for review before G4 |
| The lawyer's view of erasure in saved files (OQ-37) | Notices and the holder's statement, as desktop-exports section 6 |
| Windows and Mac test computers, Excel, and an encrypted pen drive (Part D) | CI's Windows and Mac runners; opening in Excel and the pen drive walk are [F] rows |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [desktop-exports.md](../architecture/desktop-exports.md) sections 2, 4, 6 and 7; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 2, 3, 5 and 6; [desktop-application.md](../architecture/desktop-application.md) sections 4, 5 and 8; [desktop-data-access.md](../architecture/desktop-data-access.md) section 1 (step 10).
- [data-export.md](../architecture/data-export.md) section 3 (codes, "not asked" and "not answered", erased rows). [security.md](../architecture/security.md) sections 6 and 9. [system-overview.md](../architecture/system-overview.md) section 3.
- [ADR-0046](../decisions/0046-desktop-exports-by-ledger-window.md), [ADR-0047](../decisions/0047-desktop-access-grants-and-local-data.md), [ADR-0007](../decisions/0007-no-deletion-versions-erasure.md).
- Rules: `privacy-and-data.md`, `access-audit.md`, `server-api.md`, `database.md`, `ui-i18n.md`, `ops.md`, `tests-ci.md`.

## Implementation activities

1. **Writer libraries chosen by written criteria**: work offline; permissive licence (MIT, BSD, ISC or Apache 2.0); stream at least 3,000,000 rows without holding them in memory; Excel's own agile encryption with AES-256 that Excel opens; WinZip AES-256 entries; maintained in the last 12 months. The assessment and choice go in desktop-application section 3.
2. **Migration**: the two tables, `config` rows and the `job_schedule` row (below), with the data dictionary.
3. **Coded lists** `data/reference/desk/save-purposes.yaml` and `plain-reasons.yaml`, each code with English and Kannada labels; loaded by the server and bundled in the desktop.
4. **Save route** with its `routes.yaml` entry, OpenAPI snapshot, audit actions and interface tests.
5. **Notice job** `desk.erasure_notices` and the two notice routes.
6. **Local register**: S65's `saved_file` table gains its columns, one local schema version up.
7. **File writer** in the main process (a utility process for the work): columns, labels, analysis groups, splitting, watermark, protection, staging and hashing (below).
8. **Save flow**: the steps of "Save to a file", the operating system's save dialog in the main process, the record-then-write order, the password shown once.
9. **Saved files screen**, the Home cards and the 30-day reminder.
10. **Procedure page** for saved files and pen drives; `check-runbooks` passes on it.
11. Wording in both languages, end-to-end flows, documents.

**What a file holds** (engineering defaults). One table per file family: `households` and `persons` as desktop-exports section 2, limited to the field groups chosen (at most the series' groups). Column 1 is `save_id`. In CSV, each coded column is followed by `<column>_label` in the chosen language and, where the desktop's groups file gives one, `<column>_group` (the analysis group, PA-42). In Excel, made for people to read: headers in the chosen language, each coded field shown as its label and its group (no code columns), and a first sheet "About this file" with the save ID, purpose, "up to date as of" time and update number, counts, and every column's plain header beside its machine name and meaning. "Not asked" and "not answered" stay distinct; erased households are empty numbered rows. A run's file keeps the `change` column. Dates are ISO dates; numbers carry no grouping. **Formulas never run** (desktop-exports section 6): a cell whose text begins with `=`, `+`, `-`, `@`, a tab or a carriage return (a name typed on a phone could) is written as text: with a leading apostrophe in CSV, and as a text cell in Excel.

**Splitting.** Excel: one workbook per table; a sheet holds at most 1,000,000 data rows under its header, and a larger table continues on `persons_2`, `persons_3` in the same workbook. When a save holds more than `desk.save_excel_split_rows` person rows (300,000), Excel is written as one workbook per district instead, named with the district's code, because a statewide workbook is too large for ordinary computers and 32-bit Excel to open (the dialog says so). CSV: each part holds at most 1,048,576 lines including the header, so every part opens in Excel; parts are numbered. Limits are configuration, set small in unit tests.

**Watermark.** File and part names `cc-<save_id>-<table>[-<part>].<ext>`; the `save_id` column in every row; in Excel, the core title and a custom property `cc_save_id`. A CSV ZIP also holds `about.txt`: save ID, purpose code, field groups, row counts, as-of epoch and ledger number, time. Nothing else identifies the holder.

**Protection.** Default: Excel's agile encryption (AES-256), or every CSV part as an AES-256 entry of one ZIP. The password is 16 characters in four groups of four (for example `K7MP-R2XQ-9HTD-W4NB`), from capital letters and digits without look-alike characters (about 80 bits), made on the computer, shown once in large type with a Copy button and "If you lose this password, save the file again; this one cannot be opened."; the clipboard is cleared after 120 seconds if it still holds it. It is never stored, logged or sent. A plain file needs a reason code; the dialog says plainly that anyone holding the file can read it.

**Record before write.** The save ID (UUID version 7) is made on the computer. The writer streams the file through SHA-256 into a staging file in the app's own folder, encrypted with a key held only in memory. The desktop then calls the save route; only after the server answers does the main process write to the chosen place, hash the written copy, compare it with the recorded hash and delete the staging file. Any refusal deletes the staging file and writes nothing. The renderer never receives a path outside the app's folder.

## Files and modules

- `server/app/modules/reports/saves/` (`routes.py`, `service.py`, `notices.py`), `server/app/worker/jobs/desk_erasure_notices.py`, `server/migrations/versions/`, `server/tests/reports/saves/`.
- `data/reference/permissions/routes.yaml` (three entries), `data/reference/audit/actions.yaml` (four actions), `data/reference/desk/save-purposes.yaml`, `plain-reasons.yaml`.
- `apps/desktop/main/files/` (`writer.ts`, `xlsx.ts`, `csvzip.ts`, `watermark.ts`, `staging.ts`, `password.ts`), `apps/desktop/main/ipc/saves.ts`, `apps/desktop/renderer/screens/exports/save/`, `apps/desktop/renderer/screens/exports/saved-files/`, `apps/desktop/renderer/screens/home/cards/`, the desktop language files, `apps/desktop/tests/files/`, `apps/desktop/tests/e2e/saves/`.
- `ops/runbooks/desk/saved-files-and-pen-drives.md`.

## Database changes

Additive; the application login never deletes. Both tables are append-only except the two columns named.

| Table | Columns | Keys and rules |
| --- | --- | --- |
| `desk_file_save` (new) | `id` uuid (the save ID, made on the computer); `member_id`, `computer_id`, `series_id`, `run_id` uuid; `source` text `dataset` or `run`; `as_of_epoch` integer; `as_of_ledger_no` bigint; `field_groups` text[]; `format` text `xlsx` or `csv_zip`; `protection` text `password` or `none`; `plain_reason` text, null unless `none`; `purpose` text code; `language` text `en` or `kn`; `households`, `persons` integer; `parts` jsonb (name, table, rows, bytes, sha256 each); `app_version` text; `recorded_at` timestamptz; `deleted_reported_at` timestamptz; `deleted_how` text `deleted_every_copy` or `never_written` | Primary key `id`. Index (`member_id`, `recorded_at`); (`series_id`). UPDATE granted only on `deleted_reported_at` and `deleted_how`, from null only, enforced by a trigger. |
| `desk_file_erasure_notice` (new) | `id` uuid; `save_id` uuid; `household_id` uuid; `erased_ledger_no` bigint; `raised_at` timestamptz | Unique (`save_id`, `household_id`). Index (`save_id`). Insert only, by the worker. |

- **`config`**: `desk.save_sheet_rows` 1000000; `desk.save_csv_lines` 1048576; `desk.save_excel_split_rows` 300000; `desk.save_reminder_days` 30 (engineering defaults).
- **Grants**: `census_desk` SELECT, INSERT and the two named UPDATE columns on `desk_file_save`, SELECT on `desk_file_erasure_notice`; `census_reader` SELECT on both (S69's register).
- **`job_schedule`**: `desk.erasure_notices` every 60 minutes (erasures are rare and notices are not urgent; it reads only ledger entries after its marker, by primary key); its marker, the last ledger number read, in `job_schedule.state`.
- **Notice rule.** For each `household.erased` event after the marker, a save gets a notice when the household was in it: for `dataset`, in the series' scope as of the save's ledger number and received at or below it; for `run`, a member of that run. A save made after the erasure gets none.
- **Local dataset**: S65's `saved_file` (`save_id`, `series_id`, `run_id`, `created_at`) gains `file_names`, `path` (read only by the main process), `written` (`written` or `not_written`), `last_reminded_at`, `deleted_reported_at`; local schema version one up.

## API changes

All three: declared with `client: desk`, mounted only in the desk process, checked by the one permission check, own saves only, area limit inside the query. Writes take an `Idempotency-Key`; the same key with a different body answers 409 `key_reused`.

| Route | Action and right | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `POST /v1/reports/exports/{run_id}/saves` | `export.records`; plus `export.named` when `named` is chosen, `export.contact` when `contact` is | `save_id`, `source`, `field_groups`, `format`, `protection`, `plain_reason`, `purpose`, `language`, `households`, `persons`, `parts`, `app_version` | 201: `save_id`, `recorded_at` | 404 `not_found` (another holder's run); 409 `run_not_verified`, `run_not_latest` (a run save of a run other than the series' latest verified run); 409 `group_not_in_series`; 422 `purpose_unknown`; 422 `plain_reason_needed`; 422 `counts_differ` (counts unequal to the run's or the dataset's check value); 409 `save_id_taken`; S58's lock answers (`grant_required` when the grant has ended or expired); 429 `try_later` |
| `GET /v1/reports/saves/notices` | `export.records` | `after` (keyset cursor), `limit` up to 100 | `items`: `save_id`, `recorded_at`, `format`, `purpose`, `computer_id`, `erased_households` (a count), `first_raised_at`; `next` | 403 `not_allowed` |
| `POST /v1/reports/saves/{id}/deleted` | `export.records` | `how`: `deleted_every_copy` or `never_written` | 200: `save_id`, `deleted_reported_at` | 404 `not_found`; 409 `already_reported` with the first answer |

Audit (IDs and codes only): `export.file_saved` (purpose, format, protection, field groups, row counts; marked for S69's digest), `export.save_refused` (the code), `export.save_notice_raised` (system), `export.save_deleted_reported`. A save that was recorded but never written is reported through the deleted route with `never_written`.

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Save to a file | A verified series or a run in Exports | Counts and groups shown as shapes | Not applicable: opened only from a verified dataset or run | "Saving needs the server: every save is recorded there first." Nothing written | The server's sentence; "Nothing was written." |
| Saved files | Exports, "Saved files" | List shape | "No files saved from this computer yet." | Local list shown; notices and actions say they need the server | "Could not check for notices." with Try again |
| Home cards | Home (S61) | Shape | No card | Card hidden | Card hidden; Saved files shows the error |

- **Save dialog**, one screen with the common choice already made: the whole download, all its fields, Excel, protected with a password. It shows in words what will be saved ("Shivamogga district: 12,345 households and 54,321 people, with names") and asks only the purpose (one choice from the list) and, on Save, the place (the operating system's dialog, opening at Documents; a pen drive appears there too). "More choices" opens the rest: only the latest update (the series' latest verified run with its window and counts; an earlier run cannot be saved, because the local dataset holds only the latest state of each household); fewer fields (only those of the series; named and contact say what they add); CSV; no password (asks for a reason).
- **Done**: the password once, the file names, the save ID, "Write the password down or pass it on separately from the file", and where it opens: protected Excel in Excel 2010 or later, Excel for Mac 2011 or later, or LibreOffice, not in Google Sheets, Excel on the web or Excel 2007 or older; a CSV ZIP with 7-Zip (free), not Windows' own Extract.
- **Help** page "Saving and opening protected files": opening on another computer, the password, pen drives, Kannada in LibreOffice (choose UTF-8), what to do if a file is lost.
- **Notices** are read from the server when Home or Saved files opens, at most once in 5 minutes; never on a timer.
- **Saved files**: one row per save: date, purpose, format, protection, rows, save ID, state (Saved, Not written, Erased families inside, Reported deleted). Row actions: "I have deleted every copy", "Delete the file for me" (only where the file is still at its place and its hash is unchanged).
- **Home**: "A family was erased from {n} files you saved. Delete them and tell us." stays until each save is reported deleted. "{n} files saved more than 30 days ago. Delete the ones you no longer need." once each 30 days.
- Keys under `saveFile.*`, `savedFiles.*`, `homeSaves.*`. Every control works by keyboard; focus order follows the steps.

## Security and privacy

- The server records every save before any file is written; a save it refuses leaves no file. Recorded hashes let anyone prove what a file said when saved.
- Field groups are checked against the series and the grant on the server; the desktop's checkboxes are never trusted. Contact columns hold only consented households (S64 serves them so).
- Passwords never leave the computer and are never stored. Audit, logs and notices hold IDs, codes and counts only; never a file name or folder path.
- Staged bytes are encrypted with a key in memory and removed after the write or a refusal; after a crash, staging files are removed at the next start.
- The app cannot see or control a pen drive; the procedure page covers encrypted drives and loss.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Round trip, each format | Vitest in the main process, fixture `desk-series-kn` (2,000 households, Kannada and English names) | Excel with password, Excel plain, CSV ZIP, CSV plain: read back gives 0 differing cells, Kannada intact, codes (CSV), labels as the code lists and groups as the groups file |
| Row limits | Vitest with limits set to 1,000 and 1,048; nightly at the real limits with 1,048,577 synthetic person rows | Sheets never over the limit; CSV parts never over it; total rows equal the source (0 lost, 0 repeated) |
| Protection detectable | Vitest and a Python check (`msoffcrypto-tool`, `pyzipper`) in CI | The Excel file is an encrypted container and fails to open without the password; every ZIP entry is AES-256; both open with it |
| Watermark | Vitest | The save ID in every name, in every row and in the Excel properties |
| Record before write | End to end, Playwright's Electron driver (S59) with a fake server | Refusal: 0 files at the place; accepted: recorded time earlier than the file's write; network cut after the answer: state `unknown` then `not_written` offered |
| Server rules | Interface | Each error code of the table; counts unequal: 422; a named group without `export_named`: 403 |
| Notices | Interface with S39's erasure in the fixture | Erasing 1 of 50 households: a notice for each save holding it, 0 for a run without it, 0 for a save made after |
| Home cards | End to end | Card shown until "deleted" is reported; reminder after 30 simulated days, once |
| Permissions | Generated (S23) | 3 routes × every role and the five special callers; a phone session refused on all 3 |
| Canary | CI | 0 marked values in audit, logs and notices; no password in any log |
| Procedure | `check-runbooks` | The page passes |
| Dialog defaults | Component | The dialog opens with the whole download, its fields, Excel and a password chosen; Save is enabled once a purpose is picked |
| Excel for people | Vitest, read back with a reader library | Headers in the chosen language, labels and groups and no code columns, the "About this file" sheet with every column's machine name; CSV holds codes, labels and groups |
| Formula cells | Vitest in the main process, fixture names beginning `=1+1`, `+91`, `-5`, `@SUM(A1)`, a tab and a carriage return | Read back with a reader library and a CSV parser: every such cell is text (Excel cell type string; CSV value with a leading apostrophe), 0 formulas in any workbook |
| District split | Vitest with the split set to 1,000 rows, fixture over 3 districts | One workbook per district; per-district totals equal the source; every name carries the save ID |
| Password | Vitest | 10,000 passwords: 16 characters in four groups, 0 look-alike characters, 0 repeats |
| Notice traffic | End to end, request log | Notices read only on opening Home or Saved files, at most once in 5 minutes; 0 reads while idle |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| No network at Save | Nothing written; "Saving needs the server" |
| The answer is lost after the server recorded the save | The retry with the same key gets the same answer; the file is then written |
| The drive is removed or full during the write | The written copy's hash differs or the write fails; the entry reads Not written and asks to report it |
| A crash after recording, before writing | At the next start, staging removed; the entry reads Not written |
| The recipient cannot open an AES ZIP | `about.txt` and the procedure name a tool that can; or the person saves Excel instead |
| The grant expires mid-flow | `grant_required` (S58's lock answer); nothing written |
| A household is erased after a save | A notice within one job run; Home asks for deletion until reported |
| The password is lost | The file stays unreadable; the person saves again (a new save ID); Saved files offers to report the old one deleted |
| The other computer has Excel 2007, Google Sheets or Excel on the web | It cannot open a protected file; the Done screen and Help name what can (Excel 2010 or later, LibreOffice) |
| Antivirus or mail removes an encrypted ZIP | Help suggests protected Excel instead; the register still holds the save |
| A statewide Excel save | Written one workbook per district so each opens on an ordinary computer |

## Acceptance criteria

- [A] The four combinations of format and protection round-trip 2,000 Kannada and English households with 0 differing cells, labels in the chosen language and analysis-group columns present.
- [A] With 1,048,577 person rows, no Excel sheet holds more than 1,000,000 data rows, no CSV part more than 1,048,576 lines, and the parts hold exactly 1,048,577 rows in all.
- [A] Every protected file fails to open without its password and opens with it (Excel agile encryption detected; every ZIP entry AES-256), 4 of 4 checks.
- [A] The save ID appears in the file name, in every row and in the Excel properties of 100 percent of parts written in the tests.
- [A] A refused save leaves 0 files at the chosen place, and every accepted save's server record precedes its file's write (20 of 20 runs).
- [A] After one erasure, notices are raised for exactly the saves that held the household (0 missed, 0 extra in the fixture) and Home shows the card until each is reported deleted.
- [A] The generated permission tests pass for the 3 routes, a phone session is refused on all 3, and a named field group without `export_named` is refused.
- [A] The privacy canary finds 0 marked values and 0 passwords in audit rows, logs and notices.
- [A] Desktop screen checklist (S59) for Save to a file and Saved files: five states; identical keys in `en` and `kn` with no hard-coded text; both themes; three text sizes; every control usable by keyboard and named for screen readers; text contrast at least 4.5 to 1; 200 percent window scaling with nothing clipped; targets at least 32 by 32.
- [F] On a Windows and a Mac test computer, Excel opens a password-protected file with its password and shows Kannada correctly, and a CSV ZIP opens with the tool the procedure names. Gate G4.
- [F] A person follows `saved-files-and-pen-drives.md` with an encrypted pen drive and records each step as done. Gate G4.
- [X] Saving the statewide dataset of `analytics-30l` (30 lakh people) as protected Excel finishes in under 30 minutes on a stated test computer (engineering default). Stand-in: `analytics-1l` on CI's Windows runner, scaled. Gate G4.
- [A] The Save dialog opens with the whole download, its fields, Excel and a password already chosen, so a save needs only a purpose and a place.
- [A] Excel files show headers in the chosen language, labels and groups without code columns, and an "About this file" sheet listing every column's machine name; CSV files hold codes, labels and groups.
- [A] Above the split threshold, Excel is written one workbook per district, with per-district totals equal to the source (0 lost, 0 repeated) and the save ID in every name.
- [A] 10,000 generated passwords are each 16 characters in four groups of four, with 0 look-alike characters and 0 repeats.
- [A] The desktop reads notices only when Home or Saved files opens, at most once in 5 minutes, and sends 0 notice requests while idle.
- [F] A person who is not technical saves a protected Excel file to a pen drive, opens it on another computer with Excel 2010 or later or LibreOffice using the password, and sees Kannada correctly, with only the Done screen and the Help page. Gate G4.
- [A] Cells beginning with `=`, `+`, `-`, `@`, a tab or a carriage return are written as text in every format (6 of 6 cases in Excel and CSV), and the saved workbooks hold 0 formulas.

## Completion conditions

- The library assessment is recorded in desktop-application section 3, with licences.
- The purposes list is marked for the committee's and the lawyer's review (OQ-37) in FIELD-VERIFICATION.

## Documentation updates

- `docs/data-dictionary.md`: the two tables, `config` and `job_schedule` rows, the local `saved_file` columns. OpenAPI snapshot and `routes.yaml`: three routes.
- `docs/architecture/desktop-exports.md` section 6: the save ID made on the computer and the record-then-write order; the splitting reading. `desktop-application.md` section 3: the file libraries.
- `docs/architecture/screen-map.md`: the desktop screens. `.claude/rules/privacy-and-data.md`: passwords of saved files never stored or logged. `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S69** reads `desk_file_save` and `desk_file_erasure_notice` for the export register, adds the digest lines and the lost-drive procedure that links this page. **S70** attacks the three routes and repeats the statewide save timing.
- Stand-ins left: the purposes list (committee, OQ-37); Excel on real computers (G4).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-37 | Input with stand-in before G4: how erasure applies to saved files, and the purposes' wording; notices and the holder's statement until then |
| OQ-36 | Resolved 2026-12-21: a `viewer` may hold `export` for the profile group only; the server refuses it named and contact groups |
| OQ-16 | Input with stand-in: Kannada wording awaiting review |

## Master plan sections implemented

- Part 22: Downloads (formats, purpose, watermark, log, the server's checksum, the Excel row fact); "a file cannot be made uneditable".
- Part 9: data leaving the system, as amended by PA-41. Part 10: the erasure path followed into copies (with S39). PA-41; ADR-0046; ADR-0047.

## Progress notes

- [ ] 1 Writer libraries chosen by written criteria
- [ ] 2 Migration and data dictionary
- [ ] 3 Coded lists
- [ ] 4 Save route
- [ ] 5 Notice job and the two notice routes
- [ ] 6 Local register table
- [ ] 7 File writer
- [ ] 8 Save flow
- [ ] 9 Saved files screen, Home cards, reminder
- [ ] 10 Procedure page
- [ ] 11 Wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: formula cells written as text (desktop-exports section 6), with a test and one criterion appended; the "About this file" sheet says "update number".
- 2026-12-21, planning revalidation (owner's message of 18:44: simple, no added load). The six save steps became one dialog with defaults and "More choices"; Excel is laid out for people (headers in the chosen language, labels, an "About this file" sheet) while CSV keeps codes; large Excel saves split by district; a 16-character password in groups; where each file opens; notices read without polling and the job made hourly; the `viewer` role applied. No criterion was weakened. No code exists.
