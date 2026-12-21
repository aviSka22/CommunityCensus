# S67. District and taluk maps, and constituency links

Phase 10: Maps, charts, owner tools and the desktop release (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with the `stats` right opens a map of Karnataka's 31 districts, coloured by a chosen figure, and opens any district to see its taluks coloured the same way. The figures are households, people, the per cent of people or households with a chosen answer (for example education group "none"), and each area's share of the population above it. They come from `GET /v1/reports/totals`; the shapes come from S35's simplified shapes, packaged with the desktop and drawn with no map service and no network. Every map has a legend with five classes, a table beside it that does everything the map does, and the time its figures reflect. No point for a household is ever drawn. Villages carry their assembly and Lok Sabha constituency from a supplied list, loaded by a checked tool, and totals by constituency answer through the same route. On test, synthetic links stand in.

**Why.** Part 22 lists "Detailed maps: progress and population by district and taluk, and by hobli and village once those boundaries have a source", with the control "areas only", and lists counts "by constituency" and "constituency links" among the administration functions. The plan moved constituency links to the desktop application ("Loaded with the desktop application. Village IDs and coordinates are stored from the first day"). ADR-0013 draws maps from the committed boundary files only.

Requirement codes delivered here: none; supports PA-40 and master plan Part 22.

## Scope

**In scope.**

- The Maps area of the desktop: state view of 31 districts, district view of its taluks, a breadcrumb, a figure picker, a legend, the table beside the map, keyboard and screen-reader use.
- A desktop map asset set made by S35's bundle tool from the supplied light files, packaged with the desktop and checked by checksum.
- The map drawing library chosen by written criteria.
- Classes, palette and the rules for small numbers and suppressed cells.
- Table `constituency`; the loader `tools/constituencies/load` writing `area.assembly_id` and `area.lok_sabha_id` on villages and wards; synthetic links for test only.
- Constituency dimensions `assembly` and `lok_sabha` in `GET /v1/reports/totals`, and a constituency table view (no map).

**Out of scope.**

- Hobli, village and ward maps: they wait for their boundaries (D5).
- Constituency maps: no constituency boundary file is supplied; they would need their own source and amendment.
- Any map of households, coordinates or heat of points: never without its own decision (Part 22; desktop-access-control section 3).
- Charts, trends and PDF summaries: S68. The statistics screen and the totals route itself: [S63](S63-desk-statistics.md).
- Any change to `data/boundaries/` or to the phone's map: never (S35 owns the phone bundle).

## Dependencies and inputs

**Earlier stages.**

- [S35](S35-map-data-area-figures.md): `tools/boundaries/verify` and `tools/boundaries/bundle` with their settings and size budgets, the pre-projected state and district files with `manifest.json`, the "31 and 240" check, the `shape`, `lgd_code` and `kgis_code` columns on `area`.
- [S63](S63-desk-statistics.md): `GET /v1/reports/totals` (`area_id`, `group`, `f.<dimension>`, cells with `lt5`, margins, `denominator`, `ledger_no`, `refreshed_at`), its dimension registry `dimensions.py`, the report indexes, the small-number rule (`suppress.py`), the Statistics screen and its filter builder.

Reached through them (TESTED before this stage starts): `area` with fixed IDs and the empty `assembly_id` and `lok_sabha_id` columns, synthetic hoblis and villages (S14); `daily_total` (S34); S48's query Q05 (by assembly constituency through village links) and its synthetic proof links; the desk session, grants and the desk process (S58, S60); the Electron shell, bridge, language files and end-to-end harness (S59); Home and freshness (S61); the route registry and generated permission tests (S02, S23); the audit catalogue (S33).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Assembly and Lok Sabha constituency links for villages (Part D) | `tools/synthetic/constituencies`: 224 assembly and 28 Lok Sabha constituencies with synthetic names, linked to S14's synthetic villages; loaded on test only, refused on live |
| Real hobli, village and ward lists (D5) | S14's synthetic list; the real links can only be loaded after the real villages |
| Terms of use of the boundary files (OQ-14) | The files as supplied, as in S35 |
| Kannada wording and constituency names checked by a native reader (OQ-16) | Written in the session, marked awaiting review |
| Windows and Mac test computers (Part D) | CI's Windows and Mac runners |

## Read first

- [desktop-application.md](../architecture/desktop-application.md) sections 3, 6, 7 and 8; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 3 and 4; [desktop-data-access.md](../architecture/desktop-data-access.md) section 4.
- [data-model.md](../architecture/data-model.md) sections 6 and 9; [design-system.md](../architecture/design-system.md) sections 1, 4 (Map) and 9.
- [ADR-0013](../decisions/0013-map-from-bundled-boundaries.md), [ADR-0036](../decisions/0036-areas-fixed-ids-aliases-place-search-and-map-drawing.md), [ADR-0044](../decisions/0044-the-desktop-application.md).
- `data/boundaries/PROVENANCE.md`. Master plan Part 13 (facts about the supplied files) and Part 22.
- Rules: `privacy-and-data.md` (the boundary files), `database.md`, `server-api.md`, `ui-i18n.md`, `tests-ci.md`.

## Implementation activities

1. **Library choice.** Score at least three candidates (plain SVG paths drawn by React from S35's pre-projected files; d3-geo with SVG; Leaflet with a GeoJSON layer and no tiles) against: works with no network and no tile or style server; licence MIT, BSD, ISC or Apache 2.0; added package size under 300 KB minified (engineering default); each area reachable by keyboard and named for screen readers; draws 240 taluks in under 1 second. Record the scores and the choice in desktop-application section 3.
2. **Desktop map assets.** Run S35's `bundle` with a `--target desktop` output to `apps/desktop/assets/map/` (same settings, same light source files, a manifest with checksums); CI regenerates and fails on a difference. `verify` runs first.
3. **Map service** in the renderer: load and check the assets, keep the state file and the open district in memory, names by area ID from S61's area tree.
4. **Figures**: per view, one totals call (by district, or by taluk within a district; with the chosen answer as a second dimension for per cents), so switching figures or returning to a view is served by S63's 10-minute cache. Per cents and shares are worked out on the desktop from the answer's cells and their denominators.
5. **Classes and legend**: five classes by quantiles of the areas on screen, rounded to readable bounds; one sequential palette from the design tokens checked for colour-blind safety; a distinct hatched pattern for "hidden" and for "no households yet"; the legend shows ranges, counts and the figure's time.
6. **Map screen**: breadcrumb, figure picker, map, legend, table beside it; hover and focus show the area's name, value and denominator; Enter on a district opens it.
7. **Migration**: table `constituency` and the index below; data dictionary.
8. **Loader** `tools/constituencies/load --list <dir>`: verifies the list's checksums, matches villages and wards by fixed area ID, checks every assembly constituency has one Lok Sabha parent and every link agrees with it, writes in one transaction with the release login, one audit entry; a second run changes nothing. `--synthetic` is refused when the environment is live. It writes only `assembly_id` and `lok_sabha_id`, never `changed_in` or any column the phone's place list carries, so phones fetch nothing new and S14's place answers are unchanged (completely separate from the phone app).
9. **Totals by constituency**: S63's totals route gains dimensions `assembly` and `lok_sabha` and the filters `assembly_id` and `lok_sabha_id`, joined through the household's village; areas not linked count under `not_linked`.
10. **Constituency view**: a table in Statistics, "By constituency", with the cells above; a caller whose area holds only part of a constituency sees "part in your area".
11. Wording, flows, screenshot set, documents.

## Files and modules

- `apps/desktop/assets/map/` (generated), `apps/desktop/renderer/screens/maps/` (`MapScreen.tsx`, `MapLegend.tsx`, `AreaTable.tsx`, `classes.ts`), `apps/desktop/renderer/services/map/`, `apps/desktop/renderer/screens/statistics/constituencies/`, the desktop language files, `apps/desktop/tests/maps/`, `apps/desktop/tests/e2e/maps/`.
- `tools/boundaries/bundle` (a desktop target only; no change to the phone output), `tools/constituencies/load`, `tools/synthetic/constituencies/`.
- `server/app/modules/reports/totals/` (two dimensions), `server/migrations/versions/`, `server/tests/reports/totals/`, `server/tests/tools/constituencies/`.
- `data/reference/constituencies/README.md` (the expected format; the real list arrives as an input).

## Database changes

Additive only. No column of `area` is added or altered: S14 created `assembly_id` and `lok_sabha_id`; this stage fills them.

| Table | Columns | Keys and rules |
| --- | --- | --- |
| `constituency` (new) | `id` uuid; `kind` text `assembly` or `lok_sabha`; `number` integer; `parent_id` uuid (the Lok Sabha constituency of an assembly one; null for Lok Sabha); `name_en`, `name_kn` text; `kn_review` text `awaiting` or `reviewed`; `list_id` text; `synthetic` boolean; `status` text `active` or `retired` | Unique (`kind`, `number`, `list_id`). Written only by the loader with the release login; never deleted; a list change retires rows and adds new ones. |

- Indexes (new, additive): `area` (`assembly_id`) and (`lok_sabha_id`) where level is village or ward.
- Grant: `census_reader` SELECT on `constituency`, in the same migration (S58's grant-list test updated).
- No foreign key is added to `area` (that would alter it); `tools/constituencies/check` proves every link names an active constituency. It runs at the end of every load and in each release's checks, never on a schedule: links change only when the loader runs, so a nightly run would cost server time for nothing.
- `config`: `desk.map_classes` 5 (engineering default). Local dataset: none. Phone database: none.

## API changes

No new route. `GET /v1/reports/totals` (S63) gains, in its contract and OpenAPI snapshot:

- Dimension codes `assembly` and `lok_sabha` in S63's dimension registry, usable in `group` alone or with one other dimension, and as filters `f.assembly`, `f.lok_sabha` (constituency IDs).
- Each constituency cell carries `partial: true` when the caller's area holds only part of it. Cells follow S63's small-number rule; a whole constituency is treated as taluk level, so it is not hidden (engineering default); a `partial` cell, being only the part inside the caller's area, follows the below-taluk rule.
- Same action (`reports.filtered`), right (`stats`), audit (filters as codes) and limits as S63. Error 400 `dimension_not_ready` while no real or synthetic links are loaded.

The map itself calls only `GET /v1/reports/totals` with existing dimensions.

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Maps | Side menu, Maps | Shapes at once; areas in a neutral pattern until figures arrive | "No households counted in this area yet." with shapes drawn | Shapes draw; "Figures need the server." | "Could not fetch the figures. The map still draws." with Try again |
| By constituency | Statistics | Table shape | "Constituency links are not loaded yet." | "Figures need the server." | As S63 |

- **Figure picker**: Households; People; Share of people (of the state, or of the district in district view); Per cent with an answer (a dimension, then one code or analysis group, for example education group "none", or people who live elsewhere in Karnataka).
- **Legend**: five ranges with colours, the hatched "fewer than 5" and "no households yet" entries, the denominator, and "Figures as of ledger number {n}, {time}".
- **Table beside the map**: every area on screen, name, value, denominator, class in words; sortable; the same Enter action as the map. Rows never show anything below the level drawn.
- **Breadcrumb**: "Karnataka" or "Karnataka > Mandya". A district outside the caller's area is drawn in the neutral "not your area" pattern and does not respond.
- Keys under `deskMaps.*`, `deskLegend.*`, `constituencies.*`. Every area and control works by keyboard (Tab between areas in name order, Enter to open, Escape back).

## Security and privacy

- Areas only. The map module takes area IDs and values, never coordinates; the totals answer holds no coordinates; a CI check fails on any coordinate field reaching the renderer.
- The server applies the area limit and the small-number rule; the desktop draws what it is given. A hidden cell is drawn hatched, never estimated.
- Constituency lists are public place data, not personal data. Synthetic links never reach live: the loader refuses `--synthetic` there and live refuses rows marked synthetic.
- Each totals call is audited by S63 with its filters as codes. Nothing new is stored on the computer.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Asset parity | Vitest on the generated assets | 31 districts and 240 taluks selectable from the map and the table; checksums equal the manifest |
| Source untouched | CI | `tools/boundaries/verify` passes before and after the bundle run |
| No coordinates | Vitest and a CI search | 0 coordinate fields in totals answers and map inputs |
| Classes | Vitest | 5 classes for any set of at least 5 distinct values; hatched entries for hidden and empty; palette passes the colour-blind check |
| Per cents and shares | Vitest against brute-force counts on `overview-10k` | 0 differences |
| Loader | Integration | Synthetic list: 224 and 28 constituencies, every synthetic village linked; a mismatched parent, an unknown village and a duplicate number each stop the run with 0 rows written; a second run changes 0 rows |
| Live refusal | Interface | `--synthetic` on a live-configured environment refused |
| Phone untouched | Interface | S14's place answers for a phone's list version are byte-identical before and after a load, `changed_in` is unchanged on every row, and the phone's place bundle builds to the same checksum |
| No schedule | CI | `job_schedule` holds no constituency job; the check runs inside the loader and the release checks |
| Totals by constituency | Interface on `analytics-1l` with synthetic links | Equal to the brute-force count (S48 Q05), under 5 seconds; `partial` correct for a district admin; a `partial` cell of 3 is `lt5` for a `stats`-only caller |
| Permissions | Generated (S23) | The totals route's new dimensions follow S63's cases; a phone session refused |
| Screens | Playwright's Electron driver (S59) | Map flows and the checklist below |
| Speed | End-to-end timing on CI runners | First draw and district switch recorded as a trend |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| No network | Shapes draw; figures say they need the server |
| An asset file is damaged | The checksum fails; the table still works from the area tree; the error is logged without data |
| A taluk is too small to point at | The table beside the map does the same |
| The constituency list names a village not in S14's list | The loader stops before writing and names the row |
| A constituency list is replaced | Old rows retired, new ones added, links rewritten in one transaction; totals use the current links |
| A village is retired and added again by S14's loader after the links were loaded | The new village has no link and counts under `not_linked` until the next load; the release check lists it |
| Every value is equal | One class; the legend says so |

## Acceptance criteria

- [A] All 31 districts and all 240 taluks can be selected from the map and from the table beside it (240 of 240), from assets whose checksums match the manifest.
- [A] `tools/boundaries/verify` passes before and after the desktop bundle run, and 0 files under `data/boundaries/` change.
- [A] Per cents and shares equal brute-force counts on `overview-10k` (0 differences) for 4 figures at both levels.
- [A] 0 coordinate fields reach the map module or the totals answer (CI check), and no screen draws a point.
- [A] A cell the server answers as `lt5` is drawn hatched and listed as "fewer than 5" in the table (3 of 3 planted cases).
- [A] The synthetic list loads 224 assembly and 28 Lok Sabha constituencies, links every synthetic village, and three planted faults each stop the loader with 0 rows written.
- [A] Totals by assembly constituency on `analytics-1l` equal the brute-force count and answer in under 5 seconds, and a `partial` cell under 5 is `lt5` for a caller without `records`.
- [A] The library assessment scores at least 3 candidates against the 5 criteria and is recorded in desktop-application section 3.
- [A] Screen checklist for Maps and By constituency: five states; identical keys in `en` and `kn` with no hard-coded text; every area and control usable by keyboard and named for screen readers; text contrast at least 4.5 to 1 and every class distinguishable without colour; 200 percent window scaling with nothing clipped.
- [F] On the lower-specified test computer, the state map draws in under 1 second and a district opens in under 0.5 seconds (engineering defaults). Gate G4.
- [F] A native reader checks constituency names in Kannada as shown on the desktop. Gate G4.
- [X] The real constituency list is loaded on live: every village of the real list linked, 224 assembly and 28 Lok Sabha constituencies active, `tools/constituencies/check` 0 problems. Stand-in: the synthetic list on the test environment. Gate G4.
- [A] A constituency load leaves S14's place answers to phones byte-identical, `changed_in` unchanged on every row and the phone's place bundle checksum unchanged, and no scheduled job is added.

## Completion conditions

- The asset sizes and point counts are recorded from the manifest.
- `data/reference/constituencies/README.md` states the expected columns, so the input can be prepared.

## Documentation updates

- `docs/data-dictionary.md`: `constituency`, the two indexes, the filled `area` columns. `docs/contracts/reports-v1.md` and the OpenAPI snapshot: the two dimensions.
- `docs/architecture/desktop-application.md` sections 3 and 8; `data-model.md` sections 2 and 6 (constituency). `docs/architecture/screen-map.md`: the desktop map screens.
- `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S68** reuses the figure picker, classes and the palette for charts. **S70** includes the map and constituency flows in the desktop acceptance and attacks the totals dimensions.
- Stand-ins left: synthetic links (until the real list and D5, G4); the native reader (G4).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: hobli and village maps wait; real links need the real village list |
| OQ-14 | Input with stand-in: the boundary files as supplied |
| OQ-16 | Input with stand-in: Kannada wording and constituency names awaiting review |

## Master plan sections implemented

- Part 22: Detailed maps (district and taluk; areas only); Reports and filters (counts by constituency); Administration (constituency links).
- Part 13: facts about the supplied files, drawn offline from simplified shapes. The plan's table of changes: constituency links loaded with the desktop application. PA-40; ADR-0013; ADR-0044.

## Progress notes

- [ ] 1 Library choice
- [ ] 2 Desktop map assets
- [ ] 3 Map service
- [ ] 4 Figures
- [ ] 5 Classes and legend
- [ ] 6 Map screen
- [ ] 7 Migration and data dictionary
- [ ] 8 Constituency loader
- [ ] 9 Totals by constituency
- [ ] 10 Constituency view
- [ ] 11 Wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): 2026-12-21, planning revalidation (no code): the constituency check runs at load and release time, not nightly; the loader is barred from touching what phones fetch (`changed_in`, place answers, bundle), with a test and a criterion; map figures reuse S63's cache; a retired-and-readded village case added.
