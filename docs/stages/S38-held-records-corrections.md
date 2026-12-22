# S38. Held records and corrections

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

OQ-29 was answered by the owner with option A on 2026-12-21 (PA-39): a household that has been sent is finished; nothing is added to it or changed from the phone, no new correction kind is built, and a person found later is entered as a new entry. Answer corrections and the withdrawal route stay as written, so this stage waits on no owner decision.

## Goal and why it is needed

**Goal.** A leader opens a held record, and releases it into the counts or returns it with a reason. A collector asks for a correction to a record the server already holds; a leader of the area approves it; a data team member applies it; the record gains a new version and the collector is told. A record entered by mistake is reported as "this record should not exist" and passed on toward withdrawal.

**Why.** After the server holds a record nobody edits it from a phone; changes go through correction requests applied one at a time (Part 7, "Corrections after sync"; Part 8). Held records count only after a leader has looked at them (Part 10, statuses; master plan gap 6).

Requirement codes delivered here: CO11 (the correction request; changing a record before sync is S18), QL5.

## Scope

**In scope.**

- Held review: a task-bound view of one held record; Release (Held to Active); Return (release declined, with a reason; the record stays Held). No way to send a counted record back to Held.
- The collector's side of a held or returned record: final reasons and what to do.
- Correction requests: raised by a collector for their own record, or by a leader for a record in their area; kinds `change_answers` and `should_not_exist` (OQ-25).
- The Correction request screen: questions from the record's form version; the old value shown only when the phone still has it; pre-filled from the difference when the record carries `change_not_sent`.
- Approval by a taluk leader or above in the area, never the requester or the collector.
- The data team's "Corrections to apply" list and view; applying one correction at a time, naming the version it was made against; a decision when the record changed in between.
- Register events `household.returned` and `household.corrected`; `household.released` comes from S17 (PA-34) and is already in S37's registry.
- Release of one member's held households together, by one job on S02's job table, on every reactivation (S27), whatever its reason code (PA-44, [ADR-0049](../decisions/0049-one-administrator-manages-access-below-them.md)); S41's unlock of an owner releases nothing (PA-45). Households held for a lost or replaced phone still wait for a leader.
- A system notice to the collector with the result.

**Out of scope.**

- The held list itself and the hold rules: [S27](S27-member-lifecycle-held-list.md), S08. Records held as `unreadable` go to the technical team, not to leaders.
- Withdrawal of a record that should not exist, erasure, and families' requests: [S39](S39-withdrawals-erasure-family-requests.md).
- Correcting a synced household's village, or adding or removing a person: not built. OQ-29 is answered with option A (PA-39): a sent household is finished, a person found later is entered as a new entry, and a household that should not exist goes to withdrawal as "this record should not exist" (S39).
- Desk tools and bulk corrections: outline item A05; they write, so the read-only desktop application does not include them (PA-40).

## Dependencies and inputs

**Earlier stages.**

- [S27](S27-member-lifecycle-held-list.md): the read-only held list and its route, the Held records screen, the hold reasons on the household, the action `held.review`, and the shared "counted" filter.
- [S33](S33-approvals-audit-trail.md): `assert_not_own`, the risky-action pattern with a step-up proof on every decision, the audit catalogue and its coverage check, the approval notice pattern.
- [S34](S34-daily-totals-basic-overview.md): the Data team landing and its row registry; the recomputation of totals after an applier runs.
- [S37](S37-duplicate-finding-review.md): the event-applier registry (`register_events.py`) and `apply_register_event`. The registry already holds S17's `household.released`; this stage adds two appliers.

Reached through them: the projector, the version tables and the register (S02, S08); form definitions on the server and the phone (S10); the own-record status list, `status_events.register` and the `server_status` flag (S17); Record view and "Held or returned record" (S18); the actions `correction.raise`, `correction.approve`, `correction.apply`, `task.read.held`, `task.read.correction`, `task.read.correction_apply` (S22); system notices (S26); "A record in my area", `register_task_kind`, `register_waiting`, `register_record_action` and the generic task read (S28).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named data team members (D6) | Synthetic data team members of the permission world |
| Kannada wording of reasons and screens (OQ-16) | Written in the session, marked awaiting review |
| The frozen form (D4) | Form version 1 with placeholder lists (S10) |

## Read first

