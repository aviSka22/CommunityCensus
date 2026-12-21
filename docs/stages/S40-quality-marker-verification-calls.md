# S40. Quality marker and verification calls

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every night the server runs seven quality checks over every member who collected, owners included. A member whom a check raises carries a "needs a look" marker on the team list and the member profile, with its reason in words and the figures behind it. Each week the server draws a few households at random from each area, 3 to 5 in every hundred, and gives them to a leader one level above their collector, never the collector. The leader sees the head's name and the village, taps Call, asks three questions and records the answer against the record. Calls that disagree feed the marker.

**Why.** More collectors does not mean more accuracy, so quality flags apply to everyone (master plan, "Where I disagree", point 13; Part 13, "Team list", "What raises the marker"). Call-backs measure accuracy and catch made-up households while the count is still in the field (Part 1, "Accurate"; Part 13, "Verification calls"). D10 puts both in the first release.

Requirement codes delivered here: QL7, QL8.

## Scope

**In scope.**

- The seven checks of Part 13, each with a code, a reason in words and engineering-default thresholds kept in `config` (table below): location missing or far from the village picked; forms finished too fast; too many forms in a day; one mobile number across several households; many households at one exact spot; a high share of duplicates; verification calls that disagree.
- `quality_flag` rows, raised and cleared by the nightly job `quality.checks`; each check can be switched off by `config` without a release.
- `household.form_seconds`: the time from the consent answer to Save, derived by the projector's derivation step, and filled for households received earlier by S37's derive-only backfill `register.derive_backfill`.
- The marker and its reasons on S28's members list and member profile (additive fields), for callers with `team.read`. No ranking, prize or pay per entry.
- Weekly draw `verification.draw`: households received in the week, sampled per area and handed to the level above the collector.
- `verification_call` rows; three questions; up to three attempts; the result recorded against the record; agreement worked out by the server.
- Screens: Verification calls (list) and Verification call (one household); the row and count on the Team landing; a weekly system notice.
- From a call that disagrees: "Request correction" (S38) and, for admins and above when the family says it was never visited, "Propose withdrawal" (S39, source `verification_call`).

**Out of scope.**

- Desk views of the checks and the verification results: outline item A05, not part of the read-only desktop application (PA-40). Call-back agreement in the method note and the village re-visit sample: closure tools (C01).
- Holding a record for a quality reason: never (sync-protocol section 7; quality flags mark, they do not hold).
- The duplicate matcher itself: [S37](S37-duplicate-finding-review.md). Corrections and withdrawals themselves: [S38](S38-held-records-corrections.md), [S39](S39-withdrawals-erasure-family-requests.md).
- Alerts to owners about the marker: none in the plan.

## Dependencies and inputs

**Earlier stages.**

- [S34](S34-daily-totals-basic-overview.md): the collection-day rule, the per-member figures function, the additive fields on S28's members list and member profile, and the Team landing figures.
- [S37](S37-duplicate-finding-review.md): `duplicate_candidate` in state `marked` with the set-aside household, for the duplicates check; the event-applier registry; the projector's derivation step that `form_seconds` joins, and the job `register.derive_backfill` that fills it for earlier households.
- [S35](S35-map-data-area-figures.md): taluk shapes on `area`, used by the "far from the village" reason and skipped where a shape is null.
- [S38](S38-held-records-corrections.md): `POST /v1/corrections`, behind the "Request correction" button.
- [S39](S39-withdrawals-erasure-family-requests.md): `POST /v1/withdrawals` and its source registry, behind "Propose withdrawal"; `columns.yaml` and `erase_household`, which this stage's new columns join.

Reached through them: `household`, `person`, the projector and `household.consent_at` (S02, S08, S13); the location reading on the household (S15); areas and ancestry (S14, S22); actions `verification.call`, `task.read.verification`, `team.read` and `assert_not_own`, the one check and `scope_filter` (S22, S23); system notices (S26); the shared "counted" filter (S27); the members list, member profile, `task_bound` hook with `register_task_kind`, `register_waiting`, the generic task read and the Team landing (S28); the audit catalogue (S33); `job_schedule`, `config` (S02); the step-up proof is not needed here (security.md section 3 names approvals and changes to people and forms).


