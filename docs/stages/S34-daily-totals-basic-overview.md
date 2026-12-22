# S34. Daily totals and the basic overview

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Each leader sees a handful of plain numbers for their own area: households and people counted, active and inactive collectors, the same figures one level down, records waiting on phones as last reported (an area total only), and a rough coverage figure against an expected number a leader entered. A member's activity is judged only from households the server holds; no time a phone was seen is kept or shown (PA-29). The data team sees the state's numbers from their own area of the app. Every figure shows when it was refreshed. All of it is served from one table of daily totals that the worker keeps current.

**Why.** Leaders must be able to tell whether an area is moving. The server does all the counting and sends a phone a few numbers, never the records behind them (Part 13, the basic overview; Part 11, caching and "what is kept off the phone"). The same table later serves the map (S35), the status card (S42), the weekly sheet (S47) and the report summaries of the desktop application (Part 10, "fast totals").

Requirement codes delivered here: MA3, MA4, MA5.

## Scope

**In scope.**

- The `daily_total` table: one row per area and collection day, for the state, every district, every taluk and every hobli that has households.
- One definition of the day: the collection date in Indian time (rule under Database changes).
- The refresh job, every 5 minutes: it recomputes only the cells touched by new ledger events, so a release from Held, a duplicate mark or its reversal, a withdrawal, an erasure or a corrected place moves the figure of the day the household was collected.
- A nightly full recomputation that compares every cell and repairs and reports any difference.
- The snapshot figures of each area: active collectors, inactive collectors, and records waiting on phones as last reported.
- Expected households per taluk, entered by a leader, and coverage labelled an estimate (MA5).
- Two routes: the overview and setting expected households.
- Screens: Area overview with basic counts, Drill-down by area, Expected households, Data team landing, State counts.
- The members list of S28 gains two figures per member: households counted, and "Not active" when the member collected no counted household in the last 7 days (Part 13, team list, as PA-29 changes it).
- A sanchalaka's own count, served by the same route (matrix cell "Own count").

**Out of scope.**

- Staffing and activity figures per taluk, the taluk card and the map: S35, S36.
- The "needs a look" marker on team lists: S40. Counts of reviews waiting on the Team landing: S27, S33, S37, S38.
- The status card: S42. The weekly totals sheet: S47. Report summaries, trends and filters: S48 and the desktop application. The overview under full load: S51.
- The Forms row and the Corrections to apply row of the Data team landing: S56, S38.
- The declined tally: stored since S17, shown on no screen in the first release (OQ-11).
- Demographic breakdowns, filters, data tables, charts, comparisons, downloads, rankings of members: never in the app (Part 13).

## Dependencies and inputs

**Earlier stages.**

- [S17](S17-checkins-secured-trim-reconciliation.md): the `device_report` rows (the latest report of each member file on a phone, with the counts of records in each state it reported, the member and phone; PA-32), the worker's nightly slot after reconciliation, and the reference-data routes this stage leaves unchanged. Nothing here reads when a phone reported (PA-29).
- [S28](S28-team-tab-organisations-viewing-switch.md): the Team landing with its "Your area" group and row registry, the Members list and Member profile (route and screens), the Viewing switch screen whose entry row sits on the Area overview, and the team-list rule that a leader never sees outside their area.
- [S31](S31-demo-sign-in-phase3-pilot-build.md): the Phase 3 acceptance record and the pilot build. Through it everything before the pilot is an ancestor (S15, S21, S29, S30).

Reached through them (TESTED before this stage starts; not extra dependencies): the shared "counted" filter (S27); the actions `counts.read`, `team.read` and `expected_households.set`, the one check and `scope_filter` (S22, S23); `household`, `person`, `household_version` and the ledger (S02, S08); areas with fixed IDs and ancestry (S14, S22); `job`, `job_schedule`, `config`, the audit writer and the repeat-key helper (S02); the component "figure with its refresh time" and the screenshot harness (S04); the profile row on Home as the data team's entry (S18, S25); the synthetic generator (S01).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Real hobli, village and ward lists (D5) | The synthetic list loaded by S14; hobli rows are proven on it |
| Kannada wording by a native writer (OQ-16) | Written in the session, marked awaiting review in `tools/i18n` |
| The reference phone, for the screen timing | Emulator trend as a warning; the [F] row waits for a person |
| A hosted test environment (D14) | The local production-like stack of S03 |

