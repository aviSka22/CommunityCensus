# S28. Team tab, organisations and the viewing switch

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A leader's Team tab opens on a landing of three fixed groups ("Waiting for you", "Your area", "People") built from a row registry, so later stages only add rows. Leaders see their members with role and area (S34 adds each member's households counted and the word "Not active"); a member profile with activity opens the lifecycle actions. Nothing shows when a phone was last seen or what it holds (PA-29). Owners and super admins manage organisations, each a name over real people with one named lead, and admins can be invited under one. Owners, super admins and admins switch data viewing on or off for the levels below; with viewing on, a leader reads named household records of their area online, a page at a time, every read logged and nothing stored on the phone. A read bound to a review task follows the task's own row whatever the switch says. A household collected outside the collector's area is accepted, counted, flagged and listed for the leaders of the area it was collected in.

**Why.** All organisational work lives in the Team tab, loaded only for leaders (Part 5). Part 4 gives organisations as admins (PE4) and the viewing switch (PE6); D12 keeps other people's records online only (ADR-0009). Review work must not stall when viewing is off (PA-14, ADR-0026). Part 8's leader's view of last seen and unsent counts was dropped by the owner (PA-29): losses from lost phones are limited by the evening sync, the nudges and the paper tally. CO2 allows entries outside the member's own area. Part 18 accepts Stage 3 only when "a sanchalaka's phone, examined directly, holds only their own records".

