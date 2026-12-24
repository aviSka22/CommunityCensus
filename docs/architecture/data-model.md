# Data model

The shape of the server database and the phone database, and the rules for changing them. Source: master plan Part 10 and Part 8. Exact columns are fixed by the stage that creates each table and recorded in `docs/data-dictionary.md`, which every migration updates in the same commit (CI checks this). Conventions for code are in `.claude/rules/database.md`. Decisions: ADR-0021 (bytes and identifiers), ADR-0025 (server foundations).

## 1. Identifiers

| Thing | Identifier | Made by |
| --- | --- | --- |
| Household, person | Random UUID (version 4) | The phone, when the draft is created. Kept for life. |
| Household reference | Device code plus a per-phone counter, for example `K7F-0042` | The phone. The device code is issued by the server at first sign-in. |
| Member, device, assignment, organisation, invitation, approval, announcement | UUID | The server |
| Area | A fixed UUID committed in a reference file | Planning time for the state, 31 districts and 240 taluks; the loader for hoblis, villages and wards |
| Ledger entry | A whole number with no gaps, plus an epoch | The server, under the head-row lock |
| Form version, question, option | A stable code that is never reused | The form definition |

Supplied codes (LGD, KGIS) are attributes, never keys: two taluks have no LGD code and four have no KGIS code.

## 2. Server tables by group

Stage numbers show where each group is created.

