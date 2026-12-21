# S35. Map data pipeline and area figures

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The supplied boundary files are turned, by scripts that never change them, into two things: shapes and codes on the 31 district and 240 taluk rows of the `area` table, and a compact set of pre-projected shapes bundled in the app. The server answers two questions for the map: the staffing and activity figures of each district and taluk in the caller's area, and the contents of one taluk's card. An automated check proves that all 31 districts and all 240 taluks are present, tied to their districts, in the database and in the bundle.

**Why.** Admins and above staff the state from a map of districts and taluks (Part 13; MA1, MA2). The map is drawn from simplified shapes stored inside the app, with no map service and no network needed to draw it (ADR-0013). The screen itself is S36; this stage gives it data it can trust.

Requirement codes delivered here: MA1 (the data and the bundled shapes), MA2 (the figures and card routes the assignment screen reads).

## Scope

**In scope.**

- `tools/boundaries/verify`: the ten files of `data/boundaries/` match the SHA-256 values in `data/boundaries/PROVENANCE.md`. Run in CI on every change, and first by every other command here.
- `tools/boundaries/load`: fills `shape` and the supplied codes on the district and taluk rows, matched by name pair onto the fixed IDs of S14, and fails on any mismatch. It repairs the invalid Kolar district shape on the way in.
- `tools/boundaries/bundle`: writes the app's map assets from the supplied `_light` files: one state file of 31 districts and one file per district holding its taluks, pre-projected, with size budgets.
- `tools/boundaries/check`: the automated "all 31 districts and 240 taluks" check across the supplied list, the fixed IDs, the database and the bundle.
- Staffing figures per taluk (admins, organisations, taluk leaders, sanchalakas invited and active) and activity figures (households held, waiting as last reported, last entry), worked out on the server with the area limit in the query.
- `GET /v1/map/figures` and `GET /v1/map/taluks/{area_id}/card`.

**Out of scope.**

