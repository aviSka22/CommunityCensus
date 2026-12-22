# S69. Owner tools: export register, audit search and desk procedures

Phase 10: Maps, charts, owner tools and the desktop release (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Owners and super admins holding the `audit` right search the audit trail on the desktop by actor, subject, action and time, and see IDs and codes only; the first page answers in under 5 seconds over 3 crore rows. Owners see the export register: every series, run and saved file, with holders, purposes and counts, and every save not yet confirmed deleted after an erasure. Renewing a desk grant every 180 days starts from a review screen that shows the holder's register. The owners' daily digest gains desk lines: sign-ins, runs, saves, PDF summaries and alarms. Four written procedures, in S46's page form, cover giving and ending desk access, a lost or stolen computer or pen drive (with the breach steps), the renewal review, and closing desk access when the census closes.

**Why.** Part 22 lists "audit search" and "system pages" under Administration for owners and super admins, and a log for every download. PA-41 replaces the 72-hour expiry with a purpose and a server-recorded watermark, renewal every 180 days and a register owners can read. desktop-access-control section 5 asks owners to see desk sign-ins, runs, saves and alarms in the digest; section 6 sets the breach steps and the erasure follow-through. Part 15 asks for written procedures, one page each.

Requirement codes delivered here: none; supports PA-40, PA-41 and master plan Part 22.

## Scope

**In scope.**

- `GET /v1/reports/audit` (S48's reserved path, now working) and `GET /v1/reports/export-register`.
- Desktop owner screens: Audit search, Export register, Grant review.
- A server check that an owner renewing a grant has read that holder's register within the last 24 hours (engineering default).
- The digest section `desk` registered with S41's digest.
- `ops/desk/affected-households`: from a save, a computer or a holder, the household IDs and counts by village held there.
- Four procedure pages under `ops/runbooks/desk/`, extending S46's set, with the breach page's desk lines.

**Out of scope.**

- Giving, renewing and ending grants (the routes, and the second owner's confirmation recorded on `desk_grant`): S58; the grant screens of sign-in: S60. This stage adds the review step only.
- The audit trail, its catalogue and checkpoints: S02, S33. The command-line audit search on an owner's written request: [S46](S46-procedures-operations-documents.md) (unchanged).
- Saves, notices and the holder's own list: [S66](S66-desk-saved-files-export-register.md).
- System pages, families' requests with due dates and invitations from a list: outline items (A09), not planned here.
- Closing the census itself: C01.

## Dependencies and inputs

**Earlier stages.**

- [S46](S46-procedures-operations-documents.md): the page form (six headings), `tools/docs/check-runbooks` and `walk`, `ops/scripts.yaml`, `ops/routine-calendar.md`, the final `data-breach.md` and `admin-account-taken-over.md`, `roles-and-duties.md`.
- [S61](S61-desk-records-browsing.md): the desk reading alarm and its config row.
- [S62](S62-desk-search.md): the desk search alarm and its config row.
- [S66](S66-desk-saved-files-export-register.md): `desk_file_save`, `desk_file_erasure_notice`, the save audit actions, `saved-files-and-pen-drives.md`.

Reached through them (TESTED before this stage starts): `audit_event` with its indexes and `tools/audit/search` (S02, S33); `owners.digest` and `register_digest_section`, owner alerts and the reading alarm (S41); `export_series`, `desk_export_run`, `desk_export_chunk` (S64); local datasets and their removal (S65); `desk_grant`, `desk_computer`, `GET /v1/desk/grants`, the renew and end routes, the desk actions `audit.search` and `desk.audit` (S58); computer revocation and the desk session (S60); S48's audit queries Q27 to Q30 on `analytics-30l`; the generated permission tests (S23).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named owners and super admins (D6) | Synthetic members on test; role words in the pages |
| The lawyer's view of breach duties for desk copies (OQ-37) | Pages follow desktop-access-control section 6, marked "awaiting legal review" |
| The closing date and retention after closure (D15) | The closure page names the steps and waits for the date |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [desktop-access-control.md](../architecture/desktop-access-control.md) sections 2, 5 and 6; [desktop-exports.md](../architecture/desktop-exports.md) sections 6 and 8; [desktop-application.md](../architecture/desktop-application.md) sections 5, 6 and 8.
- [security.md](../architecture/security.md) sections 6, 8 and 9; [release-and-operations.md](../architecture/release-and-operations.md) section 9.
- [ADR-0047](../decisions/0047-desktop-access-grants-and-local-data.md). Master plan Part 9 (breach plan), Part 12, Part 15, Part 22.
- Rules: `access-audit.md`, `server-api.md`, `ops.md`, `privacy-and-data.md`, `ui-i18n.md`, `tests-ci.md`.

## Implementation activities

1. **Audit route** with `routes.yaml` (the reserved entry switched on, `client: desk`), OpenAPI snapshot, audit of each search, interface tests; the timing run on `analytics-30l` by S48's recipe.
2. **Register route** the same way.
3. **Renewal check**: the renew route of S58 refuses with 409 `register_not_reviewed` unless the same owner read that holder's register in the last 24 hours (`config` `desk.review_hours` 24).
4. **Digest section** `desk` (below), registered through `register_digest_section`.
5. **Affected households** command `ops/desk/affected-households --save <id> | --computer <id> | --member <id>`: IDs and counts by village only, to the owners' private folder named on the page; listed in `ops/scripts.yaml` as reading no named data and audited.
6. **Audit search screen.**
7. **Export register screen.**
8. **Grant review screen.**
9. **Procedure pages** (below); `check-runbooks` passes; `walk` runs the scripted steps on the stand-in; one line each in `ops/routine-calendar.md` for the monthly register review and the renewal sweep.
10. Wording, flows, documents.

**The digest section `desk`** (counts and IDs only, previous Indian day): desk sign-ins (people and computers); computers bound or revoked; grants given, renewed, ended, and those expiring within 14 days; export runs created, verified, failed; saves by protection, plain saves with their reason codes and save IDs; saved aggregate tables and PDF summaries (every `reports.*_saved` action in the catalogue, counted by prefix, so S63's and S68's are included when present); reading and search alarms on desk sessions; saves with an erasure notice open more than 14 days, by holder ID. Cost (engineering default, no added server load): it runs inside S41's daily digest run, never on its own schedule; while no `desk_grant` row exists it returns after that one check; otherwise it makes one grouped count over the previous day's audit entries of the desk actions (the audit index on action and time) and two small counts on `desk_grant` and `desk_file_erasure_notice`, and prints nothing when all are 0.

**The four procedures** (in `ops/runbooks/desk/`, S46's six headings, at most 70 lines each):

| Page | Holds |
| --- | --- |
| `give-and-end-desk-access.md` | Who may have access: owners, super admins, admins, the data team, and viewers (OQ-36 answered: other senior officials, added by an owner with their number, name and districts, never the state; `stats`, `records` and profile-only `export` at most; the phone app refuses them); ending a viewer's districts; giving `stats` or `records` (one owner) and an export right (a second owner confirms it on the grant itself, `desk_grant`: S58); binding the first computer; ending: end the grant with a reason, revoke every computer, close series; what the person is told |
| `lost-computer-or-drive.md` | First fifteen minutes: end the grant, revoke the computer (its datasets become unopenable), note save IDs believed on a lost drive. Then: `affected-households` for each; the breach page's steps: affected people told without delay, a detailed report to the Data Protection Board within 72 hours (desktop-access-control section 6); the lawyer confirms the duty and the wording (OQ-37). An encrypted drive and a protected file are recorded as such; a plain file is treated as read |
| `grant-renewal-review.md` | Monthly sweep of grants expiring within 30 days; read the holder's register (runs, saves, purposes, plain saves, open notices); renew, narrow or end; ask for deletion of unneeded saves |
| `close-desk-access.md` | At the census closing date (C01, D15): stop new series; end every grant on the date set by the retention decision; ask every holder to delete saves and report them; revocation leaves datasets unopenable; keep the register and audit as the retention decision says |

`data-breach.md` gains two lines linking `lost-computer-or-drive.md` and `affected-households`.

## Files and modules

- `server/app/modules/reports/audit_search.py`, `register.py`, `server/app/modules/desk/grants/review_check.py`, `server/app/modules/owners/digest_desk.py`, `server/migrations/versions/` (config row, one column grant), `server/tests/reports/`, `server/tests/desk/`.
- `data/reference/permissions/routes.yaml` (two entries), `data/reference/audit/actions.yaml` (`desk.register_read`; `audit.searched` is S33's).
- `apps/desktop/renderer/screens/owner/` (`AuditSearch.tsx`, `ExportRegister.tsx`, `GrantReview.tsx`), the desktop language files, `apps/desktop/tests/e2e/owner/`.
- `ops/desk/affected-households`, `ops/scripts.yaml`, `ops/runbooks/desk/` (four pages), `ops/runbooks/data-breach.md` (two lines), `ops/routine-calendar.md`.

## Database changes

No table. The audit search uses the reading login, not the desk login, because `audit_event` is on the standby like every table (PA-51; engineering default). Reads through `census_reader`: `audit_event`, `desk_grant`, `export_series`, `desk_export_run`, `desk_file_save`, `desk_file_erasure_notice` (grants given by S58, S64 and S66), and `desk_computer` (label, platform, bound and revoked times only) through the writing pool; the renewal check reads `desk.register_read` entries on the primary, so that a lagging standby never refuses an owner who has just read the register; for it, `census_desk` gains SELECT on the `at`, `actor_id`, `action` and `subject_id` columns of `audit_event` only (engineering default; S58's grant-list test updated). If the timing run needs an index on `audit_event` beyond S33's, it is added here as an additive index, with the measurement. `config`: `desk.review_hours` 24; `desk.audit_page` 100; `desk.audit_max_days` 92 (engineering defaults). Phone database: none.

## API changes

Both: `client: desk`, desk process only, the one permission check, state scope, the `audit` right. By S58's matrix, `audit.search` is open to owners and super admins, `desk.audit` to owners only.

| Route | Action | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `GET /v1/reports/audit` | `audit.search` | `actor_id`, `subject_id`, `action` (a code or a prefix such as `desk.`), `from`, `to` (at most 92 days), `after`, `limit` up to 100 | `items`: `id`, `at`, `actor_type`, `actor_id`, `action`, `subject_id`, `codes`; `next` (no device ID: device IDs are never on the desktop, desktop-access-control section 3) | 422 `range_too_long`; 422 `filter_needed` (no actor, subject or action); 503 `try_later` |
| `GET /v1/reports/export-register` | `desk.audit` | `kind` `series`, `runs` or `saves`; `holder_id`; `from`, `to`; `open_notices` (true lists saves with a notice and no deletion report); `after`, `limit` up to 100 | Series: `series_id`, `holder_id`, `computer_id`, `areas`, `field_groups`, `created_at`, `closed_at`, `watermark`. Runs: `run_id`, `series_id`, `kind`, `window`, `state`, `households`, `persons`, `created_at`, `verified_at`. Saves: `save_id`, `run_id`, `holder_id`, `purpose`, `format`, `protection`, `plain_reason`, `field_groups`, `households`, `persons`, `recorded_at`, `notices`, `deleted_reported_at`, `deleted_how`. `next` | 422 `bad_kind` |

- Each audit search writes `audit.searched` with its filters as IDs and codes; each register read writes `desk.register_read` with the holder ID when given. Names of holders come from the member list the owner may already read; the answers carry IDs.
- S58's `POST /v1/desk/grants/{id}/renew` gains the error 409 `register_not_reviewed` (activity 3).

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Audit search | Owner tools (owners and super admins with `audit`) | Table shape | "No entries match." | "Searching needs the server." | "The search took too long. Narrow the dates." for `try_later` |
| Export register | Owner tools (owners with `audit`) | Table shape | "No exports yet." | As above | The server's sentence |
| Grant review | Owner tools, or a grant expiring within 30 days | Shape | "No grants need review." | As above | As above |

- **Audit search**: filters for actor (a member picker), subject ID, action (a list from the catalogue with labels in the chosen language), from and to; results show time, actor's name and role from the member list, the action's label, the subject ID, the codes as labels. No family's name or answer appears; there is none to show.
- **Export register**: three tabs (Series, Runs, Saves); filters for holder and dates; a switch "Only saves not deleted after an erasure"; each row opens the holder's other rows.
- **Grant review**: the grant's rights, areas, start and expiry; the holder's register summary (series, runs in the last 180 days, saves by purpose and protection, plain saves, open notices); actions Renew, Narrow (opens S60's grant screen), End with a reason.
- Keys under `auditSearch.*`, `exportRegister.*`, `grantReview.*`, `digestDesk.*`. Every control works by keyboard.

## Security and privacy

- Audit search for owners and super admins, the export register for owners, by the matrix and the `audit` right; everyone else, a phone session and the five special callers are refused.
- Audit answers and register answers hold IDs, codes, counts and times, never a family's name, number or answer, a file name or a folder path.
- Every search and register read is itself audited and appears in other owners' digests (S41 section (c)).
- `affected-households` writes IDs and counts only, to the owners' private folder, and is audited with its operator.
- The procedures are written for detection and response, not prevention: a file that has left the app cannot be recalled (Part 22).

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Audit route | Interface | Each filter alone and combined equals a brute-force query; no filter: 422; 93 days: 422; one `audit.searched` row each |
| Audit speed | Command on `analytics-30l` (S48 recipe), and `analytics-1l` in CI | First page under 5 seconds for each of S48's Q27 to Q30 shapes |
| Register | Interface, fixture with 3 holders, 5 series, 12 runs, 9 saves, 2 erasures | Each tab equals the tables; `open_notices` lists exactly the 2 unreported saves |
| Renewal check | Interface | Renew without a register read: 409; after a read by another owner: 409; after the same owner's read: renewed |
| Digest | Interface | A day with one of each desk action: one line each in the section; 0 names |
| Digest cost | Interface, statement count | With no `desk_grant` row: 1 query and no section; with grants and a day without desk activity: at most 3 queries and no section |
| Affected households | Integration | For a save of a dataset and of a run, the IDs equal the brute-force membership; refused without an operator |
| Permissions | Generated (S23) | 2 routes × every role and the five special callers; a phone session refused |
| Procedures | `check-runbooks`; `walk` | 4 pages pass; scripted steps run on the stand-in (end grant, revoke computer, list affected households) |
| Screens | Playwright's Electron driver (S59) | The checklist below |
| Canary | CI | 0 marked values in answers, digest and command output |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| An audit search is too broad | A filter is required and dates are capped; past the reader's timeout, `try_later` with "Narrow the dates" |
| A holder's computer is stolen while signed out | Revocation makes its datasets unopenable at the next attempt; saved files are listed for the breach steps |
| A lost drive's contents are unknown | Every save of that holder not reported deleted is treated as on it |
| An owner renews without reviewing | Refused with `register_not_reviewed` |
| The closing date is not decided | The closure page waits; grants still expire every 180 days |

## Acceptance criteria

- [A] Audit search returns exactly the brute-force rows for each filter and combination (0 differences), refuses a search with no actor, subject or action, writes one `audit.searched` entry per search, and returns 0 device IDs.
- [X] On `analytics-30l` (at least 3 crore audit rows) the first page of each of the 4 audit search shapes answers in under 5 seconds on each of 5 runs. Stand-in: `analytics-1l` on the standard CI runner with the same limits. Gate G4.
- [A] The export register's three tabs equal the tables in the fixture, and `open_notices` lists exactly the 2 saves with an unreported erasure notice.
- [A] A renewal is refused unless the same owner read that holder's register within 24 hours (3 of 3 cases).
- [A] The digest's desk section has one line group for each of the desk actions planted in a day, and 0 names or numbers.
- [A] `affected-households` lists exactly the brute-force household IDs for a dataset save and a run save, and is refused without an operator.
- [A] The generated permission tests pass for the 2 routes: audit search refused to every role below super admin, the export register to every role below owner, and both to a phone session and the five special callers.
- [A] The 4 procedure pages pass `check-runbooks`, and `walk` runs their scripted steps on the stand-in to the end.
- [A] Screen checklist for Audit search, Export register and Grant review: five states; identical keys in `en` and `kn` with no hard-coded text; every control usable by keyboard and named for screen readers; text contrast at least 4.5 to 1; 200 percent window scaling with nothing clipped.
- [F] An owner and the second technical person walk `lost-computer-or-drive.md` on the test environment with a synthetic holder, and record each step done within its time. Gate G4.
- [F] The lawyer's view confirms or corrects the breach and erasure steps for desk copies, and the pages are updated to it (OQ-37). Gate G4.
- [A] The digest's desk section costs 1 query while no grant exists and at most 3 on a day without desk activity, printing nothing in both cases, and has no schedule of its own.
- [A] The generated permission tests refuse both routes to a viewer, and `give-and-end-desk-access.md` covers adding and ending a viewer.

## Completion conditions

- The audit timing is recorded with the hardware and any index added.
- `docs/handover.md` lists the four desk pages.

## Documentation updates

- OpenAPI snapshot, `routes.yaml` (the audit path no longer reserved), `docs/contracts/reports-v1.md`.
- `docs/architecture/desktop-access-control.md` sections 5 and 6 (pages and the renewal check). `screen-map.md`: owner screens.
- `ops/scripts.yaml`, `ops/routine-calendar.md`, `docs/handover.md`. `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S70** attacks both routes, checks the renewal refusal and uses the four pages in the G4 checklist. **C01** uses `close-desk-access.md`.
- Stand-ins left: the lawyer's view (OQ-37); named owners (D6); the closing date (D15).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-37 | Input with stand-in before G4: breach and erasure duties for desk copies |
| D15 | Owner decision: the closing date and retention; the closure page waits for it |
| D6 | Input with stand-in: named owners and super admins |
| OQ-36 | Answered: the role `viewer` (S58); the access page covers adding and ending viewers; viewers never hold `audit` |

## Master plan sections implemented

- Part 22: Administration (audit search, owners and super admins); Downloads (a log for every download); who gets in.
- Part 9: breach plan and insiders; Part 15: procedures, one page each; Part 12: owner duties. PA-41; ADR-0047.

## Progress notes

- [ ] 1 Audit route and timing
- [ ] 2 Register route
- [ ] 3 Renewal check
- [ ] 4 Digest section
- [ ] 5 Affected households command
- [ ] 6 Audit search screen
- [ ] 7 Export register screen
- [ ] 8 Grant review screen
- [ ] 9 Procedure pages and calendar lines
- [ ] 10 Wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): audit search on the reading login; stale approval kind name removed.
- 2026-12-21, planning session, no code: pointer updated: the export right's second-owner confirmation is recorded on `desk_grant` (S58), not an approval kind; ADR-0027 dropped from Read first.
- 2026-12-21, planning revalidation (no code): the digest's desk section bounded to at most 3 queries a day and silent when idle; viewers in the access page and the permission tests; tests and two criteria added.