## Read first

- `docs/architecture/system-overview.md` sections 2 (state kinds, offline behaviour), 4 and 5.
- `docs/architecture/data-model.md` sections 2, 3, 5 and 10. `docs/architecture/sync-protocol.md` sections 4 (check-in) and 7 (hold rules).
- `docs/architecture/security.md` section 6 (the readings table: hobli leaders; derived row "enter expected households").
- `docs/architecture/screen-map.md`: Team, Data team area. `docs/architecture/design-system.md` sections 4, 5, 8 and 10.
- Master plan Part 13 (the basic overview; team list; deliberately not in the app), Part 4 (matrix row "See basic counts").
- Rules: `database.md`, `server-api.md`, `access-audit.md`, `mobile-app.md`, `ui-i18n.md`, `tests-ci.md`.

## Implementation activities

1. **Migration**: `daily_total`, `expected_households`, the `config` rows, the two `job_schedule` rows and the column `job_schedule.state` (below), with the data dictionary.
2. **The collection-day rule** as one SQL expression and one Python function in `server/app/modules/overview/day.py`, with shared test cases. No other code works out a household's day.
3. **Cell recomputation.** `recompute_cells(cells)`: for each (taluk, day) and (hobli, day) cell, count from the register with the counted filter of S27; then set each district cell to the sum of its taluks and the state cell to the sum of the districts. People are person rows with status Active inside counted households.
4. **The refresh job** `totals.refresh`: read ledger entries above the job's marker whose subject is a household; collect the area IDs and day of every version of those households written since the marker and of the version just before (so a changed place frees its old cell; OQ-29 is answered with option A (PA-39), so no place correction is built and a sent household's place does not change; the job still handles a changed place as a guard, and the test writes such a version directly); recompute those cells; advance the marker (in `job_schedule.state`) in the same transaction. One run at a time (the job's unique key).
5. **Snapshot figures** in the same run, for every area with a live assignment or a household: the snapshot figures defined under Database changes, written to today's row with `snapshot_at`.
6. **The nightly job** `totals.recompute_all`: recompute every cell into a temporary table, compare, repair, and write the count of repaired cells to the job result and one `totals.repaired` audit entry when it is not zero.
7. **`GET /v1/overview`** with its `routes.yaml` entry, OpenAPI snapshot and interface tests.
8. **No phones list** (PA-29): no route lists members' phones, when they were seen or what each holds; records waiting appear only as area totals, and activity per member is the members list's figure (activity 10).
9. **`PUT /v1/areas/{area_id}/expected-households`**, the same way, with its audit entry.
10. **Members list figures**: add `households_counted` and `active` (true when the member collected at least one counted household in the last 7 days, the window of active collectors) to the items of S28's members list and member profile answers (additive fields), read through one function of this module. No ordering by count is offered.
11. **Phone service** `services/overview/`: fetches a page of figures when a screen opens, keeps it in memory with its fetch time, never writes it to disk.
12. **Screens**: Area overview with basic counts and Drill-down by area (one layout), Expected households, and the landing's "Your area" numbers row.
13. **Data team area**: the "Data team" row on the profile screen list, the Data team landing built from a row registry (a row appears only when its screen exists), and State counts.
14. **Wording, flows and documents**: keys in both language files; screenshot and Maestro flows; fixtures; the documents under Documentation updates.

## Files and modules

- `server/app/modules/overview/`: `day.py`, `cells.py`, `snapshot.py`, `routes.py`, `members_figures.py`. `server/app/worker/jobs/totals/`. `server/migrations/`. `server/tests/overview/`.
- `data/reference/permissions/routes.yaml` (two entries).
- `apps/mobile/src/services/overview/`; `apps/mobile/src/screens/team/overview/` (area overview, drill-down, expected households); `screens/data-team/` (landing, state counts); `apps/mobile/src/i18n/en.json`, `kn.json`.
- `tools/synthetic/` (fixtures `overview-10k`, `overview-clock`); Maestro and screenshot flows beside those of S28.

## Database changes

**`daily_total`** (new). Rows are inserted and updated by the worker only; nothing is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `area_id` | uuid | References `area`; level state, district, taluk or hobli |
| `day` | date | The collection day. Primary key with `area_id`. |
| `households`, `people` | integer | Not null, default 0. Counted households collected that day in the area, and the counted people in them. |
| `active_collectors`, `inactive_collectors` | integer | Null on past days that had no snapshot |
| `waiting_reported`, `phones_reporting` | integer | As above |
| `snapshot_at` | timestamp with zone | When the snapshot figures were last worked out; written only while `day` is today |
| `recomputed_at` | timestamp with zone | Not null |

- Index on `day`. An area's total is the sum of its rows; no running total is stored.
- **The day.** The Indian-time date of the phone's saved time; if that time is later than the server's received time (a phone clock set ahead), the Indian-time date of the received time (engineering default). Both times are household columns from S02 (`collected_at`, `received_at`).
- **Counted** means the shared filter of S27, and nothing else: Active only. Held, Duplicate, Withdrawn and Erased households are in no figure.
- **Active collectors**: members who collected at least one counted household in the area in the last 7 days (today and the 6 days before). **Inactive collectors**: members who are not switched off, hold a live assignment in or under the area, and are not among its active collectors.
- **Waiting, as last reported**: the sum, over members with a live assignment in or under the area, of the unsent-record counts in the latest reports of each member's bound phone (`device_report`, S17: one row per member file, a kept file included; PA-47). `phones_reporting` is how many phones that sum covers. It is never added to `households`, and it is an area total only: no answer gives it per member (PA-29).
- **Not active** (per member, members list): a member who is not switched off and collected no counted household in the last 7 days; the same window as active collectors. Nothing a phone reports enters a member's activity (PA-29).
- If the recompute query needs it at the measured sizes, add an expression index on `household` over the taluk and the collection day (additive).

**`expected_households`** (new, added to only): `id` uuid, primary key; `area_id` uuid, not null, references `area`, and a trigger refuses any level but taluk; `value` integer, 1 to 500,000; `entered_by` uuid, references `member`; `entered_at` timestamp with zone. Index on `area_id, entered_at` descending. The newest row for a taluk is the current number; earlier rows are the history.

**`config`** rows: `overview_refresh_seconds` 300; `active_collector_days` 7; `overview_stale_seconds` 900 (engineering default: older figures carry a "may be out of date" line). **`job_schedule`** rows: `totals.refresh` every 5 minutes; `totals.recompute_all` nightly, after the reconciliation of S17.

**`job_schedule`** gains `state` (jsonb, null): a scheduled job's own marker, such as the last ledger number it has processed, written only by that job. `totals.refresh` keeps its marker there; S48's `reports.refresh` does the same.

Phone database: none. Figures are never stored on the phone.

## API changes

| Route | Action and subject | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/overview` | `counts.read`; subject `area` from `area_id` | `area_id` (optional) | `server_time`, `refreshed_at`. Without `area_id`: `roots[]`, one set of figures for each area the caller's assignments give this action. With it: `area` and `children[]`, one level down (districts, taluks or hoblis; nothing below a hobli). A caller whose cell is "Own count" gets only `own` (`households`, `people`). | 401 session codes; 403 `not_allowed`; 404 `not_found` (outside the area); 422 `bad_area` | A read. No audit: numbers only. |
| `PUT /v1/areas/{area_id}/expected-households` | `expected_households.set`; subject `area` from the path | `value` (integer, 1 to 500,000) | `area_id`, `value`, `entered_at` | 401; 403; 404; 422 `not_a_taluk`, `bad_value` | `Idempotency-Key`; a repeat returns the first answer. Audit `expected_households.set` with the area ID. |

A set of figures holds: `area` (`id`, `level`, `name_kn`, `name_en`, the parent's two names), `households`, `people`, `active_collectors`, `inactive_collectors`, `waiting_reported`, `expected_households` (or null), `coverage_percent` (or null), `taluks_with_expected`, `taluks_total`. Coverage of a taluk is households counted over its expected number. Coverage of a district or the state uses only the taluks that have a number, and says how many do. No answer holds a household, a person, a mobile number or a list of records. The area limit is inside each query, built by `scope_filter`.

## UI and UX

Offline: every screen here is L (last-fetched figures with their time, held in memory), except Expected households (N). After a restart with no network the screens say the figures need network once.

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Area overview with basic counts | Team landing, "Your area" | Shapes of the figures | "No families counted here yet" with the figures at 0 | Last figures with their time, and the quiet strip | "Could not fetch the numbers. Nothing is lost." with Try again |
| Drill-down by area | A row of the overview | As above | As above | As above | As above |
| Expected households | Area overview of a taluk; taluk leaders and above | None needed | The field is empty until a number is entered | Says it needs network; Save is disabled | "Could not save the number" with Try again |
| Data team landing | Profile row on Home, data team only | Shape of rows | Not applicable | Rows show; State counts behaves as below | As the overview |
| State counts | Data team landing | Shapes | As the overview | As the overview | As the overview |

- **One layout** for the overview and the drill-down: the area's name with a breadcrumb, then the figures as "figure with its refresh time" components, then one row per area one level down with its households and people. A caller with several areas sees one block per area.
- **Words.** "Households counted", "People counted", "Collectors active in the last 7 days", "Collectors not active", "Waiting on phones, as last reported", "Coverage (estimate)". Nothing is called real time. The waiting figure sits apart from the count, under its own heading. On the members list: "Households: 46" and, where it applies, "Not active" with "No households in the last 7 days" on the profile.
- **Expected households**: one number field with its label above, the current number and who entered it when, and Save. Success shows the new coverage.
- The Area overview carries the entry row to the Viewing switch (S28) for admins and above. No screen offers a filter, a chart, a sort by count or a download.
- Wording keys added under `overview.*`, `expected.*`, `dataTeam.*`.

## Security and privacy

- Enforce: every figure is limited to the caller's area inside the query. A taluk leader asking for another taluk gets `not_found`. Hobli leaders get their hoblis. Only owners, super admins and the data team get the state (Part 4).
- A sanchalaka receives their own two numbers and nothing else.
- Log: route, member ID, area ID, status, milliseconds. Audit: each expected-households entry; a repaired cell count from the nightly job.
- Never log or return: a household, a person, a family's name or number. Never store figures on the phone's disk.
- There is no ranking, prize or pay per entry (Part 13): the members list is not ordered by households counted.

## Tests

All server tests run against a real PostgreSQL with the permission world of S22 and fixture `overview-10k`: 10,000 synthetic households over 2 districts, 6 taluks and 18 hoblis, 600 members, every status present (Active 8,600; Held 500; Duplicate 500; Withdrawn 250; Erased 150), from a fixed seed.

| Test | Level | Expected |
| --- | --- | --- |
| Counts against manual SQL | Interface | For the state, each district, taluk and hobli: households and people equal a hand-written count; 0 differences |
| Statuses | Interface | Releasing 10 Held households adds 10 on their collection days after one refresh; marking 5 Active as Duplicate removes 5; a reversal puts them back |
| Corrected place | Interface | A household moved to another taluk leaves the old cell and enters the new one in one refresh |
| The day | Unit, shared cases (`overview-clock`) | 23:59 and 00:01 Indian time fall on different days; a phone clock 2 years ahead uses the received date; UTC storage does not shift the day |
| Waiting kept apart | Interface | Phones report 500 waiting: `waiting_reported` is 500 and `households` does not move; no answer carries a phone figure per member or a time a phone reported |
| Collectors | Interface | Active and inactive figures and the per-member "Not active" equal manual SQL at the 7-day boundary; a switched-off member is in none |
| Nightly recompute | Integration | 3 cells altered by the test are repaired; the job result says 3; one audit entry |
| Marker | Integration | The job killed mid-run repeats the same ledger range and gives the same cells |
| Under load | Integration | During the smoke-load level (test-strategy section 4) each refresh run ends within 60 seconds and the submit answers stay within the smoke limit |
| Routes | Interface | Good, bad and repeat input for the two routes; the answers hold only the fields listed |
| Permissions | Generated (S23) and written | Every role, in and out of area, the five special callers; result sets compared |
| Expected households | Interface, database | Set, replace, history kept; a district ID is refused; coverage math for a taluk, a district with 2 of 3 taluks numbered, and none |
| Screens | Component, screenshot matrix, Maestro `overview-drill`, `expected-set`, `data-team-counts` | Five states; figures shown with their time; drill state to hobli and back |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The worker is behind or stopped | Figures show their true, older time; after 15 minutes they carry "may be out of date". Nothing is called real time. |
| A status changes days after collection | The next refresh recomputes that day's cells; the nightly job would catch a missed one |
| A collector is offline for three days | Their households arrive and count when the phone syncs, on their collection days; until then the member shows "Not active" only if nothing counted was collected in the last 7 days, and the area's waiting figure stays "as last reported" (PA-29) |
| A phone's clock is wrong | The received date is used when the phone's time is ahead; the household is still counted once |
| The same ledger range is processed twice | Cells are recomputed from the register, not incremented, so the result is the same |
| A leader types a wrong expected number | They enter the right one; the earlier row stays as history |
| No network on the phone | The last figures and their time stay on screen; after a restart the screen says it needs network |
| A taluk has no hoblis loaded | Its drill-down ends at the taluk |

## Acceptance criteria

- [A] On `overview-10k`, households and people for the state, 2 districts, 6 taluks and 18 hoblis equal a manual SQL count, with 0 differences (27 areas checked).
- [A] Held, Duplicate, Withdrawn and Erased households are in no figure: the counted total is 8,600 of 10,000.
- [A] A release from Held, a duplicate mark, its reversal and a corrected place each change the right day's cells within one refresh run (4 cases).
- [A] With phones reporting 500 waiting records, `waiting_reported` is 500 and the count is unchanged; the two never appear in one number in any answer.
- [A] The collection-day cases pass in SQL and in Python with the same results (at least 6 cases).
- [A] Active and inactive collectors equal manual SQL, including the boundary days (6 cases).
- [A] The nightly job repairs 3 planted wrong cells and reports 3; a re-run reports 0.
- [A] A refresh run with 5,000 changed households ends within 60 seconds, and the figures' time on the screen is the time of that run.
- [A] `GET /v1/overview` for the state answers within 500 milliseconds at the 95th percentile over 200 calls on `overview-10k` with 10,000 members loaded (engineering default; the full-size limit is S51's).
- [A] A taluk leader asking for another taluk gets `not_found`; a hobli leader gets only their hoblis; a sanchalaka gets only `own`; the generated permission tests pass for the two routes.
- [A] No answer of the two routes contains a field outside those listed, checked by schema and by a scan for the fixture's names and numbers.
- [A] Expected households: set and replaced with the history kept (2 rows), refused for a district, audited once per entry; coverage is right in the 3 cases.
- [A] The members list shows households counted per member, and "Not active" for exactly the members with no counted household collected in the last 7 days, equal to manual SQL for 20 members, and offers no ordering by count.
- [A] The Data team landing shows State counts to a data team member and is absent for every other role; the members list is refused to the data team.
- [A] Every figure on the five screens is drawn with its refresh time (component test finds 0 figures without one).
- [A] Screen checklist for the five screens: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [A] The two routes are in `routes.yaml` and the OpenAPI snapshot, and the contract check passes.
- [F] On the reference phone, with a good connection, the Area overview shows its figures in under 1 second from the tap (median of 10; engineering default).

## Completion conditions

- There is exactly one definition of the collection day and one of "counted" in the code (a search in CI finds no second one).
- `daily_total` is described in the data dictionary as the base for the later report summaries.
- Every Kannada key added here is marked awaiting review in `tools/i18n`.

## Documentation updates

- `docs/data-dictionary.md`: `daily_total`, `expected_households`, the `config` and `job_schedule` rows, the column `job_schedule.state`.
- The OpenAPI snapshot and generated types: two routes and the two additive member fields.
- `docs/architecture/screen-map.md`: confirm the five rows. `docs/architecture/data-model.md` section 2: name `expected_households` beside `daily_total`.
- `.claude/rules/database.md`: the collection-day rule and "cells are recomputed, never incremented".
- `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S35** receives `daily_total`, the snapshot figures and the day rule for the taluk figures and the card. **S36** reuses the figure component and the in-memory fetch pattern.
- **S37** and **S40** receive the collection-day rule and the per-member figures function. **S42** reads the state row for records waiting. **S47** builds the weekly sheet from `daily_total`. **S48** adds report summaries beside it, its job keeping its marker in `job_schedule.state`. **S51** measures the overview under load. **S38** and **S56** add their rows to the Data team landing.
- Stand-ins left: synthetic hoblis (real lists before G1, D5); Kannada awaiting review (before G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: synthetic hoblis and villages until the real lists are loaded |
| OQ-11 | Default adopted: the declined tally is shown on no screen here |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader |
| D14 | Input with stand-in: the local production-like stack |
| OQ-29 | Answered with option A (PA-39): a sent household is finished; no place correction is built; the refresh job still handles a changed place |

## Master plan sections implemented

- Part 13: the basic overview table, as PA-29 leaves it (waiting on phones kept as an area total; no phones-not-seen row); "the server does all the counting"; the team list's households entered, with "Not active" in place of the last active day and the phone's last seen (PA-29); deliberately not in the app.
- Part 3: MA3, MA4 (as PA-29 changes it: counts kept apart from records waiting; no list of phones not seen), MA5. Part 4: matrix row "See basic counts". Part 8's leader's view, as PA-29 leaves it: the area total of records held unsent, with no per-member view and no time a phone was seen.
- Part 10: "fast totals" and the Operations row "daily totals per area". Part 11: caching. Part 12: "basic counts, active and inactive areas"; "enter expected households".
- Part 18, Stage 4: "Basic counts with synced and waiting shown apart".

## Progress notes

- [ ] 1 Migration: `daily_total`, `expected_households`, config and schedule rows, `job_schedule.state`
- [ ] 2 The collection-day rule
- [ ] 3 Cell recomputation
- [ ] 4 The refresh job and its marker
- [ ] 5 Snapshot figures
- [ ] 6 The nightly recompute
- [ ] 7 `GET /v1/overview`
- [ ] 8 No phones list (PA-29)
- [ ] 9 `PUT /v1/areas/{area_id}/expected-households`
- [ ] 10 Members list figures
- [ ] 11 Phone service
- [ ] 12 Overview screens
- [ ] 13 Data team area
- [ ] 14 Wording, flows and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22, planning session, no code: updated for PA-47 (owner's decisions of 2026-12-22): the waiting figure sums a member's kept file too.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): OQ-29 answered with option A; no place correction is built.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: activity per member from households only ("Not active"); no phones-not-seen figure and no phones list route; the area total of records waiting on phones stays, read from `device_report` (PA-29, PA-32). Criteria 6, 10, 11, 13, 14 and 17 rewritten in place.
