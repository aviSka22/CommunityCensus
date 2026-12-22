# S37. Duplicate finding and review

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The server suggests likely duplicate households, also for households received before this stage. A taluk leader or above compares the two records one above the other, proposes which one to set aside with a reason, and a second person confirms through the approvals mechanism. The set-aside record becomes Duplicate, is linked to the one that stays, and leaves the counts. A mark can be reversed by two people.

**Why.** Duplicates cannot wait for the later desk tools: they pile up, and the chance to correct a collector while still in the field is lost (master plan, "Where I disagree", point 5; Part 10, "Duplicates"). This is the fourth layer of Part 7's "Stopping the same family being entered twice".

Requirement codes delivered here: QL2, QL6, CO9 (the server layer; the on-phone warning and the online check are S15).

## Scope

**In scope.**

- The name key, version 1: Kannada and English spellings brought to one key (data-model section 7), filled for the head and for every person.
- A scoring job in the worker: the same mobile number, or a close name key in the same village with a similar family size (Part 10). A backfill for households received earlier.
- The projector's derivation step and the derive-only backfill job `register.derive_backfill`, part of the projector: the one way to fill derived columns for households already on the server. Here it fills the name keys of households received before this stage; S40 reuses it.
- `duplicate_candidate` and the review list for the area.
- The Duplicate review screen: list, stacked comparison, propose, "not the same family", reverse.
- The two-person mark and the two-person reversal through kind `duplicate_mark` of S33.
- The register events `household.duplicate_marked` and `household.duplicate_reversed`, applied through a shared event-applier registry that S38 and S39 extend and the rebuild of S43 replays.
- Task-bound reads of the two records, logged with the candidate's ID (PA-14).
- The prepared name-pair set and the synthetic pilot-shaped set with planted duplicates (PA-15), and the measured rates.

**Out of scope.**

- The on-phone warning and the "already counted" check: [S15](S15-location-duplicate-warnings.md).
- "A high share of duplicates" on the quality marker: [S40](S40-quality-marker-verification-calls.md).
- Withdrawal of a made-up record, and erasing linked duplicates together: [S39](S39-withdrawals-erasure-family-requests.md).
- Search for duplicates: the desktop application (S62). Bulk handling and desk tools for duplicates: outline item A05, because they write (PA-40).

## Dependencies and inputs

**Earlier stages.**

- [S33](S33-approvals-audit-trail.md): `register_kind`, `create_request` and the decision route for kind `duplicate_mark` (operations `mark` and `reverse`); `excluded_member_ids`; the Approval request view that links to this stage's pair view; the audit catalogue.
- [S34](S34-daily-totals-basic-overview.md): `daily_total` and its recomputation when a status changes later, so a Duplicate leaves the counts and returns on reversal; the Team landing figures.

Reached through them: `household`, `person`, the ledger and its head-row lock (S02); the projector and the version tables (S08); the comparison key and its test vectors (S11); areas and ancestry (S14, S22); the actions `duplicate.propose`, `duplicate.confirm`, `duplicate.reverse_propose`, `duplicate.reverse_confirm`, `task.read.duplicate` and `assert_not_own` (S22); the own-record status list of the check-in and `status_events.register` (S17); the shared "counted" filter (S27); the `task_bound` hook with `register_task_kind`, `register_waiting`, the generic task read and the Team landing (S28).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Real pilot records with real duplicates (Part 18, Stage 4) | A synthetic pilot-shaped set with 60 planted pairs (PA-15). Real pilot duplicates are judged only on live, through this screen. |
| A native reader's check of the name pairs | Pairs written in the session and by the generator, marked awaiting review |
| Real village lists (D5) | The synthetic villages of S14 |

## Read first

