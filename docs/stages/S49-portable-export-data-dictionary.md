# S49. Portable export and the data dictionary

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One script run by the technical team, `ops/export/run`, writes the whole register as a folder of UTF-8 CSV and JSON files with a schema, code lists in Kannada and English, a data dictionary and a manifest. A second script, `ops/export/verify`, loads that folder into an empty SQLite database using only the Python standard library and reproduces the household and person counts by district and the ledger head hash. Custody runs go into the encrypted monthly offline copy and the monthly drill. Releasing a full export outside backup custody is built as the approval kind `full_export_release`, with its asking route and screen, and stays switched off until the owner answers OQ-23. Every run is audited and reaches the owners' digest. `docs/data-dictionary.md` is complete, and CI checks it against the schema.

**Why.** The owner requires that the organisation is never locked into this application, this database or one provider (PA-09; ADR-0035). The nightly dump needs PostgreSQL to read; the export needs nothing. The plan's rule stands: nobody downloads anything themselves, so the export is a script, never a screen or a route that delivers data (Part 9, "Data leaving the system"). A data dictionary is among the documents handed over (Part 20).

Requirement codes delivered here: none; owner requirement PA-09 and PA-17; Part 20 "Documents handed over".

## Scope

**In scope.**

- `ops/export/run` with the package of data-export.md section 3, the export map, and its completeness check.
- `ops/export/verify`, standard library only, in CI on the synthetic set, in the monthly drill, and on S48's `analytics-30l`.
- Custody runs: inside `ops/offline-copy/make` and as a drill step (S44's scripts extended).
- The release path, switched off: the kind's policy, effect and description; two derived actions; `POST /v1/export-releases`; the screen "+ Ask to release a full export"; the release run of the script, single use per approval.
- `export_run`, audit catalogue entries, owner alerts and digest lines through S41, a technical-team alert through S30.
- `docs/data-dictionary.md` completed (server, phone, codes, hash rules, byte format, export package) and its CI check made strict.
- `ops/runbooks/export-release.md`; the export steps on two S44 pages.

**Out of scope.**

- The named data request route for one district: [S47](S47-named-data-request-weekly-sheet.md).
- Switching the release kind on: a one-line policy change after the owner's answer to OQ-23 is recorded in OPEN-QUESTIONS.
- The final archive at closure: C01, which calls this script. The desktop application reads the live database through the reports contract of [S48](S48-analytics-proof-reports-contract.md), not the export.
- The audit trail in the package: it stays in the database and its off-site copy (data-export.md section 3 does not list it).

## Dependencies and inputs

**Earlier stages.**

- [S33](S33-approvals-audit-trail.md): `register_kind`, `create_request`, `decide`; the policy entry `full_export_release` (registered, off); the Approvals screen and Approval request view; the audit catalogue with its `owner_alert` and `digest` marks and its coverage checks.
- [S44](S44-backups-restore-drills-migration-rehearsal.md): the restore target; `ops/offline-copy/make` and `retire`; `ops/drill/run` and its eleven steps; the erasure-list step and its record in `backup_run.checks`; `backup_run` with `run_id`; the recovery suite and the 10,000-household set.
- [S48](S48-analytics-proof-reports-contract.md): the `analytics-30l` recipe and loader, and the hardware record.
- [S46](S46-procedures-operations-documents.md): the runbook page form, its checker and `docs/handover.md`, which this stage's export page follows.

Reached through them (TESTED before this stage starts): the ledger and its two hash rules, `tools/datadict/check`, the audit writer (S02); the backup public-key encryption and the compose stack (S03); stored submission bytes (S06, S08); form, question, option, consent and sub-community tables (S10); `area`, `area_alias` (S14); `actions.yaml` and the generated tests (S22, S23); the Team landing's row registry (S28); `send_alert` and the privacy canary (S30); the workflow tables of S37 to S40; the owner alert function and the digest (S41).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Who may authorise a release (OQ-23) | Default two owners; the kind stays `enabled: false`, the route answers `kind_off` and the screen row is hidden |
| Named owners and technical people (D6) | Synthetic owners of `approvals-world` (S33); role words in the runbook |
| The real backup key pair and key holders (D6) | The CI key pair of S44 |
| The hosted live account (D14) | The local production-like stack and its restore target |
| A recipient's public key for a release | A key pair made inside the CI run, never committed |
| Kannada labels by a native reader (OQ-16) | Labels as they stand in the code-list tables, awaiting review |

## Read first

- [data-export.md](../architecture/data-export.md) (all); `docs/decisions/0035-portable-export.md`, `0027`, `0021`, `0030`, `0006`.
- `release-and-operations.md` sections 7, 9 and 11; `data-model.md` sections 2, 3, 5, 7 and 9; `sync-protocol.md` section 2 (bytes); `security.md` sections 6, 8 and 9; `screen-map.md` (Team); `design-system.md` sections 4, 5 and 10.
- `docs/plan-amendments.md` PA-09, PA-13, PA-17. Master plan Part 9 ("Data leaving the system"; alerts; audit), Part 10 (erasure in practice), Part 20 (documents handed over).
- Rules: `ops.md` (named data and exports), `privacy-and-data.md`, `database.md`, `access-audit.md`, `server-api.md`, `ui-i18n.md`.

## Implementation activities

1. **Migration**: `export_run`, the `config` rows; data dictionary in the same commit.
2. **Export map** `ops/export/map.yaml`: for each package file, its source table, the columns in order, their export type and code list; and every column left out with a coded reason (`secret`, `free_text_note`, `operational`, `audit_in_dump`, `derived`). `ops/export/check-map` fails CI when any table or column at migration head is neither mapped nor excluded.
3. **Exporter** `server/app/core/ops/export/`: one `REPEATABLE READ READ ONLY` transaction on the source; reads the ledger head inside it; writes each file in primary-key order with the fixed formatting below; computes SHA-256 per file; writes `schema.json`, the generated `data-dictionary.md` and `manifest.json` last.
4. **Source guard**: on live the only source is a restore target whose `backup_run.checks` record the erasure list applied in this run; the live primary is refused. Off live, the development or CI database may be the source.
5. **Verify** `ops/export/verify`: one file, Python standard library only, run with `python3 -I`. Checks, in order: manifest present; SHA-256 and row count of every file; headers equal `schema.json`; load into an empty SQLite file with foreign keys on and `foreign_key_check` empty; every submission's bytes hash to its recorded hash, or are a valid erasure marker; every ledger entry hash recomputed and linked from entry 1, the last equal to the manifest's head hash; counted households and people by district equal the manifest. Output: counts and hashes only.
6. **Custody runs**: `ops/offline-copy/make` gains the export of a restore target made from the same nightly copy, verified on the target's volume, then encrypted to the backup public key beside the dump. `ops/drill/run` gains step 12, run after step 8 (the erasure step; numbered after S44's step 11): export, verify, compare with the drill's manifest, record `export_verify` in `checks`.
7. **Release kind**: derived actions `export.release_ask` and `export.release_confirm` (owner; a different owner) in `actions.yaml`; the policy entry's effect, description, `params` schema and purpose codes (still `enabled: false`); the CI check that the shipped policy keeps it off, removed only by the commit that records the owner's answer to OQ-23.
8. **Route** `POST /v1/export-releases`: registry, `routes.yaml`, OpenAPI snapshot, interface tests.
9. **Effect** on the last confirmation: audit `export.release_approved`; owner alert to every owner; `send_alert("export.release_ready", counts)` to the technical team. Nothing is produced in the app.
10. **Release run** `ops/export/run --release <approval_id> --recipient-key <file>`: refuses unless the request is this kind, approved, decided within `export_release_use_days`, and not used by an earlier successful run; encrypts the package to the recipient key; never writes it unencrypted outside the target's volume on live.
11. **Audit, alerts, digest**: catalogue the actions below with `digest: true`, and `owner_alert: true` on asked, approved and produced; S41's alert kind `export_release` with operation `asked`, `approved` or `produced`.
12. **Screen** "+ Ask to release a full export", its owner-only row on the Team landing (shown only while the kind is enabled), wording keys, screenshot and Maestro flows.
13. **Data dictionary completed**: every server table and column with its meaning, type, rule and code list; the phone database; every code list (statuses, event types, roles, kinds, reason codes, hold reasons); the two hash rules and the byte format; the export package, file by file. `tools/datadict/check` made strict.
14. **Runbooks**: `ops/runbooks/export-release.md` in the page form; the export step in `monthly-offline-copy.md` and step 12 in `restore-drill.md`; `docs/handover.md` marks the dictionary complete and gains this stage's links (the dictionary, `export-release.md`, data-export.md; PA-50).

