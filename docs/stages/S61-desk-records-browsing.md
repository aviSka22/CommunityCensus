# S61. Records: area tree, household lists and detail, freshness

Phase 8: Reading and counting (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with the `records` right opens Records, walks an area tree (state, district, taluk, hobli, village) limited to their own areas, lists the households of a taluk, hobli or village in keyset pages of up to 200, and opens a household to see its people and its version history. Every page is audited with the IDs it returned, every household opened is audited as `record.read_named`, and more than 2,000 named rows read in an hour (each household opened, and each named row on a list page) raises the reading alarm (desktop-access-control section 5), counted by the desk process as it answers, so nothing runs while nobody reads. Home shows how fresh the data is: the ledger number and time the reading database has reached, when the summaries were refreshed, and the counts for the person's areas. The words follow desktop-data-access section 1: what is "received by the server" and what is "counted"; records waiting on phones appear only as an area total "as last reported". Everything is read through `census_reader` in the desk process.

**Why.** Part 22 lists record viewing with "named-data rights only. Every record opened is logged", "tables arrive a page at a time", and "figures carry the time they were last refreshed. Nothing is called real time." The owner asked to inspect the collected records without changing them (PA-40). The desktop never sees anything not yet committed (desktop-data-access section 1, PA-29).

Requirement codes delivered here: none; supports PA-40 and master plan Part 22.

## Scope

**In scope.**

- Routes `GET /v1/reports/areas/{area_id}/households`, `GET /v1/reports/records/{household_id}`, `GET /v1/reports/freshness`, replacing S48's reserved handler for the record route.
- The field-group allow-list `server/app/modules/reports/fields.py`, used for every row and version this stage returns (and later by S62 to S64).
- The desk reports router, cursor helpers and the per-page audit.
- The desk reading alarm, counted in the desk process at read time and raised through S41's owner alert by one queued worker job when it fires; no scheduled job and no change to S41's alarms job.
- Screens: Home (freshness and area counts), Records (area tree and household list), Household detail (people, versions); the freshness line component; the area picker over the bundled place list.

**Out of scope.**

- Search by name, number, reference or village: S62. Statistics, crosses and report indexes: S63. Exports: S64 to S66.
- Lists at district or state level (engineering default: too large to page usefully; counts for them are S63's).
- Any edit, correction, withdrawal or erasure: never on the desktop (desktop-application section 7).
- Coordinates, device IDs, flags, notes, name keys: never on the desktop (desktop-access-control section 3).

## Dependencies and inputs

**Earlier stages.**

- [S60](S60-desk-sign-in-computers-grants.md): the signed-in, bound desk session; the lock and Access ended handling; the minimal Home this stage extends; the bridge's pattern for new operations; the desktop screen frame.

Reached through them (TESTED before this stage starts): the desk process, `census_reader`, `replayed_to`, the resolver, `require_right`, the limiter and the contract v1.1 (S58); the Electron shell, components, i18n and the desktop screen checklist (S59); the reserved record path and `analytics-1l`, `analytics-30l` (S48); `daily_total` with "waiting, as last reported" and its refresh time (S34); the place lists and `tools/load-places` (S14); `household_version`, `person_version` and the projector's columns (S08); S41's owner alert kind `reading_alarm` and the function that raises it (S41's `owners.alarms` job is not changed); the audit writer (S02).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Real hobli and village lists (D5) | S14's synthetic lists below the real taluks |
| The hosted test environment and standby (D14) | The local stack with the compose standby |
| Kannada wording by a native reader (OQ-16) | Written in the session, marked awaiting review |

## Read first

- `docs/architecture/desktop-data-access.md` sections 1, 2, 3 and 5; `desktop-access-control.md` sections 1, 3, 4 and 5; `desktop-application.md` sections 5 and 6.
- `data-model.md` sections 2, 4 and 5; `security.md` sections 6, 9 and 10; `design-system.md` section 6 (status words).
- Decisions: ADR-0045, ADR-0047, ADR-0048, ADR-0026. PA-29, PA-40.
- Rules: `server-api.md`, `access-audit.md`, `database.md`, `desktop-app.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Field-group allow-list** `fields.py`: for households and persons, the column codes of each group (area, profile, named, contact) as listed in desktop-exports section 2, plus `collector` (owners, super admins, admins only). `filter(row_or_version_data, groups) -> dict` keeps only allowed codes; a code not on any list is dropped. Contact fields pass only where `consent_contact` is true.
2. **Reports router** `server/app/modules/reports/desk_router.py`: reads through the reader pool; every answer carries `as_of` (`epoch`, `ledger_no`, `read_at`) taken from the reader's `ledger_head` at the start of the request. Every time shown on the desktop is a server time; the computer's clock is used only for the idle lock. Cursors are opaque, signed by the desk process, and carry the epoch: a cursor from another epoch (after a restore) answers `bad_cursor`, and the list starts again at page 1 with the words "The data was restored; the list starts again".
3. **Household list** query: the area limit inside the query (the shared `scope_filter`); joins `submission` by `record_id` for the received ledger number; keyset on (`submission.ledger_no`) or (`household.id`), `> after`, `limit`. Area level must be taluk, hobli, ward or village. `total` is counted only for the first page (no `after`) and is null on later pages, where the desktop keeps the first page's figure; so paging a taluk of 30,000 households costs one count, not 150.
4. **Record detail** query: household, its persons, its household and person versions ordered by ledger number; each version reduced to its changed field codes and, for allowed groups, the values.
5. **Freshness** query: reader head, the time of that ledger entry, the reader kind, replay lag on a standby, `daily_total`'s latest `refreshed_at`, the report summaries' `refreshed_at` where switched on, and `daily_total` figures for each of the person's assignment areas.
6. **Audit**: `desk.records_listed` per page (subject the area; detail: status filter, order, returned household IDs, and `named_rows`, the count of rows carrying a name; marked `alarm: desk_reading`); `record.read_named` per detail (subject the household; detail `client desk`, computer ID; marked `alarm: desk_reading`). No audit for freshness.
7. **Reading alarm** `server/app/modules/reports/alarms.py`, in the desk process (which runs as one instance, S58): a per-member count of named rows in a sliding hour of one-minute buckets, adding 1 for each household opened and `named_rows` for each list page as the answer is sent. The first time a member reads after the process starts, the count is seeded by one indexed audit query, through the reading login, over that member's entries marked `alarm: desk_reading` in the last hour, so a restart loses nothing. Past `desk_reading_alarm_per_hour` the process queues one worker job `desk.owner_alert` (alarm kind, member ID and count; `unique_key` of kind, member and hour), and the worker calls S41's `raise_owner_alert` with `reading_alarm` and `client desk`, once per member per hour (PA-51: `send_notice` writes several tables, which the desk login must not reach). `census_desk` gains INSERT on `job`, and nothing else (S58's grant-list test updated). No schedule: with no desk reads, 0 queries and 0 jobs. The mark `alarm: desk_reading` differs from the phone's `alarm: reading`, so S41's phone rule never counts desk reads.
8. **Place list on the desktop**: `tools/load-places build-bundle --format json` writes `apps/desktop/resources/places.json` for the variant; the desktop's place search is S14's `search.ts` logic copied into `renderer/places/` with S14's test cases.
9. **Screens**, the freshness line component and the area picker; bridge operations `records.list`, `records.get`, `freshness.get`; keys under `desk.records.*`, `desk.household.*`, `desk.freshness.*`, `desk.words.*`.
10. **Tests, contract, routes and documents.**

## Files and modules

- `server/app/modules/reports/` (`fields.py`, `desk_router.py`, `households.py`, `record.py`, `freshness.py`); `alarms.py`; `server/app/worker/jobs/desk_owner_alert.py`; `server/migrations/` (one grant); `server/tests/reports/`.
- `apps/desktop/renderer/screens/` (`home/`, `records/`, `household/`), `renderer/components/freshness-line/`, `area-picker/`, `renderer/places/`, `apps/desktop/resources/places.json`; `main/ipc.ts`; `renderer/i18n/`; `apps/desktop/tests/`.
- `data/reference/permissions/routes.yaml`; `data/reference/audit/actions.yaml`; `docs/contracts/reports-v1.md`; `tools/load-places/`.

## Database changes

No table or column. One grant: `census_desk` INSERT on `job` (activity 7). `config` rows: `desk_page_max` 200, `desk_page_default` 100, `desk_reading_alarm_per_hour` 2000 (engineering defaults). If the household list misses its limit on `analytics-30l`, the keyset indexes of S48's contract (for Q26) are added as an additive migration created concurrently, and the result recorded.

Phone database: none.

## API changes

All `client: desk`, desk process, reader pool, `desk_load light`. Errors use S01's shape plus S58's lock answers and `try_later`. Reads carry no repeat key.

| Route | Action; right | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `GET /v1/reports/areas/{area_id}/households` | `records.search`; `records` | `order` (`received` default, `id`); `status` (any of `active`, `held`, `duplicate`, `withdrawn`, `erased`; default all); `after` (opaque cursor); `limit` 1 to 200 | `area` (id, level, two names); `total` (households in the area with these statuses; first page only, else null); `items[]`: `household_id`, `reference`, `head_name`, `village` (id, two names), `status`, `people`, `received_ledger_no`, `received_on`, `collected_on`, `mobile_last4` (consented households only, else null), `form_version`; `next_after`; `as_of` | 404 `not_found` (unknown or outside the caller's areas); 422 `area_too_large`, `bad_cursor`, `bad_status`, `bad_limit` |
| `GET /v1/reports/records/{household_id}` | `records.search`; `records` | none | `household` (allowed fields; full `mobile` for consented households; `collector` name for owners, super admins and admins); `persons[]` (allowed fields; own mobile only for consented households); `versions[]`: `subject` (household or person ID), `version`, `event_type`, `ledger_no`, `at`, `changed[]` (field codes), `values` (allowed fields only); `as_of` | 404 `not_found` (also outside the area) |
| `GET /v1/reports/freshness` | `reports.filtered`; `stats` or `records` | none | `epoch`, `ledger_no`, `committed_at` (that entry's time), `read_at`, `reader` (`standby` or `primary`), `replay_lag_seconds` (null on the primary), `daily_totals_refreshed_at`, `summaries_refreshed_at` (null while off); `areas[]`: id, level, names, `households_counted`, `people_counted`, `waiting_reported`, `phones_reporting`, `refreshed_at` | none beyond the locks |

- Below taluk level, an area figure under 5 is returned as `fewer_than_5` to a caller without `records` (desktop-access-control section 4).
- An erased household lists with its reference and status only; its named fields are blank, as in the register.
- `waiting_reported` is an area total from `daily_total`, never a row, never per member, never added to a count (PA-29).

## UI and UX

| Screen (desktop screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Home (freshness and counts) | After sign-in; side navigation | Figure shapes | "No households received yet in your areas." | "Not connected. Figures need the internet." with the last-read time hidden | "Could not load. Nothing was changed." with Try again; `try_later`: "The server is busy. Trying again in 5 seconds." |
| Records (area tree and household list) | Side navigation; a Home area | Tree at once (bundled list); table shape | "No households here with these statuses." | As Home | As Home; `area_too_large`: "Pick a taluk, hobli or village to see households." |
| Household detail | A list row (click or Enter) | Shape | Not applicable | As Home | "This household is not in your areas or no longer exists." |

- **Words** (desktop-data-access section 1): "Received by the server up to update number 4,51,203 at 3:12 pm" (the freshness line, on every Records screen; the ledger number is shown to people as "update number", never "reference", which names a household: desktop-application section 11); "Counted" for `active`; "Received, not counted" with the reason for `held`, `duplicate`, `withdrawn`; "Erased" for `erased`; "Waiting on phones, as last reported: 1,204 (from 812 phones), at 3:05 pm", under its own heading, never beside "Counted". Nothing is called live or real time.
- **Home**: the freshness panel (update number and time, read time, "Read from the standby copy, 4 seconds behind" or "from the main database", summaries' refresh time) and one card per assignment area with households and people counted and waiting as last reported.
- **Records**: the tree on the left (state, district, taluk, hobli, village; only the person's areas expand); type-to-find above it (S14's search over the bundled list). Choosing a taluk, hobli or village shows the table: reference, head of household, village, status, people, received date, mobile (last four digits, or "Not shared"). Status filter as ticks; order "Order received" or "Household ID"; "Next 100" and "Previous" (the desktop keeps the cursors of pages already seen); "Showing 101 to 200 of 2,412".
- **Household detail**: head, reference, area path, status with its words, received update number and date, collection day, form version, profile answers with labels in the chosen language ("Not asked" and "Not answered" kept apart), the mobile number in full only for a consented household, collector for admins and above; a People table; a History table (version, what changed in words, update number, time, event in words such as "Received", "Released from held", "Marked duplicate", "Corrected", "Withdrawn"). No edit control anywhere.
- Keyboard: arrows move in the tree and table, Enter opens, Backspace returns to the list at the same page.

## Security and privacy

- Area limit inside every query; a household outside the caller's areas answers `not_found`, never a different code.
- Only allow-listed fields leave the server, for rows and for every version's values; coordinates, device IDs, flags, notes and name keys never do.
- Every list page and every opened household is audited with IDs only; search terms do not exist here; no name or number is logged.
- Rows are held in renderer memory for the screen only, never written to disk; leaving Records or locking clears them.
- The reading alarm counts every named row read: each opened household and each named row on a list page (desktop-access-control section 5). S62 adds search result pages to the same count.
- Held, duplicate and withdrawn households are listed with their status words, never as counted; an erased one shows its reference and status only, also in a detail opened from a page read before the erasure.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Allow-list | Unit | For each of 4 groups and the collector rule, a version holding every column returns exactly the allowed codes; `location`, `device_id`, `flags`, `name_key` dropped in every case |
| Area limit | Generated (S23 pattern) | 3 routes × roles × in and out of area × special callers × grant without `records`; out-of-area IDs answer `not_found` |
| Keyset paging | Interface, `analytics-1l` | Paging a taluk of at least 2,000 households in both orders returns each household once (0 duplicates, 0 gaps); with 500 households received during paging in `received` order, every one starting before the first page appears once |
| Status filter | Interface | Each status alone and all together match a brute-force count |
| Detail | Interface | People and versions match the register and history; a correction shows its changed codes; a non-consented household returns no mobile |
| Freshness | Integration, compose standby | `ledger_no` equals the standby's head; lag reported; on the primary `reader` is `primary` |
| Small numbers | Interface | A hobli with 3 households shows `fewer_than_5` to a `stats`-only caller and 3 to a `records` caller |
| Audit | Interface | 1 `desk.records_listed` per page with exactly the returned IDs; 1 `record.read_named` per detail |
| Reading alarm | Interface, injected clock | 2,000 named rows in an hour: no alarm; 2,001: one alarm to owners; not repeated in that hour; nine list pages of 200 named rows and 201 opens: one alarm; nine pages and 200 opens: none |
| Speed | Runner, `analytics-30l` | A page of 200 in the largest taluk and a detail each under 1 s, 5 runs |
| Screens | Component, screenshot matrix, end to end on the local stack | 3 screens × five states × 2 languages × 2 themes × 3 sizes and 200 percent zoom; keyboard-only browsing from Home to a household and back |
| i18n | CI | Identical keys in en and kn; 0 hard-coded strings |
| Alarm without a job | Interface | The alarm fires from the desk process with S41's job stopped; after a desk process restart mid-hour, 1,500 rows before and 501 after raise one alarm; with no desk reads for 30 minutes, 0 audit queries and 0 jobs for the alarm; an alarm queues exactly 1 `desk.owner_alert` job, and `census_desk` is refused INSERT on `announcement` |
| Restore cursor | Recovery suite | A cursor made before an epoch change answers `bad_cursor`; page 1 after it returns the new epoch |
| Server times | Component | With the computer's clock 3 hours off, every time shown equals the server's `as_of` |
| One count per list | Interface | Paging 10 pages of a taluk runs the count once; `total` null on pages 2 to 10 |
| Phone alarm untouched | Interface | 150 desk opens in an hour raise 0 phone reading alarms (S41's 100-an-hour rule) |

Fixtures: `analytics-1l`, `analytics-30l` (S48 recipe), `desk-world` (S58), S14's synthetic places.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The standby is minutes behind | Freshness says so; lists show the standby's state; nothing is called current |
| A record arrives while a person pages | In received order it appears on a later page; in ID order it may appear on a page already passed; the freshness line explains the time read |
| A household is corrected out of the area between pages | It drops out of later pages; its detail answers `not_found` |
| A query passes 20 seconds | The reader cancels it; the answer is `try_later`; the measurement is recorded and the index added |
| Someone opens or pages through hundreds of households | The alarm reaches owners after 2,000 named rows in an hour; each page and each open is in the audit trail |
| The grant ends mid-session | The next page answers `grant_required`; the screen shows Access ended and clears rows |
| A restore changes the epoch while a person pages | The next page answers `bad_cursor`; the list starts again with a sentence saying why |
| The desk process restarts | The alarm count is seeded again from the last hour's audit; open pages continue with their signed cursors |
| The computer's clock is wrong | Nothing changes: every time shown is the server's |

## Acceptance criteria

- [A] The allow-list returns exactly the allowed codes for 4 groups and the collector rule, and 0 rows or versions in the test run carry `location`, `device_id`, `flags` or `name_key`.
- [A] The generated permission tests pass for the 3 routes, and an ID outside the caller's areas answers `not_found` (0 leaks across the fixture).
- [A] Keyset paging returns every household of a 2,000-household taluk exactly once in both orders, and every household that existed before paging began exactly once while 500 more arrive.
- [A] Status filters equal brute-force counts for each of 5 statuses and for all together.
- [A] Each list page writes exactly 1 audit entry holding its returned IDs, and each opened household exactly 1 `record.read_named`.
- [A] The reading alarm fires at 2,001 named rows in an hour, not at 2,000, and once per hour, counting opened households and named rows on list pages alike (nine 200-row pages plus 201 opens fires; plus 200 does not).
- [A] Freshness reports the reader's head and kind, and a hobli figure under 5 is hidden from a `stats`-only caller.
- [A] No answer holds a waiting-on-phones figure per member or as a row; `waiting_reported` appears only per area.
- [A] Desktop screen checklist for Home, Records and Household detail: five states, both languages with identical keys and no hard-coded text, both themes, three text sizes and 200 percent zoom, keyboard-only use, screen-reader names, contrast at least 4.5 to 1, targets at least 32 by 32.
- [A] The words of desktop-data-access section 1 appear as written, and a search of the screens finds 0 uses of "live" or "real time".
- [X] On `analytics-30l`, a page of 200 in the largest taluk and a household detail each answer in under 1 second on each of 5 runs on the standby. Stand-in: `analytics-1l` on the standard CI runner with the same limits. Gate G4.
- [X] On the hosted test environment with its standby, Home's ledger number trails the primary by no more than the recorded replay lag. Stand-in: the compose standby. Gate G4.
- [F] A desk user with real-size synthetic data walks from Home to a village and opens 5 households by keyboard alone in Kannada, and an owner sees their 5 opens in the audit trail. Gate G4.
- [A] The reading alarm fires from the desk process with S41's alarms job stopped, through exactly 1 queued worker job, survives a desk process restart (1,500 rows before and 501 after raise 1 alarm), costs 0 queries while nobody reads, and 150 desk opens raise 0 phone reading alarms.
- [A] A cursor from before an epoch change answers `bad_cursor`, paging 10 pages of a taluk counts its total once, and with the computer's clock 3 hours off every time shown equals the server's.

## Completion conditions

- The contract's v1.1 section holds the three routes with their fields and error codes.
- The allow-list's codes equal desktop-exports section 2 (a CI test compares them).

## Documentation updates

- OpenAPI snapshot, `routes.yaml`, `docs/contracts/reports-v1.md`; `docs/data-dictionary.md` (`config` rows).
- `screen-map.md` desktop section (3 rows); `security.md` section 10 (the desk reading alarm); `.claude/rules/access-audit.md` (`desk.records_listed`); FIELD-VERIFICATION rows.

## Handoff

- **S62** opens results in Household detail and reuses the router, cursors, area picker and freshness line. **S63** reuses the area picker, freshness line and allow-list. **S64** reuses the allow-list for chunks.
- **S69** shows desk page counts and opens to owners.
- Stand-ins left: synthetic hoblis and villages (D5); the compose standby (D14).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: synthetic hoblis and villages in the tree |
| D14 | Input with stand-in: the compose standby for freshness and speed |
| OQ-16 | Input with stand-in: Kannada wording awaiting review |

## Master plan sections implemented

- Part 22: record viewing with named-data rights and every record opened logged; limited to the viewer's area; tables a page at a time; figures with their refresh time, nothing called real time.
- Part 9: the audit trail (reads of a named record); the reading alarm. Part 10: proof that the backend answers the later application without reshaping.
- PA-29 (waiting totals as area figures only), PA-40; ADR-0045, ADR-0047, ADR-0048.

## Progress notes

- [ ] 1 Field-group allow-list
- [ ] 2 Reports router
- [ ] 3 Household list query
- [ ] 4 Record detail query
- [ ] 5 Freshness query
- [ ] 6 Audit
- [ ] 7 Reading alarm rule
- [ ] 8 Place list on the desktop
- [ ] 9 Screens and components
- [ ] 10 Tests, contract, routes, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): the owner alert goes through one queued worker job.
- 2026-12-21, planning session, no code: the ledger number is shown on screens as "update number" (four places in UI and UX).
- 2026-12-21, planning revalidation (no code): the reading alarm moved from S41's job into the desk process (no job, no queries when unused); cursors carry the epoch; the list total counted once; server times only; tests and two criteria added.
