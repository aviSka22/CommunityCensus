# ADR-0036: Areas: fixed IDs, aliases, place search and map drawing

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 7 (the place step), Part 10 (reference data) and Part 13 (the map); D5; OQ-14; settles part of OQ-09
- **Related:** ADR-0013; ADR-0016; ADR-0021; ADR-0032; [data-model.md](../architecture/data-model.md), sections 1, 6 and 7; `data/boundaries/PROVENANCE.md`; S14; S35; S36

## Decision

- Levels: state, district, taluk, hobli, village or ward. The state is a row, so a state-wide assignment points at an area like any other.
- Every area has a fixed UUID. The IDs of the state, the 31 districts and the 240 taluks are committed in `data/reference/places/area-ids.csv`, created in S14. The loader gives hoblis, villages and wards their IDs. The server and the lists bundled in the app use the same IDs.
- Supplied codes (LGD, KGIS) are attributes, never keys.
- `area_alias` rows hold the other names a place is found by: former district names, older English spellings, short forms and Kannada variants. Aliases are searched, never displayed.
- Place search runs on comparison key version 1 (data-model.md, section 7), kept in an indexed column. It looks at both names and the aliases, whatever the app's language. Full-text search is not used.
- The map is drawn with vector paths. A script pre-projects them per district from the supplied light files in `data/boundaries/`. Those files are never edited.
- The map stage fills shapes and codes onto the fixed IDs by matching the name pair, and fails on any mismatch.

## Reason

- In the earlier stage files two stages each loaded the districts and taluks, and nothing made their IDs the same on the server and in the app.
- Two taluks have no LGD code and four have no KGIS code, so a code cannot be the key.
- One former-name field cannot hold an older English name, a short form and a Kannada variant of the same place.
- A full-text tokeniser may split Kannada vowel signs. This was not verified, and an indexed key column needs no tokeniser.
- Paths projected in advance leave the phone only the drawing to do, offline, on a low-cost phone (ADR-0016).

## Rejected

- LGD or KGIS codes as keys. See the second reason.
- IDs made when each environment loads its places. The server, the test copy and the bundled lists would then disagree.
- A single former-name field on each area. See the third reason.
- SQLite's full-text search for the place picker. See the fourth reason.
- A canvas drawing library for the map. Vector paths are enough for 31 districts or the taluks of one district, and the library that draws them is needed for the icons in any case.
- Projecting the boundary files on the phone at each draw, or correcting the supplied files by hand. The first costs time on every draw; the second breaks ADR-0013.

## What follows from it

- Every household row carries its village, hobli, taluk and district IDs, so "inside my area" is an indexed filter in the query.
- A village is searched within its taluk and the hobli is filled in automatically. Every result shows its parent line, because villages share names.
- Hoblis, villages and wards come from the source the owner chooses (D5). Development and test use a synthetic list of realistic size below the real taluks; live lists are loaded by the loader script before the pilot.
- The Kannada names of districts and taluks await a native reader. The boundary files' terms of use, their preparer and a yes to 240 taluks are inputs for gate G2 (OQ-14).
- A hamlet missing from the picker is entered under its main village (OQ-26).
