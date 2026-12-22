# S43. Register rebuild, recovery tests and Phase 4 acceptance

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One command, `tools/register/rebuild`, builds the register (`household`, `person`) and its history (`household_version`, `person_version`) again from ledger entry 1, with the same projector (S08) and the same event appliers (S37 to S39) that write them on arrival, into a separate schema, and compares the result with the live tables row for row and column by column. On a stopped system it can replace a damaged `household` and `person`. The nightly check also catches an old ledger row that was altered and re-chained, by comparing the ledger with the heads written in the write-once copies' manifests. The Stage 4 recovery tests run on a synthetic set of 10,000 households with every status. The Phase 4 acceptance list of Part 18 is run item by item on one candidate build and recorded.

**Why.** The register "is rebuilt from submissions and ledger. That rebuild is itself tested in Stage 4" (Part 10, "Life of a record"; "The rule for change"). Part 16 test 13 asks for a restore drill, a rebuild of the register and a deliberate change to an old ledger row that the nightly check must catch, in Stage 4. Part 21 failures 5 and 14 recover by rebuilding the register. SYN-08: the rebuild calls the same projector from zero. TRB-13: the second half of old S33, with the Stage 4 drill.

Requirement codes delivered here: QL1 (the proof over the whole Phase 4 set: no role deletes a record, every change adds a version); OP2 (the ledger-check side of the status card, completed by the anchor check).

## Scope

