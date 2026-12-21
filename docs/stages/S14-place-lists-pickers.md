# S14. Place lists and pickers

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The server holds one versioned table of areas: the state, the 31 districts and 240 taluks at fixed IDs with Kannada and English names, and hoblis, villages and wards below them. The app carries the same list as a small read-only database, searched on the phone, and kept in step by fetching only changes. Step 2 of the form is the Place screen: district, taluk, hobli and village or ward, remembered from the last household and changed through a searchable picker.

**Why.** Every household must carry a village or ward from the agreed list, so that counts by taluk, district and state can be trusted (Part 1; Part 7, step 2). About 30,000 villages and wards must be searchable on a low-cost phone without being held in memory (Part 11). Roles, counts and the map all hang on the same area rows (Part 10, reference data).

Requirement codes delivered here: CO3 (the place step). It also supplies the area table that the people, counts and map stages build on (Part 10, reference data).

## Scope

**In scope.**
- Server tables `area` and `area_alias`, and the shared code in `server/app/core/areas/`.
- `data/reference/places/area-ids.csv`: fixed IDs for the state row, the 31 districts and the 240 taluks, made once in this stage and never changed.
- Kannada names from `data/reference/places/`, marked awaiting a native reader. Alias rows: former district names, older spellings, short forms and Kannada variants. Aliases are searched, never displayed.
- A synthetic list of about 30,000 hoblis, villages and wards under the real taluks, for development and test only.
- `tools/load-places`: checks the files, stamps versions, loads the server, builds the app's bundled database. It also defines the file format in which the real lists (D5) will arrive.
- The route that returns place changes since a version, in pages.
- On the phone: the bundled places database, its updater, the search, and the place service other screens use to show a place name.
- The Place screen and the place picker: search rules, the parent line on every result, the hobli filled from the village, recent picks, and the "village missing" helper text (OQ-26).
- The picker behind Change on S13's decline screen.

**Out of scope.**
- Shapes, LGD and KGIS codes on the district and taluk rows, and the repair of the Kolar shape: S35. The map: S36.
- Assembly and Lok Sabha links: the desktop application (S67). The columns exist, empty.
- Assignments that point at areas: S22. Counts by area: S34.
- Moving the place fetch into the check-in: S17. The runbook for updating place lists: S46.
- The sub-community list: S10 (TESTED before this stage starts). Choosing the official source of the lower lists: decision D5, an input.

## Dependencies and inputs

**Earlier stages.**
- [S10](S10-versioned-form-definitions.md): the reference fetch pattern (a marker, pages, an atomic apply, a fetch at app open), the operator-command and `load-base` pattern, and the rule that the register holds codes as received with no foreign key.
- [S12](S12-household-member-entry-review.md): the collection flow and step frame, `lastPlace()`, and S07's fixed place screen mounted as step 2, which this stage replaces.
- [S13](S13-drafts-consent-resume.md): the decline screen, where the place picker built here shows the remembered village with a Change button (PA-12).

Reached through them, not direct dependencies: S08 (projector version 1 and its district lookup for `lives_district`, whose stand-in this stage replaces: PA-42), S02 (`config`, audit writer, route registry, data dictionary check), S04 (searchable picker with recent picks, list row), S06 (the migration runner), S07 (the fixed place list), S11 (`comparisonKey`, in TypeScript and Python).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Official hobli, village and ward lists with Kannada names (D5) | The synthetic list, `synthetic-1`. The live server refuses it. Real lists are loaded by the same tool before G1. |
| A native reader's check of the 271 district and taluk names (D5, OQ-16) | The session-written names, every one marked awaiting review |
| A yes to 240 as the list of taluks, and the files' terms of use (OQ-14) | The files as supplied; only their names are used here |
| The reference phone, for the search timing | A timed query on the CI runner; the [F] row waits |

## Read first

- [data-model.md](../architecture/data-model.md) sections 1, 2, 6, 7 and 8. [sync-protocol.md](../architecture/sync-protocol.md) section 4 (reference data).
- [screen-map.md](../architecture/screen-map.md): Collection. [design-system.md](../architecture/design-system.md) sections 4, 5, 7 and 10. [system-overview.md](../architecture/system-overview.md) sections 4 and 5.
- `data/reference/places/README.md` and `data/boundaries/PROVENANCE.md`, in full. Nothing under `data/boundaries/` is ever edited.
- [ADR-0013](../decisions/0013-map-from-bundled-boundaries.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md).
- `.claude/rules/database.md`, `server-api.md`, `mobile-app.md`, `forms-collection.md`, `privacy-and-data.md`.
- Master plan Part 7 (step 2; core questions), Part 10 (reference data; the area sketch) and Part 11 (lists and places).

