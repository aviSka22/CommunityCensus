# S39. Withdrawals, erasure and families' requests

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A record found to be made up is withdrawn with a reason by two people and leaves the counts. A family's request about its data is logged by a leader with a due date and tracked to closure. When a family asks to be erased, two people approve, and the one erasure function blanks the family's details everywhere the database holds them, keeps an empty numbered entry, keeps the ledger chain checking out, puts the household on an erasure list that is also written to write-once storage, and the same list is applied again after any restore. The sync route never stores an erased household again, and the collector's phone stops showing the family's details.

**Why.** No role can delete a record, so withdrawal and erasure are the only ways out of the counts besides a duplicate mark, and both need two people (Part 3, QL3 and QL4; Part 9, "Actions that need two people"; PA-17, PA-20). Families have a legal right to correction and erasure, answered within 90 days at most (Part 9, "The privacy law", "People's requests"). Old backups hold erased details until they expire (Part 10, "Erasure in practice"; Part 15, gap 29).

Requirement codes delivered here: QL3, QL4.

## Scope

**In scope.**

- Withdrawal: proposed by an owner, super admin or admin in the area, confirmed by a different owner or super admin, never the collector (security.md section 6; kind `withdrawal` of S33). Status Withdrawn; register event `household.withdrawn`.
- The start points of a withdrawal: S38's forwarded "this record should not exist" corrections, "A record in my area" (S28), and a source slot that S40 fills for a verification call.
- Families' requests: kinds `correction`, `erasure`, `other`; logged by a taluk leader or above in the area (`family_request.log`); a due date at 15 days (target) and 90 days (limit) from the day the family asked; linked to the correction (S38) or erasure it leads to; closed with an outcome.
- Erasure: kind `erasure` of S33 (two confirmers, at least one an owner; neither the logger nor any collector of the records). One approval covers the household and every household linked to it by a confirmed duplicate mark (TRB-19).
- The body of S02's `erase_household`, the register event `household.erased`, and a column catalogue that classes every personal column as blanked or kept, enforced in CI.
- `erasure_list`, its write-once off-site copy, `tools/erasure/reapply` for the restore procedure, and `tools/erasure/scan` (the canary search).
- The sync route's erasure-list check (S08's hook) connected; the projector reads an erasure marker.
- The phone: final wording for Withdrawn and Erased; an erased record's details hidden at once and dropped from the stub at trim.

**Out of scope.**

- The breach procedure: S30 drafts it, [S46](S46-procedures-operations-documents.md) finishes it. Retention and blanking at closure: closure tools (C01, D15).
- The restore drill and the `reopen` step that calls this stage's tool: [S44](S44-backups-restore-drills-migration-rehearsal.md). Owner alerts and the digest that read this stage's catalogue marks: [S41](S41-owner-alerts-digest-push-freeze.md).
- The verification-call source of a withdrawal and the blanking of call results: [S40](S40-quality-marker-verification-calls.md). The requests register with search: outline item A09, not part of the read-only desktop application (PA-40; Part 12).
- Undoing a withdrawal: the plan gives none (Part 12 lists reactivate, release and reverse only). OQ-34, default adopted: a household withdrawn by mistake is entered again.

## Dependencies and inputs

**Earlier stages.**

- [S33](S33-approvals-audit-trail.md): `register_kind`, `create_request`, the decision route with its step-up proof and `excluded_member_ids`, the Approvals screen and request view, the 7-day expiry with the erasure exception, the audit catalogue and its coverage check.
- [S38](S38-held-records-corrections.md): the `forwarded` list of `should_not_exist` corrections, `POST /v1/corrections` (a leader raising for a record in the area), `correction_request` states, the Corrections and requests screen, the reasons files and the held and correction appliers.
- [S34](S34-daily-totals-basic-overview.md): the refresh of `daily_total` from ledger events, after a withdrawal or an erasure.
- [S37](S37-duplicate-finding-review.md): the event-applier registry and `apply_register_event`; `duplicate_candidate` and `duplicate_of_household_id`, so erasing a household also clears its duplicate links and supersedes open candidates.