- `docs/architecture/data-model.md` sections 3, 4, 5 and 7; `security.md` sections 6, 8 and 9; `sync-protocol.md` sections 3 (the `server_status` flag) and 7; `design-system.md` sections 4, 5 and 10; `screen-map.md` (Team).
- `docs/plan-amendments.md`: PA-14, PA-15, PA-17. `docs/decisions/0007`, `0026`, `0027`.
- Master plan Part 10 (statuses; duplicates; life of a record), Part 7 (the four layers), Part 12 (guard rails; undo), Part 16 test 12.
- Rules: `database.md`, `access-audit.md`, `server-api.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Name key.** `server/app/core/text/name_key.py`, a pure function over the comparison key: transliterate Kannada letters to Latin by a fixed table; fold sounds that are spelt several ways (aspirated to plain, `sh` to `s`, `w` to `v`); drop vowels; collapse doubled consonants; drop one-letter tokens (initials); sort the tokens. `similarity(a, b)` is trigram similarity computed in Python, so no database extension is needed. Test vectors committed.
2. **Name-pair set.** `tools/synthetic/name-pairs/pairs-v1.csv`: 300 pairs that are the same name and 300 that are not, with the script that measures found and false-alarm rates. Tune the threshold on it and record the result.
3. **Migration.** `duplicate_candidate`, `duplicate_scan_state`, the new `household` and `person` columns, `config` rows; data dictionary in the same commit.
4. **Derived columns and the derive-only backfill.** Add the projector's derivation step `derive.py`: a pure function from a household's register row and its person rows to their derived columns. The projector calls it on arrival and in a rebuild, and an applier that changes an answer calls it after (S38). Here it fills `name_key` and `name_key_version` for the head and each person. Add the job `register.derive_backfill`, part of the projector: it reads households already stored, `register.derive_batch` at a time in ledger order, runs the same derivation step on each under its row lock (so a corrected household gets keys from its corrected values, as a rebuild would), and writes only the derived columns named in its payload. It adds no version row and no ledger entry. Each run queues the next with its position, so a restart carries on; the last run writes one `register.backfilled` audit entry with the columns and counts. It is the one way to fill a derived column for households already on the server (engineering default); S40 reuses it. Queue it once after this stage's migration, for the two name-key columns, so households received before this stage get their keys.
5. **Event appliers.** `server/app/modules/ledger/register_events.py`: a registry keyed by event type. Each applier is a pure function from the current rows and one workflow row to new rows and version rows; `apply_register_event` takes the head-row lock, writes the ledger entry (content hash over the workflow row's event fields) and applies it in one transaction. The registry is new here; S08's projector registry, keyed by byte format, stays separate. Register the two duplicate events, and adopt S17's existing `household.released` applier into this registry (PA-34).
6. **Scoring job** `duplicates.score` (every 2 minutes): walk ledger entries above `scored_up_to_ledger_no`; for each household that arrived or changed, compare and insert candidates; move the mark. The scoring backfill is the same job starting from zero, in batches, run after `register.derive_backfill` has finished, so every household it compares has its name key.
7. **Routes**: list, pair view, mark, dismiss, reverse; registry, `routes.yaml`, OpenAPI snapshot, interface tests.
8. **Kind `duplicate_mark`** registered with S33: description, both effects, reason codes; collectors of both records excluded; the request's `area_id` as under "Who reviews a pair".
9. **Registrations on earlier registries.** S28: `register_task_kind('duplicate', resolver)`, whose resolver returns the candidate's two households and whether the caller may review the pair by the candidate's own row (its review area; not a collector of either record); `register_waiting('duplicates', 'duplicate.propose', count_fn)` for the count on the Duplicate review row, counting open candidates in the caller's review area. S17: `status_events.register('household.duplicate_marked', 'duplicate', reason_fn)` and `status_events.register('household.duplicate_reversed', 'cleared', reason_fn)`, so the collector's label follows a check-in. The pair view is the task's own view; S28's `GET /v1/records/{household_id}?task=duplicate:<id>` gives either full record for the same task; both resolve it through the one registry (engineering default).
10. **Screen**: Duplicate review, using the stacked record comparison of S04; its row and count on the Team landing.
11. **The collector's side**: final wording of the `duplicate` label and its "what to do" line in My entries (S18's placeholder).
12. **Pilot-shaped set** (`tools/synthetic/pilot_shaped.py`) and the matcher test on it; audit catalogue entries; documentation.

## Files and modules

- `server/app/core/text/` (name key, similarity, vectors); `server/app/modules/quality/duplicates/` (`scoring.py`, `service.py`, `routes.py`); `server/app/worker/jobs/duplicates.py`; `server/app/modules/sync/projector/derive.py` (the derivation step); `server/app/worker/jobs/register_derive_backfill.py`; `server/app/modules/ledger/register_events.py`; `server/migrations/`; `server/tests/duplicates/`.
- `apps/mobile/src/screens/team/duplicates/`; `apps/mobile/src/i18n/`.
- `tools/synthetic/name-pairs/`, `tools/synthetic/pilot_shaped.py`. `data/reference/approvals/reasons.yaml` and `data/reference/audit/actions.yaml` (entries).

## Database changes

**`duplicate_candidate`** (new). Rows are added and their state columns changed; none is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `earlier_household_id`, `later_household_id` | uuid | Not null; ordered by first ledger number; the pair is unique |
| `match_kind` | text | `mobile`, `name_village` or `both` |
| `name_similarity`, `size_difference` | numeric, smallint | Null for a mobile-only match |
| `review_taluk_id`, `review_district_id` | uuid | The taluk and district both households share; null where they differ. The area limit of the list is a filter on these. |
| `state` | text | `open`, `proposed`, `marked`, `dismissed`, `reverse_proposed`, `reversed`, `superseded` |
| `set_aside_household_id`, `kept_household_id` | uuid | Null until proposed |
| `reason_code`, `note` | text | Coded reason; the note stays in this row |
| `proposed_by`, `proposed_at`, `approval_request_id` | uuid, timestamp, uuid | |
| `mark_ledger_no`, `reverse_ledger_no` | bigint | The register events |
| `key_version`, `created_at` | smallint, timestamp with zone | |

Indexes: `state, review_taluk_id`; `state, review_district_id`; each household column.

- **`duplicate_scan_state`** (one row): `scored_up_to_ledger_no` bigint; `key_version` smallint; `updated_at`.
- **`household`** gains `duplicate_of_household_id` (uuid, null) and `name_key_version` (smallint, null); **`person`** gains `name_key_version`. All are derived or set only by a register event.
- **`config`**: `dup_name_similarity_min` 0.60; `dup_size_tolerance` 1; `dup_mobile_pair_cap` 5; `dup_scan_batch` 500; `register.derive_batch` 500 (engineering defaults; the first is tuned in activity 2).

**The scoring rule.** A new or changed household H, if Active or Held, is compared with every other Active or Held household that (a) has the same mobile number, anywhere in the state, up to the cap; or (b) is in the same village, has a head's name key with similarity at or above the minimum, and a member count within the tolerance. A pair already present is not added again. Sync is never touched: the job runs in the worker after the record is committed.

**Who reviews a pair.** Both in one taluk: taluk leaders there and above. Different taluks of one district: that district's admins and above. Different districts: super admins and owners. The `duplicate_mark` request's `area_id` (S33 activity 3) is therefore the pair's `review_taluk_id`, else its `review_district_id`, else the State row, so S33's check over that one area admits exactly these reviewers.

Phone database: none.

## API changes

| Route | Action | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/duplicates` | `duplicate.propose`, list | `state`: `open` (default), `proposed`, `marked`, `dismissed`; `area_id`; `cursor`; `limit` 1 to 50 | `items[]`: `id`, `match_kind`, `state`, for each record its reference, village (ID, two names) and collected date; `next_cursor`; `total_open`; `fetched_at`. No name or number. | 422 `bad_state`, `bad_cursor` | A read; no audit |
| `GET /v1/duplicates/{id}` | `task.read.duplicate` | none | `candidate` fields; `earlier` and `later`: status, reference, place, collector (ID, name), collected date, household answers, members (name, relation, gender, age), mobile as last four digits; `same_mobile` (boolean); `differences[]` (question codes); `default_set_aside` | 404 `not_found` | Audit `record.read_named` twice, with the candidate ID as task |
| `POST /v1/duplicates/{id}/mark` | `duplicate.propose`, step-up | `set_aside_household_id`; `reason_code`; `note` | `approval_request_id`, `state` | 403 `own_records`; 409 `candidate_closed`, `record_not_counted`; 422 `keep_reason_required` (setting aside the earlier record needs a reason from the "keep the later one" list) | `Idempotency-Key`. Audit `duplicate.mark_proposed`. |
| `POST /v1/duplicates/{id}/dismiss` | `duplicate.propose`, step-up | `reason_code` | `state` | 403 `own_records`; 409 `candidate_closed` | `Idempotency-Key`. Audit `duplicate.dismissed`. |
| `POST /v1/duplicates/{id}/reverse` | `duplicate.reverse_propose`, step-up | `reason_code`; `note` | `approval_request_id`, `state` | 403 `own_records`; 409 `not_marked` | `Idempotency-Key`. Audit `duplicate.reverse_proposed`. |