- `docs/architecture/sync-protocol.md` sections 3, 7, 8 and 9 (case 8); `data-model.md` sections 3, 4 and 5; `security.md` sections 6 and 9; `design-system.md` sections 4 to 7 and 10; `screen-map.md` (My entries, Team, Data team area, "What a notice opens").
- `docs/plan-amendments.md`: PA-14. `docs/decisions/0007`, `0026`.
- Master plan Part 4 (matrix rows on corrections and held records; the data team's read), Part 7 ("Corrections after sync"), Part 9 (insiders: the data team), Part 10 (statuses; life of a record), Part 12 (where each job is done; undo).
- Rules: `database.md`, `access-audit.md`, `forms-collection.md`, `ui-i18n.md`, `offline-sync.md`.

## Implementation activities

1. Migration: `held_review`, `correction_request`, `correction_item`, `household.returned_reason_code`; append-only trigger on `held_review`; data dictionary.
2. Register two event appliers, `household.returned` and `household.corrected`; `household.released` is S17's, adopted by S37. `household.corrected` validates each new value against the record's own form version (type, option exists, the hard checks of Part 7), writes the values, recomputes derived columns with the projector's own derivation step, and adds version rows for the household and each person changed.
3. Held review: `GET /v1/held/{household_id}`, release, return; coded reasons; the notice to the collector. `release_member_holds(member_id, cause_id, since)` enqueues one `held.release_member` job, which releases, through the `household.released` applier with reason `member_restored` and the restoring leader as actor, every household of that member held `member_inactive` or `no_live_sign_in` and received since the stop began; households held `not_bound_phone` are left for a leader, and so are households a leader has returned (`returned_reason_code` set) and any from a phone now marked lost or replaced; a repeat of the same cause releases nothing more (engineering default). This stage calls it from S27's `reactivate`, in the same transaction, for every reason code, with the reactivation's audit entry as `cause_id` and `member.switched_off_at`, read before it is cleared, as `since` (PA-44). Each release by the job writes the source row that S17's release step writes for every release, in the same transaction, so S43's rebuild can re-derive it (PA-51). This stage rewrites in place S27's reactivation test and its criterion that after a reactivation the 5 records held `member_inactive` stay Held: they are now released.
4. Correction routes for the requester: the correction form, raise, list, view.
5. Approval route with the rules below; forwarding of `should_not_exist`.
6. Data team routes: to-apply list, apply view, apply. A row lock on the household serialises applications.
7. **Registrations on earlier registries.** S28: `register_task_kind` for `held` (the household is Held for a leader-facing reason, inside the caller's `held.review` area), `correction` (a request waiting for approval that the caller may approve: in area, neither requester nor collector) and `correction_apply` (an approved request, and a data team caller who did not collect the record); `register_waiting('corrections_to_approve', 'correction.approve', count_fn)` for the Corrections and requests row, and `register_waiting('corrections_to_apply', 'correction.apply', count_fn)` for the count on the Data team landing row and Home's line (the Held records row and its count come from S27 and S28); `register_record_action('request_correction', rule)` for "Request correction" on "A record in my area". S17: `status_events.register` for `household.returned` (`returned`) and `household.corrected` (`corrected`); `household.released` is already registered by S17 (PA-34) and is used here. Each task route here gives the task's own view; S28's `GET /v1/records/{household_id}?task=` gives the full record for the same task; both resolve it through the one registry (engineering default).
8. Phone: migration for two `record` columns (phone schema version plus one); the Correction request screen; pre-fill from `change_not_sent`; final wording for held, returned, released and corrected.
9. Team screens: review on Held records; Corrections and requests; "Request correction" on "A record in my area".
10. Data team: "Corrections to apply" and its row with a count on the Data team landing; the count line on Home.
11. Audit catalogue entries, reason codes, wording keys, flows, documentation.

## Files and modules

- `server/app/modules/quality/held/`, `server/app/modules/quality/corrections/` (`service.py`, `routes.py`, `validate.py`); appliers beside `server/app/modules/ledger/register_events.py`; `server/migrations/`; `server/tests/held/`, `server/tests/corrections/`.
- `apps/mobile/src/screens/entries/correction-request/`, `screens/team/held/`, `screens/team/corrections/`, `screens/data-team/corrections/`; `apps/mobile/src/services/corrections/`; `apps/mobile/src/storage/migrations/`; `apps/mobile/src/i18n/`.
- `data/reference/audit/actions.yaml`; `data/reference/reasons/held.yaml`, `corrections.yaml`.

## Database changes

**`held_review`** (new, append-only): `id` uuid; `household_id` uuid; `decision` text, `released` or `returned`; `reason_code` text; `note` text, null; `decided_by` uuid; `decided_role` text; `device_id` uuid; `decided_at` timestamp with zone; `ledger_no` bigint. Index on `household_id`.

**`correction_request`** (new). State columns change; nothing is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `household_id` | uuid | Not null |
| `kind` | text | `change_answers` or `should_not_exist` |
| `base_version` | integer | The register version of the household when the request was raised |
| `village_id`, `taluk_id`, `district_id` | uuid | Copied from the household; the area limit of every list |
| `state` | text | `waiting_approval`, `declined`, `approved`, `applied`, `not_applied`, `forwarded`, `closed` |
| `requested_by`, `requested_role`, `requested_at` | uuid, text, timestamp with zone | |
| `reason_code`, `note` | text | Coded reason; the note stays in this row |
| `decided_by`, `decided_at`, `decline_reason_code` | uuid, timestamp, text | The approver |
| `applied_by`, `applied_at`, `applied_version` | uuid, timestamp, integer | The data team member and the new version |
| `apply_outcome`, `not_applied_reason_code` | text | `applied`, `applied_after_change` or `not_applied` |
| `ledger_no` | bigint | The `household.corrected` entry |

Indexes: `state, taluk_id`; `state, district_id`; `household_id`; `requested_by`.

**`correction_item`** (new): `id` uuid; `request_id` uuid; `scope` text, `household` or `person`; `person_id` uuid, null for household scope; `question_code` text; `new_value` jsonb (an option code, a number, a date or typed text); `position` smallint. Unique on `request_id, scope, person_id, question_code`. `new_value` is personal data: it is blanked by erasure (S39).

**`household`** gains `returned_reason_code` (text, null), set and cleared only by the two held events.

**Phone**, through the S06 runner (schema version plus one): `record` gains `correction_request_id` (text, null) and `correction_state` (text, null). No record bytes change.

## API changes

Every write carries `Idempotency-Key`; a repeat returns the first answer. All routes are class `role`.

| Route | Action | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/held/{household_id}` | `task.read.held` | none | The record: status, hold reason, reference, place, collector (ID, name), collected and received times, household answers, members, mobile as last four digits; earlier `held_review` rows | 404 `not_found`; 409 `not_held` | `record.read_named`, task = the household |
| `POST /v1/held/{household_id}/release` | `held.review`, step-up | `reason_code`; `note` | `status` (`active`), `version` | 403 `own_records`; 409 `not_held`, `not_releasable` (reason `unreadable` or `after_close`) | `held.released` |
| `POST /v1/held/{household_id}/return` | `held.review`, step-up | `reason_code`; `note` | `status` (`held`), `returned_reason_code` | 403 `own_records`; 409 `not_held` | `held.returned` |
| `GET /v1/households/{household_id}/correction-form` | `correction.raise` | none | `household_version`, `form_version`, `status`, `people[]` (`person_id`, `position`, `relation_code`). No name, number or other answer. | 404 `not_found`; 409 `record_not_open` | `correction.form_read` |
| `POST /v1/corrections` | `correction.raise` | `household_id`; `kind`; `reason_code`; `note`; `items[]` (`scope`, `person_id`, `question_code`, `new_value`), empty for `should_not_exist` | `id`, `state`, `base_version` | 403 `not_allowed` (the data team); 404; 409 `record_not_open` (Withdrawn or Erased); 422 `no_items`, `unknown_question`, `bad_value` with the question code | `correction.raised` |
| `GET /v1/corrections` | By `list`: `mine` (own), `to_approve` (`correction.approve`), `forwarded` (`withdrawal.propose`) | `list`; `cursor`; `limit` 1 to 50 | `items[]`: `id`, `kind`, `state`, reference, village, `requested_at`, requester (ID, name, role), item count; `next_cursor`; `fetched_at` | 422 `bad_list` | none: no answer is returned |
| `GET /v1/corrections/{id}` | Own request, or `task.read.correction` | none | The request; each item with its question code, the current value (approver only) and the new value; the head's name and reference (approver only) | 404 | `record.read_named`, task = the request (approver) |
| `POST /v1/corrections/{id}/decision` | `correction.approve`, step-up | `decision`: `approve` or `decline`; `decline_reason_code` | `state`: `approved`, `forwarded` or `declined` | 403 `own_request`, `own_records`; 409 `already_decided` | `correction.approved`, `correction.forwarded` or `correction.declined` |
| `GET /v1/corrections/to-apply` | `correction.apply`, list | `cursor`; `limit` | Approved `change_answers` requests, oldest first, without those on the caller's own entries: `id`, reference, village, `approved_at`, item count | | none |
| `GET /v1/corrections/{id}/apply-view` | `task.read.correction_apply` | none | The record at its current version; the items; `base_version`, `current_version`; `changed_since` and, for each item whose answer changed in between, both values | 404; 409 `not_approved` | `record.read_named`, task = the request |
| `POST /v1/corrections/{id}/apply` | `correction.apply`, step-up | `expected_version`; `outcome`: `apply` or `do_not_apply`; `not_applied_reason_code` | `state`, `applied_version`, `apply_outcome` | 403 `own_records`; 409 `record_changed` (the version moved since the view; fetch again), `not_approved`, `already_applied`; 422 `bad_value` | `correction.applied` or `correction.not_applied` |

- **Who.** Raise: the matrix row (a sanchalaka for own entries; hobli leaders and above in area; never the data team). For a data team member's own entry a leader of the area raises it and a different data team member applies it (security.md section 6). Approve: taluk leaders and above in area. Apply: the data team only.
- **`should_not_exist`.** An approval sets `forwarded`. The request then waits in the `forwarded` list for an admin or above, who proposes the withdrawal in S39. Until S39 exists the list is read-only.
- **Stale request.** If the household's version is no longer `base_version`, the apply view shows both and the data team member decides; applying is recorded as `applied_after_change`. Nothing is ever applied without that view.
- The collector is told by system notice kind `correction_decided` (parameters: record ID, result code) and kind `record_held_or_returned` (record ID, `released` or `returned`, reason code). Each opens that record in My entries.

## UI and UX

All team and data team screens need network (N) and say so. The Correction request screen needs network to send.

| Screen (screen map name) | Entry | Loading | Empty | Error |
| --- | --- | --- | --- | --- |
| Held records (review added) | Team landing, "Waiting for you" | Shape of rows; shape of a record | "No held records" | "Could not load. Nothing was changed." |
| Corrections and requests | Team landing, "Waiting for you" | Shape of rows | "No corrections waiting" | As above |
| Correction request | Record view in My entries; "A record in my area" | Shape of the question list | Not applicable | "Not sent. Your request is still here." with Try again |
| Held or returned record (reasons final) | My entries; Home needs-attention line | S18 | S18 | S18 |
| + Corrections to apply | Data team landing | Shape of rows; shape of a record | "No corrections to apply" | "Could not apply. The record was not changed." |

- **Held record view.** Why it was held, in words (`member_inactive`, `not_bound_phone`, `no_live_sign_in`), the record in review rows, then Release (main) and Return (warning), each through the risky-action sheet with a reason. A returned record stays in the list under "Returned" and can still be released later.
- **Correction request.** Step 1: "Change an answer" or "This record should not exist". Step 2: pick the answer from the questions of the record's form version, household questions first, then "Which member" by position and relation. Step 3: give the right value with the same field the form uses, and a reason. The old value is shown only when the phone still holds the record's details; a trimmed record shows the question alone. Several answers can go in one request. With `change_not_sent`, the differences between the sent revision and the later one are filled in already.
- **Approver's view.** Each item as "now" above "asked for"; Approve (main) and Decline. For `should_not_exist`: "Pass on for withdrawal".
- **Corrections to apply.** The record, the items marked on it, and a banner when the record changed since the request: both values, then "Apply anyway" or "Do not apply" with a reason. Success: "Applied. Version 3."
- **Collector's wording.** Held: why, and "A leader will look at it. You need do nothing." Returned: the reason, and "If the family is real, visit again and add them as a new household." Corrected, declined, not applied: one line each.
- Wording keys under `held.*`, `corrections.*`, `record.status.*`, `notices.correction*`. The three fixed answer words (Not asked, Not answered, Not said) are used as S04 defines.

## Security and privacy

- A held record, a correction awaiting approval and an approved correction each give a logged read of that one record, whatever the viewing switch says (PA-14). The data team reads only the record in an approved correction.
- Nobody releases, returns, approves or applies on a record they collected, and nobody approves their own request.
- The register changes only through an event applier; every change adds a version and a ledger entry. Old values stay in history.
- Lists return no answer. Mobile numbers show as the last four digits.
- Audit entries hold IDs, codes and version numbers. Never a value, a name or the note.
- A correction request is not a way to add questions: only codes of the record's own form version are accepted.

## Tests

Fixture `corrections-world`: the permission world of S22 with 200 households, 12 held (4 of each leader-facing reason, plus 2 `unreadable`), one data team member who also collected 3 households.

| Test | Level | Expected |
| --- | --- | --- |
| Release and return | Interface, database | Release: Active, version +1, one ledger entry, in the counts at the next refresh. Return: still Held, reason stored. A counted record cannot be held by any route. |
| Restore | Interface, database | Each reactivation reason code: 1 job, the households held since the stop released together; `not_bound_phone` ones stay Held |
| Held view | Interface | Opens with viewing off; 1 read entry with the task; `unreadable` records are absent from leaders' lists and refuse release |
| Raise | Interface | Own record accepted; another collector's record `not_found`; data team `not_allowed`; unknown question and bad value refused per item |
| Approve | Interface | Requester and collector refused; a hobli leader refused; a taluk leader of the area accepted; out of area `not_found` |
| Data team read | Interface | 10 attempts to open records with no approved correction: 0 succeed |
| Apply | Interface, database | New values in the register, version +1, old value in history, one ledger entry; the data team member who collected the record is refused |
| Stale | Interface | Base version 1, record at 2: apply needs the view first; outcome `applied_after_change`; two corrections for one answer apply one after the other, never together |
| `should_not_exist` | Interface | Approval gives `forwarded`; no register change |
| Rebuild | Integration | Replaying the ledger reproduces the released and corrected rows |
| Phone | Jest; Maestro `correction-request`, `change-not-sent` | Question list from the record's form version; old value hidden on a trimmed record; pre-fill equals the revision difference; the result label appears after a check-in |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| Two corrections for the same answer arrive together | Applied one at a time under the row lock; the second meets a changed record and needs a decision |
| The release job fails part-way after a restore | The households not yet released stay Held; the job's retry releases them; none is released twice |
| A held record's collector has left | The leader still decides; the notice waits in the inbox |
| The record is erased or withdrawn while a correction waits | The request closes; applying answers `record_not_open` |
| The form has a newer version than the record | The request uses the record's own version; a question added later is "Not asked" and cannot be corrected |
| The reply to Apply is lost | The repeat returns the first answer; one version is added |
| The collector is offline | The Correction request screen says it needs network; the typed request is kept until it is sent or the member leaves the screen |
| A leader returns a record by mistake | A leader releases it later; both decisions stay in `held_review` |

## Acceptance criteria

- [A] A released record is Active and counted at the next refresh; a returned record stays Held with its reason; both add 1 version row, 1 ledger entry and 1 audit entry (2 cases).
- [A] No route moves an Active record to Held (the generated route list is checked: 0 such routes).
- [A] A correction travels request, approval, application and notice with 4 different audit entries and exactly 1 new version, and the old value is in the history table.
- [A] Of 10 attempts by a data team member to read a record with no approved correction, 0 succeed.
- [A] The requester, the collector and a hobli leader are each refused approval (3 refusals); the data team is refused raising (1 refusal).
- [A] A request whose base version is behind is never applied without the both-values view: a direct apply answers `record_changed`, and after the view it is stored as `applied_after_change`.
- [A] Two approved corrections for one answer end as 2 versions in order, with no lost update, in 100 parallel runs.
- [A] `should_not_exist` ends `forwarded`, changes no register row and appears in the `forwarded` list for admins and above only.
- [A] With viewing off, the held view and the approver's view each open and write 1 read entry with the task ID.
- [A] On the phone, the question list comes from the record's own form version; a trimmed record shows no old value; a `change_not_sent` record pre-fills exactly the changed answers.
- [A] After a check-in the collector's record shows the released, returned or corrected label with its reason, in both languages, and the notice opens that record.
- [A] Replaying the ledger reproduces every released and corrected row of the fixture.
- [A] The eleven routes are in the registry, `routes.yaml` and the OpenAPI snapshot with good, bad and repeat tests; every audit action is in the catalogue with a test.
- [A] Screen checklist for Held records, Corrections and requests, Correction request, Held or returned record and Corrections to apply: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [F] A trained tester raises a correction on a physical phone for a record older than 8 days, and a second and third person approve and apply it.
- [A] After a reactivation with each reason code, one `held.release_member` job releases all 5 of that member's households held since the stop (5 of 5 Active, 5 ledger entries, 5 source rows; PA-51), leaves their 2 households held `not_bound_phone`, 1 a leader had returned and those held before the stop as they were, and a second run for the same reactivation releases 0 (PA-44).
- [A] No route or phone path adds a person to, or changes the village of, a sent household; a person found later is saved as a new entry (PA-39).

## Completion conditions

- A search in CI finds no code that writes `household` or `person` outside the projector (with its derivation step and its derive-only backfill job `register.derive_backfill`, S37) and the event appliers.
- The reason codes for holding, returning, releasing, declining and not applying are listed in Progress notes and in the reasons files.
- S18's placeholder labels for `released`, `returned` and `corrected` are replaced.

## Documentation updates

- `docs/data-dictionary.md`: three tables, one `household` column, two phone columns.
- The OpenAPI snapshot and `routes.yaml`: eleven routes. `data/reference/audit/actions.yaml`.
- `docs/architecture/data-model.md` section 2 (add `held_review`, `correction_item`) and section 8 (the two `record` columns); `screen-map.md`: the five rows.
- `.claude/rules/forms-collection.md`: a correction uses only the record's own form version. `.claude/rules/access-audit.md`: the "not on own records" rule for held and corrections.
- `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S39** takes the `forwarded` list as the start of a withdrawal, closes the request when the withdrawal is decided, links a correction to a family's request, and blanks `correction_item.new_value` and the notes on erasure.
- **S40** offers "Request correction" from a verification call that disagrees, using `POST /v1/corrections`.
- **S43** replays the three events in the rebuild and checks them in the Phase 4 acceptance list. **S49** exports the three tables. **S56** relies on "Not asked" for questions newer than a record.
- Stand-ins left: Kannada wording awaiting review (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-25 | Default adopted: "this record should not exist" is a correction kind passed on to withdrawal |
| OQ-29 | Answered 2026-12-21 with option A (PA-39): no village or people correction is built; answer corrections and withdrawal stay as written. Nothing here waits on it. |
| D6 | Input with stand-in: synthetic data team members |
| D4 | Input with stand-in: form version 1 with placeholder lists |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 7: "Corrections after sync". Part 8: nobody edits a record from a phone after the server holds it; corrections applied one at a time, each naming its version; held uploads reviewed by the leader.
- Part 4: matrix rows "Raise a correction request", "Approve a correction request", "Apply an approved correction", "Review held records of a deactivated member", and the data team's cell on named records. Part 9: insiders, the data team.
- Part 10: statuses (Held); life of a record (Reviewed, Corrected). Part 12: corrections; undo by releasing a held record. Part 5: correction request; held or returned record.
- Part 3: CO11, QL5. Part 18, Stage 4: "held records", "correction requests".

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Two event appliers
- [ ] 3 Held view, release, return
- [ ] 4 Requester routes
- [ ] 5 Approval and forwarding
- [ ] 6 Data team routes
- [ ] 7 Registrations with S28 and S17
- [ ] 8 Phone migration and Correction request screen
- [ ] 9 Team screens
- [ ] 10 Corrections to apply and counts
- [ ] 11 Catalogue, wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): two appliers; the restore job writes source rows.
- 2026-12-22: final review fix for PA-44: the release job leaves returned households and lost-phone households held.
- 2026-12-22: updated for PA-44 (owner's decisions of 2026-12-22): every restore releases that member's held households together, by one job.
- 2026-12-21: updated for PA-38, PA-39 (owner's decisions of 2026-12-21): OQ-29 answered option A; release held households together on reversal.