**Fixed formatting** (engineering defaults): UTF-8 without a byte-order mark; comma separator; RFC 4180 quoting; LF line ends; a header row; timestamps in UTC as ISO 8601 with `Z`; dates `YYYY-MM-DD`; booleans `true` and `false`; coordinates as decimal degrees to 6 places in `latitude` and `longitude`. Codes, not labels, in data files. In every answer column an empty cell means "not asked" and the reserved token `_not_answered` means asked and not answered; "Not said" is its option code. A value in the register always wins, so a corrected answer exports as corrected (PA-51). Only where the register holds no value does the exporter tell "not asked" from "not answered": by the key being absent or null for added answers, and by the projector's derivation of the newest stored bytes (S08) for core columns. `submissions.jsonl` carries each submission's bytes in Base64 with its hash. Erased households are empty numbered rows as in the register. Every real run is a full export.

**The `workflow/` folder**: `duplicate_candidates.csv` (S37); `held_reviews.csv`, `correction_requests.csv`, `correction_items.csv` with question codes but no new values (S38); `approval_requests.csv` and `approval_decisions.csv`, which carry withdrawals, erasures and duplicate marks (S33); `privacy_requests.csv` and `erasure_list.csv` (S39); `verification_calls.csv` (S40). IDs, codes, states and times only; never a note or a blanked value.

