# S42. The status card and the ledger checksum to owners

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Owners, and the one super admin an owner names, open a status card from the Team landing and see in plain words, each with its time: sync health (sync success over 24 hours, records waiting on phones as last reported; no time a phone was seen, PA-29), the last nightly backup and restore check, the last restore drill, and the last reconciliation and ledger check. Every night the ledger checksum (epoch, head number and the head entry's hash) goes to every owner inside the daily digest, so each owner's phone keeps a history of checksums, and the card compares the checksums on the phone with the ledger as it stands now.

**Why.** OP2 asks for a status card for owners and one named super admin with sync health, backups and the last restore drill (Part 3; Part 12, "Where each job is done"). The named super admin looks at it every day for five minutes (Part 15, "Who is responsible"). The daily ledger checksum sent to the owners makes a silent change by someone with server access detectable (Part 9, insiders; Part 15, routine). TRB-13 adds the naming of the super admin and defines sync health; TRB-20 asks that checksums be kept on owners' phones.

Requirement codes delivered here: OP2 (the status card; reconciliation and the chain check themselves are S17, the drill S44).

## Scope

**In scope.**
- Naming the one super admin who sees the card: owners only, with a step-up proof, audited, one at a time; the `named_status_viewer` condition of S22 made real.
- The ledger checksum: the head entry's hash recorded by the nightly chain check; a digest section of S41 carrying it to every owner.
- `GET /v1/status-card` with five items and a plain-word state for each; the comparison of the phone's held checksums with the ledger.
- The Status card screen and the status row on the Team landing.
- `tools/ledger/compare-checksums` for the technical team, run on an owner's written request.

**Out of scope.**
- Reconciliation and the chain check: S17 (used). The drill and its `backup_run` kinds: [S44](S44-backups-restore-drills-migration-rehearsal.md). Alerts for a failed check or backup: S41 (and S45 for the full rule set).
- The register rebuild and the Stage 4 recovery tests: [S43](S43-register-rebuild-phase4-acceptance.md).
- System pages with history or charts: outline item A09, not part of the desktop application (PA-40). Nothing here shows a trend or a list of records.

## Dependencies and inputs

**Earlier stages.**
- [S17](S17-checkins-secured-trim-reconciliation.md): `reconciliation_run` (result, epoch, head number, the three check flags), the job `sync.reconcile` and its hook `on_reconciliation_result`.
- [S33](S33-approvals-audit-trail.md): the audit catalogue and its coverage check, the risky-action pattern with step-up, the Team landing's row counts.
- [S34](S34-daily-totals-basic-overview.md): the state row of `daily_total` (`waiting_reported`, `phones_reporting`, `snapshot_at`).
- [S41](S41-owner-alerts-digest-push-freeze.md): `register_digest_section`, the `owner_digest` notice and its layout on the phone, `raise_owner_alert` with `ledger_check_failed`.

Reached through them: the ledger and `verify_chain` (S02); `backup_run` kinds `nightly_copy` and `restore_verify` (S03); the one check and `named_status_viewer` cell (S22); routes and generated tests (S23); `inbox_item` (S26); the Team landing and its status row slot (S28); the `sync.batch` measure rows (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The named super admin (D6) | A synthetic super admin in fixture `status-world` |
| Hosted backups and the monthly drill (D14) | `backup_run` rows written by S03's scripts on the compose stack; "No drill yet" until S44 |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 7 and 8. [sync-protocol.md](../architecture/sync-protocol.md) section 11 (reconciliation). [data-model.md](../architecture/data-model.md) sections 2 and 3 (the ledger). [security.md](../architecture/security.md) section 6 (derived row: name the status-card super admin) and section 9.
- [screen-map.md](../architecture/screen-map.md): Team, Status. [design-system.md](../architecture/design-system.md) sections 5, 6 and 10.
- ADR-0006, ADR-0025, ADR-0031. Master plan Part 9 (insiders), Part 12 (where each job is done), Part 15 (who is responsible; routine).
- `.claude/rules/access-audit.md`, `server-api.md`, `database.md`, `ui-i18n.md`, `ops.md`.

## Implementation activities

1. **Migration**: `status_card_viewer`; `reconciliation_run.head_hash`; the `config` rows; grants; data dictionary.
2. **Head hash**: in S17's `sync.reconcile`, after `verify_chain`, read the entry hash of the head entry the run checked (`ledger_epoch`, `head_no`) and store it in `head_hash`. A failed run stores null.
3. **Digest section** `ledger_checksum` through S41's `register_digest_section`: the night's date, `ledger_epoch`, `head_no`, `head_hash` and `chain_ok` from the newest run of that night; "check did not run" when there is none. It rides in the `owner_digest` notice, so it is stored in each owner's `inbox_item`.
4. **Viewer condition**: `named_status_viewer` passes for a caller who is the member in the live `status_card_viewer` row and holds a live super admin assignment. A super admin assignment that ends leaves the condition failing; no other change is needed.
5. **Viewer routes**: read and set the named super admin (API changes), with step-up, audit `status_card.viewer_named` or `status_card.viewer_cleared`, catalogue mark `digest`.
6. **Card service** `server/app/modules/status/card.py`: five items, each with its time, its figures and a state from the rules below. Reads only; every read is one indexed query.
7. **Card route** `GET /v1/status-card`, with the optional `check` list for checksums held on the phone.
8. **Phone**: the Status card screen; the status row on S28's Team landing for owners and the named super admin (one line: "All good" or "{n} need attention", with the fetch time); the "Who else sees this card" section for owners; the comparison of the checksums held in the phone's digest items (newest 30) with `ledger_hashes`.
9. **Tool** `tools/ledger/compare-checksums --file <lines of epoch, number, hash>`: compares each line with the ledger and verifies the chain from it to the head; prints match or mismatch per line; audited as a named technical person (`ledger.checksums_compared`).
10. **Tests, wording, Maestro flow `status-card`, documents.**

**States** (engineering defaults in `config`; words in the app's language).

| Item | Figures | Good | Needs attention | Overdue or not yet |
| --- | --- | --- | --- | --- |
| Sync health | Success share of `sync.batch` over 24 hours and batch count; `waiting_reported` with `phones_reporting` | 98 in 100 or more, with at least 50 batches | Under 98 in 100 | "Too few to judge" under 50 batches |
| Last backup | Newest finished `nightly_copy`: time, result, age in hours; newest `restore_verify`: time, result | Verified, under 26 hours old | Failed | Over 26 hours: Overdue; none: Not yet run |
| Last restore drill | Newest finished `drill`: time, result, minutes taken | Passed, under 35 days old | Failed | Over 35 days: Overdue; none: No drill yet |
| Reconciliation and ledger check | Newest `reconciliation_run`: time, result, `chain_ok`; from S43 also `anchors_ok` | Balanced and chain whole (`chain_ok` true; from S43 also `anchors_ok` not false), under 26 hours old | Difference, chain break, anchor mismatch (from S43) or failed | Over 26 hours: Overdue |
| Ledger checksum | Newest: date, epoch, head number, first 12 characters of the hash; the phone's comparison | Every held checksum matches | Any mismatch | "Checksums are kept on owners' phones" for the super admin with none held |

S43 adds a nightly anchor check to S17's `sync.reconcile` (three columns on `reconciliation_run`; S41's alert cause `anchor_mismatch`) and extends the "Reconciliation and ledger check" rule in this stage's `card.py` as the row shows, with the same words.

## Files and modules

- `server/app/modules/status/` (`card.py`, `viewer.py`, `routes.py`), `server/app/worker/jobs/reconcile.py` (head hash), `server/app/modules/owners/digest_sections.py` (the section), `server/migrations/versions/`, `server/tests/status/`.
- `data/reference/permissions/routes.yaml`, `data/reference/audit/actions.yaml`.
- `apps/mobile/src/screens/team/status/`, `src/screens/team/` (status row), `src/services/status/` (in memory; checksum comparison), `src/i18n/`.
- `tools/ledger/compare-checksums`, `tools/synthetic/` (fixture `status-world`).

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `status_card_viewer` (new) | `id` uuid; `member_id` uuid, null when the naming is cleared; `named_by` uuid; `named_at` timestamp; `ended_at` timestamp, null; `ended_by` uuid, null | One live row (partial unique where `ended_at` is null). A new naming ends the old row in the same transaction. Rows are never deleted. |
| `reconciliation_run` (adds) | `head_hash` text, null | Written once by the run that created the row |

`config`: `status.sync_good_share` 0.98, `status.sync_min_batches` 50, `status.copy_max_hours` 26, `status.drill_max_days` 35, `status.check_max_hours` 26, `status.checksums_compared` 30.

Phone: no table change. Checksums live in the `owner_digest` items of `inbox_item` (S26, S41); the card is held in memory with its fetch time.

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/status-card` | `role`, `status_card.read` (owners; super admin with `named_status_viewer`) | `check` (optional, up to 30 values `epoch:number`) | `server_time`; `sync`, `backup`, `drill`, `reconciliation`, `checksum`, each with `state`, `at` and its figures; `ledger_hashes[]` (`epoch`, `number`, `entry_hash`, or `absent`); `attention_count` | 401, 403 session codes; 403 `not_allowed`; 422 `bad_check` | A read. Audit `status_card.viewed` (no figures). |
| `GET /v1/status-card/viewer` | `role`, `status_card.name_viewer` | none | `viewer` (ID, name) or null; `named_by` (ID, name); `named_at`; `candidates[]` (ID, name of active super admins; never a number) | 401, 403 | A read; no audit |
| `PUT /v1/status-card/viewer` | `role`, `status_card.name_viewer`; step-up | `member_id` or null | `viewer`, `named_at` | 403 step-up codes; 409 `not_super_admin`; 422 `invalid_request` | `Idempotency-Key`. Audit `status_card.viewer_named` or `status_card.viewer_cleared`. |

`ledger_hashes` reads `ledger_entry.entry_hash` at each requested number now; it never reads a stored copy of the checksum, so a re-chained ledger shows as a mismatch. All three routes are in the registry, `routes.yaml` and the OpenAPI snapshot, with generated permission rows and S23's special callers.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Status card | Team landing status row | Shape of five rows | Not applicable; each item has its own "Not yet run" | L: last fetched card with "as of {time}"; after a restart, "needs network once" | "Could not load the status. Try again." with Try again |

- Five rows, each with an icon, a pattern as well as a colour (design-system section 1), a state word, the time in words ("3 hours ago") and two or three figures. No chart, no list of records, no trend.
- A row that needs attention says what it means in one sentence and who to tell: "Tell the technical team today."
- Checksum row: "The last 30 checksums on this phone match the ledger" or "1 checksum on this phone does not match the ledger. Tell the technical team now." It never shows the full hash unless tapped (for reading aloud to the technical team).
- Owners see "Who else sees this card": the named super admin or "Nobody yet", and Change, which lists active super admins and opens the risky-action sheet ("{name} will see sync, backups and checks. They see no family's details.").
- Team landing status row: "Status: all good" or "Status: 2 need attention", with the fetch time.
- Keys: `status.*`, `team.statusRow.*`, `notices.ownerDigest.checksum.*`.

## Security and privacy

- The card holds counts, times, codes and hashes only. No family data, no member's number, no list of members.
- Only owners and the one named super admin can read it; a former viewer is refused at their next request.
- The checksum on owners' phones is independent of the server: a person with server access cannot change what the phones hold. This is detection, not prevention (Part 9).
- `tools/ledger/compare-checksums` prints numbers and hashes only and runs with a named personal account.

## Tests

All against real PostgreSQL with fixture `status-world`: S41's `owners-world` plus `backup_run`, `reconciliation_run` and `measure` rows for 40 days, and a named super admin.

| What | How | Expected |
| --- | --- | --- |
| Each item's states | Interface, injected clock, one case per cell of the states table | 17 cases give their state word; a missing drill gives "No drill yet" |
| Sync health | Interface | 1,000 batches with 15 failures in 24 hours: 98.5, Good; with 25: Needs attention; 40 batches: Too few to judge |
| Waiting kept apart | Interface | Waiting 500 is shown as waiting; no item adds it to a count; the answer holds 0 fields for phones seen |
| Viewer | Interface | An owner names super admin A; A reads the card; the owner names B; A is refused, B reads; an admin and an unnamed super admin are refused; a super admin whose assignment ended is refused |
| Step-up | Interface | Naming without a proof, or with a replayed one, is refused and audited |
| Checksum digest | Interface | After the nightly run, every owner's digest holds the date, epoch, head number and hash; a failed run gives "check did not run" and S41's alert |
| Tamper | Database, triggers disabled in the test | Entry 40 of 100 altered and the chain recomputed: the card's comparison of the phone's held checksum for entry 100 shows a mismatch; `compare-checksums` reports it |
| Phone comparison | Jest and Maestro | 30 held checksums all match: the match line; one changed: the mismatch line |
| Routes | Interface | Good, bad (`bad_check`, 31 values), repeat; special callers; generated permission rows |
| Screens | Component, screenshot matrix | The design-system section 10 checklist |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A nightly job did not run | The item shows Overdue, never Good |
| A backup failed | Needs attention on the card, and S41's alert to owners |
| Someone with server access alters a ledger row and re-chains | The checksums on owners' phones no longer match; the card shows it; S43's nightly anchor check also catches it |
| The named super admin leaves the role | Their next read is refused; owners see "Nobody yet" until they name another |
| The owner's phone is new and holds no checksums | The card says so; checksums build up from the next digest |

## Acceptance criteria

- [A] The card returns five items, each with a time and a state word, and every cell of the states table gives its word under an injected clock (17 of 17).
- [A] Only owners and the one named super admin can read the card: an admin, an unnamed super admin and a super admin whose naming was replaced are each refused (3 of 3), and the special callers as S23's oracle says.
- [A] Naming the super admin needs a step-up proof, is audited, and appears in the next digest; a new naming ends the old one in the same transaction.
- [A] Every owner's digest after the nightly run holds the checksum (epoch, head number, head hash) of that night's run (3 of 3 owners).
- [A] Re-test of S41 (TRB-20): a failed nightly check still alerts every owner exactly once, and the digest carrying the checksum reaches every owner exactly once.
- [A] A ledger row altered and re-chained in the test shows as a mismatch for every phone-held checksum at or after it, on the card and in `tools/ledger/compare-checksums`.
- [A] Waiting records never appear inside any count on the card (0 cases), and no item shows when phones were seen (0 fields; PA-29).
- [A] The three routes pass good, bad and repeat tests and are in the registry, `routes.yaml` and the OpenAPI snapshot.
- [A] Screen checklist for the Status card and the Team landing status row: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says (L).
- [X] On the hosted live environment the card shows the real nightly copy, restore check and drill times. Stand-in: compose stack rows. Runbook: `ops/runbooks/restore-drill.md` (S44). Gate G2.
- [F] The named super admin opens the card on their own phone on five days in a row and reads each item correctly to an owner.

## Completion conditions

- `status_card.read`, `status_card.name_viewer` and the three audit actions are in the catalogue with tests; the coverage check passes.
- `ops/runbooks/` gains a line in the daily routine: "the named super admin opens the status card" (S46 completes the calendar).

## Documentation updates

- `docs/data-dictionary.md`: `status_card_viewer`, `reconciliation_run.head_hash`, the `config` rows. OpenAPI snapshot: three routes. `routes.yaml`.
- `docs/architecture/data-model.md` section 2: the new table `status_card_viewer`.
- [screen-map.md](../architecture/screen-map.md): the Status card row confirmed and the Team landing status row. [release-and-operations.md](../architecture/release-and-operations.md) section 8: the card's states, if a threshold changes.
- `.claude/rules/ops.md`: `tools/ledger/compare-checksums` and when it is run. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S43** uses the card and the checksum in its tampered-ledger test and Phase 4 acceptance, and extends the "Reconciliation and ledger check" rule with its nightly anchor check (`anchors_ok`). **S44** writes `drill` rows that the card reads unchanged, and re-tests its failed-backup alert. **S46** puts the daily card check in the routine calendar.
- Stand-ins left: synthetic viewer (D6); compose-stack backup rows until the host exists (D14, G1, G2); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: the named owners and the super admin they name; synthetic members until G1 |
| D14 | Input with stand-in: hosted backups and drills; the compose stack's rows until G1 |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 3: OP2. Part 12: "Sync health, backups, the restore drill: the status card; owners, one named super admin"; "Watch the status card".
- Part 9: insiders, the technical team row ("the daily ledger checksum sent to the owners"). Part 15: routine ("the ledger checksum and a digest sent to the owners"; "a glance at sync health, backups and status"); who is responsible (the named super admin); the drill's time and result "go on the owners' status card".
- Part 18, Stage 4: "the status card".

## Progress notes

- [ ] 1 Migration
- [ ] 2 Head hash in the nightly run
- [ ] 3 Checksum digest section
- [ ] 4 Viewer condition
- [ ] 5 Viewer routes
- [ ] 6 Card service and states
- [ ] 7 Card route and checksum comparison
- [ ] 8 Phone screen, status row, viewer section, comparison
- [ ] 9 `tools/ledger/compare-checksums`
- [ ] 10 Tests, wording, flow, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: sync health shows no phones-not-seen figure; records waiting stay, as last reported (PA-29). The criterion on waiting is extended in place.
