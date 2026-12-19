# S27. The district and taluk map with assignment

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**BLOCKED.** The Karnataka boundary files are not in the repository. The user will add them. No substitute may be downloaded. Kannada names for districts and taluks (D5) and a decision on the files' terms of use are also needed.

Planned in full; no implementation exists. It returns to PLANNED when the blocker is resolved and recorded in [OPEN-QUESTIONS](../OPEN-QUESTIONS.md). Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Admins and above see Karnataka as 31 districts, tap into the taluks of one district, and open a taluk card from which they assign or invite people. A staffing view and an activity view colour the taluks. A searchable list does everything the map does.

**Why.** Admins and above staff the state from the map (Part 13). It is drawn from shapes stored inside the app, with no map service and no network needed.

Requirement codes delivered here: MA1, MA2.

## In scope

- Load the supplied district and taluk shapes into the `area` table (PostGIS) with their codes.
- Produce simplified shapes in a compact form bundled in the app; the screen never holds more than the 31 districts or the taluks of one district.
- The taluk card: admins, organisations and taluk leaders there, sanchalakas invited and active, households the server holds, records phones last reported as waiting, the last entry.
- From the card: assign or invite an admin, taluk leader or sanchalaka for that taluk (MA2).
- Staffing view: taluks with no admin, no taluk leader or no sanchalakas. Activity view: entries in the last 7 days, quiet 7 to 14 days, quiet more than 14 days, not started.
- The searchable list beside the map.
- Who sees what: owners and super admins the state; an admin their districts; a taluk leader the card for their own taluk only.
- Areas only, never a dot for one household. Counts are the ones last fetched, shown with their time.

## Out of scope

- Hobli, village or constituency maps; population maps (analytics application). Sending an announcement from the card (S40).

## Dependencies

Earlier stages:

- [S26](S26-daily-totals-basic-overview.md): Daily totals and the basic overview

Needed from outside the session:

- The boundary files (31 districts, 240 taluks), supplied by the user into `data/boundaries/`.
- Kannada names for districts and taluks (D5). A decision on the files' terms of use. Acceptance of the list of 240 taluks (OQ-14).

## Areas and files touched

- `data/boundaries/**` (supplied), `tools/boundaries/**`, `apps/mobile/assets/map/**`, `apps/mobile/src/screens/team/map/**`, `server/app/modules/overview/map/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- `area.shape` filled for districts and taluks. No new table.
- API (proposed): staffing and activity figures per taluk for a district; taluk card.

## Deliverables

- The shape loader and simplifier, the bundled shapes, the map screen with both views, the card and the list.

## Tests required

- The map against the list of 240 taluks: every taluk is drawn, tappable and tied to its district.
- Assignment from the card obeys the matrix for every role.
- Drawing with the network off.
- Speed and memory on the reference phone while moving between districts.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- No network: the map draws; counts show their last fetched time.
- A very small taluk cannot be tapped: it is reachable from the list.
- A taluk leader opens the map: sees only their own taluk's card.

## Acceptance criteria

- A super admin assigns a taluk leader from the map on the reference phone, and the map responds within the speed limits.
- All 31 districts and all 240 taluks in the supplied files are drawn and each opens its card (automated check against the files).
- The map draws with aeroplane mode on.
- Staffing and activity colours match the server's figures for a synthetic state (10 taluks checked by hand).
- Every status colour is paired with a pattern, icon or word (not colour alone).

## Exit conditions

- The source, preparer and terms of use of the boundary files are recorded in an ADR.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-14 | blocks start | Boundary files not yet in the repository; terms of use; 240 taluks. |
| D5 | blocks completion | Kannada names for districts and taluks. |
| OQ-04 | unresolved | Whether taluk leaders see the map or only their card. |
| OQ-09 | decide here | How the shapes are drawn and stored in the app. |

## Master plan sections implemented

- Part 13 (the map; facts about the supplied files). Part 11 (pictures and the map; PostGIS).
- Part 3, MA1 and MA2. Part 4 (use the map; assign from the map). Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Load the supplied district and taluk shapes into the `area` table (PostGIS) with their codes
- [ ] Produce simplified shapes in a compact form bundled in the app; the screen never holds more than the 31 districts or the taluks of one district
- [ ] The taluk card
- [ ] From the card: assign or invite an admin, taluk leader or sanchalaka for that taluk (MA2)
- [ ] Staffing view
- [ ] The searchable list beside the map
- [ ] Who sees what
- [ ] Areas only, never a dot for one household. Counts are the ones last fetched, shown with their time
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