**In scope.**
- The rebuild driver, the comparison, the guarded replace, and a CI check that every ledger event type has exactly one register meaning.
- Erased and withdrawn households in the rebuild, as S39 asks: the two events replayed, the erasure marker read, and an erased household's ledger entries checked against their stored content hashes, never re-derived from blanked workflow rows.
- The nightly anchor check (engineering default) added to S17's `sync.reconcile`, with S41's alert cause and S42's card rule extended.
- Fixture `phase4-10k`; recovery fault scripts; the recovery suite in nightly CI.
- The Stage 4 restore drill (S03's restore-and-verify) followed by a rebuild on the restore target.
- The QL1 proof and the Phase 4 acceptance run, record, tag and candidate build; the code check `tools/checks/phase-codes`, created here.
- `ops/runbooks/register-rebuild.md`: steps and "how recovery is confirmed".

**Out of scope.**
- Point-in-time restore, the weekly and monthly drills, full rebuild from the off-site copy, `reopen`: [S44](S44-backups-restore-drills-migration-rehearsal.md).
- The rebuild's time at full size (30 lakh people) and the 4-hour limit: S51.
- Alert routing to the technical team and the full threshold table: [S45](S45-monitoring-alerts.md). The one-page procedure form and the routine calendar: [S46](S46-procedures-operations-documents.md).
- The features of S33 to S42 themselves: run again here, changed only by fixes rated by severity.
- The pilot itself: S32. The closing rehearsal: closure tools (C01).

## Dependencies and inputs

**Earlier stages.**
- [S36](S36-map-screen-assignment.md): the map flows (`map-assign-taluk-leader`, `map-admin-scope`, `taluk-leader-card`, `map-offline`), the CI timings and the 240-of-240 Jest check.
- [S37](S37-duplicate-finding-review.md): the event-applier registry and `apply_register_event`, the two duplicate events, the projector's derivation step and the job `register.derive_backfill`, the matcher tests on `pairs-v1.csv` and `pilot-shaped`, the flow `duplicate-mark-two-phones`.
- [S38](S38-held-records-corrections.md): events `household.released`, `household.returned`, `household.corrected`, and their workflow rows (`held_review`, `correction_request`, `correction_item`).
- [S39](S39-withdrawals-erasure-family-requests.md): events `household.withdrawn`, `household.erased`, the marker `erasure-marker-1`, the projector's erased stub, `erasure_list`, `columns.yaml`, `tools/erasure/reapply` and `tools/erasure/scan`.
- [S40](S40-quality-marker-verification-calls.md): `form_seconds` in the projector's derivation step; the marker and call suites for the acceptance list.
- [S41](S41-owner-alerts-digest-push-freeze.md): `raise_owner_alert` and the `on_reconciliation_result` hook raising `ledger_check_failed`; the owner lock suite; the digest checklist over the catalogue.
- [S42](S42-status-card-ledger-checksum.md): `reconciliation_run.head_hash`, the checksum digest section, the card's states and `tools/ledger/compare-checksums`.

Reached through them: the ledger, `verify_chain`, `verify_submissions`, `verify_audit_checkpoints` and the refusal suite (S02); the restore-and-verify script, the manifest with `highest_entry_hash`, `backup_run` and the compose stack (S03); projector version 1, the arrival columns and `receipt_log` (S08); form versions held `unreadable` (S10); `sync.reconcile`, `ops/sync/raise-epoch`, the headless resend and the release step's source rows (S17); the release job and build archive (S29); the canary (S30); the Phase 3 build and code check (S31); approvals and the audit catalogue (S33); `overview-10k`, `daily_total` and `totals.recompute_all` (S34); `tools/boundaries/check` (S35).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Pilot data for the Stage 4 checks (PA-15) | `phase4-10k` and S37's `pilot-shaped`; real pilot records are reviewed only on live, through the app |
| The committee's own reviewers; named owners and super admins (D6) | Synthetic members of `phase4-10k`; the [F] row waits for G2 |
| Hosted environment and write-once storage (D14) | The compose stack and its S3-compatible store with object lock |
| Kannada district and taluk names (D5, OQ-16) | Names awaiting review, as S36 shows them |
| Boundary files' terms of use (OQ-14) | The files as supplied; an owner input before G2 |
| The reference phone and a person | Emulator timings in CI; S36's [F] rows |

## Read first

- [data-model.md](../architecture/data-model.md) sections 2 to 5; [sync-protocol.md](../architecture/sync-protocol.md) sections 7, 10 and 11; [release-and-operations.md](../architecture/release-and-operations.md) sections 7 and 9; [security.md](../architecture/security.md) section 9; [test-strategy.md](../architecture/test-strategy.md) sections 2, 3 and 7.
- [ADR-0006](../decisions/0006-submissions-and-ledger-are-never-altered.md), [ADR-0007](../decisions/0007-no-deletion-versions-erasure.md), [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md), [ADR-0025](../decisions/0025-server-foundations.md), [ADR-0030](../decisions/0030-deployment-packaging-backups-format-and-the-restore-target.md). PA-13, PA-15 in [plan-amendments](../plan-amendments.md).
- Master plan Part 10 (life of a record; rule for change), Part 16 (test 13), Part 18 (Stage 4), Part 21 (failures 5, 14).
- Rules: `database.md`, `ops.md`, `tests-ci.md`, `privacy-and-data.md`, `access-audit.md`.

## Implementation activities

1. **Migration**: `rebuild_run`; three columns on `reconciliation_run`; `config` rows; every new column classed `keep` in `data/reference/erasure/columns.yaml`; data dictionary in the same commit.
2. **Registry check** `server/app/modules/ledger/rebuild/registry_check.py`, run in CI: every type in S02's event-type registry is exactly one of `submission.received` (the projector), one of the seven applier events of S17 and S37 to S39, or listed in `NO_REGISTER_EFFECT` (at least `audit.checkpoint`, `ledger.epoch_raised`). A type in none or in two fails the build.
3. **Purity guard**: an import rule in CI: projector and applier modules, the derivation step included, import no database session, clock, settings or network module. The driver alone reads and writes, as S37's `register.derive_backfill` job does for the derivation step.
4. **Driver** `driver.py`. Create schema `register_rebuild` with the four tables copied from the live definitions without triggers or foreign keys. Read the head (epoch, number H). Walk entries 1 to H in order, in batches of `rebuild.batch`:
   - `submission.received`: load the submission by ledger number; require entry content hash = `submission.payload_hash` = `receipt_log.payload_hash`. If `erased`, read the marker and take the projector's erased stub (S39). Else check the bytes' hash and call the projector registry by byte format with the stored arrival columns; the projector runs its derivation step (S37, S40), the same code that fills derived columns on arrival and in `register.derive_backfill`. A projector error writes the `unreadable` held row, exactly as on arrival.
   - An applier event: load its workflow row through the applier's `source_for(ledger_no)`. Every kind of release has a stored source (PA-51): a leader's decision in `held_review` (S38), and the source row of S17's release step for a sign-in after an expired session and for S38's restore job. For a household not on `erasure_list`, re-derive the content hash from the row's event fields and compare with the entry; a mismatch records `workflow_changed` with the number and applies nothing more to that household. For a household on the list, accept the stored content hash (the chain already verified it) and apply in kept-columns mode: only columns classed `keep` in `columns.yaml` change, so blanked values stay blank.
   - Any other type: counted, nothing applied.
5. **Compare** `compare.py`: the four tables by primary key, every column; geometry compared as hex bytes, JSON in canonical form. Inside version rows' `data`, a key missing from a row written before its column existed counts as null, and derived columns (those the derivation step writes) are left out: they are compared in `household` and `person`, because `register.derive_backfill` adds no version row (engineering default). Classes: `equal`, `now_readable` (live `unreadable`, rebuilt readable: the S10 case), `missing_in_live`, `extra_in_live`, `value_differs` (with column names), `history_differs` (either version table). Writes `rebuild_run` and audit `register.rebuild_compared`.
6. **Replace** `replace.py`: refuses unless the target has 0 `census_app` connections, the head still equals the compare run's H, and that run has no `workflow_changed` or `history_differs`. Then, as the release login in one transaction, make `household` and `person` equal to the rebuilt rows (update, insert, and remove rows with no submission behind them), audit `register.replaced`, run S34's `totals.recompute_all` and one `sync.reconcile`. The version tables are never rewritten: damaged history is a severity 1 incident handled by restore (S44).
7. **Tool** `tools/register/rebuild --target <database> [--compare | --replace --run <id>] [--keep-schema]`: as a named technical person; on a live database only with the API and worker stopped (the same connection check); prints counts, IDs, column names, seconds in total and per 1,000 households; drops the schema at the end unless kept.
8. **Anchor check** `server/app/modules/ledger/anchors.py`, a step of `sync.reconcile` after `verify_chain`: read the manifests of the newest `ledger.anchor_copies` verified `nightly_copy` rows from the off-site store, read-only. For each whose `ledger_epoch` equals the epoch of the live entry at `highest_ledger_no`, compare that entry's hash with `highest_entry_hash`; skip and count the others as superseded (an epoch raised after a restore). Store the three columns. S41's hook raises `ledger_check_failed` with cause `anchor_mismatch`; S42's "chain whole" becomes `chain_ok` and `anchors_ok` not false.
9. **Fixture** `tools/synthetic/phase4_world.py`, seed `phase4-10k` (below).
10. **Fault scripts** `tools/fault-injection/recovery/`: `tamper-ledger --entry N --field F [--rechain]`, `tamper-audit --row N`, `damage-register --case C`. They refuse unless the environment is `ci` or `dev`, and are not in the container image.
11. **Recovery suite** `server/tests/recovery/` and the nightly CI job `recovery` against the compose stack.
12. **Phase 4 acceptance**: workflow `.github/workflows/phase4-acceptance.yml` on one candidate; tag `phase-4`; record `docs/release-records/phase4-acceptance.md`. Create `tools/checks/phase-codes --phase N` here (S31's code check is a criterion, not a tool): for each requirement code of the plan's Stage N, it reads the delivering stages in `docs/TRACEABILITY.md` section 1 and fails on a code with no delivering stage TESTED in `docs/ROADMAP.md` or, where this stage delivers it (the stage that runs the check), its own criteria have passed (PA-49). Run here with `--phase 4`; S54 and S57 reuse it, and S57 adds `--all`.
13. **Runbook, rules, documents.**

## Files and modules

- `server/app/modules/ledger/rebuild/` (`driver.py`, `compare.py`, `replace.py`, `registry_check.py`), `server/app/modules/ledger/anchors.py`, `server/app/worker/jobs/reconcile.py` (anchor step), `server/app/modules/owners/alerts.py` (cause), `server/app/modules/status/card.py` (rule), `server/migrations/versions/`, `server/tests/recovery/`.
- `tools/register/rebuild`, `tools/synthetic/phase4_world.py`, `tools/fault-injection/recovery/`, `tools/checks/phase-codes`.
- `.github/workflows/ci.yml` (jobs `recovery`, registry check, purity guard), `.github/workflows/phase4-acceptance.yml`.
- `ops/runbooks/register-rebuild.md`, `docs/release-records/phase4-acceptance.md`, `data/reference/erasure/columns.yaml`, `data/reference/audit/actions.yaml`.

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `rebuild_run` (new) | `id` uuid; `started_at`, `finished_at` timestamp with zone; `mode` text `compare` or `replace`; `target` text (environment and database name, never a password); `ledger_epoch` integer; `head_no` bigint; `entries_read` bigint; `households`, `persons`, `household_versions`, `person_versions` integer; `result` text `equal`, `differences` or `failed`; `differences` jsonb (count per class and table, up to 100 IDs and the column names per class; never a value); `compare_run_id` uuid, null; `seconds` numeric; `run_by` text | One row per run, written at its end. On a restore target the row lives there and the printed report goes into the drill or acceptance record. |
| `reconciliation_run` (adds) | `anchors_ok` boolean, null (no copy usable as an anchor); `anchors_checked` smallint; `anchor_first_bad` bigint, null | Written once by the run |

- Schema `register_rebuild`: made and dropped by the tool, never by a migration; holds personal data only during a run; listed in the data dictionary as temporary.
- `config`: `rebuild.batch` 1000; `ledger.anchor_copies` 7 (engineering defaults).
- Audit catalogue: `register.rebuild_compared` and `register.replaced`, both marked `digest` (actor type technical, counts and IDs only). No new owner alert kind.

**Fixture `phase4-10k`** (seeded, synthetic): 2 districts, 6 taluks, 18 hoblis, 600 members, 10,000 households and their people; Active; Held for `member_inactive`, `not_bound_phone`, `no_live_sign_in` and `unreadable`; released by a leader, by a sign-in after an expired session and by the restore job; returned; corrected (one `applied_after_change`); a Duplicate pair and a reversed pair; Withdrawn; Erased, including a linked pair and a household corrected before erasure, with S39's canary strings; out-of-area; form versions 1 and 2; one `ledger.epoch_raised`; 500 waiting records reported by phones; 300 households stored as the pilot's are, before S37 to S40 added columns (their version rows lack those columns; no derived values), then filled by `register.derive_backfill`. The generator writes its own expected figures per area and status.

Phone database: none.

## API changes

None. The rebuild and the fault scripts are operator and test tools. The anchor check adds cause `anchor_mismatch` to S41's `ledger_check_failed` parameters; no route or field changes.

## UI and UX

None. No screen or wording is added. The status card's "Reconciliation and ledger check" row (S42) shows "Needs attention" also when the anchor check fails, with its existing words.

## Security and privacy

- The rebuild runs as the release login by a named technical person, on a restore target (PA-13) or on a stopped live system; never beside live traffic. The schema is dropped at the end.
- Reports, `rebuild_run`, audit rows and console output hold counts, IDs, numbers and column names only. The canary scan runs over the whole recovery suite.
- The rebuild never brings back an erased value: it reads the marker, and kept-columns mode writes only `keep` columns. `tools/erasure/scan` after a rebuild finds 0 canary strings.
- `replace.py` joins the projector and appliers as the only code allowed to write `household` and `person` (S38's CI search gets this one exception).
- The anchor check holds read-only rights on the off-site store. Fault scripts refuse any environment but `ci` and `dev`.

## Tests

All against real PostgreSQL with PostGIS on the compose stack, fixture `phase4-10k` unless named; nightly jobs run in order under an injected clock (01:30 copy, 03:00 reconcile).

| Test | Expected |
| --- | --- |
| Rebuild equals live | 0 differences in the four tables; the counts in `rebuild_run` equal live; every status of the fixture present |
| Registry and purity | An unregistered event type fails CI; a type registered twice fails; a projector module importing a session fails |
| Erased and withdrawn | Each erased household rebuilds to its stub; its events' stored hashes accepted, not re-derived; canary scan 0; withdrawn households Withdrawn with the same version count |
| Workflow row changed | `correction_item.new_value` altered for a household not erased: `workflow_changed` with its ledger number; replace refused |
| Now readable | Records held `unreadable` because form version 2 was absent; version reloaded (S10): compare shows exactly those as `now_readable`; replace makes them readable |
| Damaged register | `damage-register` cases: status changed, a person row removed, an answer changed, a household row with no submission inserted: compare reports exactly those 4; replace; compare 0; counts equal the generator's figures |
| History damaged | A `household_version` row altered (triggers off in the test): `history_differs`; replace refused |
| Replace guard | Refused with an app connection open, with the head moved since the compare, with no compare run |
| Tamper, same night | At 14:00 day D, then the 03:00 run: field change without re-chain gives `chain_first_bad` N; field change with re-chain gives `anchors_ok` false; a submission entry's content hash changed and re-chained gives `submissions_ok` false; an audit row changed gives `checkpoints_ok` false naming its checkpoint. Each: one `ledger_check_failed` per owner, card row Needs attention, digest chain flag false; the re-chain shows a mismatch in S42's phone comparison |
| Anchors after restore | Restore, epoch raised: superseded copies skipped and counted; 0 false alarms over 3 nights |
| Stage 4 restore drill | S03's restore-and-verify into a restore target; then the rebuild there: 0 differences |
| Restore, resend, rebuild | Copy at night N, 200 records after it; restore; `raise-epoch`; `tools/erasure/reapply`; headless phones resend; rebuild 0 differences; reconciliation balanced |
| QL1 | As `census_app`, DELETE and TRUNCATE refused on every table; each household and person has versions 1 to n with no gap, n = 1 + its register events |
| Counts | `GET /v1/overview` for the state, each district, taluk and hobli equals the generator's figures; waiting 500 never inside a count |
| Timing | Rebuild of `phase4-10k` timed; seconds per 1,000 households recorded for S51 |

**Phase 4 trace table** (Part 18, Stage 4). Every [A] row runs in `phase4-acceptance` on the candidate.

| Plan item | Class | Proven by |
| --- | --- | --- |
| A super admin assigns a taluk leader from the map on the reference phone, within the speed limits | [A], [F] | S36 flow `map-assign-taluk-leader` and CI timings; S36's reference-phone rows |
| Counts match a manual count and never mix waiting records | [A], [F] | Counts test above; S34's waiting case; a leader's own count on live |
| Duplicates planted in the pilot data are found at the target rate | [A], [F] | S37 on `pilot-shaped` (PA-15); S37's live row |
| A duplicate mark needs two people and can be reversed | [A] | S37 interface cases and `duplicate-mark-two-phones` |
| A changed ledger row is caught the same night | [A] | Tamper test above |
| The rebuilt register equals the live one | [A], [X] | Rebuild test above; monthly on a hosted restore target |
| An owner freezes a test account; sessions end within a minute (now the lock on another owner's account, PA-45) | [A], [F] | S41 suite; S41's two-phone row |
| Every sensitive action is in the audit trail and the owners' digest | [A] | S33 coverage check and S41 digest checklist over the catalogue as it stands after this stage |
| Tests: matcher on the name set; approval rules; the map against 240 taluks | [A], [F] | S37 `pairs-v1.csv`; S33's 64 rule tests; `tools/boundaries/check` and S36's 240 of 240; S36 reference phone |
| Implements: map, counts, duplicates, held, quality, calls, corrections, approvals, withdrawals, erasure, requests, audit, alerts, digest, card, reconciliation, rebuild | [A] | The suites and flows of S33 to S42 and this stage on the candidate |
| Failure scenarios: two members enter one household; a leader's account is taken over; a ledger row is altered; the register is damaged | [A] | S37 flow; S27 stop, S41 owner lock and reading alarm; tamper and damaged-register tests |
| Delivers: the build leaders use | [A], [X] | S29 release job on the candidate; closed track by runbook |
| Depends on: Kannada names; boundary terms of use | [F], input | S36 native-reader row; OQ-14 before G2 |
| Before moving on: the committee's own people review the pilot data in the app | [F] | Row below, gate G2 |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| The register is damaged (bad migration, faulty fix, direct change) | Compare names the rows and columns; replace on a stopped system; totals recomputed; reconciliation run |
| The history tables are damaged | Replace refuses; severity 1; restore by S44's procedure |
| A workflow row was changed behind the ledger | `workflow_changed` with the ledger number; replace refuses; the technical lead and owners are told |
| A projector or applier has a bug since fixed | Differences listed; replace only after the technical lead reads the report |
| Someone alters an old ledger row and re-chains | The next nightly run fails the anchor check; owners alerted; checksums on owners' phones mismatch (S42) |
| A row newer than the last verified copy is altered and re-chained | Not anchored yet: `verify_submissions` and the phones' signed receipts are the check; the next copy's anchor covers older rows. Recorded as a limit. |
| An erased household's events cannot be re-derived | Expected: stored hashes accepted for listed households only |
| The rebuild is started on live with the API running | Refused before any write |

## Acceptance criteria

- [A] The rebuild of `phase4-10k` gives 0 differences in `household`, `person`, `household_version` and `person_version`, every column, with every status of the fixture present and all three kinds of release (a leader's decision, a sign-in after an expired session, the restore job) re-derived from their stored sources with 0 `workflow_changed` (PA-51).
- [A] The rebuild uses the projector and applier registries themselves: the registry check and purity guard pass, and an unregistered and a doubly registered event type each fail CI (2 of 2).
- [A] Every erased household rebuilds to its stub from the marker, its events' stored content hashes are accepted without re-derivation, and `tools/erasure/scan` finds 0 canary strings after the rebuild; every withdrawn household rebuilds as Withdrawn.
- [A] A changed workflow row of a household not erased is reported as `workflow_changed` with its ledger number, and replace refuses (1 of 1).
- [A] Each of 4 register damage cases is found exactly (0 other differences), replace repairs it, a second compare gives 0, the chain verifies and reconciliation balances.
- [A] Damaged history gives `history_differs` and replace refuses; replace also refuses with an app connection open, a moved head and no compare run (4 of 4).
- [A] Each of 4 tamper variants is caught by the next 03:00 run, naming the entry or checkpoint, and raises `ledger_check_failed` exactly once for each of 3 owners, with the card row at Needs attention.
- [A] The re-chained variant shows a mismatch for every owner-held checksum at or after the altered entry, on the card and in `tools/ledger/compare-checksums`.
- [A] After a restore and an epoch raise, the anchor check raises 0 false alarms over 3 nights.
- [A] Stage 4 restore drill: S03's restore-and-verify of `phase4-10k` passes and the rebuild on the restore target gives 0 differences.
- [A] Restore, resend, rebuild: 200 of 200 records resent with equal hashes, then 0 rebuild differences and a balanced reconciliation.
- [A] QL1: 0 deletes succeed as `census_app` over every table, and every household and person has a gap-free version count equal to 1 plus its register events (0 exceptions).
- [A] Overview figures for every area of `phase4-10k` equal the generator's figures (0 differences), and the 500 waiting records are in no count.
- [A] The rebuild of 10,000 households finishes within 10 minutes on the CI runner (engineering default), with seconds per 1,000 households recorded.
- [A] `phase4-acceptance` on the tagged candidate passes every [A] row of the trace table with 0 failures, and the canary finds 0 marked values over the run.
- [A] Each Stage 4 code (CO11, MA1 to MA5, QL2 to QL9, OP2) has a delivering stage TESTED in the roadmap (script check: `tools/checks/phase-codes --phase 4`).
- [A] The candidate passes the S29 release job, or fails only on the three G1 inputs and is archived as not publishable (PA-49), including upgrade from the Phase 1, 2 and 3 builds with 0 differences (Phase 3's is the build S31 archived as not publishable, run as its stand-in build; S29 activity 7).
- [X] On live, the monthly rebuild compare on a restore target gives 0 differences. Stand-in: nightly CI. Runbook: `register-rebuild.md`. Gate G2.
- [X] The Phase 4 build reaches the pilot leaders on the closed track. Stand-in: the release job's artefacts on the emulator. Runbook: `pilot-build.md` part B. Gate G2.
- [F] On live, a taluk leader counts the households of one pilot hobli from the collectors' own lists, and the count equals the Area overview's figure with waiting shown apart (gate G2).
- [F] The committee's own people, not the developer, review the pilot data in the app on live (overview, map, held records, duplicates, a record in their area) and their findings are recorded (gate G2).

## Completion conditions

- `docs/release-records/phase4-acceptance.md` has one line per row of the trace table with its result, command and CI run.
- The rebuild rate per 1,000 households and the fixture's counts by status are recorded in Progress notes.
- `NO_REGISTER_EFFECT` is reviewed and its list recorded in the data dictionary.

## Documentation updates

- `docs/data-dictionary.md`: `rebuild_run`, the three `reconciliation_run` columns, the `config` rows, the temporary schema. `columns.yaml`: the new columns.
- [data-model.md](../architecture/data-model.md) section 2: the new table `rebuild_run`. Section 4: the rebuild as built (registry check, kept-columns mode, replace guard, how version rows written before a column existed compare), as engineering defaults. `data/reference/audit/actions.yaml`: two actions.
- `.claude/rules/ops.md`: `tools/register/rebuild` and when it runs. `.claude/rules/database.md`: every new ledger event type is registered for the rebuild.
- `ops/runbooks/register-rebuild.md` (steps; how recovery is confirmed). `docs/FIELD-VERIFICATION.md`: the two [X] and two [F] rows.

## Handoff

- **S44** uses `tools/register/rebuild` unchanged, `phase4-10k`, and `tamper-ledger` for its planted fault "one ledger entry altered" (`tools/fault-injection/recovery/`).
- **S45** uses the tamper test and `phase4-10k`, routes `anchor_mismatch` to the technical team and adds cause `reconciliation_difference`. **S46** turns the runbook into the one-page form and puts the monthly rebuild compare in the routine calendar.
- **S51** times the rebuild at full size against the rate recorded here. **S54** takes the Phase 4 record into the go-live checklist. The closure tools (C01) reuse the rebuild and anchors for the final ledger checksum.
- Stand-ins left: synthetic pilot-shaped data (real review on live, G2); compose stack for hosted runs (D14, G2); Kannada names awaiting review (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: district and taluk names awaiting a native reader; synthetic places below taluk |
| D6 | Input with stand-in: the committee's reviewers and named owners; synthetic members until G2 |
| D14 | Input with stand-in: the compose stack for the hosted monthly rebuild and the closed-track build |
| OQ-14 | Input with stand-in: boundary files' terms of use, an owner input before gate G2 |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 10: register built from submissions and ledger and rebuildable; "That rebuild is itself tested in Stage 4"; the rule for change. Part 3: QL1 (proof), OP2 (ledger check on the card).
- Part 16: test 13 (Stage 4: restore drill, rebuild, deliberate ledger change). Part 9: insiders (changes detectable). Part 21: failures 5 and 14.
- Part 18, Stage 4: "Rebuilding the register from submissions"; Tests; Failure scenarios; Accepted when (all items); Before moving on.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Registry check
- [ ] 3 Purity guard
- [ ] 4 Rebuild driver
- [ ] 5 Compare
- [ ] 6 Replace
- [ ] 7 `tools/register/rebuild`
- [ ] 8 Anchor check, alert cause, card rule
- [ ] 9 Fixture `phase4-10k`
- [ ] 10 Fault scripts
- [ ] 11 Recovery suite and nightly job
- [ ] 12 Phase 4 acceptance run, tag, record
- [ ] 13 Runbook, rules, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-51): every release has a source; Phase 3 build named; `phase-codes` accepts the running stage.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): the freeze suite is now the owner lock suite; trace rows reworded.
