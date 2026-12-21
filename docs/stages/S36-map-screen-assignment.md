# S36. The district and taluk map screen, with assignment

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Owners and super admins open a map of Karnataka's 31 districts; an admin opens their own districts. A tap on a district shows its taluks on the same screen with a breadcrumb; a tap on a taluk opens its card as a bottom sheet. A staffing view and an activity view colour each area with a pattern as well as a colour, explained by a legend and in words. A searchable list beside the map does everything the map does. From the card an authorised leader assigns an existing member, or invites a new number, as admin, taluk leader or sanchalaka for that taluk. Taluk leaders get the card of their own taluks from the Team landing, without the map. The shapes come from the bundle inside the app and draw with no network; figures are the last fetched, shown with their time. First draw under 1 second, district to taluks under a third of a second, card under 1 second on the reference phone.

**Why.** Admins and above staff the state from a map (Part 13; MA1). From a district or taluk an authorised person assigns admins, leaders and sanchalakas (MA2). The map is drawn from simplified shapes stored inside the app, with no map service and no network (ADR-0013, ADR-0036), and must stay light on a low-cost phone (Part 13; ADR-0016). Part 18, Stage 4: "A super admin assigns a taluk leader from the map on the reference phone, and the map responds within the speed limits."

Requirement codes delivered here: MA1 (the screen, both views), MA2 (assignment from the card).

## Scope