- Confirming is S33's `POST /v1/approvals/{id}/decisions`. On the last confirmation the effect calls `apply_register_event`: **mark** sets the set-aside household to Duplicate with `duplicate_of_household_id`, adds a version row and audit `duplicate.marked`; **reverse** returns it to Active, clears the link, adds a version row and audit `duplicate.reversed`. Both call S34's recomputation.
- A dismissed candidate can still be marked later; that is its undo.
- `own_records`: the caller collected either household. The same members are in `excluded_member_ids` of the request.
- A declined or expired request returns the candidate to `open` (or to `marked`, for a reversal).

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Duplicate review | Team landing, "Waiting for you"; the Approval request view of S33 | Shape of rows; shape of two stacked cards | "No likely duplicates to review" | Needs network and says so | "Could not load. Nothing was changed." with Try again |

- **List.** Each row: two references, the village, the two dates, why it was suggested ("same mobile number", "similar name in the same village"). Segments: To review, Waiting for a second person, Decided.
- **Pair view.** The stacked record comparison: the earlier record above, the later below, differing answers marked with an icon and the words "different". Side-by-side is not used (design-system section 4). The record that would stay is labelled "Stays"; the first valid entry stays by default.
- **Actions.** Main button "Mark as the same family" opens the risky-action sheet: which record is set aside, the reason, the proof. Secondary: "Not the same family". On a marked pair: "Reverse this mark". Success: "Sent to a second person to confirm".
- A reviewer who collected either record sees the pair greyed with "You entered one of these. Another leader must decide."
- Screenshots are blocked on the pair view where the phone allows (security.md section 5).
- Wording keys under `duplicates.*`; reason codes `same_family`, `entered_twice_by_same_collector`, `keep_later_more_complete`, `keep_later_first_was_wrong`, `different_family`, `same_name_only`, `marked_in_error`.