| Group | Tables | Rule | Created in |
| --- | --- | --- | --- |
| Submissions | `submission` (record ID, revision, bytes, hash, device, member, form version, received time, ledger number, erased flag) | Added, never changed. The one exception is the erasure function. | S02 |
| Ledger | `ledger_entry` (number, epoch, event type, subject, content hash, previous hash, entry hash, actor, time); `ledger_head` (one row) | Added, never changed | S02 |
| Register | `household`, `person` (coded columns from Part 10; added answers as JSON by question code; status; version) | Changed only by the projector applying a ledger event. Can be rebuilt. | S02 tables, S08 projector |
| History | `household_version`, `person_version` | Added, never changed | S08 |
| People and access | `member`, `device`, `session`, `otp_code`, `otp_attempt`, `otp_lock`, `step_up_challenge`, `invitation`, `assignment`, `organisation`, `viewing_switch`, `member_photo`, `member_freeze` | Changes are audited. `member` carries `version` (first commit wins, PA-35) and `former_ids`, the IDs a phone of that member held before a restore (PA-51). `otp_code.verify_key` tells a repeated verify from a reused code (PA-51). A stop, restore, move, end of role or number change is one direct step by one leader, with its audit entry; no table holds a waiting request (PA-44). `member_freeze` and `member.frozen` hold the owner lock, which has no end time (PA-45); they keep their names (engineering default). | S02, S05, S19, S22 to S28, S41 |
| Reference | `area`, `area_alias`, `sub_community`, `form_version`, `question`, `option`, `consent_notice`, `location_rule`, `expected_households` (added to only, each value with who set it and when); the Forms area's `form_draft`, `form_draft_editor`, `form_try` | Versioned. Retired, never removed. | S10, S14, S15, S34, S56 |
| Workflows | `approval_request`, `approval_decision`, `household_release` (the stored source of each release that is not a leader's own decision, so a rebuild can derive it again; added only: PA-51), `held_review`, `correction_request`, `correction_item`, `duplicate_candidate`, `privacy_request`, `erasure_list`, `erasure_list_copy`, `quality_flag`, `verification_call`, `already_counted_check`, `extract_job`, `extract_freeze`, `extract_download_ticket` | Each step audited | S15, S17, S33, S37 to S40, S47 |
| Messages | `announcement`, `announcement_recipient`, `push_registration`, `push_send`, `member_alert_preference` | Kept to closure | S26, S41, S55 |
| Operations | `audit_event`, `audit_checkpoint`, `device_report` (each member file's latest check-in report, one row per file ID and file number, `file_no`, which is 1 for a member's first file on that phone; replaced only by a report with a higher counter: PA-32, PA-33, PA-47), `phone_event` (what a phone reported that needs attention, inserted once by its phone-made ID, never replaced), `receipt_log`, `secured_marker`, `resend_instruction`, `daily_total`, `duplicate_scan_state` (one row: how far duplicate scoring has read), `backup_run`, `reconciliation_run`, `rebuild_run`, `job`, `job_schedule`, `idempotency_key`, `config`, `diagnostic_event`, `alert_state`, `alert_event`, `status_card_viewer`, `weekly_sheet`, `weekly_sheet_row`, `export_run` | Added; audit kept a year or more; by-products pruned by the retention function (section 3) | S02, S08, S17, S30, S34, S37, S42, S43, S45, S47, S49 |
| Reports (switched off) | `report_household_summary`, `report_person_summary`, `report_collector_summary` | Written only while `report_summaries_enabled` is true; empty in the first release; switched on in S63 | S48 |
| Desktop (after the first release) | `desk_grant`, `desk_computer`, `desk_viewer_area`, `desk_session`, `desk_otp_code`, `member_totp`, `report_demand`, `export_series`, `desk_export_run`, `desk_export_chunk`, `desk_file_save`, `desk_file_erasure_notice`, `constituency` | Grants, viewer districts and computers changed by owners and audited; desk sessions and codes as the phone's, in their own tables; `report_demand` one row; export rows added and moved through their states; nothing deleted | S58, S60, S63, S64, S66, S67 |

Each stage that adds a table adds it here in the same commit (W-06). The exact columns are in the stage file and, once built, in `docs/data-dictionary.md`.

## 3. Rules the database itself enforces

- The application login cannot delete rows, empty tables or change structure. A separate release login runs migrations. Neither is a superuser.
- `submission`, `ledger_entry`, the history tables and `audit_event` accept additions only. This is enforced by privileges and triggers, with tests that try to break it using the application login.
- **The ledger.** The next number and the previous entry's hash are taken while holding a lock on the single `ledger_head` row, never from a sequence, so no reader sees entry `n+1` before `n`. Each entry stores its own hash: SHA-256 over a fixed text of its fields. **Lock order** (PA-35, PA-51), for every transaction: the request row, the household rows in ID order, the audit lock, the ledger head. So the audit checkpoint, a sync item and two changes to one household never deadlock.
- **Retention** (PA-35) prunes by-products only, by one database function run daily from the worker's job table, which writes an audit entry per run: `idempotency_key` and finished `job` rows after 30 days, `push_send` after 30 days, the `timing`, `session_health` and `measure` rows of `diagnostic_event` after 90 days, `already_counted_check` after 7 days. Nothing else is ever pruned: not submissions, the ledger, the register, history, audit, receipts, device reports, phone events, markers, or the OTP and session tables (S02).
- **First commit wins** (PA-35). When two people change the same member, role, organisation or request at once, the first to commit wins; the second is refused and shown the current state. Nothing is merged. A member row carries a version for this.
- **Erasure** is the one path that blanks stored bytes. One database function does it, callable only with the ID of an approved erasure request. It blanks the personal fields in the register and history, replaces the submission's bytes with a marker that keeps the hash, and adds the ID to `erasure_list`. The list is also written to write-once storage off-site, is applied again after any restore, and is checked by the sync route on every insert.
- **Nullable columns** (PA-51). Every `household` column that an unreadable record's row does not fill is nullable; that row holds only the ID, status, hold reason, version, collector, device, received time and ledger number (S02, S08).
- **The desk logins** (ADR-0048) hold only the grants S58 lists. `census_desk` gains two on shared tables: INSERT on `job` (S61, the owner alert) and SELECT on four columns of `audit_event` (S69, the renewal check) (PA-51).
- Every household row carries its village, hobli, taluk and district IDs, so "inside my area" is an indexed filter in the query.
- Indexes from the first stages: area and status; collector and date; mobile number; name key; ledger number. Report indexes are added when the desktop application needs them.

## 4. The projector and the rebuild

One pure function per byte-format version turns a stored submission into register and history rows. It runs when a record arrives, inside a savepoint of the submission's transaction, and it is the same function the register rebuild runs from the first ledger entry. If it fails, the submission and its receipt stand and the household is held as `unreadable`. A projector for every format and form version ever released is kept and tested until the census closes.

## 5. Statuses of a household

Active (counted), Held (not counted until released), Duplicate, Withdrawn, Erased: as master plan Part 10. One shared "counted" filter, defined in S27 and used by every count, is the only definition of "in the counts".

- Held arises only from the hold rules in [sync-protocol.md](sync-protocol.md), section 7. Quality flags never hold a record.
- A held record is released by a leader in the area. There is no way to send a counted record back to Held.
- Returned means a leader declined to release a held record, with a reason. It stays Held; if the family is real, it is visited again and entered as a new household.
- An entry outside the collector's area is Active, carries a flag, and is listed for the leaders of the area it was collected in (CO2).

## 6. Areas

- Levels: state, district, taluk, hobli, village or ward. The state row exists so that state-wide assignments point at an area like any other.
- The 31 districts and 240 taluks come from `data/boundaries/` and `data/reference/places/`, with fixed IDs committed in `data/reference/places/area-ids.csv` (created in S14). The map stage fills shapes and codes by matching the name pair, and fails on any mismatch.
- `area_alias` holds other names a place is found by: former district names, older English spellings, short forms and Kannada variants. Aliases are searched, never displayed.
- Hoblis, villages and wards come from the official source the owner chooses (D5). Until then development and test use a synthetic list of realistic size below the real taluks. Live lists are loaded by the loader script before the pilot.
- **A list and its version** (S14). A server and an app hold one list of hoblis, villages and wards, by name: `synthetic-1`, later an official one. The districts and taluks belong to every list. `data/reference/places/VERSION` counts the changes of all lists together. Each row says in `changed_in` in which version a phone last had something to learn about it, and the highest of them is the list's version. A phone asks for the rows above the version that it has, so a load that holds a change without a new number is refused.
- A village or ward always lies in a hobli, because a record names all four (engineering default). A place never moves: it is retired, and added again under a new ID.

## 7. Names and text

- Text is stored as typed, after Unicode NFC normalisation, trimming and collapsing of spaces at Save.
- **Comparison key, version 1** (shared by the phone and the server, with one set of test vectors): NFC; remove zero-width joiner and non-joiner; lower-case Latin letters; drop full stops; NFC once more, because a sign that is taken away can leave two that belong together. Used for the same-name check, the on-phone duplicate warning and place search. The vectors are `data/reference/text/comparison-key-v1.json`; the two implementations are `apps/mobile/src/services/text/comparison-key.ts` and `server/app/core/text/comparison_key.py`. The key is made of the text as it is saved. It is stored in tables and in the place list, so a change is a version 2 beside version 1, never an edit (S11).
- **Word keys, version 1** (shared in the same way; S14): the words by which a place is found. Spaces, brackets, hyphens and other punctuation stand between words. Each word is a comparison key with Latin digits. A word begins after a full stop too, and does not end at one, so "K.Hosahalli" is found by "Hosahalli" and "K.R.Nagar" by "KR Nagar" (engineering default). A name is found when every typed word begins one of its keys.
- **Name key for duplicate finding** (S37): built on the comparison key. Kannada is transliterated to Latin and reduced to a consonant skeleton, and candidates are compared by trigram similarity. Tested on the prepared name set of master plan Part 16.
- Mobile numbers are stored in full. Kannada digits typed into a number field are converted to Latin digits.

## 8. The phone database

One encrypted file per member ([security.md](security.md), section 5). A member has more than one only when an earlier file would not open: it is kept aside, untouched, beside the fresh one (PA-47). A separate practice file holds make-believe families only; it is the one file that is emptied and recreated (S20, PA-26).

The columns of every table that stands are in the [data dictionary](../data-dictionary.md), "Phone database". Those marked with a stage came, or come, with it, through the migration runner.

| Table | Holds |
| --- | --- |
| `draft` | One row per unfinished form: IDs, form version, answers, and where it stands, down to the question (S13); what the phone has found of its location, and the server's answer to "already counted?" (S15) |
| `record` | One row per household: ID, reference, state, flags, hold reason, server status, trim time |
| `revision` | One row per Save: record ID, revision number, bytes, hash, saved time. Never updated. |
| `receipt` | Verified receipts, with ledger number and epoch |
| `sync_attempt` (S09) | Attempt counts, next attempt time, last answer code |
| `declined_tally` (S13) | By village, how many families did not agree to be counted. It only rises |
| `inbox_item` (S26) | Announcements and notices, with each item's read state, kept on the phone and never sent (PA-30) |
| `phone_status` | Secured marker, epoch, last contact, versions |
| `form_definition` (S10) | The versions of the form that this phone holds, each with its exact text, its hash, its status and its start |
| `form_state` (S10) | One row: the marker of the last page of versions and location rules that was stored, and whether the member tries out versions before they are published |
| `location_rule` (S15) | Whether phones look for their location, for the state and for each district that has a rule of its own |
| `household_key` (S15) | By household, the mobile number and the comparison key of the head's name, for the warning that a family stands on this phone already |
| `place_recent` (S14) | The villages that the member has chosen, for the top of the list when they look for one in that taluk again. A help, never a record |

Reference data (forms, sub-communities) lives in the member's database. Version 1 of the form is part of the app and is put into every file that does not have it, so a form always opens. A page of versions is stored only when every text in it has its hash, in one transaction with the marker, so a fetch that is cut off leaves the last complete set in use. No version is deleted: a form is finished on the version that it was begun on. Practice mode uses its own separate file, and nothing in it is a record.

The places are a file of their own, `places.db`, which holds nothing of a member and has no key (S14, PA-49). It comes with the app and is copied beside the members' files. The copy is searched through a connection that cannot write. The app's own list takes the place of the copy where it is another list, or a later version of the same one, or where the copy cannot be read, or where the log beside it finds no room to go into the file: a list that can be made anew never costs a household its room; an app with an earlier version changes nothing. Pages of changes stand beside the list until the last of them is here, and one transaction takes them over together with their version. Inside the file each place's UUID is stored once and whole-number row keys link the tables; no row number leaves it. Its tables are in the [data dictionary](../data-dictionary.md), "Places file".

The phone's structure has a version number; the record bytes have their own format version. Both are constants in the build, and only a new store build can change them (PA-46).

## 9. Changing structure

- Server: forward only, additive (new tables, columns, indexes, summaries). Migrations are hand-written with Alembic, run with the release login, and their downgrade raises an error. A release that touches tables is first run against last night's backup on a restore target (PA-13), and a restore point is marked before it runs live.
- Phone: additive only, through the migration runner. A change must stay readable by the previous app version.
- If reshaping ever seems unavoidable, follow rule 5 of [ROADMAP](../ROADMAP.md)'s "How work proceeds": take the simplest additive option that keeps every record and record it in OPEN-QUESTIONS. The submissions as received make even that safe.

## 10. Background jobs

One `job` table read with `FOR UPDATE SKIP LOCKED` by the one worker, with run-at time, attempts and a unique key, and a `job_schedule` table for the nightly and periodic jobs. No queue library and no broker.

## 11. Built now for the desktop application

The desktop application (PA-40, ADR-0044) reads through the change feed of section 3 and the version rows, so it needs no new register column (ADR-0045). The first release adds only the consent notice's desk purposes (S10, S13), the frozen option lists' content note (S06, S10) and the change-feed rule (`.claude/rules/database.md`, checked by S48 with Q35 to Q38); nothing is added to what families are asked (PA-42). The route registry's `client` field, the desk actions and desk sessions (in their own table, `desk_session`) come with S58 and S60.

As master plan Part 10: coded columns for every profile answer, added answers searchable by question code, daily totals per area, the name key and mobile index, the job queue, the approvals mechanism, the audit trail and the file store. The permissions reserved for analytics exist in the model, switched off. `session.client_kind` stays as S05 reserved it; the desktop does not use it, because its sessions live in `desk_session` (S60).