Requirement codes delivered here: PE4, PE6, PE9 (the leader's view of a profile), CO2, EN8 (role and area in team lists and profiles).

## Scope

**In scope.**
- Team landing in three groups with a row registry on the phone and `GET /v1/team/waiting` with server count providers; S27's held row moved onto it; the status row slot for S42.
- Members list and Member profile and activity (role, area, photo through S25's `photo_link`, the phone's binding state, leave request, who added the member (PA-37), the activity of S27, Call through `contact_view`).
- Organisations: list, add, rename, name or change the lead, retire when nothing is open under it; the organisation choice on Invite for role admin.
- The `viewing_switch` table and routes; the `viewing_on` condition hook, including a predicate for lists; the Viewing switch screen.
- The `task_bound` condition hook and its task-kind registry, ready for S37, S38 and S40.
- "A record in my area": `GET /v1/records/{household_id}` for browsing or for a task, a member's records list, and a slot for record actions that S38 and S39 fill.
- CO2: `submission.arrival_out_of_area` set at arrival, `household.out_of_area` mapped by the projector, the list and screen "Entries from outside the area".

**Out of scope.**
- Basic counts and the Area overview (where the switch's entry row later sits): S34. Figures per member and the quality marker on these lists: S34, S40. The map and the taluk card: S36.
- Reviews and their task reads: S37, S38, S40. The record actions themselves: S38, S39. Approvals and its row: S33. The status card: S42. The owner lock (PA-45): S41. The reading alarm: S41.
- Lifecycle actions: [S27](S27-member-lifecycle-held-list.md). Searching records by name or field: the desktop application (S62; `records.search`, reserved).

## Dependencies and inputs

**Earlier stages.**
- [S24](S24-invitations-otp-protection.md): the Team tab shell and landing, Invite and its `organisation_id` field, Pending invitations, `own_profile`.
- [S25](S25-onboarding-profile-photo-settings.md): `photo_link`, member names, the photo or initials component in use.
- [S27](S27-member-lifecycle-held-list.md): Member actions and its routes, the activity route, the held list and its "Waiting for you" row, the counted filter, the `member` notice target.

Reached through them: S22 (`organisation` shell, `team.read`, `viewing.set`, `record.read_named`, `organisation.manage`, the five `task.read.*` actions, the condition hooks that answer "not met", `scope_filter`), S23 (generator, oracle, probes for the two conditions, PE8 scan, `contact_view`), S26 (binding state, notices), S19 (step-up, protected-screens list), S08 (projector, `submission` arrival columns), S14 (areas, ancestry, place names).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Real organisations and their leads (D6) | Synthetic organisations in fixture `team-world` |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |
| The reference phone for the 500-member list | The CI emulator; [F] row |

## Read first

- [security.md](../architecture/security.md) section 6 (viewing switch; task-bound reads; PE8), section 9 (every read of a named record), section 10 (reading alarm numbers). ADR-0009, ADR-0026, PA-14.
- [screen-map.md](../architecture/screen-map.md): Tabs, Team. [system-overview.md](../architecture/system-overview.md) sections 2 and 3 (server data in memory only). [design-system.md](../architecture/design-system.md) sections 4, 5, 8, 10.
- [data-model.md](../architecture/data-model.md) sections 2, 3, 5 (out-of-area entries) and 8. [sync-protocol.md](../architecture/sync-protocol.md) section 7 (quality flags never hold).
- Master plan Part 4 (organisations; matrix rows on viewing, named records, team lists), Part 5 (what each role sees), Part 8 (leader's view), Part 13 (team list), Part 12.
- Rules: `access-audit.md`, `server-api.md`, `database.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: `viewing_switch`, the `organisation` and arrival columns, `household.out_of_area` and its index, `config` rows; data dictionary.
2. **Out of area**: at insert, S08's batch sets `arrival_out_of_area` true when no open assignment of the collector covers the household's village; projector version 1 maps it (null maps to false). No hold, no refusal.
3. **`viewing_on` hook** in `core/permissions/conditions.py`: for one subject, and as a SQL predicate for `scope_filter` (rule under Database changes).
4. **`task_bound` hook** and `core/permissions/tasks.py`: `register_task_kind(kind, resolver)`; a request names `task` as `<kind>:<id>`; the resolver returns the task's household IDs and whether the caller is eligible by the task's own row. Unknown kind, wrong record or ineligible caller answers `condition_not_met`. Tests use a test-only kind. Two task reads stand side by side and neither is retired: the routes of S37, S38 and S40 give each task's own view (for example S38's `GET /v1/held/{household_id}`), and `GET /v1/records/{household_id}?task=<kind>:<id>` gives the full record for a task. Both resolve the task through this one registry, which S37, S38 and S40 call with `register_task_kind`.
5. **Team service** `modules/people/team/`: members list query (open assignments whose area lies in the caller's `team.read` scope), member profile, the bound device's binding state. No check-in data is read (PA-29).
6. **Waiting providers**: `register_waiting(key, action, count_fn)`; `held` (S27's query) and `out_of_area` registered here.
7. **Organisations** service and routes.
8. **Viewing switch** service and routes.
9. **Records**: the one-record route, the member's records list, the out-of-area list, the record-actions registry (`register_record_action(key, rule)`), audit of every named read.
10. **Routes**: registry, `routes.yaml`, request builders, OpenAPI snapshot, interface tests; the S23 probes for both conditions now pass in both outcomes.
11. **Phone**: the landing registry (`screens/team/landing/rows.ts`: group, key, action, count key), Members list, Member profile and activity, Organisations, Viewing switch, A record in my area, Entries from outside the area, the organisation choice on Invite; the `member` notice target opens Member profile; protected screens added; load marker extended.
12. Flows, screenshot matrix, documents.

## Files and modules

- `server/app/core/permissions/` (`conditions.py`, `tasks.py`), `server/app/modules/people/team/`, `server/app/modules/people/organisations/`, `server/app/modules/people/viewing/`, `server/app/modules/records/` (`read.py`, `actions.py`, `out_of_area.py`), `server/app/modules/sync/` (arrival flag, projector mapping), `server/migrations/versions/`, `server/tests/team/`, `server/tests/records/`.
- `data/reference/permissions/routes.yaml`, `data/reference/reasons/viewing.yaml`; `server/tests/permissions/requests/`; `tools/synthetic/` (`team-world`).
- `apps/mobile/src/screens/team/` (`landing/`, `members/`, `member/`, `organisations/`, `viewing/`, `records/`, `out-of-area/`), `src/services/team/`, `src/i18n/`.

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `viewing_switch` (new) | `id` uuid; `area_id` uuid (state, district or taluk); `setter_level` text `state` (owners and super admins) or `admin`; `is_on` boolean; `set_by` uuid; `reason_code` text; `set_at` timestamp with zone | Append-only. The current value per (`area_id`, `setter_level`) is the newest row. Index (`area_id`, `setter_level`, `set_at` descending). |
| `organisation` (S22 shell, adds) | `name_key` text (comparison key of the English name); `updated_at`, `updated_by`; `retired_by` | Unique `name_key` where not retired. Lead must hold an open admin assignment under it. UPDATE granted on `name_kn`, `name_en`, `name_key`, `lead_member_id`, `updated_at`, `updated_by`, `retired_at` and `retired_by` only; `retired_at` and `retired_by` are set once. |
| `submission` (adds) | `arrival_out_of_area` boolean, null | Set at insert, never changed (as S08's arrival columns) |
| `household` (adds) | `out_of_area` boolean, default false | Written by the projector only. Partial index (`taluk_id`, `received_at`) where true. |

- **Viewing rule.** Switches set at level `state` apply to admins, taluk leaders, hobli leaders and sanchalakas; switches set at level `admin` apply to taluk leaders, hobli leaders and sanchalakas. For a caller and a household, take the current switches whose area contains the household's village and that apply to the caller's role. Viewing is on only when at least one exists and every one is on (engineering default: least access; an owner's "off" over a district overrides an admin's "on" there). Default, with no rows: off.
- `config`: `team_page` 50, `records_page` 20, `out_of_area_count_days` 30.

Phone database: none. Everything fetched here lives in memory only (ADR-0032).

## API changes

Every route below is in the registry, `routes.yaml`, the OpenAPI snapshot and the generated cases. Writes take `Idempotency-Key` and a step-up proof. Errors include the session codes, 403 `not_allowed`, `condition_not_met`, 404 `not_found` (also outside scope), 422 `bad_cursor`.

| Route | Action, subject | Request | Answer | More errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/team/waiting` | `member`, `own_data.use`; each provider applies its own action through `scope_filter` | none | `rows[]` (`key`, `count`) for the providers whose action the caller holds; `fetched_at` | none | none |
| `GET /v1/members` | `team.read`; list | `area_id`, `state` (`active` default, `switched_off`), `cursor`, `limit` 1 to 50 | `items[]`: `member_id`, `name`, `photo` (`link`, `link_expires_at`) or null, `roles[]` (role, area names, organisation names), `state`, `phone` (`binding_state`), `leave_requested`, `mobile_last4`; `next_cursor` | none | none |
| `GET /v1/members/{id}` | `team.read`; member | none | The item above plus `mobile` (`contact_view`, purpose `call`), `added_by` (name and date, from the used invitation's `invited_by`; null for a member entered by script), `activity` (first page of S27's), `can_read_records` | none | none |
| `GET /v1/members/{id}/records` | `record.read_named` (`viewing_on`); list | `cursor` | `items[]`: `household_id`, `reference`, village name, `collected_on`, `status`, `head_name`; 20 a page | none | `record.list_read` (household IDs) |
| `GET /v1/records/out-of-area` | `team.read`; list | `area_id`, `cursor` | `items[]`: `household_id`, `reference`, village name, collector name and own area names, `collected_on`, `status`; no family name | none | none |
| `GET /v1/records/{household_id}` | `action_by` query `task`: absent gives `record.read_named`; `held`, `duplicate`, `correction`, `correction_apply` give the `task.read.*` action (`verification` is refused here: a verifier sees only S40's call view, the head's name, the village and Call, master plan Part 13); household | `task` (`<kind>:<id>`), optional | Household: reference, status, hold reason, `out_of_area`, place names, collector name, dates, consent, coded and added answers, `mobile_last4`; `persons[]` (name, relation, gender, age or birth year, coded answers); `version`; `can` from the record-actions registry | none | `record.read_named` (household ID; task ID or `browse`) |
| `GET /v1/viewing-switches` | `viewing.set`; list | `area_id` | `items[]`: area, `setter_level`, `is_on`, `set_by` name, `set_at`; `effective` (`on` or `off`) for each level below | none | none |
| `PUT /v1/viewing-switches/{area_id}` | `viewing.set`; area | `is_on`, `reason_code` | The new row and `effective` | 422 `bad_area_level` | `viewing.set` |
| `GET /v1/organisations` | `organisation.manage`; list | `cursor` | `items[]`: `id`, names, lead name, `admin_count`, district names, `retired_at` | none | none |
| `POST /v1/organisations` | `organisation.manage`; none | `name_kn`, `name_en` | The organisation | 409 `name_in_use`; 422 `bad_name` | `organisation.created` |
| `PUT /v1/organisations/{id}` | `organisation.manage`; none | `name_kn`, `name_en`, `lead_member_id` | The organisation | 409 `name_in_use`, `retired`; 422 `lead_not_in_organisation` | `organisation.changed` |
| `POST /v1/organisations/{id}/retire` | `organisation.manage`; none | `reason_code` | The organisation | 409 `has_open_assignments` | `organisation.retired` |

- **Route order.** `GET /v1/records/out-of-area` is declared before `GET /v1/records/{household_id}`, and `{household_id}` is typed as a UUID, so the literal path never reaches the record route.
- **Changed, S24's create.** An `organisation_id` is accepted for role `admin` only (422 `organisation_role_mismatch`) and not for a retired one (409 `retired`).
- A browsing read counts toward the reading alarm (S41); a task-bound read is counted by its task (ADR-0026).

## UI and UX

All Team screens fetch on open and keep answers in memory with their time. N unless stated.

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Team landing | Tab | Shape of rows | Not applicable: People always has Invite | L: last counts with their time | "Could not load. Nothing was changed." with Try again |
| Members list | Landing, People | Shape of rows | "No members here yet" with Invite | Says it needs network | As above |
| Member profile and activity | Members list; notice | Shape | Not applicable | As above | As above |
| Organisations | Landing, People (S) | Shape | "No organisations yet" with Add | As above | As above |
| + Viewing switch | Landing, "Your area" (A and above; S34 moves it onto Area overview) | Shape | Not applicable | As above | "Nothing was changed." |
| + A record in my area | Member profile's records; Entries from outside the area; a review task | Shape of a record | Not applicable | As above; nothing kept | "You cannot see this record" for `condition_not_met`, with why |
| + Entries from outside the area | Landing, "Waiting for you" | Shape | "No entries from outside this area" | As above | As above |

- **Landing.** Rows only for the actions the member holds (generated action table). "Waiting for you": Held records (S27), Entries from outside the area, then rows added by S33 to S40. "Your area": Viewing switch here; overview rows from S34, the map from S36. "People": Members, Invite, Pending invitations, Organisations. Owners and the named super admin get the status row slot (S42).
- **Members list.** Sections by area, names in order; never ordered by any figure. Row: photo or initials, name, role and area, "Asked to leave" where so (S34 adds households counted and "Not active"). Tabs: Active, Paused (the API state `switched_off`; PA-52). Windowed rendering.
- **Member profile and activity.** Photo, name, roles and areas, organisation, the phone's binding state in words, "Added by {name} on {date}" (PA-37) and, where a leader approved the addition, "Approved by {name}" (PA-53), Call (only where a number is returned), Actions (S27's Member actions, each done by one leader in one step, PA-44; the words are "Pause access" and "Restore", the state reads "Paused", PA-52), "Records collected" only when `can_read_records`, and the activity list in words.
- **Viewing switch.** For each area the member may set: the current switch, who set it and when, what lower levels see, and an On or Off choice through the risky-action sheet with a reason.
- **A record in my area.** Review rows of S04; a top line "Read online. Not kept on this phone. This read is logged."; the action buttons the `can` map allows. Protected from screenshots. **Organisations**: add or rename in a sheet; lead chosen from the organisation's admins. **Invite**: an Organisation choice appears for role admin.
- Keys under `team.landing.*`, `members.*`, `member.*`, `organisations.*`, `viewing.*`, `records.*`, `outOfArea.*`.

## Security and privacy

- Enforce on the server: area scope inside every query; `viewing_on` as a predicate in list queries; task reads only through the registry; PE8 through `contact_view`; photos only through `photo_link` after the route's own check.
- Other people's records never reach the phone's disk: no table, cache or file holds them; screens drop them on leaving. A test opens the database files after browsing.
- Audit every named read (one entry a record, or one a page of the list, with IDs), each switch change and each organisation change. Never log names, numbers or answers.
- Organisations have no sign-in; every action under one is traced to a real member (Part 4).

## Tests

Fixture `team-world`: the permission world; 2 organisations with admins; 500 members in one district; 40 households per taluk, 6 out of area; switches unset.

| What | How | Expected |
| --- | --- | --- |
| Generated cases | S23 generator, 12 routes; the `viewing_on` and `task_bound` probes | 0 differences; both conditions give both outcomes |
| Viewing rule | pytest, 8 cases | No rows: off; state on: admins and below on; admin off below a state on: taluk leaders off; owner off over admin on: off; levels above the setter unaffected; data team unaffected |
| Reads | Interface | Viewing off: 0 of 20 reads by a taluk leader succeed; on: 20 succeed with 20 audit rows; a task read with viewing off returns only the task's records |
| Phone holds only its own | Two emulators; open both encrypted files with the test key hook | After a leader browses 20 records, the sanchalaka's file holds only their own records and the leader's file holds none of the 20 |
| Out of area | pytest and emulator | Accepted, Active, counted, flagged; listed for leaders of the collection area, not of the collector's own taluk; the path `out-of-area` reaches the list, never the record route, and a household ID that is not a UUID answers 422 |
| Members list | Interface and Jest | Scope by area; no field about when a phone was seen or what it holds; never sorted by a figure; at most 20 rows drawn for 500 |
| Organisations | Interface | Create, rename, lead must be its admin, retire refused with open assignments; Invite rejects an organisation for a taluk leader |
| PE8 | S23 scan | 0 owner or super admin numbers in any answer to a lower role |
| Load marker | Maestro, release build | A sanchalaka's session evaluates no module under `screens/team/` |
| Screens | Maestro `team-landing-by-role`, `viewing-switch`, `browse-record`, `organisation-add`, `replace-taluk-leader` (with S27); screenshot matrix | Flows pass; states captured |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A leader browses with no network | A plain "needs network" line; nothing is shown from the phone |
| An organisation's lead leaves | Another of its admins is named lead; the organisation and its members are untouched |
| Viewing is switched off while a record is open | The next read is refused; the screen says why |
| A review task is closed while its record is open | The next read is refused `condition_not_met` |
| A member collects in a neighbouring taluk | Accepted and counted; the neighbouring taluk's leaders see it flagged |
| A leader reads unusually many records | Every read is logged; S41's alarm uses these entries |

## Acceptance criteria

- [A] A sanchalaka's phone, examined directly after a leader browsed 20 records, holds only that sanchalaka's own records, and the leader's phone holds none of the 20.
- [A] With viewing off, 0 of 20 reads of named records by a taluk leader succeed; with it on, 20 succeed and 20 audit entries exist.
- [A] The 8 viewing-rule cases pass, and a task-bound read with viewing off returns only the records in that task, each logged with the task ID.
- [A] A household collected outside the collector's area is accepted, Active, counted and flagged, and appears on the out-of-area list of the collection area's leaders only.
- [A] The members list shows, for each member, role and area and the phone's binding state, carries 0 fields about when a phone was seen or what it holds (PA-29), and draws at most 20 rows of a 500-member list.
- [A] An organisation appears under its own name, its lead is one of its admins, and every action under it has a real member as actor in the audit trail.
- [A] Generated cases for the 12 routes show 0 differences, and the PE8 scan finds 0 protected numbers.
- [A] In a sanchalaka's session the Team load marker stays unset; the tab shows for 5 of 7 roles.
- [A] Screen checklist for Team landing, Members list, Member profile and activity, Organisations, Viewing switch, A record in my area and Entries from outside the area: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [F] A list of 500 members scrolls smoothly on the reference phone.
- [A] Member profile shows who added the member and when, taken from the used invitation, for 3 of 3 fixture members, with who approved for the one a sanchalaka added (PA-53), and shows none for a member entered by script (PA-37).

## Completion conditions

- Every row of the Part 4 matrix and of "A member's life in the system" has a stage in Progress notes, as S23's completion list gives, with S27 and this stage filled in.
- No code writes another member's record to the phone (a CI search over `apps/mobile/src/storage/` callers).

## Documentation updates

- `docs/data-dictionary.md`: `viewing_switch`, the added columns, `config` rows. OpenAPI snapshot: 12 routes and S24's changed field.
- [screen-map.md](../architecture/screen-map.md): the Team rows built here, Entries from outside the area added. [security.md](../architecture/security.md) section 6: the viewing rule as built. [data-model.md](../architecture/data-model.md) section 5: the out-of-area flag.
- `.claude/rules/access-audit.md`: `register_task_kind`, `register_waiting`, `register_record_action`. `mobile-app.md`: the landing row registry. `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S31** accepts Phase 3 with these screens. **S33** adds the Approvals row and uses member names in requests. **S34** adds figures to members answers, the overview rows and moves the switch's entry. **S36** adds the map row and reads members for assignment.
- **S37, S38, S40** register task kinds (`register_task_kind`, used by their own task routes and by `?task=` here) and waiting rows (`register_waiting`); **S38, S39** register record actions (`register_record_action`: Request correction; Propose withdrawal, Log a family's request). **S40** adds `needs_a_look`, `look_reasons[]`, `checked_at`. **S41** builds the reading alarm on `record.read_named`. **S42** fills the status row.
- Stand-ins left: synthetic organisations (D6, G1); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D12 | Default adopted: other people's records are read online only |
| D11 | Default adopted: an organisation's admin holds a district, or a taluk under the organisation |
| D6 | Input with stand-in: synthetic organisations and leads |
| OQ-16 | Input with stand-in: Kannada awaiting a native reader |

## Master plan sections implemented

- Part 4: organisations; matrix rows "Invite admins, add organisations" (organisations), "Switch data viewing on or off below", "Read named household records, online and logged", "See team lists" (the lists; the marker is S40). Part 5: the Team tab and its screens. Part 8: the leader's view. Part 13: team list. Part 12: organisations in the Team tab.
- Part 3: PE4, PE6, PE9, CO2, EN8. Part 18, Stage 3: organisations; Home and Team by role; team lists; the viewing switch; "a sanchalaka's phone, examined directly, holds only their own records".

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Out-of-area flag at arrival and in the projector
- [ ] 3 `viewing_on` hook and list predicate
- [ ] 4 `task_bound` hook and task registry
- [ ] 5 Team service
- [ ] 6 Waiting providers
- [ ] 7 Organisations
- [ ] 8 Viewing switch
- [ ] 9 Records routes and record-actions registry
- [ ] 10 Routes, builders, interface tests
- [ ] 11 Phone screens and registries
- [ ] 12 Flows, screenshot matrix, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): the profile shows who approved a helper. One criterion rewritten in place.
- 2026-12-22: sign-off review (PA-52): "Pause access", "Restore" and "Paused" replace "Switched off" on screen.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): profile actions done by one leader; the owner lock named as S41's.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the members list and profile carry no last seen, waiting, not-seen or quiet fields; S17 is no longer a dependency (PA-29). Criterion 5 rewritten in place.
- 2026-12-21: updated for PA-37, PA-38 (owner's decisions of 2026-12-21): profile shows who added the member; actions follow requests.