- The map screen, its two views, the list beside it, the card sheet, assignment and invite from the card: [S36](S36-map-screen-assignment.md).
- Sending an announcement from the card: S55 (this stage's card answer says whether the caller may).
- Hobli, village, ward and constituency shapes; population maps; a dot for a household: not in the first release (Part 13; the desktop application, S67).
- The state outline: nothing in the first release draws or queries it, so it is not loaded.
- Kannada names and aliases of districts and taluks: loaded by S14. The one-page procedure for updating place lists: S46.
- Any change to a file under `data/boundaries/`: never, by any stage.

## Dependencies and inputs

**Earlier stages.**

- [S14](S14-place-lists-pickers.md): the `area` rows for the state, 31 districts and 240 taluks with fixed IDs committed in `data/reference/places/area-ids.csv`; names in both languages; `area_alias`; `server/app/core/areas/`; the bundled places database that gives a name for an area ID on the phone.
- [S34](S34-daily-totals-basic-overview.md): `daily_total` with households, the snapshot figures and the collection-day rule; the refresh time; the `overview` module.

Reached through them (TESTED before this stage starts; not extra dependencies): `assignment`, `organisation` and the actions `map.use` and `map.assign` with their `unit` (S22, S23); `invitation` (S24); member state (S27); the route registry, audit writer and CI (S01, S02); the synthetic generator.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Terms of use of the boundary files, who prepared them, and a yes to 240 as the list of taluks (OQ-14) | The files as supplied. Recorded by the owner in PROVENANCE before gate G2. |
| A native reader's check of the district and taluk names (D5, OQ-16) | The names S14 loaded, marked awaiting review. This stage shows none. |
| A hosted test and live database to load (D14) | The local production-like stack; the hosted run is an [X] runbook step |

## Read first

- `data/boundaries/PROVENANCE.md` in full, and `data/boundaries/README.md`. `data/reference/places/README.md` ("Things a stage must handle").
- `docs/architecture/data-model.md` sections 1 and 6. `docs/architecture/security.md` section 6 (reading "Map for taluk leaders"; PE8).
- `docs/architecture/system-overview.md` sections 4 and 5. `docs/architecture/design-system.md` section 4 (Map).
- ADR-0013 and ADR-0036. Master plan Part 13 (the map; facts about the supplied files) and Part 4 (rows "Use the map", "Assign people from the map").
- Rules: `privacy-and-data.md` (the boundary files), `database.md`, `server-api.md`, `access-audit.md`.

## Implementation activities

1. **`verify`.** Read the checksum table out of PROVENANCE and compare all ten files. Any difference stops with the file's name. Add the CI job.
2. **Migration.** Confirm `area` has `shape`, `lgd_code` and `kgis_code`; add what is missing and the columns below, with the spatial index and the data dictionary.
3. **`load`, reading.** Read `karnataka_districts.geojson` and `karnataka_taluks.geojson` (full resolution) and `karnataka_taluks_list.csv`. Treat every code as text, so `0204` keeps its zero. Blank codes stay null.
4. **`load`, matching.** Districts by `district_name`; taluks by the pair `district_name` and `taluk_name`; both against `area-ids.csv`. A name with no ID, an ID with no shape, or a taluk whose district differs from its parent row stops the run before anything is written.
5. **`load`, writing.** In one transaction with the release login: repair any invalid shape (Kolar district), check each repaired shape is valid and its area moved by less than 0.1 sq km, store every shape as a multi-part polygon in degrees, write the codes and the `source` attribute, and one audit entry. A second run changes nothing.
6. **`bundle`.** Project, reduce and write the assets as described under "The bundle". The output is byte-identical on every run from the same inputs. The assets are committed; CI regenerates them and fails on a difference.
7. **`check`.** The four-way comparison under Tests, as one command used by CI and by the runbook.
8. **Staffing figures**: one query function per taluk set, over `assignment`, `organisation`, `invitation` and member state.
9. **Activity figures**: from `daily_total` (S34), per taluk and per district.
10. **`GET /v1/map/figures`** with its `routes.yaml` entry, OpenAPI snapshot and interface tests.
11. **`GET /v1/map/taluks/{area_id}/card`**, the same way.
12. **Fixture `map-state`** and the tests; the runbook steps; the documents under Documentation updates.

**The bundle** (engineering defaults, ADR-0036).

- Source: the supplied `karnataka_districts_light.geojson` and `karnataka_taluks_light.geojson` only.
- Files: `state.json` with 31 districts; `district/<area_id>.json`, 31 files, each with that district's taluks (4 to 15); `manifest.json` with each file's SHA-256, point count, the tool version, the settings used and the checksums of the two source files.
- An entry holds: `area_id`; `d`, the shape as one SVG path with every part; `label`, a point guaranteed to lie inside the largest part; `bbox`; `parts`. Names are not in the bundle: the phone reads them from the places database by `area_id`.
- Projection, done here so the phone does none: longitude scaled by the cosine of the frame's middle latitude, latitude flipped, the frame scaled so its longer side is 1,000 units, coordinates rounded to one decimal place.
- Reduction: district files use the light shapes as they are. The state file is reduced by a method that keeps shared borders shared, so neighbouring districts still meet.
- Rings under 0.1 sq km are left out of the bundle (this removes the nested shell in Kolar); the tool prints how many.
- Budgets: `state.json` at most 8,000 points and 150 KB; each district file at most 4,200 points and 90 KB; all map assets together at most 1.5 MB. If S36's timings on the reference phone fail, the settings are tightened here; the supplied files are never touched.

## Files and modules

- `tools/boundaries/`: `verify`, `load`, `bundle`, `check`, their tests and a lockfile for the geometry library.
- `apps/mobile/assets/map/`: `state.json`, `district/*.json`, `manifest.json` (generated, committed).
- `server/app/modules/overview/map/`: `staffing.py`, `activity.py`, `routes.py`. `server/migrations/`. `server/tests/overview/map/`.
- `data/reference/permissions/routes.yaml` (two entries). `tools/synthetic/` (fixture `map-state`). `.github/workflows/` (the verify and bundle checks).
- `ops/runbooks/update-place-lists.md`: the "load boundaries" steps (S46 finishes the page).
- `data/boundaries/`: read only. Nothing is written there.

## Database changes

`area` (created in S14; additive changes only):

| Column | Type | Rule |
| --- | --- | --- |
| `shape` | geometry, multi-part polygon, degrees (SRID 4326) | Null until loaded; filled for districts and taluks only. Must be valid. |
| `lgd_code`, `kgis_code` | text | Attributes, never keys. Null where the files are blank: no LGD code for Cheluru and Manchenahalli; no KGIS code for Teradal, Cheluru, Manchenahalli and Arakera. |
| `shape_source` | text | The files' `source` attribute; says which seven taluk shapes were rebuilt or drawn |
| `shape_loaded_at` | timestamp with zone | Set by the loader |

- A spatial (GiST) index on `shape`.
- No new table. Staffing and activity figures are worked out from `assignment`, `organisation`, `invitation`, `member` and `daily_total` when asked; nothing is cached beyond `daily_total`.

Phone database: none. The bundled shapes are read-only assets, not a database.

## API changes

| Route | Action and subject | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/map/figures` | `map.use`; subject `area` from `area_id` | `area_id` (optional): the state row or a district | `server_time`, `refreshed_at`, and `districts[]` for the state or `taluks[]` for a district. With no `area_id`: the state for owners and super admins; the caller's districts for an admin; the caller's own taluks, as `taluks[]`, for a taluk leader. | 401 session codes; 403 `not_allowed`; 404 `not_found` (outside the area or the wrong unit); 422 `bad_area` | A read. No audit. |
| `GET /v1/map/taluks/{area_id}/card` | `map.use`; subject `area` from the path | none | The card, below | 401; 403; 404; 422 `not_a_taluk` | A read. No audit. |

- **A taluk's figures**: `area_id`, `district_id`, `no_admin`, `no_taluk_leader`, `no_sanchalakas`, `staffing_class`, `households`, `waiting_reported`, `last_entry_day`, `activity_class`.
- **Staffing.** `no_admin`: no live admin assignment on the taluk's district or, through an organisation, on the taluk. `no_taluk_leader`: no live taluk leader assignment on the taluk. `no_sanchalakas`: no active sanchalaka with a live assignment on the taluk or one of its hoblis. `staffing_class` is `no_admin`, else `no_taluk_leader`, else `no_sanchalakas`, else `staffed` (engineering default for which gap shows first).
- **Activity.** `last_entry_day` is the newest collection day with a counted household. `activity_class`: `last_7` when it is today or one of the 6 days before; `quiet_7_14` when 7 to 14 days ago; `quiet_over_14` when more; `not_started` when there is none (Part 13).
- **A district's figures**: `area_id`, `taluks_total`, the number of its taluks in each staffing class and each activity class, `households`, `waiting_reported`, `last_entry_day`, `activity_class` (by its own last entry), `staffing_class` (`staffed` when no taluk has a gap, else `gaps`).
- **The card**: the taluk's and district's names in both languages; `admins[]` and `taluk_leaders[]` (`member_id`, `name`, and the organisation's names where one applies; at most 20 each, with the full count); `organisations[]` (`id`, names, the lead's name); `sanchalakas_invited`, `sanchalakas_active`; `households`; `waiting_reported`; `last_entry_day`; `refreshed_at`; and `can`: `assign_admin`, `assign_taluk_leader`, `assign_sanchalaka`, `announce`.
- A `can` flag is true only when the caller holds `map.assign` for this taluk and the invite action for that role (`invite.admin`, `invite.taluk_leader`, `invite.sanchalaka`), or `announcement.send` for `announce`. The flags only decide which buttons S36 shows; the invite and announcement routes check again.
- No answer holds a mobile number, a household, or a figure for an area outside the caller's scope.

## UI and UX

None. The screens that use the bundle and the two routes are built in S36.

## Security and privacy

- Enforce: `map.use` with its unit. Owners and super admins get the state; an admin gets their own districts; a taluk leader gets the figures and card of their own taluks and nothing at district or state level; hobli leaders, sanchalakas and the data team are refused (matrix row "Use the map").
- The area limit is inside the queries. A district or taluk outside the caller's scope answers `not_found`.
- The card names admins, organisations and taluk leaders only. It never carries a number, and never names an owner or super admin as such (PE8).
- The boundary files hold no personal data. The bundle holds shapes and area IDs only.
- The loader runs with the release login by a named technical person; its audit entry (`boundaries.loaded`) holds counts and checksums.
- Log: route, member ID, area ID, status, milliseconds. Never a name.
- The supplied files are never edited, replaced, re-simplified in place or downloaded again. Negative tests use altered copies in a temporary folder.

## Tests

Server tests run against a real PostgreSQL with PostGIS. Fixture `map-state`: the 31 real districts and 240 real taluks, synthetic members and assignments with planted gaps (20 taluks with no admin, 30 with no taluk leader, 40 with no sanchalakas), synthetic households with last entries placed on each side of the 7-day and 14-day boundaries, and 25 taluks not started.

| Test | Level | Expected |
| --- | --- | --- |
| `verify` | Tool | Passes on the repository; a copy with one byte changed is refused by name |
| Matching | Tool, database | Copies with one taluk renamed, one removed and one added each stop the run with 0 rows changed |
| Codes | Database | `kgis_code` of Badami is `0204`; the 2 blank LGD and 4 blank KGIS codes are null; no code column is numeric |
| Shapes | Database | 271 rows have a valid shape; Kolar is valid and its area moved by less than 0.1 sq km; each taluk lies inside its district (less than 0.01 sq km outside); taluk areas of a district sum to the district within 0.1 percent |
| Repeat | Tool | A second `load` reports 0 rows changed |
| `bundle` | Tool | Two runs give identical bytes; 31 district entries and 240 taluk entries; every `d` is non-empty; every `label` lies inside its shape; every budget is met; neighbouring districts in `state.json` leave gaps and overlaps under 0.05 percent of the state's area |
| `check` | Tool, CI | The supplied list, `area-ids.csv`, the database and the bundle agree on 31 districts and 240 district and taluk pairs |
| Staffing | Interface | Flags and classes for all 240 taluks equal manual SQL on `map-state` |
| Activity | Interface | Classes at 6, 7, 14 and 15 days and "not started" are right |
| Scope | Generated (S23) and written | Owner: 31 districts. Admin of 2 districts: 2. Taluk leader: own taluks only; a district request and another taluk's card answer `not_found`. Hobli leader, sanchalaka, data team: `not_allowed`. |
| Card | Interface | Contents equal manual SQL for 10 taluks; `can` flags right for owner, admin, taluk leader; no number in any answer |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A boundary file was changed in the repository | `verify` fails in CI and names the file; nothing is loaded or bundled |
| A taluk name in the files has no fixed ID, or the reverse | The loader stops before writing; the message names the pair |
| A spreadsheet-style reader would drop a leading zero | Codes are read and stored as text; a test holds this |
| The owner supplies new files | They arrive only from the owner, with new checksums recorded in PROVENANCE; a new taluk first gets a fixed ID in S14's file; then `load`, `bundle` and `check` run again |
| The official number of taluks turns out not to be 240 | Nothing changes until the owner supplies files; the open point is tracked under OQ-14 |
| The bundle is over a budget | The tool fails and prints the file; the settings are tightened, never the source |
| The totals refresh is behind | Activity figures carry the older `refreshed_at`; staffing is always current |
| A taluk has no hoblis loaded | Sanchalakas are counted on the taluk itself |

## Acceptance criteria

- [A] `verify` passes on all 10 files and is refused on an altered copy; the CI job runs it on every change.
- [A] After `load`, 31 district rows and 240 taluk rows have a valid shape, and the automated check finds 0 missing and 0 extra against the supplied list and the fixed IDs.
- [A] Three mismatched copies (renamed, removed, added) each stop the loader with 0 rows changed.
- [A] Codes are text with leading zeros kept; exactly 2 taluks have no LGD code and exactly 4 have no KGIS code.
- [A] The Kolar district shape is valid after loading and its area differs from the supplied shape by less than 0.1 sq km; every taluk lies inside its own district.
- [A] `bundle` is repeatable byte for byte, holds 31 and 240 entries with every taluk in exactly one district file, and meets the three budgets.
- [A] Every bundled label point lies inside its shape, and every multi-part shape keeps all its parts of 0.1 sq km or more.
- [A] No command writes under `data/boundaries/`: the checksums are equal before and after the whole test run.
- [A] Staffing flags and classes for all 240 taluks, and activity classes at the 4 boundary cases, equal manual SQL on `map-state`.
- [A] Card contents equal manual SQL for 10 taluks, and no answer of either route contains a mobile number.
- [A] The scope cases pass: 31, 2 and own-taluks-only results; 3 roles refused; the generated permission tests pass for both routes.
- [A] `GET /v1/map/figures` for the state answers within 300 milliseconds at the 95th percentile over 200 calls on `map-state` with 12,000 assignments (engineering default).
- [A] Both routes are in `routes.yaml` and the OpenAPI snapshot, and the contract check passes.
- [X] The loader and `check` are run on the hosted test and live databases by the runbook, and the result is recorded (stand-in now: the local stack).
- [F] The owner records the files' terms of use, who prepared them and a yes to 240 taluks in PROVENANCE (gate G2).

## Completion conditions

- The settings used for the bundle, its point counts and sizes are recorded in Progress notes.
- The seven taluks whose shapes were rebuilt or drawn are visible through `shape_source`, and listed in Progress notes.

## Documentation updates

- `docs/data-dictionary.md`: the `area` columns.
- The OpenAPI snapshot and generated types: two routes.
- `data/boundaries/PROVENANCE.md`: only a line saying which tool reads the files and the date of the first load. Its checksums change only when the owner supplies new files.
- `docs/decisions/0036`: the bundle format, projection and budgets as built. `docs/architecture/data-model.md` section 6 if a detail changes.
- `.claude/rules/privacy-and-data.md` or `ops.md`: the commands `verify`, `load`, `bundle`, `check`.
- `ops/runbooks/update-place-lists.md`: the load steps. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S36** receives the bundle (format above), the two routes, the classes and the `can` flags, and reports timings that may tighten the bundle settings.
- **S40** may use taluk shapes for its "far from the village picked" check. **S43** reruns `check` in the Phase 4 acceptance. **S46** finishes the place-list procedure. **S55** uses `can.announce`.
- Stand-ins left: the files' terms of use, preparer and the 240 confirmation (owner, before G2); names awaiting a native reader (before G2); the hosted load (runbook, G1 for the pilot's taluks if the map build is used there, otherwise G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-14 | Owner decision before gate G2: terms of use, preparer and a yes to 240 taluks. The files as supplied are used until then. |
| D5 | Input with stand-in: district and taluk names are written and await a native reader |
| D14 | Input with stand-in: the local production-like stack |

## Master plan sections implemented

- Part 13: the map's data (31 districts, 240 taluks, the card's contents, the staffing and activity rules, "areas, never a dot for one household", shapes stored inside the app); the facts about the supplied files.
- Part 10: reference areas with codes and shapes. Part 11: PostGIS holds the boundary shapes; map shapes are simplified.
- Part 3: MA1, MA2. Part 4: matrix rows "Use the map" and "Assign people from the map". Part 12: "loading new place lists or boundary files" needs the technical team.
- Part 18, Stage 4: "the map against the list of 240 taluks".

## Progress notes

- [ ] 1 `verify` and its CI job
- [ ] 2 Migration: `area` columns and index
- [ ] 3 `load`: reading
- [ ] 4 `load`: matching
- [ ] 5 `load`: writing, with the Kolar repair
- [ ] 6 `bundle`
- [ ] 7 `check`
- [ ] 8 Staffing figures
- [ ] 9 Activity figures
- [ ] 10 `GET /v1/map/figures`
- [ ] 11 `GET /v1/map/taluks/{area_id}/card`
- [ ] 12 Fixture, tests, runbook steps, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): none yet.