Reached through them: `submission`, `household`, `person`, the ledger and S02's erasure design (the `census_erasure` role, the trigger's one exception, the refusing placeholder); the projector, version tables and S08's erasure-list hook; the own-record status list, `status_events.register` and the trim step (S17); Record view and "Held or returned record" (S18); the step-up proof (S19); actions `withdrawal.propose`, `withdrawal.confirm`, `erasure.approve`, `family_request.log` and `assert_not_own` (S22); system notices (S26); the shared "counted" filter (S27); "A record in my area" and `register_record_action` (S28); the file store with object lock, the restore script and the restore target (S03); the privacy canary (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The lawyer's view on erasure by blanking and on who may ask for a family (D3) | The design follows the plan; the [F] row waits at G1 |
| Named owners and super admins (D6) | Synthetic members of the permission world |
| Write-once storage on the chosen host (D14) | The S3-compatible store with object lock in the local stack (S03) |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- `docs/architecture/data-model.md` sections 2, 3, 4 and 5; `sync-protocol.md` sections 3 (`server_status`), 4 (step 2), 7 and 10; `security.md` sections 6, 8 and 9; `release-and-operations.md` (restore); `screen-map.md` (My entries, Team, "What a notice opens"); `design-system.md` sections 4, 5 and 10.
- `docs/decisions/0007`, `0025`, `0026`, `0027`, `0030`. `docs/plan-amendments.md`: PA-13, PA-17, PA-20.
- Master plan Part 9 (two people; the privacy law; people's requests), Part 10 (statuses; life of a record; erasure in practice), Part 12 (where each job is done), Part 15 (gap 29).
- Rules: `database.md`, `access-audit.md`, `privacy-and-data.md`, `offline-sync.md`, `ui-i18n.md`, `ops.md`.

## Implementation activities

1. **Column catalogue.** `data/reference/erasure/columns.yaml`: every text, jsonb, bytea, geometry and answer column of every table, classed `blank` or `keep` with a reason (ID, code of the workflow, time, hash, area). A CI check fails on any column not classed, so a later migration must class its columns.
2. **Migration**: `privacy_request`, `erasure_list`, `erasure_list_copy`; `correction_request.privacy_request_id`; `config` and `job_schedule` rows; the census_erasure exception (as S02 and S08 give `submission` and the version tables) added to the triggers of `held_review` and to the classed columns of `approval_request`, `correction_request`, `correction_item` and `duplicate_candidate`, allowing only the blanking of classed columns; `blank` columns made nullable where they are not; data dictionary.
3. **`erase_household(request_id)`** body (below), and `reapply_erasure_list()`; refusal tests run as `census_app`.
4. **Event appliers** `household.withdrawn` and `household.erased` in the registry: status, version row, ledger entry (content hash over request ID, household ID and event type only); open duplicate candidates on the household become `superseded`; waiting and forwarded corrections become `closed`.
5. **Projector**: an erasure marker yields the erased stub row, its kept columns taken from the marker and the submission row, so the rebuild reproduces an erased household's kept row exactly (S43).
6. **Sync route**: S08's hook `erased_receipt(record_id)` reads `erasure_list` (unique index) before any insert; tests for a resend and for a first arrival after a restore.
7. **Kinds** `withdrawal` and `erasure` registered with S33: params schemas, description functions, effects, reason codes; `enabled: true`.
8. **Routes** for withdrawals and families' requests, with registry, `routes.yaml`, OpenAPI snapshot and interface tests; the additive `family_request_id` field on S38's raise route.
9. **Registrations on earlier registries.** S28: `register_record_action` for "Propose withdrawal" (`withdrawal.propose` over the household; status Active or Held) and "Log a family's request" (`family_request.log` over the household's area) on "A record in my area". S17: `status_events.register` for `household.withdrawn` (`withdrawn`) and `household.erased` (`erased`), so the collector's phone shows the status and hides an erased record's details after a check-in. No task kind: a withdrawal's confirmer reads the record through "A record in my area" (UI and UX), and an erasure shows no family detail. No new waiting row: the two new segments sit inside S38's Corrections and requests row.
10. **Jobs**: `erasure.offsite` (write each new list entry to write-once storage, read back, record the copy); `family_requests.remind` (daily, 08:00 Indian time).
11. **Tools**: `tools/erasure/reapply` (read every object from write-once storage, verify the entry chain, append missing entries as the release login, apply `household.erased` for each listed household that is not Erased, then call `reapply_erasure_list()`, print counts only) and `tools/erasure/scan` (search every text, jsonb and bytea column for given strings; prints table and column names and counts only).
12. **Phone**: final wording for `withdrawn` and `erased`; an erased record shows its reference and status only; S17's trim step keeps no head's name for an erased record.
13. **Screens**: two segments on Corrections and requests; Log a family's request; Family request; Propose a withdrawal; the actions on "A record in my area"; descriptions in the Approval request view.
14. Audit catalogue entries with `owner_alert` and `digest` marks, notice kinds, wording keys, flows, documentation.

## Files and modules

- `server/app/modules/quality/withdrawals/`, `server/app/modules/quality/family_requests/`, `server/app/modules/ledger/erasure/` (`function.sql`, `service.py`, `offsite.py`, `catalogue.py`); appliers beside `server/app/modules/ledger/register_events.py`; `server/app/worker/jobs/erasure.py`, `family_requests.py`; `server/migrations/`; `server/tests/erasure/`, `withdrawals/`, `family_requests/`.
- `tools/erasure/reapply`, `tools/erasure/scan`; `data/reference/erasure/columns.yaml`; `data/reference/reasons/withdrawal.yaml`, `family_requests.yaml`; `data/reference/audit/actions.yaml`.
- `apps/mobile/src/screens/team/family-requests/`, `screens/team/withdrawals/`; changes in `screens/team/corrections/`, `screens/entries/`; `apps/mobile/src/i18n/`.

## Database changes

**`privacy_request`** (new). State columns change; nothing is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `kind` | text | `correction`, `erasure`, `other` |
| `household_id` | uuid, null | Null until identified by reference |
| `village_id`, `taluk_id`, `district_id` | uuid | From the household, or from the village the leader picked; the area limit |
| `received_on` | date | The day the family asked; not in the future |
| `due_target_on`, `due_limit_on` | date | `received_on` + 15 and + 90 days |
| `requester_relation` | text | `head`, `member`, `other_adult` |
| `state` | text | `open`, `in_progress`, `done` |
| `outcome` | text, null | `corrected`, `not_corrected`, `erased`, `erasure_declined`, `answered`, `not_identified`, `family_withdrew` |
| `logged_by`, `logged_role`, `logged_at` | uuid, text, timestamp with zone | |
| `correction_request_id`, `approval_request_id` | uuid, null | The work it led to |
| `note` | text, null | Blanked by erasure |
| `past_target_at`, `past_limit_at`, `closed_at`, `closed_by` | timestamp, timestamp, timestamp, uuid | |

Indexes: `state, taluk_id`; `state, district_id`; `household_id`; `due_limit_on` where not done. One open request per `household_id` and `kind`.

**`erasure_list`** (new, append-only by privileges and trigger): `position` bigint, primary key, taken under a row lock; `household_id` uuid, unique; `erasure_request_id` uuid; `listed_at` timestamp with zone; `source` text, `erasure` or `offsite_reapply`; `previous_hash`, `entry_hash` text (SHA-256 over position, household ID, request ID and the previous hash). IDs only.

**`erasure_list_copy`** (new, append-only): `position` bigint, primary key, references `erasure_list`; `object_key` text; `object_sha256` text; `locked_until` timestamp; `written_at` timestamp.

**`correction_request`** gains `privacy_request_id` (uuid, null).

**`config`**: `privacy_target_days` 15; `privacy_limit_days` 90; `privacy_warn_before_limit_days` 7; `erasure_offsite_alert_minutes` 60 (engineering defaults beside the plan's 15 and 90).

**What erasure blanks** (the catalogue decides; this is the first-release content). `household`: name, keys, mobile, sub-community, the coded profile answers, location and accuracy, contact consent, respondent, added answers. `person`: every answer column. The same personal keys inside the `data` column of every `household_version` and `person_version` row (S08). `submission.payload`: replaced by the marker (format `erasure-marker-1`: record ID, request ID, time, and the kept values that only the bytes held: reference, the four area IDs and the phone's saved time; never a name, number or answer), `payload_hash` kept, `erased`, `erased_at`, `erasure_request_id` set. Notes and values: `correction_item.new_value`; the notes of `correction_request`, `held_review`, `duplicate_candidate`, `approval_request` and `privacy_request` whose subject is the household. Kept: IDs, reference, status, version, area IDs, collector, device, times, form version, ledger numbers, codes of workflows. Status Erased.

**`erase_household(request_id)`**, security definer owned by `census_erasure`: refuses unless the request is kind `erasure`, state `approved`, with two `confirm` decisions by two different deciders, at least one with role `owner`, neither the requester nor in `excluded_member_ids`; then, for each household in `params.household_ids` not already erased, blanks as above and appends to `erasure_list`, and queues one `erasure.offsite` job. After a restore the tool `tools/erasure/reapply` applies the event first: for every listed household that is not Erased, because the restore went back past its erasure, it applies `household.erased` through the applier, with the request ID from the list entry (status, version row and a new ledger entry, so the collector's phone is told again and the household leaves every count). Then it calls the database function `reapply_erasure_list()`, executable by the release login only, which only blanks every listed household still holding a `blank` column (PA-51). `sync.reconcile`'s list of trimmed records above a floor (S17) leaves out listed households, so no erased family is visited again (PA-25).

Phone database: none. The phone uses `record.server_status` (S06, S17).

## API changes

Every write carries `Idempotency-Key`; a repeat returns the first answer. All routes are class `role`.

| Route | Action, step-up | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/withdrawals` | `withdrawal.propose` over the household; step-up | `household_id`; `reason_code`; `note`; `source_kind` (`none`, `correction`; `verification_call` from S40); `source_id` | `approval_request_id`, `state` | 403 `own_records`; 404; 409 `record_not_open` (not Active or Held), `already_waiting`, `source_mismatch`; 422 `bad_reason`, `bad_source` | `withdrawal.proposed` |
| `POST /v1/corrections/{id}/keep` | `withdrawal.propose`; step-up | `reason_code` (`record_is_real`, `already_handled`) | `state` (`closed`) | 409 `not_forwarded` | `correction.kept` |
| `POST /v1/family-requests` | `family_request.log` over the area; step-up | `kind`; `received_on`; `requester_relation`; `reference` or `village_id`; `note` | `id`, `state`, the two due dates; `household` (reference, village names, collected date, status, `linked_households`) or null; `approval_request_id` for an identified erasure | 403 `not_allowed`; 404 (village outside the area); 409 `already_erased`, `request_open`; 422 `bad_kind`, `bad_date`, `village_required` | `family_request.logged`; `erasure.requested` |
| `POST /v1/family-requests/{id}/link` | `family_request.log`; step-up | `reference` | As above | 409 `already_linked`, `already_erased`; 422 `not_found_in_area` | `family_request.linked` |
| `POST /v1/family-requests/{id}/close` | `family_request.log`; step-up | `outcome`; `note` | `state`, `outcome` | 409 `work_waiting` (the linked correction or erasure is still waiting), `already_done` | `family_request.closed` |
| `GET /v1/family-requests` | `family_request.log`, list | `state` (`open` default, `done`); `cursor`; `limit` 1 to 50 | `items[]`: `id`, `kind`, `state`, reference or null, village names, `received_on`, both due dates, `overdue` (`none`, `target`, `limit`), logger (ID, name); `next_cursor`; `fetched_at` | 422 `bad_state`, `bad_cursor` | none: no family detail |
| `GET /v1/family-requests/{id}` | `family_request.log` | none | The item, `note`, the linked work and its state, the history of the request | 404 | `family_request.viewed` |

- **Identification.** A reference outside the caller's area is treated as not found, the same as an unknown one: the request is logged unidentified with the picked village. If the family has no slip, the collector finds the reference in My entries. Nothing else searches households.
- **Erasure.** Logging an identified erasure creates the S33 request in the same transaction: `params` = `household_ids` (the household and every household linked to it by a confirmed mark, in either direction, followed to the end) and `privacy_request_id`; `excluded_member_ids` = the collectors of all of them. The effect calls `apply_register_event('household.erased')` for each, then `erase_household`; the family request becomes `done` / `erased`. A decline returns it to `open` with outcome `erasure_declined` waiting for the leader to close or log again.
- **Correction.** S38's `POST /v1/corrections` accepts `family_request_id`; the request becomes `in_progress`, and `done` / `corrected` or `not_corrected` when S38's apply step ends.
- **Withdrawal.** The effect applies `household.withdrawn`. A withdrawal from a forwarded correction closes that correction when decided, either way.
- **Sync route** (S08, `POST /v1/sync/batch`), step 2 of sync-protocol section 4: a listed ID answers `received` with the existing receipt and stores nothing. If no submission exists (a restore older than the record), it writes a marker-only submission (the phone's hash, `erased` true, and a marker holding the kept values read from the bytes received, which are not stored) with its ledger entry, and answers with its receipt, so nothing personal is stored and the phone stops sending. Engineering default, recorded in sync-protocol section 4, step 2 (PA-25).
- Notice kinds (S26 model): `record_set_aside` (record ID, `withdrawn` or `erased`) to the collector, opening that record; `family_request_due` and `family_request_updated` (request ID) to the logger, or to the area's taluk leaders if the logger is switched off, opening the Family request.

## UI and UX

All team screens need network (N) and say so.

| Screen (screen map name) | Entry | Loading | Empty | Error |
| --- | --- | --- | --- | --- |
| Corrections and requests (two segments added) | Team landing, "Waiting for you" | Shape of rows | "No families' requests" / "Nothing passed on for withdrawal" | "Could not load. Nothing was changed." with Try again |
| + Log a family's request | Corrections and requests; "A record in my area" | Shape of the record found | Not applicable | "Not saved. What you typed is still here." |
| + Family request | Families' requests segment; its notices; Approval request view | Shape | Not applicable | As the list |
| + Propose a withdrawal | Passed on for withdrawal; "A record in my area" (admins and above) | Shape | Not applicable | As Log |
| Approval request (descriptions for two kinds) | Approvals | S33 | S33 | S33 |
| Record view; Held or returned record (final wording) | My entries | S18 | S18 | S18 |

- **Log a family's request.** Kind ("Correct details", "Erase the family's details", "Another question"), the day the family asked (default today), who asked, the reference from the slip. The record found shows reference, village, date and status only, and for an erasure "1 more record linked as the same family" where it applies. Without a reference: pick the village; the request is saved as "Record not yet found". Erasure ends with the risky-action sheet: what will happen, PIN or fingerprint, "Sent to two people to approve".
- **Family request.** Both due dates in words ("Answer by 4 March; at the latest 19 May"), "Overdue" with an icon and words in the warning style when past the target, the linked work and its state, and one main action: "Raise the correction" (opens S38's Correction request with the link), "Find the record", or "Close".
- **Propose a withdrawal.** Reference, village, collector, dates, the source's reason; reasons `made_up`, `no_such_family`, `practice_entry_sent`, `entered_by_mistake`; the risky-action sheet. A proposer who collected the record sees it greyed with "You entered this record. Another leader must decide."
- **Approval request.** Withdrawal and erasure show references, village, dates, the reason and, for an erasure, the due dates and the linked records. No family name. The withdrawal's confirmer opens the record through "A record in my area" (their cell is state-wide).
- **Collector's side.** Withdrawn: "Set aside. Two people found this record should not be counted." Erased: "Erased at the family's request." with the reference only; no name or answer is shown from that moment.
- Wording keys under `familyRequests.*`, `withdrawals.*`, `record.status.withdrawn`, `record.status.erased`, `notices.recordSetAside`, `notices.familyRequest*`.

## Security and privacy

- Enforce on the server: nobody proposes or confirms a withdrawal of a record they collected; nobody confirms an erasure they logged or of a record they collected. The function checks the decisions itself, so a forged state cannot erase.
- `erase_household` is the only code that blanks stored bytes or history; a CI search finds no other UPDATE of the classed columns outside the projector and appliers.
- After erasure the family's details remain only in off-site copies made before it, until their 90-day lock ends and S44's retention job removes them. Any restore applies the list again before reopening (S44).
- `erasure_list` and its off-site objects hold IDs and hashes only. The audit trail holds IDs and codes; notes are never copied to it, a notice, the digest or a push.
- Catalogue marks: `household.erased` and `family_request.past_limit` are `owner_alert` and `digest`; `household.withdrawn`, `erasure.requested` and `family_request.past_target` are `digest` (S41 delivers them).
- Screens with a record are on S19's screenshot-protected list.

## Tests

Fixture `erasure-world`: the permission world of S22 with 300 households; a canary family with marked synthetic name and mobile strings seeded in the household, 4 persons, a corrected version (a correction whose new value and note hold the name), a confirmed duplicate pair (both records hold the name; the candidate note too), a held review note, an approval note, a family request note, and a receipt on the collector's emulator phone.

| Test | Level | Expected |
| --- | --- | --- |
| Canary erasure | Integration, `tools/erasure/scan` as the release login | Before: hits in at least 9 tables. After: 0 hits in every text, jsonb and bytea column; chain verifies; both linked records Erased; counts drop by 2 households |
| Function guard | Database, as `census_app` | Pending, declined, one-owner-less and forged-state requests refused (4); a direct UPDATE of a classed column refused |
| Column catalogue | CI | A test migration adding an unclassed text column fails the check |
| Restore | Recovery, S03 restore script on the stand-in | Copy taken before erasure, restored to a restore target: canary present; after `reapply` 0 hits, the household Erased again with a new ledger entry and in no count; list entries from write-once storage re-appended; a listed household reported trimmed above the floor is not on the list to visit |
| Write-once | Integration, stand-in store | Overwriting or deleting a list object is refused; a changed object fails the chain check |
| Sync | Interface | A resend of an erased record answers `received` with the first receipt and adds 0 rows; first arrival after a restore stores a marker only |
| Rebuild | Integration | Replaying submissions and events gives the same rows, erased and withdrawn households included |
| Four changes at once | Interface, 100 parallel runs on one household | Each ends applied or refused with its own code; 0 deadlocks; 0 lost updates |
| Two people | Interface | Withdrawal: collector, proposer and an admin refused as confirmers. Erasure: logger, collector, two super admins (`role_needed`); super admin and owner complete |
| Due dates | Interface, injected clock | 15 and 90 days; one reminder at target and one 7 days before the limit; one `past_limit` entry |
| Phone | Jest; Maestro `erased-record` | After a check-in the erased record shows its reference only; after trim no name remains in the phone database |
| Screens | Component, screenshot matrix, Maestro `family-request-erasure-two-phones` | Five states; logged on one session, approved on two more |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A restore brings back erased details | `reopen` (S44) refuses until `reapply` has run; the sync route keeps refusing to store listed IDs |
| Write-once storage cannot be reached | The erasure stands; `erasure.offsite` retries; after 60 minutes the technical team is alerted (S30 channel) |
| A family asks before its record reaches the server | Logged as "Record not yet found"; the leader links it once the record arrives |
| The erasure set includes a record waiting in another approval | That approval's effect later fails with `effect_failed`; nothing is applied twice |
| A confirmer declines an erasure | The family request reopens with the outcome noted; the leader closes it or logs again with a reason |
| The limit date nears with nothing done | Reminder 7 days before; at the limit the owners are alerted through the catalogue mark |
| A withdrawal is confirmed in error | The plan gives no undo; it stays Withdrawn with its history, and the household is entered again (OQ-34, default adopted) |

## Acceptance criteria

- [A] After an erasure on `erasure-world`, `tools/erasure/scan` finds 0 canary strings in every text, jsonb and bytea column, the ledger chain verifies, and the stored hash of each erased submission is unchanged.
- [A] One erasure approval erases the household and its confirmed-linked duplicate (2 households), adds 2 ledger entries and 2 list entries, and the counts fall by exactly those households.
- [A] `erase_household` refuses 4 kinds of request that are not properly approved, and no statement run as `census_app` changes a classed column (0 successes in the refusal suite).
- [A] Restoring a copy taken before the erasure and running `tools/erasure/reapply` leaves 0 canary strings and the household Erased, with a new ledger entry, in no figure of S34; with write-once storage unreadable it exits with an error and reapplies nothing.
- [A] Each list entry is in write-once storage within one job run; an overwrite and a delete are refused by the stand-in store.
- [A] A resend of an erased record adds 0 rows and returns the existing receipt.
- [A] Withdrawal needs two different eligible people (collector, proposer and admin refused as confirmers: 3 cases); Withdrawn and Erased households are in no figure of S34 after one refresh.
- [A] Every families' request has both due dates (15 and 90 days); reminders and the past-target and past-limit entries fire once each with the clock moved.
- [A] Replaying the ledger through the projector and appliers reproduces every withdrawn and erased row of the fixture.
- [A] The column-catalogue check fails on an unclassed column and passes on the real schema.
- [A] The seven routes and the changed raise route are in the registry, `routes.yaml` and the OpenAPI snapshot with good, bad and repeat tests; every new audit action has a catalogue entry and a test.
- [A] On the phone, an erased record shows no name or answer after the check-in, and after trim no head's name remains for it.
- [A] Screen checklist for Corrections and requests, Log a family's request, Family request, Propose a withdrawal and the changed record screens: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [X] On the hosted live environment, the erasure list is written to the provider's write-once storage and survives an attempted delete (runbook step; proven now on the stand-in).
- [F] The lawyer's view on erasure by blanking and on who may ask for a family (D3) is recorded before G1.
- [A] A correction, a duplicate mark, a release and a withdrawal run at the same moment on one household, 100 runs: 0 deadlocks and 0 lost updates, with the locks taken in the order `.claude/rules/database.md` gives (PA-51).

## Completion conditions

- The erasure design as built (catalogue, function, marker format, list chain) is recorded in a decision record that updates ADR-0007's "What follows".
- The column catalogue's count of blanked and kept columns is recorded in Progress notes.
- S18's placeholder labels for `withdrawn` and `erased` are replaced; S30's interim request page says requests are now logged in the app.

## Documentation updates

- `docs/data-dictionary.md`: three tables, one column, the `config` rows; the erasure marker format.
- The OpenAPI snapshot, `routes.yaml`, `data/reference/audit/actions.yaml`.
- `docs/architecture/data-model.md` section 2 (the three new tables) and section 3 (the catalogue, the marker); `sync-protocol.md` section 4, step 2 (the restore case, an engineering default under PA-25), if a detail changes while building; `screen-map.md` (four rows; three notice kinds).
- `.claude/rules/database.md`: every new personal column is classed in `columns.yaml`. `.claude/rules/ops.md`: run `tools/erasure/reapply` after any restore.
- `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S40** registers the `verification_call` source of a withdrawal, classes its columns, and adds its call result to the canary test.
- **S41** delivers the alerts and digest lines marked here. **S43** replays the two events in the rebuild. **S44** calls `tools/erasure/reapply` in `reopen` and reads the list length into the manifest. **S47** and **S49** never export a blanked value; S49 exports `privacy_request` without notes.
- **S50** describes families' requests (topic 5). Every later stage that adds a personal column classes it, or CI fails.
- **For the pilot's families.** A pilot family's correction or erasure request waits on S30's families' request page with its 90-day due date. S38 and S39 reach the pilot's leaders and owners on live as soon as they are TESTED, through S29's release gate, like all later work for people already let in (ROADMAP, "Release gates"). If, 60 days after a request, they are still not on live, the technical team tells the owners, who decide how the legal duty is met (master plan Part 9). Nothing is changed by hand in the database.
- Stand-ins left: write-once storage on the local stack (G1, D14); the lawyer's view (G1, D3); Kannada awaiting review (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D3 | Input with stand-in: the design follows the plan until the lawyer's view arrives (G1) |
| D14 | Input with stand-in: write-once storage of the local stack |
| D15 | Owner decision before gate G3: blanking at the retention date belongs to the closure tools |
| D6 | Input with stand-in: synthetic owners and super admins |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |
| OQ-32 | Default adopted: taluk leaders and above, in their area, log a family's request (`family_request.log`); the owner may widen it to hobli leaders |
| OQ-34 | Default adopted: a confirmed withdrawal cannot be undone; a household withdrawn by mistake is entered again. The owner may ask for a two-person reversal |

## Master plan sections implemented

- Part 3: QL3, QL4. Part 9: two people for withdrawal and erasure; the privacy law (people's requests, 15 days and 90 at most; how to have a record corrected or erased); alerts to owners on an erasure.
- Part 10: statuses (Withdrawn, Erased); life of a record (Set aside, Erased); erasure in practice. Part 4: matrix rows "Propose a withdrawal", "Confirm a withdrawal", "Approve an erasure".
- Part 12: withdrawals, erasure and families' requests in the Team tab. Part 15: erased details in old backups. Part 18, Stage 4: "Withdrawals, erasure and families' requests".

## Progress notes

- [ ] 1 Column catalogue and its CI check
- [ ] 2 Migration and data dictionary
- [ ] 3 `erase_household` and `reapply_erasure_list`
- [ ] 4 Two event appliers
- [ ] 5 Projector reads the marker
- [ ] 6 Sync route erasure check
- [ ] 7 Kinds `withdrawal` and `erasure`
- [ ] 8 Routes
- [ ] 9 Registrations with S28 and S17
- [ ] 10 Two jobs
- [ ] 11 `reapply` and `scan` tools
- [ ] 12 Phone wording and trim
- [ ] 13 Screens
- [ ] 14 Catalogue, notices, wording, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): concurrency criterion added; the reapply tool applies the event first.