## Security and privacy

- Enforce: the list and the pair view carry the area limit inside the query; a pair outside the caller's area answers `not_found`. The pair view works with the viewing switch off, because it is a task-bound read; it grants no other record.
- Every pair view writes two read entries with the candidate ID. These count toward the reading alarm only as task reads, not as browsing.
- The list holds no name and no number. The pair view shows the mobile number's last four digits only.
- Nobody proposes, dismisses, confirms or reverses a pair that includes a record they collected.
- Never log or audit a name, a name key, a number or a note. Name keys are personal data: they are blanked by erasure (S39).
- No record is deleted: Duplicate is a status, the link and every version stay.

## Tests

Fixtures: `pairs-v1.csv`; `pilot-shaped` (2 taluks, 1,200 households, 40 members, 60 planted pairs: 20 same mobile, 25 name variants in one village, 15 both; 30 planted near-misses); the permission world of S22.

| Test | Level | Expected |
| --- | --- | --- |
| Name key vectors | Unit | Kannada and English spellings of one name give keys at or above the minimum; composed and decomposed forms give the same key; initials and token order do not matter |
| Matcher on the name pairs | Script in CI | At least 270 of 300 same-name pairs found; fewer than 1 in 10 of the pairs it suggests are from the 300 different ones |
| Matcher on the pilot-shaped set | Integration | At least 54 of 60 planted pairs become candidates; fewer than 1 in 10 candidates is not a planted pair |
| Backfill | Integration | 10,000 households loaded before the job first runs are all scored; a second run adds 0 candidates |
| Derive backfill | Integration | 10,000 households stored with empty name keys, as before this stage: after `register.derive_backfill` every head and person has `name_key` and `name_key_version`, equal to replaying the ledger (0 differences); 0 version rows and 0 ledger entries added; 1 audit entry; a second run changes 0 rows |
| Two people | Interface | Proposer cannot confirm; a collector of either record cannot propose or confirm; a second leader in the area can |
| Mark and reverse | Interface, database | Status Duplicate, link set, version +1, one ledger entry, counts drop by one household and its people; reversal restores all of it with another version and entry; 0 rows deleted |
| Area | Interface | A taluk leader sees only pairs inside the taluk; a cross-district pair is seen only by super admins and owners (result sets compared) |
| Task read | Interface | With viewing off the pair opens and 2 read entries carry the candidate ID; another record in the area stays refused |
| Rebuild | Integration | Replaying the ledger through the appliers gives the same household and person rows |
| Screen | Component, screenshot matrix, Maestro `duplicate-mark-two-phones` | Five states; a mark proposed on one session is confirmed on another and the collector's record shows the duplicate label after a check-in |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| Two members enter the same household | A candidate appears within minutes of the second arrival; reviewed; one set aside and linked |
| The reviewer sets aside the wrong record | The mark is reversed by two people; both histories remain |
| Scoring falls behind under load | Candidates appear later. Sync and receipts are never slowed. |
| One of the two records is withdrawn, erased or already marked | The open candidate becomes `superseded`; a waiting request fails with `effect_failed` and returns nothing |
| A corrected name or number (S38) makes a pair likely | The correction is a ledger event, so the job scores the household again |
| The name key method changes | `key_version` rises; `register.derive_backfill` recomputes the keys and the scan mark is reset; existing decisions stay |
| The target rates are not met after tuning | The measured rates are recorded and the miss is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48). The criterion is not weakened. |