## Implementation activities

1. **Fixed IDs.** `tools/load-places make-ids` reads the 240 name pairs of `data/boundaries/karnataka_taluks_list.csv` and writes `area-ids.csv` (columns: `level`, `district_name`, `taluk_name`, `area_id`, `changed_in`) with 272 rows and new random UUIDs. It is run once and committed. A CI check fails if a committed ID differs from the same row on the main branch. The register projector's district lookup for `lives_district` (S08) then reads the 31 district rows of `area-ids.csv` by `district_name`, its stand-in file is removed, and development and test registers are rebuilt (PA-42).
2. **Aliases file.** `data/reference/places/aliases.csv` (`level`, `district_name`, `taluk_name`, `alias`, `kind`, `source`, `changed_in`): the two former district names in both scripts; the Kannada spellings listed in `other_spellings_or_note` (values in Kannada letters only; notes are skipped); the older KGIS spellings read from the boundary files where they differ; short forms and older English names written in the session and marked awaiting review.
3. **Lower list format and the synthetic list.** One CSV per list in `data/reference/places/lower/`: `level` (hobli, village or ward), `district_name`, `taluk_name`, `hobli_name`, `name_en`, `name_kn`, `source_code`, `area_id`, `status`, `changed_in`. `tools/synthetic/places` writes `synthetic-1` from a fixed seed: about 30,000 rows under the real taluks, names in both scripts, IDs derived from the seed.
4. **Migration:** `area`, `area_alias`, their triggers and indexes, two `config` rows; the data dictionary in the same commit.
5. **`core/areas`:** `get`, `children`, `ancestors`, `is_within`, and the name helpers. No module reads the tables directly.
6. **Loader.** `check` (every rule under Tests), `stamp` (gives new rows an ID, sets `changed_in` on added, renamed and retired rows, raises `data/reference/places/VERSION`), `load` (adds and updates rows, retires rows that left the files, never deletes; one audit entry), `load-base` (run by the migration job: the 272 rows and their aliases when `area` is empty).
7. **Route** `GET /v1/reference/places`: registry entry, OpenAPI snapshot, interface tests.
8. **Bundle.** `tools/load-places build-bundle` writes `places.db` from the same files; the app build includes it for its variant's list.
9. **Phone places service.** Copy the bundled file to persistent storage at first run, or when the bundled version is higher than the copy's. `get`, `parentLine`, `children`, `search`, and the updater: pages go to a staging table, then one transaction applies them and moves the version.
10. **Recent picks** in the member's database, written after Save.
11. **Place screen and picker.** Replace S07's fixed screen as step 2. Wire the picker into S13's decline screen.
12. **Earlier test records.** If S07's fixed list used IDs that are in neither file, load those rows as retired on development and test, so earlier records still show a place.
13. **Fetch at app open**, after S10's form fetch. Self-check screen: list ID, version and row count.
14. **Tests, wording, documents.**

## Files and modules

- `data/reference/places/`: `area-ids.csv`, `aliases.csv`, `VERSION`, `lower/` (the real list when supplied; the synthetic list is generated, not committed). `README.md` there gains the file formats.
- `tools/load-places/` (`make_ids`, `check`, `stamp`, `load`, `build_bundle`, tests). `tools/synthetic/places/`.
- `server/app/core/areas/`: `models.py`, `service.py`, `routes.py`, `cli.py`. `server/migrations/`. `server/tests/areas/`.
- `apps/mobile/assets/places/places.db` (generated by `build-bundle`, never hand-edited). `apps/mobile/src/services/places/`: `store.ts`, `search.ts`, `update.ts`, `recent.ts`, tests. `apps/mobile/src/storage/migrations/`. `apps/mobile/src/network/` (one call).
- `apps/mobile/src/screens/collection/place/`: `place-screen`, `place-picker`. `apps/mobile/src/i18n/en.json`, `kn.json`.

## Database changes

**Server.** Neither table allows a delete; tests try with the application login.

