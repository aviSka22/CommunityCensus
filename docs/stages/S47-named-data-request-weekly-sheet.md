# S47. The named data request route and the weekly totals sheet

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A named list leaves the system only by one written route. A super admin or owner raises a request in the app for one district, chosen fields and a stated purpose; a different super admin or owner approves it through the one approvals mechanism; the technical team is told on its alert channel and runs one tested script that refuses anything but one approved district, writes the request number and the requester's name on every row, and logs the run. The requester alone, signed in, with a step-up proof for each download, receives the file for 72 hours; then it is deleted. Every owner is alerted and sees the request, the approval and the delivery in the digest. Any owner can freeze all extracts at once. Each week owners and super admins receive in their inbox a sheet of counted households and people by district and taluk, with no names.

**Why.** Without a download screen, leaders will ask for lists informally, and that is the most dangerous route (Part 12, "The request route for named data": "No request, no extract. There are no exceptions for rank."). Part 9 limits data leaving the system to this route. The committee needs weekly totals without names (Part 12, "Totals for the committee"). D9 is the default adopted.

Requirement codes delivered here: OP3.

## Scope

**In scope.**
- Raising a request (district, fields from a reviewed list, purpose code and text); the S33 kind `named_data_request` switched on with its effect and description.
- The technical team told through S30's alert channel; the runbook page; the extract script `ops/extract/run` and its rehearsal.
- Delivery to the signed-in requester only: a 5-minute single-use ticket after a step-up proof, the file streamed over the pinned API, handed to the phone's share sheet; deletion after 72 hours; the checksum kept.
- Owner alerts `named_request` (asked, approved, produced) through S41, and digest marks.
- The extract freeze switch, with its test; the breach page line.
- The weekly totals sheet: built from `daily_total`, delivered as an inbox notice, shown as an in-app table.
- Screens "+ Named data request" and "+ Weekly totals sheet"; their rows on the Team landing.

**Out of scope.**
- Self-service downloads, filters and reports: the desktop application (S64 to S66). The full portable export: [S49](S49-portable-export-data-dictionary.md).
- Approving: S33's Approvals screen (used, not changed). The breach page itself: S46.
- Load figures for the script on 30 lakh people: [S51](S51-load-performance-testing.md). Scripted attacks on these routes: [S52](S52-security-testing-hardening.md).

## Dependencies and inputs

**Earlier stages.**
- [S33](S33-approvals-audit-trail.md): `register_kind`, `create_request`, `decide`, the `named_data_request` policy entry, Approvals and Approval request, the audit catalogue and coverage checks, the risky-action pattern.
- [S34](S34-daily-totals-basic-overview.md): `daily_total`, the counted filter, the state row, `GET /v1/overview` (the equality test).
- [S41](S41-owner-alerts-digest-push-freeze.md): `raise_owner_alert` and kind `named_request`, the digest marks, push titles.
- [S46](S46-procedures-operations-documents.md): the runbook page form and the breach page's line that this stage fills.

Reached through them or earlier in the roadmap: the file-store interface and `files.link_seconds` 300 (S03); `area` and the district picker (S14); the actions `named_request.raise`, `named_request.approve`, `extract.freeze`, `weekly_sheet.read` (S22); `send_notice`, `inbox_item` (S26); the counted filter (S27); the Team landing row registry (S28); `send_alert` and the privacy canary (S30, Phase 3).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| D9: named data only by this route | Default adopted |
| The field list the committee allows (D4) | `data/reference/extract/fields.yaml` from form version 1's coded columns; reviewed before G2 |
| Named super admins, owners and technical-team accounts (D6) | Synthetic members; a named technical person `tech-test` in CI |
| The hosted test environment (D14) | The compose stack; [X] row for the rehearsal on the host |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [security.md](../architecture/security.md) sections 6 (derived rows: freeze extracts, the weekly sheet), 8, 9 and 10 (file links, named extract). [data-model.md](../architecture/data-model.md) sections 2, 3 and 5. [data-export.md](../architecture/data-export.md) section 2 (how this route differs from the export).
- [screen-map.md](../architecture/screen-map.md): Team. [release-and-operations.md](../architecture/release-and-operations.md) sections 8 and 9. [design-system.md](../architecture/design-system.md) sections 5 and 10.
- ADR-0010, ADR-0012, ADR-0027. Master plan Part 9 ("Data leaving the system"), Part 12 (the request route; totals for the committee).
- `.claude/rules/access-audit.md`, `privacy-and-data.md`, `server-api.md`, `ops.md`, `ui-i18n.md`.