## Acceptance criteria

- [A] On `pairs-v1.csv` the matcher finds at least 9 in 10 of the same-name pairs, with fewer than 1 false alarm in 10 suggestions (Part 16, test 12).
- [A] On the pilot-shaped set at least 54 of the 60 planted pairs are suggested, and fewer than 1 in 10 suggestions is not a planted pair.
- [A] Households received before the job existed are scored by the backfill: 10,000 in under 10 minutes on the CI runner, and the smoke-load level of sync still passes while it runs.
- [A] A duplicate mark needs two different people: the proposer and the collectors of both records are refused (3 cases) and a second eligible leader completes it.
- [A] A confirmed mark sets status Duplicate, links the kept record, adds 1 version row and 1 ledger entry, and the area's counts fall by exactly that household and its people at the next refresh.
- [A] A reversal needs two people, restores Active, adds 1 version row and 1 ledger entry, and the counts return. 0 rows are deleted in either direction.
- [A] The list never returns a pair outside the caller's area (0 in the generated cases), and holds no name or number field.
- [A] With the viewing switch off, the pair view opens for an eligible reviewer and writes 2 read entries with the candidate ID; the same reviewer is refused any other record.
- [A] A dismissed candidate changes no record, writes 1 audit entry and can still be marked later.
- [A] Replaying the ledger through the event appliers reproduces every household and person row of the fixture exactly.
- [A] The five routes are in the registry, `routes.yaml` and the OpenAPI snapshot, with good, bad and repeat tests, and their audit actions are in the catalogue with a test each.
- [A] Screen checklist for Duplicate review: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the stacked comparison; every control named for screen readers; every target at least 48 by 48; says it needs network when offline.
- [F] A native Kannada reader confirms the name pairs are realistic, or corrects them, and the rates are measured again.
- [F] On live, leaders review duplicates found in the real pilot records through this screen (gate G2; part of plan line "the committee's own people review the pilot data").
- [A] Households stored before this stage get their name keys from `register.derive_backfill`: on 10,000 such households every head and person has `name_key` and `name_key_version`, equal to what replaying the ledger gives (0 differences), with 0 version rows and 0 ledger entries added.