## Files and modules

- `ops/export/` (`run`, `verify`, `map.yaml`, `check-map`); `server/app/core/ops/export/` (`exporter.py`, `formats.py`, `schema.py`, `manifest.py`, `release.py`); `server/migrations/`; `server/tests/export/`.
- `ops/offline-copy/make`, `ops/drill/run` (extended). `ops/runbooks/export-release.md`, `monthly-offline-copy.md`, `restore-drill.md`.
- `data/reference/approvals/policy.yaml`, `reasons.yaml`; `data/reference/permissions/actions.yaml`, `routes.yaml`; `data/reference/audit/actions.yaml`.
- `apps/mobile/src/screens/team/export-release/`; `apps/mobile/src/i18n/en.json`, `kn.json`.
- `docs/data-dictionary.md`; `tools/datadict/`; `.github/workflows/` (an `export-verify` job).

## Database changes

**`export_run`** (new; rows only added, one at the start and one at the end of a run, like `backup_run`):

| Column | Type | Rule |
| --- | --- | --- |
| `id`, `run_id` | uuid | Primary key; `run_id` shared by the two rows |
| `phase` | text | `started` or `finished` |
| `run_kind` | text | `custody`, `drill_check` or `release` |
| `approval_request_id` | uuid, null | Set for `release` only |
| `source_kind`, `source_ref` | text | `restore_target` or `primary_off_live`; the target or database name |
| `offline_copy_run_id` | uuid, null | The `backup_run.run_id` of the offline copy or drill |
| `ledger_no`, `ledger_hash`, `epoch` | bigint, text, integer | The head inside the snapshot |
| `format_version`, `schema_revision` | integer, text | Export format 1; migration head |
| `file_count`, `total_bytes`, `manifest_sha256` | integer, bigint, text | |
| `row_counts` | jsonb | File name to row count; numbers only |
| `recipient_key_fingerprint` | text, null | Release only |
| `outcome`, `failure_code` | text | `ok`, `failed` or `refused`; a code |
| `actor_type`, `actor_label` | text | System or a named technical person |
| `at`, `duration_seconds` | timestamp with zone, integer | |

Indexes: (`run_kind`, `at` descending). Partial unique index: one `finished` row with outcome `ok` per `approval_request_id`.

**`config`**: `export_release_use_days` 7; `export_max_hours` 2 (engineering defaults). No other table changes. Phone database: none.

## API changes