**In scope.**
- The map screen: state view (31 districts) and district view (that district's taluks) on one screen with a breadcrumb; Staffing and Activity views; legend with patterns; the "Map" row in the Team landing's "Your area" group for admins and above.
- Drawing the S35 bundle with `react-native-svg` paths through S04's map component: one path per area holding every part; the district file loaded only when that district opens; never more than 31 districts or one district's taluks on screen.
- The searchable list beside the map: the same areas, classes in words, the same taps; search by S14's place search limited to districts and taluks in the caller's scope.
- The taluk card as a bottom sheet from S35's card route; Assign (an existing member, through S27's assign route) and Invite (S24's Invite with role and area filled; the organisation choice of S28 for an admin).
- Role scoping as S35 answers it: state for owners and super admins; own districts for admins (one district opens straight on it); own taluks' cards for taluk leaders through a "Your taluk" row; nothing for hobli leaders, sanchalakas and the data team.
- Offline: shapes always draw; figures held in memory with their time; after a restart with no network the areas show a neutral pattern and "Figures need network".
- Three map timings on the self-check screen; the assets' load and parse kept off the first frame.

**Out of scope.**
- The bundle, the two figure routes, staffing and activity rules, the "240 taluks" check: built in [S35](S35-map-data-area-figures.md). If a timing fails, S35's bundle settings are tightened there.
- Sending an announcement from the card: S55 (it adds the button behind `can.announce`).
- Zoom and pan, hoblis, villages, constituencies, household dots, population colouring: not in the first release (Part 13).
- Basic counts screens: S34. Members list and Member actions: [S28](S28-team-tab-organisations-viewing-switch.md), S27.

## Dependencies and inputs

**Earlier stages.**
- [S28](S28-team-tab-organisations-viewing-switch.md): the Team landing row registry ("Your area" group), `GET /v1/members` for the member picker, the organisation choice on Invite, Member profile as the target of a name on the card.
- [S35](S35-map-data-area-figures.md): `apps/mobile/assets/map/` (`state.json`, `district/<area_id>.json`, `manifest.json`), `GET /v1/map/figures`, `GET /v1/map/taluks/{area_id}/card`, the staffing and activity classes, the `can` flags.

Reached through them (TESTED before this stage starts; not extra dependencies): S27's `POST /v1/members/{id}/assignments` and its codes; S24's Invite screen and create route; S22's `map.use` and `map.assign` with `unit`; S14's places database, names by area ID and search; S04's map shapes component, legend, bottom sheet, list row, chips, figure with its refresh time, screenshot harness; S34's in-memory fetch pattern; S19's risky-action sheet and step-up; S09's self-check screen; S31's demonstration admin on test.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The reference phone, for the three timings | The CI emulator records them as a trend; the limits are [F] rows |
| A native reader's check of district and taluk names on the map (D5, OQ-16) | Names from S14, marked awaiting review |
| Terms of use, preparer and a yes to 240 taluks (OQ-14) | The files as supplied; the owner's record in PROVENANCE before G2 (S35's [F] row) |
| Kannada wording of the screen (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [screen-map.md](../architecture/screen-map.md): Team ("The map", "Taluk card"). [design-system.md](../architecture/design-system.md) sections 1 (patterns as well as colours), 3, 4 (Map), 5, 8 (three steps; breadcrumb; bottom sheet), 9, 10.
- [system-overview.md](../architecture/system-overview.md) sections 2 and 3 (server data in memory only). [security.md](../architecture/security.md) section 6 (reading "Map for taluk leaders").
- ADR-0013, ADR-0016, ADR-0032, ADR-0036. [S35](S35-map-data-area-figures.md) "The bundle" and API changes.
- Master plan Part 13 (the map), Part 4 (rows "Use the map", "Assign people from the map"), Part 11 (speed limits), Part 12 (assign in the Team tab and the map).
- Rules: `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. **Map service** `src/services/map/`: `loadState()` and `loadDistrict(areaId)` read the bundled JSON, verify each file's SHA-256 against `manifest.json` once per install, and keep the state file and the last district parsed in memory; names by `area_id` from the places service; figures fetched from S35's routes and kept in memory with `refreshed_at`.
2. **Class styles**: one table from each staffing class (`no_admin`, `no_taluk_leader`, `no_sanchalakas`, `staffed`, district `gaps`) and activity class (`last_7`, `quiet_7_14`, `quiet_over_14`, `not_started`), and "no figures yet", to a colour job, a pattern from S04's legend set, an icon and a wording key. A test fails if a class lacks any of the four.
3. **Map screen** `screens/team/map/`: breadcrumb, view chips, the shapes, the legend, the list; state view and district view switch in place without a new route; a district outside the caller's scope is drawn in the neutral "not your area" pattern and does not respond.
4. **Hit and accessibility**: each area is one pressable path with a spoken name ("Mandya district. 3 taluks have no taluk leader."); taps on any part of a multi-part shape select the area; the list rows carry the same names and actions.
5. **List beside the map**: on a narrow screen the list sits under the map; on a window 600 wide or more (engineering default) it sits beside the map, in a two-pane layout added here, built from S04's tokens. This is Part 13's "searchable list beside the map", not the tablet-specific layouts deferred as X03. S04's `AdaptiveColumn` is a single centred column and gives no second pane. A "Find a district or taluk" field over S14's search, limited to the areas shown at this level and in scope; rows in name order, never ordered by a figure.
6. **Taluk card sheet**: names first from the places database, figures from the card route; lines and buttons as under UI and UX; a name opens Member profile (S28).
7. **Assign** flow: role from the card button; "Someone already a member" opens a picker over `GET /v1/members` for the caller's scope, then the risky-action sheet and S27's assign route; "Invite a new number" opens S24's Invite with role and area filled. On success the card fetches again.
8. **Taluk leaders**: a "Your taluk" row in "Your area"; one taluk opens its card directly, several show a short list.
9. **Offline and errors**: as the UI table; no figure is written to disk.
10. **Timings**: marks for open-to-shapes, district tap to taluks drawn, taluk tap to card names shown, and card figures shown; three lines on the self-check screen; a CI emulator job records them per run.
11. Wording, flows, screenshot matrix, screen map, documents.

## Files and modules

- `apps/mobile/src/services/map/` (`bundle.ts`, `figures.ts`, `classes.ts`, tests), `apps/mobile/src/screens/team/map/` (`MapScreen.tsx`, `TalukCard.tsx`, `AreaList.tsx`, `assign/`), `apps/mobile/src/screens/team/landing/rows.ts` (two rows), `apps/mobile/src/dev/self-check/` (map timings), `apps/mobile/src/i18n/en.json`, `kn.json`.
- Maestro flows `map-assign-taluk-leader`, `map-invite-sanchalaka`, `map-admin-scope`, `taluk-leader-card`, `map-offline`; Jest fixtures from the real bundle.
- No server file changes.

## Database changes

None on the server. Phone database: none. The bundle is a read-only asset; figures and cards live in memory only.

## API changes

None. The screen uses S35's `GET /v1/map/figures` and `GET /v1/map/taluks/{area_id}/card`, S28's `GET /v1/members`, S27's `POST /v1/members/{id}/assignments` (with `Idempotency-Key`; step-up only when the role is taluk leader or higher, PA-36) and S24's `POST /v1/invitations`. Their contracts are unchanged; their request builders and generated cases come from the stages that built the routes (S24, S27, S28, S35) and S23's generator.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| The map (A and above) | Team landing, "Your area", Map | Shapes draw at once; figures show a shape until fetched | Not applicable: every area is drawn; with no figures the legend says "No figures yet" | L: draws; last figures with their time; after a restart, neutral pattern and "Figures need network" | "Could not fetch the figures. The map still works." with Try again |
| + Taluk card (bottom sheet) | Map; the list; "Your taluk" for taluk leaders | Names at once; shapes of the lines | Lines read "None yet" where a list is empty | L: last card with its time; buttons say they need network | As above |
| Assign or invite from the card | Card buttons | Picker shape | "No members in your area yet" with Invite | N: says so | The server's sentence; nothing changed |

- **Breadcrumb**: "Karnataka" or "Karnataka > Mandya"; Back from a district returns to the state view on the same screen. The rule of three steps holds: Team, Map, card.
- **Views**: two chips, Staffing and Activity. Staffing words: "No admin", "No taluk leader", "No sanchalakas", "Staffed". Activity words: "Entries in the last 7 days", "Quiet 7 to 14 days", "Quiet more than 14 days", "Not started". The legend shows each pattern with its words and the figures' time.
- **Card**: taluk and district names; admins (with organisation names), organisations with their leads, taluk leaders, each list up to 20 with "and 6 more"; "Sanchalakas: 12 invited, 9 active"; "Households counted"; "Waiting on phones, as last reported" apart from the count; "Last entry on 12 March"; refreshed time. Buttons, only where `can` allows: Assign an admin, Assign a taluk leader, Assign a sanchalaka. No mobile number appears anywhere on the map or card.
- **Assign**: "Someone already a member" or "Invite a new number". The member picker shows name, role and area; the sheet says "{name} will be taluk leader of {taluk}" and asks "Confirm it is you" only for taluk leader and above; adding a sanchalaka or hobli leader asks for no passcode (PA-36).
- Keys under `map.*`, `mapLegend.*`, `talukCard.*`, `assign.*`, `selfCheck.map.*`.

## Security and privacy

- The server decides scope and every assignment; the screen only hides what S35's answers and `can` flags rule out. A taluk leader's app never requests the state or a district.
- The map shows areas, never a household. Figures and names fetched here are never written to disk.
- Assignments of taluk leader and above need the step-up proof; sanchalaka and hobli leader assignments need none (PA-36). All are audited by S27's route. Nothing new is logged on the phone beyond the timings, which hold no names.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Bundle parity | Jest on the real assets | 31 districts selectable on the state view; the 31 district files give 240 taluks, each selectable from the map and from the list (240 of 240) |
| Screen limit | Jest | The state view mounts 31 area paths; a district view mounts exactly its taluks (at most 15); never both |
| Multi-part shapes | Jest | A tap on each part of every multi-part taluk selects that taluk |
| Classes | Jest | Every class and "no figures" has a colour job, a pattern, an icon and words; no two classes in one view share a pattern |
| List does what the map does | Jest, walking both | For every area, the actions reachable from the list equal those from the map |
| Two panes | Jest at window widths 412 and 800 | At 412 the list sits under the map; at 800 it sits beside it |
| Role scoping | Maestro `map-admin-scope`, `taluk-leader-card` | Owner: 31 districts; admin of 2 districts: 2 respond; admin of 1: opens on it; taluk leader: no Map row, own card only; hobli leader, sanchalaka, data team: no Map row |
| Assign | Maestro `map-assign-taluk-leader` (super admin), `map-invite-sanchalaka` (admin) | The new taluk leader shows on the card after the refetch; Invite opens with role and area filled |
| Offline | Maestro `map-offline`, aeroplane mode | Shapes draw; figures keep their time; after a restart "Figures need network"; card buttons say they need network |
| Timings | Emulator job, each CI run | Three timings recorded; a run over twice the limit is flagged as a warning |
| Screens | Screenshot matrix; accessibility script | The checklist of design-system section 10 |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| No network | The map draws; figures show their time or "Figures need network"; assigning waits |
| A small taluk is hard to tap | The list beside the map does the same |
| The bundle file is damaged | The checksum fails; the list still works from the places database; the error is reported in diagnostics |
| A timing fails on the reference phone | S35 tightens the bundle settings; the supplied files are never touched |
| The member already holds the role | S27 answers `already_has_assignment`; the sheet says so |
| A colour-blind leader reads the map | Patterns and words carry every class |

## Acceptance criteria

- [A] All 31 districts and all 240 taluks can be selected from the map and from the list, and each taluk opens its card (240 of 240, Jest on the real bundle).
- [A] The state view never mounts more than 31 area paths and a district view never more than its own taluks.
- [A] Every staffing and activity class has a pattern, an icon and words besides its colour, and no two classes in one view share a pattern.
- [A] On the emulator, a super admin goes from the state to a taluk card and assigns an existing member as taluk leader in one flow, and the card then names that leader.
- [A] Role scoping: owners see 31 districts, an admin only their own, a taluk leader only their own taluk's card with no map, and hobli leaders, sanchalakas and the data team see no map row (7 of 7 roles).
- [A] With aeroplane mode on, the map draws in both views and the card shows the last figures with their time.
- [A] The three timings are recorded on the self-check screen and by the CI emulator job.
- [A] Screen checklist for the map, the taluk card and the assign sheet: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [F] On the reference phone the first draw takes under 1 second, district to taluks under 0.33 seconds, and a taluk card under 1 second.
- [F] A super admin assigns a taluk leader from the map on the reference phone, and the map responds within those limits.
- [F] A native reader checks the district and taluk names as they appear on the map and the card (before G2).
- [A] Assigning or inviting a sanchalaka or hobli leader from the card asks for no step-up (0 prompts, 2 of 2), and assigning a taluk leader without a step-up proof is refused (PA-36).

## Completion conditions

- The emulator timings and, when run, the reference phone timings are recorded in Progress notes, with the bundle sizes from S35's manifest.
- The screen map's rows for the map and the taluk card say "draws offline" and name this stage.

## Documentation updates

- [screen-map.md](../architecture/screen-map.md): The map, Taluk card, the assign sheet; "Your taluk" as the taluk leaders' entry.
- `.claude/rules/mobile-app.md`: the map service; figures never on disk. `.claude/rules/ui-i18n.md`: class styles table as the one source of map patterns.
- `docs/decisions/0036`: the timings measured, if the bundle settings changed. `docs/FIELD-VERIFICATION.md`: the three [F] rows.

## Handoff

- **S43** includes the map flows in the Phase 4 acceptance and reruns S35's check. **S50** describes the map in the administrators' guide. **S53** adds the map timings to the device protocol.
- **S55** adds "Send an announcement" to the card behind `can.announce`. **S51** reruns the figures routes under load.
- Stand-ins left: reference phone timings (G2); Kannada names awaiting a native reader (G2); boundary files' terms and the 240 confirmation (OQ-14, G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-14 | Owner decision before gate G2: terms of use, preparer and a yes to 240 taluks; the files as supplied until then |
| D5 | Input with stand-in: district and taluk names written, awaiting a native reader |
| OQ-16 | Input with stand-in: Kannada wording of the screen awaiting review |
| D11 | Default adopted: admins see and staff their districts; an organisation's admin may hold a taluk |

## Master plan sections implemented

- Part 13: the map (31 districts, a tap shows taluks, a tap opens the card; assign or invite from the card; staffing and activity views; the searchable list beside it; who sees what; areas only; drawn offline from shapes in the app; never more than one level on screen).
- Part 4: matrix rows "Use the map" and "Assign people from the map". Part 12: invite and assign in the Team tab and the map. Part 3: MA1, MA2.
- Part 18, Stage 4: "the district and taluk map in the app, with staffing and activity views and assignment from the taluk card"; "the map against the list of 240 taluks, on the reference phone"; the super admin acceptance line.

## Progress notes

- [ ] 1 Map service: bundle, checksums, figures in memory
- [ ] 2 Class styles
- [ ] 3 Map screen: breadcrumb, views, shapes, legend
- [ ] 4 Hit testing and spoken names
- [ ] 5 List beside the map and search
- [ ] 6 Taluk card sheet
- [ ] 7 Assign and invite from the card
- [ ] 8 Taluk leaders' entry
- [ ] 9 Offline and errors
- [ ] 10 Timings and the emulator job
- [ ] 11 Wording, flows, screenshot matrix, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): none yet.
- 2026-12-21: updated for PA-36 (owner's decision of 2026-12-21): no step-up when the map adds a sanchalaka or hobli leader.