## Completion conditions

- The name key method, the threshold chosen and the measured rates are written as a decision record.
- The scoring rule, the config values and the count of candidates on the pilot-shaped set are recorded in Progress notes.
- No code changes a household's status except an event applier (checked by a search in CI).

## Documentation updates

- `docs/data-dictionary.md`: the two tables, the three columns, the five `config` rows.
- The OpenAPI snapshot and `routes.yaml`: five routes. `data/reference/audit/actions.yaml`: six actions and `register.backfilled`.
- `docs/decisions/`: a new record for the name key, version 1, the event-applier registry and the derive-only backfill.
- `docs/architecture/data-model.md` section 2: the two new tables; section 4: the applier registry, the derivation step and `register.derive_backfill`; section 7: the name key steps, as built. `screen-map.md`: the Duplicate review row.
- `.claude/rules/database.md`: "status changes only through an event applier"; "a derived column is filled for households already stored only by `register.derive_backfill`".
- `docs/FIELD-VERIFICATION.md`: the two [F] rows.

## Handoff

- **S38** registers `household.returned` and `household.corrected` in the applier registry, where S17's `household.released` already is (activity 5). **S39** registers `household.withdrawn` and `household.erased`, erases confirmed-linked duplicates together, and blanks name keys and candidate notes.
- **S40** reads `duplicate_candidate` (state `marked`) for the check "a high share of duplicates", adds `form_seconds` to the derivation step and fills it for earlier households with `register.derive_backfill`.
- **S43** replays the ledger through the registry, with the same derivation step, for the rebuild, and runs the matcher criterion in the Phase 4 acceptance list. **S48** uses the name key for the record-search proof. **S49** exports `duplicate_candidate` and the links.
- Stand-ins left: name pairs awaiting a native reader (G2); the synthetic pilot-shaped set (real pilot duplicates are reviewed on live only).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D10 | Default adopted: duplicate review in the app is in the first release |
| D5 | Input with stand-in: synthetic villages until the real lists are loaded |
| OQ-16 | Input with stand-in: Kannada name pairs and wording await a native reader |

## Master plan sections implemented

- Part 10: statuses (Duplicate); "Duplicates" (scoring, the area's review list, the first valid entry stays, the link); life of a record (Reviewed, Set aside); the name key.
- Part 7: "Stopping the same family being entered twice", the server layer. Part 12: duplicate review in the Team tab; undo for a duplicate mark. Part 9: duplicate mark by two people.
- Part 3: QL2, QL6, CO9. Part 16: test 12. Part 18, Stage 4: "duplicate finding on the server and review in the app"; "duplicates planted in the pilot data are found at the target rate"; "a duplicate mark needs two different people and can be reversed".

## Progress notes

- [ ] 1 Name key and similarity
- [ ] 2 Name-pair set and threshold
- [ ] 3 Migration and data dictionary
- [ ] 4 Derivation step and `register.derive_backfill`
- [ ] 5 Event-applier registry and the two events
- [ ] 6 Scoring job and backfill
- [ ] 7 Five routes
- [ ] 8 Kind `duplicate_mark` registered
- [ ] 9 Registrations with S28 and S17
- [ ] 10 Duplicate review screen
- [ ] 11 Collector's label
- [ ] 12 Pilot-shaped set, catalogue, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48): S17's release applier adopted; a missed rate follows rule 5.