| Table | Columns | Rules |
| --- | --- | --- |
| `area` | `id` uuid, primary key; `level` text: `state`, `district`, `taluk`, `hobli`, `village`, `ward`; `parent_id` uuid, null only for the state; `district_id`, `taluk_id`, `hobli_id` uuid, the ancestors, null where they do not apply; `name_kn`, `name_en` text; `key_kn`, `key_en` text (comparison key version 1); `kn_review` text: `awaiting` or `reviewed`; `source_code` text; `lgd_code`, `kgis_code` text; `shape` geometry; `assembly_id`, `lok_sabha_id` uuid; `status` text: `active` or `retired`; `retired_at` timestamp; `synthetic` boolean; `list_id` text; `changed_in` integer | `id`, `level` and `parent_id` never change: a place that moves is retired and added again. UPDATE granted on `name_kn`, `name_en`, `key_kn`, `key_en`, `kn_review`, `source_code`, `status`, `retired_at` and `changed_in` only (the loader's renames, reviews and retirements). Codes, shape and the two links are null here (S35 and later; S35 writes them with the release login). Indexes: `parent_id`; (`level`, `status`); (`taluk_id`, `level`); `changed_in`. |
| `area_alias` | `id` uuid, primary key; `area_id` uuid, references `area`; `alias` text; `alias_key` text; `kind` text: `former_name`, `older_spelling`, `short_form`, `kn_variant`; `status` text; `changed_in` integer | Unique on (`area_id`, `alias_key`). UPDATE granted on `status` and `changed_in` only. Indexes: `alias_key`; `changed_in`. |

- `config`: `places_list_id` (`synthetic-1` on development and test); `places_page_size` 500.
- A ward's parent is its hobli when the source gives one, otherwise its taluk; `hobli_id` may then be null (engineering default until D5 shows the source's shape).
- `household` keeps the village, hobli, taluk and district IDs as received. There is no foreign key to `area`: an unknown ID is stored, never refused.

**Phone.**
- `places.db`, a separate file that holds no personal data and no record. It is not the member's database: a newer bundled copy may replace it. Tables: `place` (`id`, `level`, `parent_id`, `district_id`, `taluk_id`, `hobli_id`, `name_kn`, `name_en`, `status`, `changed_in`); `place_word` (`word_key`, `area_id`, `level`, `taluk_id`, `district_id`, `first_word` 0 or 1, `from_alias` 0 or 1; indexes on (`level`, `taluk_id`, `word_key`) and (`level`, `word_key`)); `place_meta` (`list_id`, `version`); `place_staging`.
- In the member's database, through the S06 runner (phone schema version plus one): `place_recent` (`area_id` text, primary key; `taluk_id` text; `used_at` text).

## API changes

