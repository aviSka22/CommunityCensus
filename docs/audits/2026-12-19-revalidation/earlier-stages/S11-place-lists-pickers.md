# S11. Place lists and pickers

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** District, taluk, hobli and village or ward are picked from lists stored in the app in both languages, searched inside the phone's database, and kept in step with the server's versioned area table.

**Why.** Every household must carry a village or ward from the agreed list (objective 1 in Part 1). About 30,000 villages and wards must be searchable on a low-cost phone without holding them in memory (Part 11).

## In scope

- Server `area` table at four levels with codes, Kannada and English names, former names, parent links, and room for shapes and constituency links (filled later).
- A loader script that the technical team runs to load or update place lists; areas are versioned and retired, never removed.
- Lists shipped inside the app and updated by fetching only changes.
- The place step: remembered from the last household; a searchable picker with recent picks on top; a district found by its current or former name.
- Search runs in the phone's database; long lists draw only the rows on screen.
- Sub-community list (the 26 names plus "Other" with the name typed) as reference data.
- The register row carries village, hobli, taluk and district IDs.

## Out of scope

- Boundary shapes and the map (S27). Constituency links (analytics application).
- Choosing the official source: that is decision D5.

## Dependencies

Earlier stages:

- [S08](S08-versioned-form-definitions.md): Versioned form definitions
- [S10](S10-household-member-entry-drafts.md): Household and member entry, drafts and review

Needed from outside the session:

- Decision D5: one official, dated source for hobli, village and ward lists and for Kannada names. Until it is supplied the stage is built and tested with a synthetic list of realistic size.
- The list of 26 sub-community names (D4).

## Areas and files touched

- `server/app/modules/people/areas/**` or `server/app/core/areas/**`, `tools/load-places/**`, `data/reference/places/**`, `apps/mobile/src/screens/collection/place/**`, `apps/mobile/src/storage/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `area` (as sketched in Part 10), `sub_community`. Reference version marker for delta fetch.
- API (proposed): fetch reference changes since a marker.

## Deliverables

- The area table and loader, the bundled list, the place step and picker.
- A synthetic place list of about 30,000 entries for tests.

## Tests required

- Search for a village by Kannada and by English text among 30,000 entries on the reference phone.
- Delta update: add, rename and retire a village on the server; the phone shows the change and old records keep their village.
- A district is found by its former name.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- A village missing from the list: the collector cannot invent one; the stage records how this is reported (see OQ-18 for flagged entries).
- An interrupted list update leaves the previous complete list in use.

## Acceptance criteria

- With 30,000 synthetic places loaded, a village search returns results in under 1 second on the reference phone and memory does not grow with repeated searches.
- A household cannot be saved without a village or ward from the list.
- A renamed or retired village on the server reaches a phone at its next contact without an app release, and earlier records still show the place they were collected in.
- The app download size is recorded; the place data adds no more than a few megabytes.

## Exit conditions

- Real lists are loaded, or the stage is marked IMPLEMENTED with D5 recorded as the only open item.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D5 | gates exit | Source for place lists and Kannada names. No substitute list is to be downloaded. |
| D4 | gates exit | The 26 names. |
| OQ-14 | related | English district and taluk names, codes and two former district names are in `data/boundaries/karnataka_taluks_list.csv`. Kannada names for both are in `data/reference/places/`, awaiting a native reader's check (D5). Two taluks share a name with a district; see the README there. |

## Master plan sections implemented

- Part 7 (step 2, place; core questions). Part 10 (reference data; area sketch). Part 11 (lists and places; place lists size).
- Part 1 (objective 1). Part 18, Stage 2 (place lists and pickers). Part 21 (dependencies).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Server `area` table at four levels with codes, Kannada and English names, former names, parent links, and room for shapes and constituency links (filled later)
- [ ] A loader script that the technical team runs to load or update place lists; areas are versioned and retired, never removed
- [ ] Lists shipped inside the app and updated by fetching only changes
- [ ] The place step
- [ ] Search runs in the phone's database; long lists draw only the rows on screen
- [ ] Sub-community list (the 26 names plus "Other" with the name typed) as reference data
- [ ] The register row carries village, hobli, taluk and district IDs
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