**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Village points in the official lists (D5) | Taluk shapes (S35); the check uses village points only if the lists supply them |
| Thresholds confirmed after the pilot (Part 1: agreement target "set after the pilot") | The engineering defaults below, reviewed at G2 |
| Real families to call | Synthetic households with synthetic numbers; real calls happen only on live ([F]) |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- `docs/architecture/security.md` sections 6 (readings: verification calls; task-bound reads) and 9; `data-model.md` sections 2, 4, 5 and 7; `sync-protocol.md` section 7 (quality flags never hold); `screen-map.md` (Team); `design-system.md` sections 4, 5 and 10.
- `docs/decisions/0026`. `docs/plan-amendments.md`: PA-14, PA-15.
- Master plan Part 13 (team list; what raises the marker; verification calls), Part 4 (rows "See team lists and the quality marker", "Verify a sample by phone call"), Part 9 (insiders: collectors), Part 10 (mobile numbers shown as last four digits).
- Rules: `database.md`, `access-audit.md`, `server-api.md`, `ui-i18n.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. **Migration**: `quality_flag`, `verification_call`, `household.form_seconds`, the `config` and `job_schedule` rows; class every new column in S39's `data/reference/erasure/columns.yaml`; extend `erase_household` to blank the call's answers and note; data dictionary.
2. **`form_seconds`** in the projector's derivation step: Save time minus `consent_at`, both phone times, null when either is missing or the result is negative. Households received before this stage get it from S37's `register.derive_backfill`, queued once after this stage's migration for `form_seconds`; there is no backfill of its own. A rebuild gives the same values.
3. **Check functions**, one per check in `server/app/modules/quality/checks/`, each a query over one member's households in its window returning `count`, `of_count` and whether it is raised. Shared: the collection-day rule (S34). Households considered: every status except Erased.
4. **`quality.checks`** nightly job after `totals.recompute_all`: evaluate every member who collected in the longest window; open a flag when raised; clear it when no longer raised; write `last_evaluated_at`; one `quality.checked` audit entry with counts.
5. **Marker fields** on S28's members list and member profile answers: `needs_a_look`, `look_reasons[]` (`check`, `reason`, `count`, `of_count`), `checked_at`.
6. **Verifier rule** (below) and **`verification.draw`**: daily at 06:00 Indian time, acting once per week on Monday; pools, sampling, assignment, notice; a seedable random source for tests.
7. **Routes**: list, call view, result; registry, `routes.yaml`, OpenAPI snapshot, interface tests.
8. **Call lifecycle**: attempts, `not_reached` after 3, `expired` after 14 days, `closed` when the household leaves the counts.
9. **S39 link**: register source kind `verification_call` on `POST /v1/withdrawals`; add a call result to S39's canary erasure test.
10. **Registrations on earlier registries.** S40's call view is the verifier's only read of the household (Part 13: the head's name, the village and Call); S28's full-record route refuses `verification`. S28: `register_task_kind('verification', resolver)`, whose resolver returns the call's household and whether the caller is the verifier of an open call; `register_waiting('verification_calls', 'verification.call', count_fn)` for the count on the Verification calls row (the caller's own waiting calls). No status event and no record action: a call sets no record status, and its two buttons sit on the Verification call screen. The call view is the task's own view and resolves the task through the one registry (engineering default); no route returns the full record for a `verification` task.
11. **Screens**: Verification calls and Verification call; the marker on Members list and Member profile; the landing row; the notice.
12. Audit catalogue entries, reason wording, fixtures, flows, documentation.

## Files and modules

- `server/app/modules/quality/checks/` (one file per check, `runner.py`), `server/app/modules/quality/verification/` (`draw.py`, `service.py`, `routes.py`); `server/app/worker/jobs/quality.py`; the derivation step beside the projector; `server/migrations/`; `server/tests/quality/`.
- `apps/mobile/src/screens/team/verification/`; changes in `screens/team/members/`; `apps/mobile/src/services/verification/` (in memory only); `apps/mobile/src/i18n/`.
- `tools/synthetic/quality_world.py`; `data/reference/audit/actions.yaml`; `data/reference/erasure/columns.yaml`.

## Database changes

**`quality_flag`** (new). State columns change; nothing is deleted. `id` uuid; `member_id` uuid; `check_code` text (the seven codes below); `reason_code` text (for location: `location_missing` or `location_far`; otherwise equal to the check); `state` text, `open` or `cleared`; `window_days` smallint; `count`, `of_count` integer; `thresholds` jsonb (the numbers used); `raised_at`, `cleared_at`, `last_evaluated_at` timestamp with zone. Unique: one open row per member, check and reason. Index: `member_id, state`.

**`verification_call`** (new). State and result columns change; nothing is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `household_id`, `collector_id` | uuid | Not null |
| `verifier_id`, `verifier_role` | uuid, text | The leader it was given to |
| `pool_area_id`, `village_id`, `taluk_id`, `district_id` | uuid | Pool and area limit |
| `drawn_week`, `drawn_at`, `due_on` | date, timestamp, date | Week starts Monday, Indian time; due 14 days after drawing |
| `state` | text | `waiting`, `done`, `not_reached`, `expired`, `closed` |
| `attempts`, `last_outcome` | smallint, text | `no_answer`, `wrong_number`, `refused`, `reached` |
| `visited`, `village_match` | text, null | `yes`, `no`, `not_sure` / `same`, `different`, `not_sure` |
| `members_said`, `members_on_record` | smallint, null | The family's answer; counted persons at the time of the call |
| `result` | text, null | `agrees`, `disagrees`, `unclear`, `not_reached` |
| `note`, `recorded_at`, `recorded_device_id` | text, timestamp, uuid | Note blanked by erasure |

Indexes: `verifier_id, state`; `household_id`; `collector_id, recorded_at`; unique `household_id` (a household is drawn once).

**`household`** gains `form_seconds` (integer, null), derived only by the projector.

**The checks** (`config` keys `quality_<check>_*`; engineering defaults; each also has `quality_<check>_enabled`, true). Households with `at_home` false, met somewhere else, are left out of `location` and `same_spot`, both from the count and from the readings (PA-39):

| Check code | Window | Raised when | Reason in words (example) |
| --- | --- | --- | --- |
| `location` | 14 days | At least 10 households and more than half without a reading; or 3 or more readings (accuracy 500 m or better) more than 2 km outside the taluk of the village picked | "9 of 12 households have no location" / "4 households were recorded far from the village picked" |
| `too_fast` | 14 days | 3 or more households, and at least a fifth of them, with `form_seconds` under 45 plus 20 per member | "5 of 20 forms were finished very fast" |
| `too_many_in_day` | 14 days | More than 30 households on one collection day | "41 households on one day" |
| `shared_mobile` | 14 days | One mobile number on 3 or more of the member's households | "One number is on 4 households" |
| `same_spot` | 14 days | 5 or more readings within 10 m of each other (`ST_ClusterDBSCAN` in metres) | "6 households at one spot" |
| `high_duplicates` | 30 days | 5 or more of the member's households set aside as Duplicate, and at least a tenth of them | "6 of 40 households were duplicates" |
| `calls_disagree` | 60 days | 1 call where the family says it was not visited, or 2 or more calls that disagree | "2 verification calls disagreed" |

**Verification `config`**: `verification_sample_percent` 4; `verification_pool_minimum` 1; `verification_due_days` 14; `verification_max_attempts` 3; `verification_member_tolerance` 0. **`job_schedule`**: `quality.checks` nightly after `totals.recompute_all`; `verification.draw` daily at 06:00, acting on Mondays only (it keeps the last week drawn in its marker).

**The draw.** For the week just ended, take counted households (S27's filter) with a mobile number that were received that week and never drawn. Group them into pools by verifier level: a sanchalaka's or hobli leader's household goes to the taluk leaders of its taluk; a taluk leader's to the admins of its district; an admin's or a data team member's to the super admins; a super admin's or owner's to the owners. If a pool has no live, active holder, it moves one level up. From each pool draw `ceil(n x 4 / 100)` households, at least 1, at random; give each to the holder with the fewest waiting calls, never its collector. A taluk with 1,000 households in a week gives 40.

**Agreement.** `agrees`: visited yes, `members_said` equals `members_on_record` within the tolerance, and village same. `disagrees`: visited no, or a different count, or a different village. `unclear`: any `not_sure` and nothing that disagrees. `not_reached`: 3 attempts without reaching the family.

Phone database: none.

## API changes

All routes are class `role`. Writes carry `Idempotency-Key`; a repeat returns the first answer.

| Route | Action | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/verification-calls` | `verification.call`, list (own items only) | `state` (`waiting` default, `done`); `cursor`; `limit` 1 to 50 | `items[]`: `id`, reference, village names, `drawn_week`, `due_on`, `state`, `attempts`, `result`; `waiting_count`; `next_cursor`; `fetched_at`. No name or number. | 422 `bad_state`, `bad_cursor` | none |
| `GET /v1/verification-calls/{id}` | `task.read.verification` | none | `head_name`, village names, `mobile` (for the dialler), `mobile_last4`, `collected_on`, `attempts[]` (outcome, time), `state` | 404 `not_found` (not the caller's item); 409 `call_closed` | `record.read_named`, task = the call |
| `POST /v1/verification-calls/{id}/result` | `verification.call` | `outcome`; when `reached`: `visited`, `members_said` (0 to 40), `village_match`; `note` | `state`, `attempts`, `result` | 403 `own_records`; 409 `call_closed`; 422 `answers_required`, `bad_value` | `verification.attempted` or `verification.recorded` |

- **Changed answers** (S28's members list and member profile): the three marker fields for callers with `team.read` over that member. Not given to the data team or sanchalakas (Part 4).
- **Withdrawal source** (S39): `source_kind` `verification_call` is accepted only when the call's `visited` is `no`, and `source_id` is the call.
- Notice kind `verification_sample_ready` (count) to each verifier when the week's draw gives them items; it opens Verification calls.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| + Verification calls | Team landing, "Waiting for you"; the weekly notice | Shape of rows | "No calls to make this week" | Needs network and says so | "Could not load. Nothing was changed." with Try again |
| + Verification call (new row) | Verification calls | Shape of the card | Not applicable | Needs network; typed answers are kept until the member leaves the screen | "Not sent. Your answers are still here." with Try again |
| Members list; Member profile and activity (marker added) | S28 | S28 | S28 | S28 | S28 |

- **Verification calls.** Each row: reference, village, "Call by 18 March", attempts so far. Segments: To call, Done.
- **Verification call.** The head's name in large text, the village, and one main button "Call" that opens the phone's dialler with the number; the screen shows the last four digits only. Then the outcome ("Spoke to the family", "No answer", "Wrong number", "Did not want to talk") and, when reached, the three questions as large choices: "Was your family visited?" (Yes, No, Not sure); "How many people are in your family?" (a number field); "Which village do you live in?" with the record's village shown to the caller and "Same", "Different", "Not sure". Save shows the result in words.
- **After a disagreement**: "Request correction" (taluk leaders and above, S38) and, when the family says it was not visited, "Propose withdrawal" (admins and above, S39). When the village or the number of people differs, an answer correction cannot fix it. OQ-29 is answered with option A (PA-39): a sent household is finished and nothing is added to it or changed from the phone; a wrong village is a withdrawal and a new entry of the household, and a person found later is a new entry. A caller who cannot use either sees "Your result is recorded. A leader above you can act on it."
- **Marker.** On the Members list a small "Needs a look" label with an icon and words, never colour alone; on the profile, one line per reason with its figures and "Checked last night". No sort or filter by marker.
- Screenshots blocked on Verification call (S19's protected list). Wording keys under `quality.*`, `verification.*`, `notices.verificationSampleReady`.

## Security and privacy

- The call view is a task-bound read (PA-14): only the verifier given that household, online, logged with the call ID, whatever the viewing switch says. It counts as a task read, not toward the reading alarm.
- Nobody is given or can record a call on a household they collected (`assert_not_own`), checked at the draw and on every route.
- The full number reaches the phone only in the call view's answer, is held in memory, handed to the dialler, and never written to disk, a log or the audit trail. Lists hold no name or number.
- Flag rows hold IDs, codes and counts. Reasons are worded on the phone from codes and numbers.
- The marker never holds a record, never changes a count and is never a ranking.
- Call answers and the note are classed `blank` and erased with the family (S39).

## Tests

Fixture `quality-world`: the permission world of S22 with taluk shapes loaded; for each check reason a collector built to trip it and one built to stay just under it (8 pairs), owners and a data team member among them; one taluk with 1,000 households received in one week; a seeded random source.

| Test | Level | Expected |
| --- | --- | --- |
| Each check | Database | Each of the 8 tripping collectors gets exactly its flag; each near-miss gets none |
| Owners included | Database | An owner built to trip `too_fast` is flagged like anyone else |
| Clearing | Database | Fixing the cause (time moves past the window) clears the flag at the next run; the row stays as history |
| Switch off | Database | `quality_location_enabled` false: no location flags raised, open ones cleared, no release needed |
| Missing shape | Database | A taluk with no shape skips `location_far` and still evaluates `location_missing` |
| `form_seconds` | Unit, integration | Derived on arrival and by S37's `register.derive_backfill` for households stored before this stage; a rebuild gives the same values |
| Draw size | Integration | The 1,000-household taluk gives between 30 and 50 calls; every one has a mobile number |
| Draw routing | Integration | Households of sanchalakas go to taluk leaders, of taluk leaders to admins, of owners to other owners; 0 calls on a caller's own records; an empty pool moves up |
| Result | Interface | Each outcome path; 3 no-answers give `not_reached`; agreement cases give `agrees`, `disagrees`, `unclear` |
| Task read | Interface | With viewing off the verifier opens the call; another verifier gets `not_found`; 1 read entry with the call ID |
| Marker fields | Interface | Present for `team.read` callers in area; absent for the data team and sanchalakas; generated permission tests pass |
| Erasure | Integration | S39's canary test with a call result: 0 hits after erasure |
| Screens | Component, screenshot matrix, Maestro `verification-call` | Five states; the dialler is opened with the fixture's synthetic number; a disagreement offers the right buttons per role |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The family does not answer | Recorded as an attempt; after 3, `not_reached`, never as a disagreement |
| A check misfires across a taluk (for example a bad shape) | The technical team switches that check off in `config`; open flags clear at the next run |
| A leader does not make the calls | Items expire after 14 days and stay as history; the next week's draw is not enlarged |
| The household is withdrawn, erased or set aside before the call | The item becomes `closed`; the view answers `call_closed` |
| A verifier's assignment ends | Waiting items move to another holder of the pool at the next draw run |
| A household has no mobile number | It is never drawn |
| The nightly job is late | Markers keep their previous state with the time they were checked |

## Acceptance criteria

- [A] Each of the seven checks (8 reasons) raises a flag on its tripping collector and none on its near-miss (16 cases), owners included.
- [A] Every threshold used is read from `config`, each check can be switched off there, and switching one off clears its open flags at the next run without a release.
- [A] A taluk with 1,000 households received in one week yields between 30 and 50 calls, none given to the household's own collector, and each given to the level above as the verifier rule says (5 routing cases).
- [A] Three no-answers end as `not_reached`; the agreement rule gives the expected result in at least 6 cases.
- [A] With the viewing switch off, the verifier opens the call and 1 read entry carries the call ID; any other member gets `not_found`.
- [A] The marker and its reasons appear on the members list and profile for callers with `team.read`, in both languages, and never for the data team or a sanchalaka.
- [A] No list answer, log line, audit row or diagnostic row from this stage's tests holds a canary name or number.
- [A] `form_seconds` from arrival, from S37's `register.derive_backfill` and from a rebuild are equal for every household of the fixture.
- [A] The nightly checks over 10,000 households and 600 members finish in under 10 minutes on the CI runner.
- [A] The three routes are in the registry, `routes.yaml` and the OpenAPI snapshot, with good, bad and repeat tests, and their audit actions are in the catalogue with a test each.
- [A] Screen checklist for Verification calls, Verification call and the changed Members list and Member profile: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [F] On live, a taluk leader makes one real verification call from a physical phone and records the result (gate G2).
- [F] After the pilot, the owner confirms or raises each threshold and the agreement target (Part 1: "set after the pilot").
- [A] With a fixture member whose 12 households hold 9 met somewhere else (`at_home` false, no reading) and 3 at home with readings, neither `location` nor `same_spot` is raised; the same 9 marked at home without readings raise `location` (PA-39).

## Completion conditions

- The thresholds in force and the count of flags each check raised on `quality-world` are recorded in Progress notes.
- `data/reference/erasure/columns.yaml` classes every new column, and the column check passes.

## Documentation updates

- `docs/data-dictionary.md`: two tables, one column, the `config` and `job_schedule` rows.
- `docs/architecture/data-model.md` section 2: the two new tables.
- The OpenAPI snapshot and `routes.yaml`: three routes and the changed member answers. `data/reference/audit/actions.yaml`.
- `docs/architecture/screen-map.md`: "+ Verification calls" confirmed, "+ Verification call" added, the notice kind under "What a notice opens".
- `.claude/rules/access-audit.md`: the verifier rule and "never on own entries".
- `docs/FIELD-VERIFICATION.md`: the two [F] rows.

## Handoff

- **S43** includes the marker and a call in the Phase 4 acceptance list. **S48** may use `verification_call` results for the reports contract. **S49** exports both tables. **S50** writes help for the call screen.
- Closure tools (C01) use `verification_call` for the call-back agreement in the method note.
- Stand-ins left: thresholds as engineering defaults until confirmed after the pilot; village points (D5); Kannada awaiting review (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D10 | Default adopted: the quality marker and verification calls are in the first release |
| D5 | Input with stand-in: taluk shapes stand in for village points |
| D3 | Input with stand-in: calling a family about its own record is assumed covered by the notice; for the lawyer before G1 |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |
| OQ-29 | Answered with option A (PA-39): a different village means a withdrawal and a new entry; a person found later is a new entry; no new correction kind |

## Master plan sections implemented

- Part 13: "Team list" (the marker; no ranking, prize or pay); "What raises the marker" (all seven); "Verification calls" (weekly, a leader one level up, three questions, result against the record, 3 to 5 in every hundred).
- Part 4: rows "See team lists and the quality marker", "Verify a sample by phone call". Part 9: insiders (quality flags and call-backs for everyone). Part 3: QL7, QL8.
- Part 18, Stage 4: "The quality checks and the marker", "Verification calls".

## Progress notes

- [ ] 1 Migration, column classes and data dictionary
- [ ] 2 `form_seconds` in the derivation step; `register.derive_backfill` run for it
- [ ] 3 Seven check functions
- [ ] 4 Nightly job
- [ ] 5 Marker fields on the member answers
- [ ] 6 Verifier rule and weekly draw
- [ ] 7 Three routes
- [ ] 8 Call lifecycle
- [ ] 9 S39 link and canary test
- [ ] 10 Registrations with S28
- [ ] 11 Screens
- [ ] 12 Catalogue, wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): entries met elsewhere left out of location checks; OQ-29 option A. One criterion appended.