**`GET /v1/reference/places`**. Route class `member`. Not audited: it changes nothing and reads no record. A read needs no repeat key.
- Query: `list_id`; `since` (the phone's list version); `after` (row cursor, optional); `limit` (1 to 1000, default from `config`).
- Answer: `list_id`; `version`; `has_more`; `next_after`; `areas[]`, each with `id`, `level`, `parent_id`, `district_id`, `taluk_id`, `hobli_id`, `name_kn`, `name_en`, `status`, `changed_in`; `aliases[]`, each with `id`, `area_id`, `alias`, `status`, `changed_in`. Only rows with `changed_in` above `since`.
- Errors: 400 `bad_marker`; 409 `list_mismatch` (the phone's list is not this server's; the phone keeps its list); the session codes of S05; 503 `try_later`.

The loader is an operator command, not a route.

## UI and UX

**Place** (screen map: Place; step 2 of 5; works offline).

| State | What shows |
| --- | --- |
| Loading | Shape of the four rows |
| Empty | First household on this phone: four empty rows, each saying "Choose" |
| Offline | Works; the quiet strip |
| Error | "Could not open the place list. Your answers are safe." with Try again |
| Success | Four filled rows and Next |

- Four rows: District, Taluk, Hobli, Village or ward, each with its name in the app's language. They are filled from `lastPlace()`, so most households need only Next. A remembered village that has since been retired is left empty.
- A tap on a row opens the **place picker** for that level. Changing a district clears the levels below it; changing a taluk clears hobli and village.
- **Village or ward** is searched inside the chosen taluk. Choosing one fills the hobli. Recent picks for that taluk, up to five, sit on top. The Hobli row may be tapped first to narrow the village list.
- **Search.** The typed text is turned into the comparison key. Each typed word must begin a word of the Kannada name, the English name or an alias, whatever the app's language. Names that start with the text come first, then the rest, each in name order; at most 50 rows. Retired places are not offered.
- **Every result shows its parent line**: a village with its hobli and taluk, a taluk with "Taluk in" and its district, a district with the word District. The two taluks named like a district are told apart this way.
- A place found by an alias shows its current name only.
- **Village missing.** Under the village list: "Cannot find the village? Choose the main village the hamlet belongs to." There is no typed village.
- Next is blocked, with the reason beside the row, until district, taluk and a village or ward are chosen.
- Wording keys added under `place.*`. Place names come from the places database, not the language files.

## Security and privacy

- The place list holds no personal data. The route returns the same rows to every member.
- Recent picks are place IDs in the member's own encrypted database.
- The loader refuses a synthetic list on an environment marked live, and refuses any list whose rows hold a letter outside the two scripts, digits and plain punctuation.
- The audit entry `places.list_loaded` carries the list ID, the version and row counts, with the named technical person as actor.
- Nothing is downloaded from any outside source, and no file under `data/boundaries/` is written.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Files | `tools/load-places check` in CI | 1 state, 31 districts, 240 taluks; every name pair equals the boundary list; every Kannada name present and in NFC; Shorapur is ಸುರಪುರ; no duplicate ID |
| Fixed IDs | CI comparison with the main branch | No committed ID changes |
| District lookup | pytest on S08's projector | `d01` to `d31` each give the area ID of the district of the same `district_name` in `area-ids.csv`; no stand-in file remains (PA-42) |
| Tables | pytest with the application login | Deletes refused; `id`, `level`, `parent_id` cannot change |
| Loader | pytest on a real PostgreSQL, as the application login: load, then add, rename and retire one village and load again | 3 rows carry the new `changed_in`; nothing is deleted; a second identical load changes nothing; one audit entry per load |
| Live guard | pytest | `synthetic-1` is refused when the environment is live |
| Route | Interface tests: good, bad marker, list mismatch, signed out, 30,000 rows paged with no gap or repeat | As the contract |
| Search | Jest on the built bundle: Kannada text, English text, a second word, a former name ("Bengaluru Rural"), a short form, a ZWNJ variant | The right rows, starts-with first, at most 50; the query plan uses the index |
| Update | Jest and Maestro `place-update`: add, rename and retire on the server | The phone shows all three after one app open; a fetch cut between pages leaves the earlier list in use; an earlier record still shows its retired village |
| Place step | Maestro `place-step` in both languages | Remembered place filled; a village chosen by search fills the hobli; a household cannot pass step 2 or Save without a village |
| Register | Tier 1 harness | The household row carries the four IDs; an unknown village ID is stored and receipted, not refused |
| Screenshot matrix | Emulator | Place and the picker in 2 languages, 2 themes, 3 sizes and 200 percent |
| Size and speed | Build script; Node benchmark on the bundle | `places.db` size recorded; search time recorded |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A village or hamlet is not in the list | The helper text; the collector chooses the main village. Nothing is typed in. |
| A list update is cut half-way | The staging rows are dropped at the next try; the earlier complete list stays in use |
| A village is renamed or retired after records were made | Earlier records keep their ID and still show the place; a retired place is not offered again |
| The phone's list is not the server's list | 409 `list_mismatch`; the phone keeps its list; the self-check screen and the next check-in (S17) show it |
| A list file breaks a rule | Refused by `check` before anything is loaded or bundled |
| The places file is missing or damaged on the phone | It is copied again from the bundled file. No record is touched. |
| Two places share a name | Both are listed, each with its parent line |
| A name was wrong in Kannada | It is corrected in the CSV, stamped, loaded, and reaches phones at their next contact |

## Acceptance criteria

- [A] `area-ids.csv` has exactly 272 rows; after `load-base` the table holds 1 state, 31 districts and 240 taluks with those IDs, each with a Kannada and an English name and the right parent.
- [A] The check fails if any committed ID differs from the main branch.
- [A] With the application login, a delete on `area` or `area_alias` fails, and so does a change of `id`, `level` or `parent_id`.
- [A] After adding, renaming and retiring one village, exactly 3 rows carry the new version, 0 rows are deleted, and a repeated load changes 0 rows.
- [A] The loader refuses the synthetic list on an environment marked live.
- [A] The route returns 30,000 changed rows in pages with no gap and no repeat, and answers `list_mismatch` for another list ID.
- [A] On the 30,000-row bundle, a village search by Kannada text and by English text returns the expected rows, at most 50, with starts-with matches first; the query plan shows an index and no full scan; the query takes under 50 ms (median of 100) on the CI runner.
- [A] "Bengaluru Rural" finds the district Bengaluru North and "Ramanagara" finds Bengaluru South; each shows its current name.
- [A] Every picker result shows its parent line; the taluk Bengaluru North and the district Bengaluru North are shown as different entries.
- [A] Choosing a village fills its hobli, and the saved bytes carry the village, hobli, taluk and district IDs of that village.
- [A] A household cannot pass step 2, and cannot be saved, without a village or ward from the list.
- [A] A renamed and a retired village reach the phone after one app open with no app release; a record made earlier still shows its place; a fetch cut between pages leaves the earlier list in use.
- [A] The picker never mounts more than 30 rows, and `places.db` with the synthetic list is no larger than 6 MB (engineering default for the plan's "a few megabytes"); the size is recorded.
- [A] The route is in the registry as `member` and in the OpenAPI snapshot, with passing tests for good input, bad input and a repeated call.
- [A] Screen checklist for Place and the place picker: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; both work with the network off.
- [F] On the reference phone with 30,000 places, a village search shows results in under 1 second, and memory after 100 searches is within 10 MB of the start (self-check screen).
- [X] The real lists (D5) are checked, stamped, loaded on the hosted environments and bundled, by runbook. Proven now with `synthetic-1` on the local production-like stack.
- [A] Projector version 1 maps each of `lives_district` `d01` to `d31` to the ID that `area-ids.csv` gives that district (31 of 31), and the S08 stand-in district file no longer exists (PA-42).

## Completion conditions

- S07's fixed place list and screen are removed from the build.
- Every one of the 271 Kannada names and every session-written alias is marked awaiting review; none is presented as final.
- The download size before and after the bundle is recorded in Progress notes.

## Documentation updates

- `docs/data-dictionary.md`: `area`, `area_alias`, the tables of `places.db`, `place_recent`. The OpenAPI snapshot: the new route.
- [data-model.md](../architecture/data-model.md) sections 6 and 8: the list ID and version, and the places database tables. [screen-map.md](../architecture/screen-map.md): confirm the Place row.
- `data/reference/places/README.md`: the formats of `area-ids.csv`, `aliases.csv` and the lower lists, and how a name is corrected and stamped.
- `.claude/rules/database.md` and `forms-collection.md`: the loader commands; a place is retired, never deleted; search uses the comparison key.
- `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows; the inputs D5, OQ-14 and OQ-16.

## Handoff

- **S15** reads the household's district from the Place step to choose the location rule. **S17** moves the place fetch into the check-in and reports the list version.
- **S18** shows village names in My entries through the places service. **S22** points assignments at `area` rows and uses `ancestors`. **S23** maps the route to a permission action.
- **S34** counts by the four IDs. **S35** fills shapes and codes onto the fixed IDs by name pair and fails on any mismatch. **S36** draws the map and reuses the search for the list beside it.
- **S46** writes the runbook for updating place lists from these commands. **S49** exports `areas.csv` and `area_aliases.csv`.
- **S29** adds a release-build assertion that a production bundle is not synthetic, once the real list exists.
- Stand-ins left in place: the synthetic lower list (D5, gate G1); names and aliases awaiting a native reader (D5 and OQ-16, gate G1); null codes and shapes (S35).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D5 | Input with stand-in: synthetic hoblis, villages and wards until the official lists arrive; district and taluk names await a native reader. Both before G1. |
| OQ-14 | Input with stand-in: the 240 taluks as supplied; the owner's yes and the terms of use before G2 |
| OQ-26 | Default adopted: helper text for a missing village; a typed hamlet name would be a new form question for D4 |
| OQ-16 | Input with stand-in: Kannada wording of the new screens awaits a native reader before G1 |

## Master plan sections implemented

- Part 7: step 2 (place, remembered from the last household); core question "District, taluk, hobli, village or town ward".
- Part 10: reference data (areas with Kannada and English names, versioned, retired not removed); the area sketch; "every household row carries its village, hobli, taluk and district".
- Part 11: lists and places; place lists shipped in the app; phones fetch only what changed. Part 6: the searchable picker with recent picks.
- Part 3: CO3. Part 18, Stage 2: "place lists and pickers".

## Progress notes

- [ ] 1 Fixed IDs
- [ ] 2 Aliases file
- [ ] 3 Lower list format and the synthetic list
- [ ] 4 Migration
- [ ] 5 `core/areas`
- [ ] 6 Loader
- [ ] 7 Route
- [ ] 8 Bundle
- [ ] 9 Phone places service and updater
- [ ] 10 Recent picks
- [ ] 11 Place screen and picker
- [ ] 12 Earlier test records
- [ ] 13 Fetch at app open and self-check line
- [ ] 14 Tests, wording, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-42): this stage switches S08's district lookup to `area-ids.csv`; one test row and one criterion appended.