| Route | Action | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/export-releases` | `export.release_ask`, step-up | `purpose_code` (from `reasons.yaml`: `organisation_archive`, `successor_system`, `legal_requirement`, `other_stated`); `destination_kind` (`committee_custody`, `successor_vendor`, `other`); `note` (optional, stays in the request row) | 202: `approval_request_id`, `state` | 403 `not_allowed`, the step-up codes; 409 `kind_off` (always, until OQ-23), `release_waiting`; 422 `bad_purpose`, `bad_destination` | `Idempotency-Key`. Audit `export.release_asked`. |

Confirming is S33's `POST /v1/approvals/{id}/decisions`; the description function shows purpose, destination kind, who asked, and "the whole register: every family's names, numbers and answers". No route serves, links or lists a package.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| + Ask to release a full export | Team landing, owners only, only while the kind is enabled | Shape of the form | Not applicable | Needs network and says so | "Could not send the request. Nothing was changed." with Try again |

- Top: what leaves, in plain words: "A complete copy of the register, with every family's names, mobile numbers and answers. It will be given outside the census system." Then the purpose list, the destination list, an optional note, and the main button "Ask a second owner".
- The button opens S04's risky-action sheet (reason, what will change, PIN or fingerprint). Success: "Sent to a second owner to confirm".
- The confirming owner uses S33's Approval request view. Neither screen shows, links or downloads any file.
- Wording keys under `exportRelease.*`, purpose and destination labels, and the S41 alert wording.

## Security and privacy

- Enforce: no screen, route or link delivers a package; the release route only asks. The kind stays off until OQ-23 is answered.
- A release package is encrypted to the recipient key; a custody package to the backup public key. Neither is written unencrypted on live except on the restore target's volume, destroyed with it.
- The erasure list is applied before any real export; the source guard refuses otherwise.
- Excluded always: token, OTP, credential and step-up hashes, keyed hashes of numbers, push tokens, free-text notes, the audit trail.
- Log and audit IDs, counts and hashes only; the note never leaves its request row. Every run, refusal and failure is audited with the actor.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Map completeness | CI, `check-map` | 0 unmapped columns at head; a planted new column fails the check |
| Package and verify | Integration on the 10,000-household set | Every file of section 3 present; verify passes; counts by district and head hash equal live |
| Standalone verify | CI | Imports only the standard library (import scan); runs in a fresh container with no PostgreSQL |
| Planted faults | Integration | One byte changed in a file; a row removed; a ledger entry altered; a submission's bytes altered; a missing foreign key target: each fails with its own code |
| Restored equals live | Recovery suite | At the same ledger number every data file's SHA-256 is equal |
| Answer states, erasure | Integration | Answered, not answered, not asked and Not said come out distinct for a core and an added question; a corrected core answer comes out corrected; an erased household is an empty numbered row; its submission is a marker with its hash |
| Determinism | Integration | Two exports of one snapshot give identical data files |
| Source guard | Integration | A restore target without the erasure step is refused; the live primary is refused under the live setting |
| Drill and offline copy | Recovery suite | Step 12 passes; the offline copy holds the encrypted package; its ledger number equals the dump manifest's |
| Release kind | Interface, with a test policy enabling the kind | S33's 8 rule tests pass; a second owner completes; one owner alone cannot; the shipped policy refuses with `kind_off` |
| Release run | Integration | Refused for: wrong kind, not approved, too old, already used; one success per approval |
| Route | Interface | Good, bad and repeat input; 409 `kind_off` with the shipped policy |
| Alerts and digest | Integration | Asked, approved and produced each reach every owner once; custody and failed runs appear in the next digest |
| Size | Command on `analytics-30l` | Export and verify each within 2 hours on S48's recorded hardware |
| Data dictionary | CI, `tools/datadict/check` strict | 0 tables, columns or codes without a meaning; fails on a planted gap |
| Screen | Component, screenshot matrix, Maestro `export-release-ask` (kind enabled in a test build) | Five states; the risky-action sheet |
| Privacy | Canary of S30 | 0 marked values in logs, audit rows, alerts or manifests |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A migration adds a column and the map is not updated | `check-map` fails CI; nothing is silently left out |
| The erasure step has not run on the source | The script refuses; nothing is written |
| Verify fails in the drill or the offline copy | The run fails with its code, a failed row, owners alerted through S44's "failed backup"; the offline copy is not handed over |
| The export runs past the target's life | The run fails; the target is still destroyed at 24 hours; the next run follows the fix |
| A release is asked while OQ-23 is open | 409 `kind_off`; nothing is created |
| The same approval is used twice | The second run is refused by the unique index and audited |
| A package leaves custody without approval | Severity 1 incident by the breach page; every run is in the audit trail and the digest |

## Acceptance criteria

- [A] On the 10,000-household set, the package holds every file of data-export.md section 3, and verify reproduces counts by district and the ledger head hash exactly.
- [A] Verify imports only the Python standard library and passes in a container with no PostgreSQL and no application code.
- [A] 5 of 5 planted faults fail verify with their own codes.
- [A] The export of a restored backup equals the export of the live stand-in at the same ledger number: every data file's SHA-256 is equal.
- [A] The four answer states are distinct in the package, a corrected core answer exports its corrected value (PA-51), and an erased household appears as an empty numbered row with its submission as a marker whose hash still checks.
- [A] `check-map` reports 0 unmapped columns at migration head and fails on a planted new column.
- [A] A restore target without the erasure step, and the live primary under the live setting, are refused (2 refusals).
- [A] The drill's step 12 (export verify, after step 8) and the offline copy's export step pass in the nightly recovery suite when it is started by hand three times in a row, as S03 (the stage does not wait for three nights); the offline copy's package ledger number equals its dump manifest's.
- [X] On `analytics-30l`, export and verify each finish within 2 hours on S48's recorded hardware, and verify reproduces the counts and head hash. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment, as S48. Gate G2.
- [A] With the shipped policy, `POST /v1/export-releases` answers 409 `kind_off` and creates nothing; the CI check fails if the policy enables the kind.
- [A] With the kind enabled in a test policy: one owner cannot complete a release; a different owner can; S33's 8 generated rule tests pass for this kind.
- [A] A release run is refused in 4 of 4 bad cases and succeeds once per approval; the package is encrypted to the recipient key.
- [A] Each run kind writes its audit entry; asked, approved and produced each alert every owner once; every run appears in the next digest.
- [A] `tools/datadict/check` in strict mode passes on the schema at migration head, with 0 items lacking a meaning, and fails on a planted gap.
- [A] The route is in the registry, `routes.yaml` and the OpenAPI snapshot, with good, bad and repeat tests.
- [A] Screen checklist for "+ Ask to release a full export": five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; says it needs network when offline.
- [A] The privacy canary finds 0 marked values in logs, audit rows, alerts and manifests produced by this stage's tests.
- [X] A custody run on live: the first hosted monthly offline copy carries the encrypted package and verify passes on the restore target. Stand-in: the nightly recovery suite. Runbook: `monthly-offline-copy.md`. Gate G2.
- [X] `tools/datadict/check` runs against the hosted live schema (structure only, through the logged route) with 0 differences. Stand-in: the CI schema. Gate G2.
- [F] A person not on the technical team opens a synthetic package in a spreadsheet program with only `data-dictionary.md` beside it and answers 5 written questions about it correctly. Gate G2.

## Completion conditions

- Every table and column at migration head is in `docs/data-dictionary.md` and in the export map (mapped or excluded with a reason).
- `docs/handover.md` lists the dictionary and the export-release page as complete.
- The commit that will switch the kind on is described in the runbook: it cites the owner's recorded answer to OQ-23.

## Documentation updates

- `docs/data-dictionary.md`: completed, with an "Export package" part; `export_run` and the `config` rows.
- The OpenAPI snapshot and `routes.yaml`: one route. `docs/architecture/screen-map.md`: add "+ Ask to release a full export" (O, Landing, N, S49). `security.md` section 6: the derived row for asking and confirming a release.
- `docs/architecture/data-export.md`: file and column details as built. `data-model.md` section 2: `export_run` under Operations.
- `.claude/rules/ops.md`: the export commands. `.claude/rules/database.md`: "every migration updates the export map".
- `ops/runbooks/` (three pages). `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S51** may time the export on its pre-loaded database. **S52** attacks the release route and the operator surface. **S54** takes the go-live line on backups with the export in the offline copy.
- **C01** calls `ops/export/run` for the final archive.
- Stand-ins left: the kind off until OQ-23 (owner); the CI backup and recipient keys (G1, D6); the local stack for live runs (G2, D14).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-23 | Owner decision before gate G2: the release kind, route and screen row stay off; default two owners |
| D6 | Input with stand-in: owners, technical people and key holders |
| D14 | Input with stand-in: the local production-like stack and restore target |
| D15 | Owner decision before gate G3: the final archive and retention use this script (C01) |
| OQ-16 | Input with stand-in: Kannada labels and wording awaiting a native reader |

## Master plan sections implemented

- PA-09 and PA-17 in full, through data-export.md and ADR-0035. Part 9: "Data leaving the system" (nobody downloads anything; the export is a script); actions that need two people (the ninth kind); alerts to owners; the audit trail ("every export run").
- Part 10: erasure in practice (applied before any export); what is stored and the rule for changing it. Part 15: the monthly offline copy and the drill. Part 20: documents handed over (the data dictionary).

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Export map and its check
- [ ] 3 Exporter
- [ ] 4 Source guard
- [ ] 5 Verify
- [ ] 6 Custody runs in the offline copy and the drill
- [ ] 7 Release kind, actions and the off check
- [ ] 8 Release route
- [ ] 9 Effect and alerts
- [ ] 10 Release run
- [ ] 11 Audit catalogue, alerts, digest
- [ ] 12 Screen and its landing row
- [ ] 13 Data dictionary completed and strict check
- [ ] 14 Runbook pages and hand-over index
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-50, PA-51): a register value wins in the export; handover links.
