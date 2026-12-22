# S62. Record search

Phase 8: Reading and counting (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with the `records` right finds a household by a person's name, a mobile number, the household reference or the village, inside their own areas, from one Search screen. Terms travel only in a request body. Kannada and English spellings of the same name are found together. Results come in pages of 50, show a mobile number by its last four digits, and open the household detail of S61, where each opening is logged and counted by the reading alarm. On 30 lakh synthetic people each search kind answers in under 2 seconds.

**Why.** Part 22, "What it may provide": "Record search: find a household or person by name, mobile number, village or reference", with the control "Named-data rights only. Every record opened is logged." Part 10 built the name key and the mobile index for it; S48 proved the queries (Q22 to Q25). The desktop is the application that delivers it (PA-40; [desktop-data-access.md](../architecture/desktop-data-access.md) section 3).

Requirement codes delivered here: RP3 (record search part); supports PA-40 and master plan Part 22.

## Scope

**In scope.**

- `POST /v1/reports/records/search`, mounted only in the desk process, declared `client: desk`, action `records.search`, needing the `records` right.
- Four search kinds: `name` (S37's name key and trigram similarity), `mobile` (exact), `reference` (exact), `village` (every household of one village). An optional area limit for `name` and `mobile`.
- The route's registry entry under `records.search`, whose cells S58 switched on.
- The proof indexes S48 recorded for Q22 to Q25, as migrations, if any is not yet present.
- The desktop Search screen with its states, keyboard use and both languages.
- Audit `records.search` per page with the kind, never the terms; result pages counted by the desk reading alarm; the desk search alarm, counted in the desk process like S61's (no scheduled job).

**Out of scope.**

- Opening a household, its people and versions, `record.read_named` and the desk reading alarm: [S61](S61-desk-records-browsing.md).
- Searching for areas by name: S14's place search, used through S61's area tree.
- Saved searches, search history on the computer, exports of results: not planned (terms are never kept).
- Statistics: [S63](S63-desk-statistics.md). Owner audit search: S69.

## Dependencies and inputs

**Earlier stages.**

- [S37](S37-duplicate-finding-review.md): `server/app/core/text/name_key.py` (`name_key()` and `similarity()`), its committed test vectors, `name_key` and `name_key_version` on `household` and `person`, the name-pair set `tools/synthetic/name-pairs/pairs-v1.csv`.
- [S61](S61-desk-records-browsing.md): the desk reports router and its page and cursor helpers, the household detail screen and `GET /v1/reports/records/{household_id}` that a result opens, the area picker over S14's place search, the freshness line, the desktop screen frame and states.

Reached through them (TESTED before this stage starts): the desk process, `census_reader`, desk grants and the third lock, the desk limits and `try_later`, the contract `docs/contracts/reports-v1.md` (S58); the Electron shell, the bridge, the main-process client and the desktop test tools (S59); desk sign-in, the idle lock and the bound computer (S60); S48's query set, `analytics-1l`, `analytics-30l` and its recorded indexes; S22's reserved action `records.search`; S23's generated permission tests; the audit writer (S02).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The hosted test environment and its standby (D14, OQ-38) | S48's stated hardware and the compose `standby` profile; `analytics-1l` on the standard runner for the [X] rows |
| Real hobli and village lists (D5) | S14's synthetic villages |
| Kannada wording of the screen | Written in the session, marked awaiting a native reader |
| A native reader's check of Kannada name matching | S37's name-pair set; the [F] row waits |

## Read first

- [desktop-data-access.md](../architecture/desktop-data-access.md) sections 1, 3 and 5; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 1 to 3 and 5; [desktop-application.md](../architecture/desktop-application.md) sections 4 to 6 and 8.
- [data-model.md](../architecture/data-model.md) section 7 (names and text); [security.md](../architecture/security.md) sections 6, 9 and 10; [design-system.md](../architecture/design-system.md) sections 5, 9 and 10; [system-overview.md](../architecture/system-overview.md) section 3.
- `docs/contracts/reports-v1.md` (search entry); ADR-0026, ADR-0044, ADR-0047, ADR-0048.
- Rules: `server-api.md` (no personal data in a URL), `access-audit.md`, `database.md`, `desktop-app.md` (S59), `ui-i18n.md`, `tests-ci.md`, `privacy-and-data.md`.

## Implementation activities

1. **Indexes.** Compare S48's recorded index list for Q22 to Q25 with the database. For each one missing, one migration: `CREATE INDEX CONCURRENTLY IF NOT EXISTS` under the contract's name, run with the release login, outside a transaction, checked valid afterwards in `pg_index.indisvalid`; if invalid, the migration fails, and its retry drops only that invalid index and runs again; rehearsed on a restore target and timed. If none is missing, no migration. Data dictionary in the same commit.
2. **Registry entry**: `client: desk`, action `records.search` (S58 switched its cells on), `desk_right: records`, `desk_load: heavy`. No matrix cell changes here.
3. **Term normalisers** `server/app/modules/reports/search_terms.py`: name to `name_key()` tokens (refused when no token of two or more letters remains); mobile to 10 Latin digits (Kannada digits converted, a leading `+91`, `91` or `0` removed); reference upper-cased and matched against `^[A-Z0-9]{2,6}-[0-9]{1,8}$`; village must be an area of level village or ward.
4. **Query builders** `server/app/modules/reports/search.py`, all on `census_reader`, the area limit inside the SQL:
   - `name`: candidates are people in scope whose name-key tokens share at least one token with the query (the method S48 recorded for Q22; default an array overlap on `string_to_array(name_key, ' ')`); at most `desk_search_candidates_max` (5,000) candidates, else `too_broad`; each scored with S37's `similarity()`; kept at or above `desk_search_name_min_similarity` (0.45, engineering default, tuned on the name-pair set); grouped by household (best score).
   - `mobile` (settled 2026-12-21): `household.mobile` or `person.mobile` equal to the number, over every household in the caller's areas, whatever its contact consent; the answer shows the last four digits only for a household that agreed to contact, and every search is audited.
   - `reference`: `household.reference` equal.
   - `village`: households with `village_id` equal, keyset on `household_id`.
5. **Paging.** Pages of 50. The cursor is opaque and signed by the desk process: (score, household ID) for `name`, household ID for the others. It carries the kind and a hash of the terms, never the terms; a cursor used with other terms is refused.
6. **Route** `POST /v1/reports/records/search` in the desk reports router; registry entry with `client: desk`; OpenAPI snapshot; the contract's entry changed from reserved to built.
7. **Audit, alarms and logs.** One `records.search` entry per page: kind, area ID if given, result count, the page's household IDs, ledger head, and `named_rows` (the page's rows, each carrying a head's name), marked `alarm: desk_reading` so S61's reading alarm counts them. A page after the first is marked `continued`. The desk search alarm is counted in the desk process by S61's `alarms.py` (seeded from the last hour's `records.search` first-page entries after a restart; no scheduled job, 0 queries while nobody searches; raised through S61's queued job `desk.owner_alert`): more than `desk_search_alarm_per_hour` (100) searches by one member in an hour, counting first pages only; S41's alert kind with `client desk`, not repeated within the hour (desktop-access-control section 5). Request bodies are excluded from access logs and error reports by the desk process's log filter (a test proves it).
8. **Desktop main process** `apps/desktop/main/reports/search.ts`: one bridge call `search(kind, terms, areaId?, cursor?)`; sends the body; never writes terms to disk or logs; drops the last terms on idle lock and session end.
9. **Search screen** `apps/desktop/renderer/screens/search/`: kind tabs, the field for each kind, the optional area picker, results table, paging, states; wording keys in `en.json` and `kn.json`.
10. **Tests and timings** (below), the CI job on `analytics-1l`, and the documents.

## Files and modules

- `server/app/modules/reports/search.py`, `search_terms.py`, `routes_search.py`; `server/migrations/` (only if an index is missing); `server/tests/reports/test_search*.py`.
- `data/reference/permissions/routes.yaml` (one entry); the OpenAPI snapshot; `docs/contracts/reports-v1.md`.
- `apps/desktop/main/reports/search.ts`; `apps/desktop/preload/` (one typed call); `apps/desktop/renderer/screens/search/` (`SearchScreen.tsx`, `ResultsTable.tsx`); `apps/desktop/renderer/i18n/en.json`, `kn.json`; `apps/desktop/tests/search/`.

## Database changes

- No new table or column. At most the S48 proof indexes for Q22 to Q25 not yet present, one per migration, created concurrently.
- `config` rows (engineering defaults): `desk_search_page_size` 50, `desk_search_candidates_max` 5000, `desk_search_name_min_similarity` 0.45, `desk_search_alarm_per_hour` 100.

Phone database: none.

## API changes

| Route | Class, action | Request body | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/reports/records/search` | `role`, `records.search`, area; `client: desk`; grant right `records` | `kind` (`name`, `mobile`, `reference`, `village`); `terms` (text, 1 to 100 characters; for `village` an area ID); `area_id` (optional, for `name` and `mobile`); `cursor` (optional) | `items[]` (at most 50): `household_id`, `reference`, `head_name`, village, hobli, taluk and district IDs and names, `status`, `people`, `mobile_last4` (only for a household whose contact consent is yes, else null), `matched` (person ID, position, name, relation code; `name` kind only), `score` (`name` kind only); `next_cursor` or null; `ledger_no`, `read_at` | 400 `bad_kind`, `bad_terms`, `bad_cursor`; 403 `not_allowed` and S58's lock refusals, `grant_right_missing`; 404 `area_not_found`; 422 `too_broad`, `not_a_village`; 429 `try_later` with `retry_after_seconds`; 504 `query_timeout` | A read; no repeat key. Audit `records.search` per page: kind, area ID, count, household IDs |

- A POST is used so terms never appear in a URL, a proxy log or browser history. The answer never carries a full mobile number, a birth date, coordinates or a name key.
- A household is listed once even when several of its people match; `matched` names the best match.
- Statuses are all shown (Active, Held, Duplicate, Withdrawn); an erased household is never returned by any kind.

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error | Content |
| --- | --- | --- | --- | --- | --- | --- |
| Search | Side bar "Search" (only with the `records` right) | Row shapes under the field | Before a search: "Search by name, mobile number, household reference or village". After: "No households found in your areas." | "Search needs a network connection." The field stays; nothing is sent | The server's sentence; `too_broad`: "Too many matches. Pick a district, taluk or village."; `try_later`: "The server is busy. Trying again in {n} seconds." with `retry_after_seconds` | Results table, paging, freshness line |

- **Kinds** as four tabs: Name, Mobile number, Household reference, Village. Name and Mobile number show an optional "In" area picker (S61's), defaulting to all of the person's areas.
- **Results table** columns: Reference, Head of household, Matched person (name kind), Village, Taluk, Status, People, Mobile ("••••••3210"). Rows in score order for names, else household order. "Next 50" and "Previous" buttons; no total count of matches is shown.
- **Opening** a row (click or Enter) opens S61's household detail; Back returns to the same page of results.
- **Keyboard**: Ctrl+F focuses the field; Enter searches; arrow keys move through rows; Enter opens; Escape clears. Every control has a visible focus ring and a name for screen readers.
- The freshness line reads "Committed to the server up to ledger number N, read at T" (S61's component).
- Keys under `search.*`; no hard-coded text.

## Security and privacy

- Three locks (S58): desk session on a bound computer, role and area with the area limit in the SQL, the `records` grant right. A phone session's token is unknown to the desk resolver and is refused with `sign_in_required`.
- Terms are never in a URL, the audit trail, a log, a crash report, the computer's disk or the renderer's storage. The audit entry holds the kind and IDs only.
- Results show mobile numbers by their last four digits; the full number appears only on opening a household, which S61 logs.
- Opening a result is a named read under S61's `record.read_named` and counts toward the reading alarm (more than 2,000 named rows in an hour, desktop-access-control section 5); each result page counts its rows toward the same alarm and is audited with its IDs. More than 100 searches in an hour raise the search alarm.
- No candidate outside the caller's areas is scored or returned; the area condition is in the candidate query, not applied afterwards.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Normalisers | Unit, pytest | Kannada digits, `+91`, `0` prefix and spaces give the same 10 digits (8 cases); a bad reference and an empty name key are refused |
| Kannada and English together | Interface on a 10,000-household synthetic set | For each of 40 synthetic name pairs from `pairs-v1.csv` written once in Kannada and once in Latin letters, a search with either spelling returns both households for at least 36 of the 40 (S37 guarantees 9 in 10) |
| Name ranking | Interface | Exact key first; a one-letter difference ranks above an unrelated name; scores below 0.45 never returned |
| Mobile, reference, village | Interface | Exact rows only, compared with a brute-force query (0 differences) for 20 terms of each kind |
| Area limit | Interface | A taluk admin's search never returns a household outside their areas (0 of 500 random searches) |
| Paging | Interface | Paging to the end returns every match once (0 repeats, 0 missing); a cursor with other terms gives `bad_cursor` |
| Too broad | Interface | A one-token common name across the state returns `too_broad`; with a village it answers |
| Permissions | Generated (S23 pattern) | Every role in and out of area, without the `records` right, a phone session, the five special callers: only the allowed cells answer |
| Nothing leaks | Interface and privacy canary (S30) | Marked synthetic terms appear in 0 audit rows, 0 log lines and 0 error reports; access logs show the path only |
| Erased | Interface | An erased household is returned by 0 kinds |
| Alarms | Interface, injected clock | 100 searches in an hour: no search alarm; 101: one; next pages not counted as searches; a 50-row result page adds 50 to the reading count; a household without contact consent has `mobile_last4` null |
| Timings | Command on `analytics-1l` (CI) and `analytics-30l` | Each kind, 5 runs, first page under 2 seconds through the route |
| Screen | Vitest and Playwright's Electron driver | Five states, keyboard path, both languages, the last-four display, Back returns to the page |
| Mobile over all households | Interface | A number held by a consented and a non-consented household in the caller's area returns both, with last four digits for the first and null for the second; a number held only outside the area returns nothing |
| Alarm without a job | Interface | The search alarm fires with S41's alarms job stopped, and after a desk process restart the count continues from the audit |
| Language files | CI localisation check | Identical keys and placeholders in `en.json` and `kn.json`; no hard-coded text |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A name matches thousands of people | `too_broad`; the person narrows by place; no partial list is shown |
| A search runs past 20 seconds | The reading login cancels it; 504 `query_timeout`; the screen says "This search took too long. Pick an area." |
| Desk limits reached | 429 `try_later`; the screen waits and retries once |
| The name key of some rows is empty (backfill not finished) | Those people are not found by name; the stage checks before release that 0 rows lack a key (S37's backfill) |
| A Kannada spelling is not matched | Recorded as a name-key case for S37's vectors; the threshold is not lowered without the name-pair measure |
| The idle lock starts during a search | The answer is dropped; after unlock the field is empty |
| The standby is behind | Results carry the ledger number read; nothing waits |

## Acceptance criteria

- [A] At least 36 of the 40 Kannada and Latin name pairs are found by either spelling (S37's matcher guarantees 9 in 10; PA-49), the missed pairs are listed, and no result has a similarity below 0.45.
- [A] Mobile, reference and village searches return exactly the brute-force rows for 20 terms each (0 differences), and paging to the end repeats and misses 0 households.
- [A] 0 of 500 random searches by area-limited callers return a household outside their areas.
- [A] Generated permission tests pass for every role, a caller without the `records` right, a phone session's token (`sign_in_required`) and the five special callers, with 0 differences from `actions.yaml`.
- [A] Marked terms appear in 0 audit rows, logs, error reports or files on the computer; each result page writes exactly 1 `records.search` entry with kind and IDs.
- [A] Results show at most the last four digits of any mobile number (0 full numbers in 1,000 result rows), and none for a household without contact consent (0 of 200 such rows).
- [A] The search alarm fires at 101 searches by one person in an hour, not at 100, once per hour; each result page adds its rows to the reading alarm's count.
- [A] Opening a result writes `record.read_named` and counts toward the reading alarm; 2,001 openings in an hour by one person raise 1 alarm (corrected from 301, a leftover of an earlier threshold; desktop-access-control section 5 sets 2,000).
- [A] Desktop screen checklist (S59) for Search: five states; English and Kannada with no hard-coded text and identical keys in both files; both themes; three text sizes and 200 percent zoom with nothing clipped; every action reachable by keyboard with a visible focus; screen-reader names; text contrast at least 4.5 to 1 by script; targets at least 32 by 32; screen map updated.
- [X] Q22 to Q25 through the route answer their first page in under 2 seconds on each of 5 runs on `analytics-30l`, hardware recorded. Stand-in: `analytics-1l` on the standard CI runner with the same limit. Gate G4.
- [X] The same timings with the desk process on the hosted environment's standby. Stand-in: the compose `standby` profile. Gate G4.
- [F] A native Kannada reader searches 20 common names in both scripts on the test server and records whether each finds the other spelling (at least 19 of 20). Gate G4.
- [A] A mobile search finds every household in the caller's areas holding the number whatever its consent, shows last four digits only for consented households, and the search alarm fires from the desk process with S41's alarms job stopped.

## Completion conditions

- The contract's search entry is marked built, with the measured timings and any index added.
- A CI search finds no route outside the desk process that serves `records.search`.
- 0 rows in the proof data set lack a name key.

## Documentation updates

- `docs/contracts/reports-v1.md`; the OpenAPI snapshot; `routes.yaml`.
- `docs/data-dictionary.md` (config rows; any index). `docs/architecture/screen-map.md` (desktop Search).
- `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows under G4.

## Handoff

- **S70** runs the search timings on the hosted environment and includes the route in the desk security test.
- The results table and keyboard pattern are available to later screens; no later stage depends on them.
- Stand-ins left: synthetic villages (D5); `analytics-1l` timings until the stated hardware or host runs.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: synthetic villages for the village kind |
| D14 | Input with stand-in: the stated hardware for the full timings |
| OQ-38 | Default adopted: the standby where the host gives one, else the primary with the reading login's limits |
| OQ-36 | Answered: S58 gives `viewer` the `records.search` cell for their districts; a viewer with `records` searches like an admin of those districts |

## Master plan sections implemented

- Part 22: "What it may provide", Record search, and its control; "Who gets in".
- Part 10: the name key and mobile index built for this. Part 9: logging of named reads. PA-40; ADR-0047.

## Progress notes

- [ ] 1 Indexes for Q22 to Q25, if missing
- [ ] 2 Registry entry
- [ ] 3 Term normalisers
- [ ] 4 Query builders
- [ ] 5 Paging and cursor
- [ ] 6 Route, registry, OpenAPI, contract
- [ ] 7 Audit and log filter
- [ ] 8 Desktop main-process call
- [ ] 9 Search screen and wording
- [ ] 10 Tests, timings, CI job, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-51): 36 of 40 name pairs, stale error name removed, alarm job.
- 2026-12-21, planning session, no code: a phone session is now refused as an unknown token (`sign_in_required`), since desk sessions live in their own table (S60) and `wrong_client` no longer exists; criterion wording changed accordingly, nothing weakened.
- 2026-12-21, planning revalidation (no code): the opening-alarm criterion corrected from 301 to 2,001 (an error left from an earlier threshold, not a weakening: the threshold is 2,000 in desktop-access-control section 5); the search alarm moved into the desk process; the settled mobile-search rule written out; viewer row; tests and one criterion added.