## Implementation activities

1. **Migration**: `extract_job`, `extract_download_ticket`, `extract_freeze`, `weekly_sheet`, `weekly_sheet_row`, the sequence `extract_number_seq`, the `config` and `job_schedule` rows; grants; data dictionary.
2. **Field list** `data/reference/extract/fields.yaml` with schema and loader: code, the register column it reads, row level (`household` or `person`), labels in both languages. Household examples: head's name, contact mobile, sub-community, ration card type. Person examples: name, relation, gender, age. Never: consent details, collector, location, notes, erased values.
3. **Kind** `named_data_request`: `register_kind` with its description (district names, field labels, purpose code, request number; the purpose text as the request's note) and its effect (state `approved`, `approved_at`; `send_alert("extract_approved", counts, run_id = job ID)` to the technical team; owner alert `approved`). Set `enabled: true`.
4. **Routes** to raise, list and read requests (API changes). Raising creates the `extract_job` and the approval request in one transaction and raises owner alert `asked`.
5. **Script** `ops/extract/run --request <id>`, in the server image, run with a named personal account: refuse unless the job is `approved`, approved within 7 days, extracts not frozen, the area is exactly one district; read Active households (the counted filter) of that district only, with an assertion that every row's district equals it; write UTF-8 CSV (with byte-order mark, RFC 4180 quoting), columns `request_number`, `requested_by`, `household_reference`, `district`, `taluk`, `hobli`, `village_or_ward`, then the chosen fields in file order; one row per household, or per person when a person field is chosen; a cell that begins with `=`, `+`, `-`, `@`, a tab or a carriage return is written as text with a leading apostrophe, as S66 does (PA-51); put it in the file store; record SHA-256, bytes, rows, `produced_at`, `expires_at` (+72 hours); audit `extract.produced`; notice `named_request_ready` to the requester; owner alert `produced`. `ops/extract/rehearse` runs the same on synthetic data and prints the checks.
6. **Delivery**: ticket route (step-up), file route (requester's session and an unused ticket), each download audited and counted. The file-store interface gains `delete(key)`; job `extract.expire` hourly deletes files past `expires_at`, sets `deleted_at` and state `expired`. A job past 7 days in `approved` becomes `lapsed`.
7. **Extract freeze**: route and table; while frozen, raising, approving (the effect raises), the script and downloads are refused. Unfreeze by a different owner (engineering default).
8. **Weekly sheet**: job `weekly_sheet.build`, Mondays 07:00 Indian time: for each district and taluk, counted households and people up to Sunday 23:59 Indian time and the week's additions, summed from `daily_total`; one `weekly_sheet`; notice `weekly_sheet_ready` to every active owner and super admin.
9. **Phone**: "+ Named data request" (list, New request, detail with Download), "+ Weekly totals sheet", rows on the Team landing for owners and super admins; the downloaded file goes to a temporary file in the app's cache, opens the share sheet, and is deleted when the sheet closes or at the next start.
10. **Documents**: `ops/runbooks/named-extract.md` (how the technical team is told, the checks before running, the command, what to record); the extract-freeze line of the breach page.
11. **Tests, catalogue entries with marks, wording, Maestro flows `named-request` and `weekly-sheet`.**

## Files and modules

- `server/app/modules/extracts/` (`models.py`, `service.py`, `kind.py`, `routes.py`, `script.py`), `server/app/modules/weekly_sheet/`, `server/app/core/files/` (`delete`), `server/app/worker/jobs/` (`extract_expire.py`, `weekly_sheet.py`), `server/migrations/versions/`, `server/tests/extracts/`, `server/tests/weekly_sheet/`.
- `ops/extract/run`, `ops/extract/rehearse`, `ops/runbooks/named-extract.md`, `ops/runbooks/data-breach.md` (one line).
- `data/reference/extract/fields.yaml`, `data/reference/approvals/reasons.yaml` (purpose codes), `data/reference/audit/actions.yaml`, `data/reference/permissions/routes.yaml`, `data/reference/notices/push-titles.yaml`.
- `apps/mobile/src/screens/team/named-requests/`, `src/screens/team/weekly-sheet/`, `src/services/extracts/` (in memory; temporary file), `src/i18n/`.

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `extract_job` | `id` uuid; `number` text unique (`NR-0001`); `approval_request_id` uuid; `requested_by` uuid; `district_id` uuid; `field_codes` text array; `purpose_code` text; `state` text (`waiting`, `approved`, `declined`, `expired_request`, `lapsed`, `produced`, `expired`, `refused`); `approved_at`, `produced_at`, `expires_at`, `deleted_at` timestamp, null; `produced_by` text, null (named technical person); `row_count` integer; `file_key`, `file_sha256` text, null; `file_bytes` bigint; `download_count` integer, default 0 | State moves forward only (trigger). Index (`requested_by`, `state`), (`state`). The purpose text lives in the approval request's note. |
| `extract_download_ticket` | `id` uuid; `extract_job_id`, `member_id`, `device_id` uuid; `step_up_challenge_id` uuid, unique; `issued_at`, `expires_at` timestamp; `used_at` timestamp, null | Used once; 5 minutes (`files.link_seconds`) |
| `extract_freeze` | `id` uuid; `frozen_by` uuid; `frozen_at` timestamp; `reason_code` text; `unfrozen_by` uuid, null; `unfrozen_at` timestamp, null | One open row at most |
| `weekly_sheet` | `id` uuid; `week_ending` date, unique; `built_at` timestamp; `households`, `people` integer | Added only |
| `weekly_sheet_row` | `sheet_id`, `area_id` uuid (district or taluk), primary key on both; `households`, `people`, `households_added` integer | Added only |

`config`: `extract.file_hours` 72, `extract.run_within_days` 7. `job_schedule`: `extract.expire` hourly; `weekly_sheet.build` Mondays 07:00 Indian time. Phone: no table change; sheets and requests are held in memory with their fetch time.

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/named-requests` | `role`, `named_request.raise`; subject area; step-up | `district_id`, `field_codes[]` (1 to 12), `purpose_code`, `purpose_text` (10 to 300) | `request` (`id`, `number`, `state`, `approval_request_id`) | 403 step-up codes, `extracts_frozen`; 404; 422 `not_a_district`, `bad_fields`, `bad_purpose` | `Idempotency-Key`. Audit `named_request.raised`. |
| `GET /v1/named-requests` | `role`, `named_request.raise`; list | `cursor`, `limit` 1 to 50 | `items[]`: `id`, `number`, district names, field codes, `purpose_code`, `state`, `requested_by` (ID, name), times | 422 `bad_cursor` | A read; no audit |
| `GET /v1/named-requests/{id}` | as above | none | The item, `purpose_text`, approval state, `produced_at`, `expires_at`, `row_count`, first 12 characters of the checksum, `download_count`, `can_download` | 404 | A read; no audit |
| `POST /v1/named-requests/{id}/download-ticket` | `role`, `named_request.raise`; the requester only; step-up | none | `ticket_id`, `expires_in` 300 | 403 `not_requester`, `extracts_frozen`, step-up codes; 404; 409 `not_produced`; 410 `expired` | `Idempotency-Key`. Audit `extract.ticket_issued`. |
| `GET /v1/named-requests/{id}/file` | `role`, `named_request.raise`; the requester's session | `ticket` | The CSV, named `NR-0001.csv` | 403 `not_requester`, `extracts_frozen`; 404; 410 `expired`, `ticket_used`, `ticket_expired` | Each success: audit `extract.downloaded` |
| `PUT /v1/extracts/freeze` | `role`, `extract.freeze`; step-up | `frozen`, `reason_code` | `frozen`, `since`, `by` (ID, name) | 403 `same_owner` (unfreeze by the owner who froze), step-up codes; 409 `already` | `Idempotency-Key`. Audit `extract.frozen` or `extract.unfrozen`. |
| `GET /v1/weekly-sheets` | `role`, `weekly_sheet.read`; list | `limit` 1 to 52 | `items[]`: `id`, `week_ending`, totals | none | A read; no audit |
| `GET /v1/weekly-sheets/{id}` | as above | none | `week_ending`, totals, `districts[]` each with `taluks[]` (IDs, both names, three numbers) | 404 | A read; no audit |

No route returns named rows except the file route, and only to the requester. The ticket is not personal data and the file route's address carries no name. All eight are in the registry, `routes.yaml` and the OpenAPI snapshot.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| + Named data request | Team landing (owners, super admins); `named_request_ready` notice | Shape | "No requests yet" with New request | Needs network and says so | "Could not load. Nothing was changed." with Try again; frozen: "Extracts are frozen by an owner." |
| + Weekly totals sheet | Team landing; `weekly_sheet_ready` notice | Shape | "The first sheet comes on Monday" | L: last fetched sheet with its week and time | As above |

- New request: one district (S14 picker at district level), fields as checkboxes with plain labels, a purpose choice and a box "Why is this needed?". The risky-action sheet says: "A different super admin or owner must approve. Every owner will be told. The file will carry your name on every row and is deleted after 72 hours."
- Request detail: state in words ("Waiting for approval", "Approved: the technical team will prepare it", "Ready until {time}", "Deleted"), Download (PIN or fingerprint, then the share sheet), "Downloaded {n} times".
- Weekly sheet: the week, the state's two totals, then districts in name order, each opening its taluks; three numbers a row; no sorting, filters or download.
- Keys: `namedRequest.*`, `weeklySheet.*`, `notices.namedRequestReady.*`, `notices.weeklySheetReady.*`, purpose and field labels.

## Security and privacy

- No request, no extract: the script reads only an approved job's district and fields; no other code path reads named rows into a file.
- The CSV never passes through logs, diagnostics, notices, pushes or the audit trail; audit rows hold IDs, counts and hashes. The temporary file on the phone is deleted after sharing.
- Active households only; erased and withdrawn values are never exported. The request number and requester's name on every row identify a leaked file.
- Notices name the request number only; the push title is fixed.

## Tests

Real PostgreSQL with fixture `extract-world`: S41's `owners-world`, two districts of synthetic households with every status, and a named technical person.

| What | How | Expected |
| --- | --- | --- |
| Raise and approve | Interface | Super admin raises; the same person cannot approve (S33); a second super admin approves; owners get `asked` and `approved` once each |
| Script refusals | Command tests | Not approved, declined, lapsed (8 days), frozen, an area that is a taluk or two districts: each refused with its code and audited; nothing written |
| Script output | Command test | Rows equal the district's Active households (or their people); 0 rows of the other district or of other statuses; every row holds the number and the requester's name; checksum matches |
| Formula cells | Command test, names beginning `=1+1`, `+91`, `-5`, `@SUM(A1)`, a tab and a carriage return | Each is text in the CSV (6 of 6) |
| Delivery | Interface | Requester with proof: ticket; ticket used twice: `ticket_used`; at 301 seconds: `ticket_expired`; approver or another owner: `not_requester`; after 72 hours: `expired` and the object gone |
| Freeze switch | Interface | Frozen: raise, the approval effect, the script and download each refused (4 of 4); unfreeze by the same owner refused; by another allowed |
| Digest and alerts | Interface | Asked, approved, produced each alert every owner once; request, approval, delivery and each download in the next digest |
| Weekly sheet | Job test | Totals equal `GET /v1/overview` at the same moment for the state, 31 districts and 240 taluks; 0 names or numbers; one notice per owner and super admin |
| Canary | CI | 0 canary values in logs, audit rows, notices and pushes during the suite |
| Routes | Interface | Good, bad, repeat; generated permission rows; special callers |
| Screens | Component, screenshot matrix, Maestro | The design-system section 10 checklist; share sheet opened and temporary file gone |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| Pressure for a list outside the route | The script cannot run without an approved job; nothing else writes named rows |
| A named list leaks | The watermark names the request and requester; any owner freezes extracts; the breach page applies |
| The technical team is slow | The job lapses after 7 days; the requester asks again |
| A download link is passed on | It works only with the requester's session and an unused ticket, for 5 minutes |
| The weekly job fails | S30's failed-job alert; `weekly_sheet.build --week` rebuilds it |

## Acceptance criteria

- [A] A rehearsal on synthetic data produces a file whose every row carries the request number and the requester's name, logs the run, and refuses a second district (Part 18, Stage 5).
- [A] The script refuses an unapproved, declined, lapsed or frozen request and any area that is not exactly one district (6 of 6), writing nothing.
- [A] The file holds only Active rows of the one district: 0 rows of another district or of Held, Duplicate, Withdrawn or Erased households.
- [A] Only the signed-in requester with a fresh step-up proof can download; a ticket works once for 5 minutes; after 72 hours the file is gone and the route answers `expired`.
- [A] While extracts are frozen, raising, approving, running and downloading are each refused (4 of 4); unfreeze by the same owner is refused.
- [A] Re-test of S41 (TRB-20): `named_request` asked, approved and produced each reach every owner exactly once, and request, approval and delivery appear in the next digest.
- [A] The weekly sheet's totals equal the basic overview's at the same moment for the state, 31 districts and 240 taluks, hold no name or number, and reach every owner and super admin once.
- [A] The eight routes pass good, bad and repeat tests and are in the registry, `routes.yaml` and the OpenAPI snapshot.
- [A] Screen checklist for "+ Named data request" and "+ Weekly totals sheet": five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says.
- [X] On the hosted test environment the technical team runs the route end to end from the runbook. Stand-in: the compose stack. Runbook: `named-extract.md`. Gate G2.
- [F] A real super admin and a second approver rehearse the route on the test environment, and the requester opens the file in a spreadsheet app with Kannada shown correctly.
- [A] Cells that begin with `=`, `+`, `-`, `@`, a tab or a carriage return are written as text (6 of 6), and the file holds 0 cells a spreadsheet would run as a formula (PA-51).

## Completion conditions

- The catalogue holds every action here with `digest: true` (and `owner_alert: true` on raised, approved, produced); the coverage check passes.
- The breach page's extract-freeze line and `named-extract.md` exist and follow S46's page form.

## Documentation updates

- `docs/data-dictionary.md`: five tables, the sequence, `config` and schedule rows. OpenAPI snapshot: eight routes. `routes.yaml`. [data-model.md](../architecture/data-model.md) section 2: the new tables (`extract_download_ticket`, `extract_freeze`, `weekly_sheet`, `weekly_sheet_row`; `extract_job` is listed there).
- [screen-map.md](../architecture/screen-map.md): the two screens confirmed; "What a notice opens" gains the two notice kinds. `.claude/rules/privacy-and-data.md`: "named rows leave only through `ops/extract/run`".
- `ops/runbooks/named-extract.md`; the breach page line; `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S49** keeps the export separate from this route. **S51** times the script on 30 lakh people. **S52** attacks the eight routes (another district, a forged ticket, a passed-on link). **S54** lists the rehearsal on the go-live checklist.
- Stand-ins left: the field list awaiting the committee (D4, G2); synthetic people (D6); the hosted rehearsal (D14, G2); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D9 | Default adopted: named data only by this route, plus the weekly sheet |
| D4 | Input with stand-in: the fields the committee allows; form version 1's codes until reviewed before G2 |
| D6 | Input with stand-in: named super admins, owners and technical-team accounts |
| D14 | Input with stand-in: the hosted test environment for the rehearsal; the compose stack until G2 |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 12: the request route for named data (steps 1 to 5); totals for the committee (the weekly sheet); "Producing a named extract" by the technical team. Part 9: "Data leaving the system"; the super admin insider row (second approver, stated purpose, watermark, alert to every owner); the breach plan's freeze switch for downloads.
- Part 3: OP3. Part 18, Stage 5: "The request route for named data, with its script. The weekly totals sheet."; accepted when "a rehearsal of the request route produces a watermarked, logged file and refuses a second district".

## Progress notes

- [ ] 1 Migration
- [ ] 2 Field list and loader
- [ ] 3 Approval kind switched on
- [ ] 4 Request routes
- [ ] 5 Extract script and rehearsal
- [ ] 6 Delivery, deletion, lapse
- [ ] 7 Extract freeze
- [ ] 8 Weekly sheet job
- [ ] 9 Phone screens and share
- [ ] 10 Runbook and breach line
- [ ] 11 Tests, catalogue, wording, flows
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): formula cells in the named CSV are written as text.
- 2026-12-22: updated for PA-45 (owner's decisions of 2026-12-22): the extract freeze no longer cites the account freeze.
