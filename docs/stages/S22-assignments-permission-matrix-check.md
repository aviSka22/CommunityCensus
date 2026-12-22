# S22. Assignments, the permission matrix and the one check

Phase 3: People, roles and access, then the pilot (master plan Stage 3). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every member holds one or more assignments, each one role over one area. The permission matrix of Part 4 exists as two data files. One check, closed by default, reads them and decides every request by role, area and action, with the area limit inside the database query.

**Why.** Access is decided by role and area only, not by who invited whom, and the server checks both on every request; hiding a screen is never the protection (Part 4; Part 9, server rules layer). The permission tests of Part 16 (test 3) can be generated only if the matrix is data.

Requirement codes delivered here: PE1, PE2, PE7 (the check itself; it is proved on every route in S23).

## Scope

**In scope.**

- The seven roles of Part 4 and the `assignment` table. The `organisation` table as a shell.
- `data/reference/permissions/actions.yaml` and `routes.yaml`: every row of the Part 4 matrix; the readings and derived rows of security.md section 6; the task-bound read actions (PA-14); the cell changed by PA-37, marked with its PA; the actions reserved for the desktop application, switched off.
- The one check in `server/app/core/permissions/`: who is calling, what scope the action gives them, the conditions, the query filter, refusals with an audit entry.
- A fourth route class, `role`, in the route registry of S02. A `role` route names an action.
- `GET /v1/me/assignments`.
- Scripts for the technical team: set up the first owners; give an assignment to a member entered by script.
- A generated copy of the action table for the app, so no screen hard-codes what a role may do.
- The synthetic "permission world" fixture that S23 and every later stage test against.

**Out of scope.**

- Mapping the routes that already exist, the generated route tests and the response scan: [S23](S23-permission-retrofit-generated-tests.md).
- Invitations: [S24](S24-invitations-otp-protection.md). Lifecycle actions: [S27](S27-member-lifecycle-held-list.md).
- Managing organisations and the viewing switch's storage and routes: [S28](S28-team-tab-organisations-viewing-switch.md).
- The approvals mechanism (who asks, who confirms, expiry): [S33](S33-approvals-audit-trail.md). The owner lock (PA-45): [S41](S41-owner-alerts-digest-push-freeze.md).

## Dependencies and inputs

**Earlier stages.**

- [S05](S05-welcome-otp-sessions.md): `member`, `device` and `session`; the session read on every request (member state, phone binding) and its answers `session_expired`, `member_switched_off`, `phone_replaced`, `phone_lost`, `frozen`; the script that enters members.
- [S14](S14-place-lists-pickers.md): the `area` table with the State row, 31 districts and 240 taluks at fixed IDs and the synthetic hoblis and villages; `server/app/core/areas/`.
- [S17](S17-checkins-secured-trim-reconciliation.md): the check-in and reference-data routes, the last server routes of Phase 2. They must answer unchanged through the new caller resolution.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): the step-up proof and its server check (`require_step_up`), run before the handler of every route declared `step_up: true`.

Reached through them: the route registry, audit writer, `config` table and repeat-key helper (S02); the synthetic generator and CI (S01); the upload credential on the sync routes (S08).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named owners, super admins and data team (D6) | Synthetic members. The first-owners script is proven on the local stack and run on live by runbook at G1. |
| Real hobli, village and ward lists (D5) | The synthetic list loaded by S14 |

## Read first

- `docs/architecture/security.md`: section 6 in full; sections 2, 4, 8, 9 and 10.
- `docs/architecture/data-model.md` sections 1, 2, 3 and 6; `system-overview.md` section 4.
- `docs/plan-amendments.md`: PA-14, PA-19, PA-20, PA-21, PA-36, PA-37, PA-44, PA-45. ADR-0008, ADR-0026, [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md) (adding and undo), [ADR-0049](../decisions/0049-one-administrator-manages-access-below-them.md), [ADR-0050](../decisions/0050-the-owner-lock-and-owner-changes-on-the-server.md).
- Master plan Part 4 in full.
- Rules: `access-audit.md`, `server-api.md`, `database.md`, `tests-ci.md`.

## Implementation activities

1. Migration for `assignment` and `organisation` (below), with the data dictionary. The session read of S05 gives the member's state (`member.state`), the frozen mark (`member.frozen`) and the phone's binding state (`device.binding_state`); confirm it, and add no column for them. The routes that set them belong to S26, S27 and S41.
2. Area ancestry: the check finds the district, taluk and hobli above any area through S14's `core/areas` `ancestors` and the `area` columns `district_id`, `taluk_id` and `hobli_id`. No column is added.
3. `actions.yaml`: the schema, the loader, and the 34 rows of the Part 4 matrix. Add the test that parses the matrix table out of `docs/master-plan.md` and compares all 238 cells with the file; a cell marked `amended` must name its PA row and is compared with that row instead.
4. Add the derived rows, the task-bound actions and the reserved actions (below).
5. `routes.yaml`: the schema and the loader. The registry gains class `role`. At start and in CI, every route in the program must be in the file and every file entry must be a route. This stage enters its own route; S23 enters the rest.
6. Caller resolution, one function used by every request: anonymous; upload credential alone (phone and member, no session); or a member session with state, phone binding and live assignments.
7. The check: `authorize(caller, action, subject)` and `scope_filter(caller, action, columns)`, in the order given under "The check".
8. Condition hooks, each closed until its stage builds the data: `viewing_on`, `task_bound`, `with_owner`, `core_questions_only`, `named_status_viewer`, `not_own_entries`, `inviter_or_above`, `other_owner`. The helper `assert_not_own(actor, request)` for "nobody approves their own request or an action on their own records".
9. Refusals: the answer codes and one `access.refused` audit entry each.
10. `grant_assignment` and `end_assignment` in `server/app/modules/people/`: the only code that writes the table. Each writes its audit entry.
11. `GET /v1/me/assignments`, with interface tests and the OpenAPI snapshot.
12. `tools/people/`: `bootstrap-owners` and `grant-assignment`. `grant-assignment` refuses the role `owner` once two owners exist: a further owner is added in the app with a second owner (S33), or by `ops/people/owner-change` (S41) (PA-51).
13. `tools/permissions/generate`: writes the action table as a TypeScript file for the app. CI fails when it is stale.
14. The permission-world fixture in `tools/synthetic/`.
15. Documentation updates.

## Files and modules

- `data/reference/permissions/actions.yaml`, `routes.yaml`, `schema/` (the two JSON Schemas).
- `server/app/core/permissions/`: `loader.py`, `caller.py`, `scope.py`, `check.py`, `conditions.py`, `errors.py`. `server/app/core/areas/` is S14's and is only called.
- `server/app/modules/people/`: `assignments.py`, `routes_me.py`. `server/migrations/`.
- `server/tests/permissions/`: unit tests, `test_matrix_matches_plan.py`, `world.py`.
- `tools/people/`, `tools/permissions/`, `tools/synthetic/permission_world.py`.
- `apps/mobile/src/services/access/actions.generated.ts`.

## Database changes

**`assignment`** (new). Rows are added; only the three "ended" columns may be changed, once; nothing is deleted. UPDATE granted on `ends_at`, `ended_by` and `end_reason` only.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key, made by the server |
| `member_id` | uuid | Not null; references `member` |
| `role` | text | Not null; one of `owner`, `super_admin`, `admin`, `taluk_leader`, `hobli_leader`, `sanchalaka`, `data_team` |
| `area_id` | uuid | Not null; references `area` |
| `organisation_id` | uuid | Null; references `organisation` |
| `starts_at`, `ends_at` | timestamp with zone | `starts_at` not null; `ends_at` null while open, and later than `starts_at` |
| `granted_by` | uuid | References `member`; null only for the set-up script, whose audit entry names the technical person |
| `ended_by`, `end_reason` | uuid, text | Null until ended; the reason is a code |
| `replaces_assignment_id` | uuid | Null; used by S27 |
| `created_at` | timestamp with zone | Not null |

- Unique: one open row per member, role and area (partial unique index where `ends_at` is null).
- A trigger keeps role and area level together: owner, super admin and data team on the State row; admin on a district, or on a taluk when an organisation is named; taluk leader on a taluk; hobli leader on a hobli; sanchalaka on a taluk or a hobli (Part 4, roles table; D11).
- Indexes: `member_id` where open; `area_id, role` where open.
- An assignment is **live** when its dates include now and the member is active. Only live assignments grant anything.

**`organisation`** (new, shell): `id` uuid; `name_kn`, `name_en` text; `lead_member_id` uuid, null; `created_by` uuid; `created_at`; `retired_at`, null. No route here.

Phone database: none.

## API changes

**`GET /v1/me/assignments`**. Class `member`. No request fields. Answer: `member_id`; `assignments[]`, each with `id`, `role`, `area` (`id`, `level`, `name_kn`, `name_en`, and the parent's two names), `organisation` (`id`, `name_kn`, `name_en`) or null, `starts_at`. Errors: the session answers of S05. No audit entry: it is the caller's own data and no named record. Not a write.

**The two files** (engineering default: YAML, checked against a JSON Schema at start and in CI).

`actions.yaml` holds one entry per action: `key`, `source` (`matrix`, `derived`, `task` or `reserved`), `plan_row` (the row's exact words in Part 4, for `matrix`), `rule` (the line of security.md section 6, for `derived`), `enabled`, and `cells`, one for each of the seven roles. A cell has `scope` (`none`, `own`, `area`, `state`) and may have `second_person`, `condition`, `unit`, `result`, `via_task`. `same_as` copies another action's cells.

Keys of the 34 matrix rows, in the plan's order: `household.enrol`, `record.change_own_unsent` (on the phone only; no route), `correction.raise`, `owner.add`, `invite.super_admin_data_team`, `invite.admin` (with `organisation.manage` as `same_as`), `invite.taluk_leader`, `invite.hobli_leader`, `invite.sanchalaka`, `member.manage`, `viewing.set`, `entries.read_own`, `counts.read`, `record.read_named`, `team.read`, `map.use`, `map.assign`, `duplicate.propose`, `duplicate.confirm`, `verification.call`, `withdrawal.propose`, `withdrawal.confirm`, `correction.approve`, `correction.apply`, `held.review`, `erasure.approve`, `named_request.raise`, `named_request.approve`, `announcement.send`, `form.draft`, `form.publish`, `status_card.read`, `census.close`, `record.delete` (No for every role; no route may ever name it).

One worked example for each kind of cell the matrix uses: twelve, and No.

| Cell in Part 4 | Example row and role | In the file | What the check does |
| --- | --- | --- | --- |
| Yes (the map row says State) | Enrol households, owner | `{scope: state}` | Allowed anywhere. A list gets no area limit. |
| No | Invite taluk leaders, taluk leader | `{scope: none}` | Refused `not_allowed`; audited |
| Own | See own entries, sanchalaka | `{scope: own}` | The subject must be the caller's own; a list carries "collected by the caller" in its query |
| Own count | See basic counts, sanchalaka | `{scope: own, result: own_count}` | As Own; the route may return only the caller's own count |
| Area (the map row says Own districts, Own taluks) | Invite sanchalakas, hobli leader; Use the map, admin | `{scope: area}`; `{scope: area, unit: district}` | The subject's area must lie inside the area of a live assignment whose role has this cell. A list carries the area limit in its query. `unit` is the level the answer is cut by. |
| 2 | Add an owner, owner | `{scope: state, second_person: true}` | The caller may ask, or give one confirmation. Nothing takes effect except through the approvals mechanism (S33), and never on the caller's own request or records. |
| 2, Area | Confirm a duplicate, taluk leader | `{scope: area, second_person: true}` | Both rules together |
| 2, with an owner | Approve an erasure, super admin | `{scope: state, second_person: true, condition: with_owner}` | As 2, and an owner must be among the confirmers (PA-20; policy in S33) |
| Area, if switched on | Read named household records, taluk leader | `{scope: area, condition: viewing_on}` | As Area, and viewing must be on for that area and the caller's level (S28). Off until then. |
| Own, if switched on | Read named household records, sanchalaka | `{scope: own, condition: viewing_on}` | As Own, with the same condition |
| Only the record in an approved correction | Read named household records, data team | `{scope: none, via_task: task.read.correction_apply}` | Browsing is refused. The read exists only as the task-bound action named. |
| Core questions only, with the data team | Publish a form change, owner | `{scope: state, second_person: true, condition: core_questions_only}` | The owner may only confirm, and only a change to a core question (S56) |
| One named person | See the status card, super admin | `{scope: state, condition: named_status_viewer}` | Only the one super admin an owner has named (S42). Nobody until then. |

Derived actions, entered now so that later stages add only routes: `invitation.resend` (the inviter, own, no step-up); `invitation.revoke` (the inviter, or a leader above the inviter by `inviter_or_above`, never a peer, PA-37); `invitation.undo` (the inviter, own, within 30 days, PA-37); `invitation.decide` (hobli leaders and above, area, never the inviter by `assert_not_own`, no step-up, PA-53); `member.reactivate`, `member.mark_phone_lost` (`same_as: member.manage`); `member.leave`, `member.change_own_number` (every role, own); `expected_households.set` and `family_request.log` (taluk leaders and above, area); `duplicate.reverse_propose`, `duplicate.reverse_confirm`; `account.freeze` and `account.unfreeze` (the owner lock and its unlock: owner, state, with the condition `other_owner`: the subject is an owner and is not the caller; the condition's name is an engineering default, PA-45); `status_card.name_viewer`, `extract.freeze` (owner); `location_rule.set`, `form_version.withdraw` (data team); `announcement.send_important` (admins and above); `weekly_sheet.read` (owners, super admins); `leaders_above.read` (every role, own). Task-bound reads, each with the cells of its task's row plus `condition: task_bound`: `task.read.held`, `task.read.duplicate`, `task.read.correction`, `task.read.verification`, `task.read.correction_apply`. Reserved, `enabled: false`, all cells `none`, the plan's defaults kept under `planned_cells`: `reports.filtered`, `records.search`, `download.named`, `audit.search`.

**Amended cell.** `invite.sanchalaka` for the sanchalaka role: `area` where Part 4 says No (PA-37); what a sanchalaka creates waits for a leader's `invitation.decide` (PA-53, S24). `member.manage` (stop, move, end a role, replace, change a number) keeps Part 4's cells and needs no second person: one leader acts alone (PA-44); S27 adds the rule that the member's roles are all below the caller's own level. Route flags: invitations of sanchalakas and hobli leaders, and sharing again, carry `step_up: false`; taluk leader and above, `member.manage`, `account.freeze` and `account.unfreeze` carry `step_up: true` (PA-36, PA-45).

`routes.yaml` holds one entry per route: `method`, `path`, `class`, and for class `role`: `action` or `action_by` (a request field and a map from its values to actions), `subject` (`kind`: `none`, `area`, `member`, `household`, `task` or `list`; `from`: the path, query or body field that holds the ID), `step_up` (true or false), `audit` (the entry written on success, or `none`), `repeat_key` (`required` for writes).

| Class | Example | Entry |
| --- | --- | --- |
| `public` | The invitation page (S24) | `{method: GET, path: /join, class: public}` |
| `member` | This stage's route | `{method: GET, path: /v1/me/assignments, class: member, audit: none}` |
| `device-upload` | The sync batch | `{method: POST, path: /v1/sync/batch, class: device-upload, action: household.enrol, audit: none}` (S23 completes it) |
| `role`, one area | Create an invitation (S24) | `{class: role, action_by: {field: body.role, map: {sanchalaka: invite.sanchalaka, ...}}, subject: {kind: area, from: body.area_id}, step_up: true, audit: invitation.created, repeat_key: required}` |
| `role`, a list | The held list (S27) | `{method: GET, path: /v1/held, class: role, action: held.review, subject: {kind: list}, audit: none}` |

**The check**, in this order. Any step that fails ends the request.

1. The route's class. `public`: no caller needed. `device-upload`: a member session or the upload credential. `member` and `role`: a member session. The upload credential on any other route is refused `credential_not_allowed`.
2. The caller's state: the session answers of S05, unchanged.
3. For `role`: gather the cells of the action for every live assignment. The scope is their union: state if any cell gives it; otherwise the areas of the assignments whose cell says area; and own if any says own. Two assignments never give more than each gives alone.
4. Scope against the subject. One subject outside the scope answers `not_found`, the same as an ID that does not exist. An action the caller's roles do not have at all answers `not_allowed`. For `kind: list` the handler must call `scope_filter`, and a test guard fails a list handler that did not.
5. Conditions: a hook that is not built, or returns no, answers `condition_not_met` with the condition's name.
6. `second_person`: the handler may only create or decide a request. Until S33 exists such routes answer `needs_second_person`.
7. `step_up: true`: first the repeat key is looked up (S02's helper): a repeat of a completed action returns the first answer and checks no proof (S19, "Repeats"); otherwise the proof of S19 is checked before the handler runs, and the challenge is used up inside the action's own transaction.

## UI and UX

None. The generated action table is consumed by screens from S24 onward.

## Security and privacy

- Closed by default: an unknown action, a missing cell, an unbuilt condition and an undeclared route all refuse. The server will not start on an invalid file.
- The area limit is a predicate in the SQL, built by `scope_filter`. Filtering rows after the query is not allowed anywhere.
- An `access.refused` audit entry holds the actor, the action, the subject's ID, the code and the device. Never a name, a number or the request body.
- Assignment grants and ends are audited (`assignment.granted`, `assignment.ended`). The scripts audit with actor type "named technical person".
- There is no delegation route and no table for one: nobody can lend their powers (Part 4).
- A cell of the plan's matrix changes only with the owner's agreement; the comparison test makes a silent change fail.

## Tests

All against a real PostgreSQL, with the permission world: 2 districts, 2 taluks in each, 2 hoblis in each taluk, 2 villages in each hobli; one member per role on each side; households that are the caller's own, in the caller's area, and in the other district; one member with two assignments.

| Test | Level | Expected |
| --- | --- | --- |
| The file equals Part 4 | Unit, parses the plan | 238 of 238 cells equal, or marked amended with a PA row |
| Loader | Unit | Each bad file refused: missing role, unknown scope or condition, duplicate key, route naming an unknown or reserved action (the one exception, from S48: an entry marked `reserved: true`, which the check still refuses for every caller) |
| One test per cell kind | Unit | The 13 worked examples above behave as their last column says |
| Union of assignments | Interface | Admin of two districts sees both and no third; a taluk leader who is also a sanchalaka elsewhere gains no area rights there |
| Live only | Interface | Ended, not yet started, and a switched-off member's assignments grant nothing |
| Area limit in the query | Interface | A taluk leader's household query returns exactly that taluk's IDs; the compiled SQL holds the taluk predicate; a list handler that skips `scope_filter` fails the guard |
| Closed by default | Unit, start-up | Unknown action refused; a `role` route with no action stops the start; an undeclared route fails CI |
| Refusal audit | Interface | Exactly one `access.refused` row per refusal, with IDs only |
| Role and level trigger | Database | Each wrong pairing is refused, using the application login |
| `GET /v1/me/assignments` | Interface | Good, signed out, switched off; the answer lists only live rows |
| Scripts | Integration | One owner alone is refused; two are created; a second run changes nothing; `grant-assignment` then refuses a third owner |
| Generated file | CI | Stale file fails |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A leader asks for a record or member outside their area | `not_found`, or an empty page; the refusal is audited |
| An assignment ended a minute ago | The next request has no scope from it; nothing is cached across requests |
| A permission file is missing or invalid | The server refuses to start; CI fails |
| A route is added without an entry | CI fails; in a running server the route answers `not_allowed` |
| A condition's data is not built yet | The condition is not met; the request is refused |
| Someone edits a matrix cell | The comparison test fails until the owner's agreement is recorded as an amendment |
| The script is asked to leave fewer than two owners | It refuses (Part 4: never one owner) |

## Acceptance criteria

- [A] The comparison test shows each of the 238 cells of the Part 4 matrix equal to `actions.yaml`, except cells marked amended, each naming a PA row (PA-37).
- [A] Each of the 13 worked examples has a passing unit test.
- [A] Every derived row of security.md section 6, five task-bound reads and four reserved actions are in the file; every reserved action is refused for all 7 roles and no route names one except S48's `reserved: true` entries (corrected 2026-12-21: S48 declares its reserved paths with these actions).
- [A] A household query as taluk leader of one taluk returns that taluk's households and 0 others, and the compiled SQL contains the area predicate.
- [A] A member with two assignments gets the union of both and nothing more (2 cases).
- [A] An ended, a future and a switched-off member's assignment each grant nothing (3 cases).
- [A] An invalid permission file stops the server from starting (5 bad files, 5 refusals).
- [A] A route missing from `routes.yaml`, and a file entry with no route, each fail CI (shown once each).
- [A] Each refusal writes exactly 1 `access.refused` audit row holding no name or number.
- [A] The trigger refuses every wrong role and area-level pairing (at least 7 cases) and the partial unique index refuses a second open row.
- [A] `GET /v1/me/assignments` passes its interface tests and is in the OpenAPI snapshot and `routes.yaml`.
- [A] `bootstrap-owners` refuses a single owner, creates two, and is harmless when repeated; with two owners present `grant-assignment` refuses the role `owner` and changes 0 rows (PA-51).
- [A] `authorize` adds no more than 10 milliseconds at the 95th percentile over 1,000 calls, with 10,000 members and 12,000 assignments loaded.
- [X] The first-owners runbook is run on live with the committee's written list (stand-in now: the local stack with synthetic owners).
- [A] A sanchalaka is allowed `invite.sanchalaka` in their own area and gets `not_found` outside it; a peer's `invitation.revoke` is refused and the inviter's and a higher leader's are allowed (4 cases).
- [A] `member.manage` is allowed to one leader inside their own area with no second person, answers `not_found` outside it, and is refused `not_allowed` to a sanchalaka and to the data team (4 cases); `actions.yaml` holds no `member.manage_confirm` action and no `higher_than_asker` condition (PA-44).
- [A] `account.freeze` and `account.unfreeze` are allowed to an owner on a different owner, and refused to an owner on themselves, to an owner on a member who is not an owner, and to a super admin (5 cases); `actions.yaml` holds no `access_case.decide` action (PA-44, PA-45).

## Completion conditions

- The six readings of security.md section 6 (taluk leaders and the map, withdrawal, hobli leaders, verification calls, corrections for the data team's own entries, duplicate review) are each visible as cells in the file and listed in Progress notes.
- The number of actions and of cells is recorded in Progress notes.
- No code outside `core/permissions` compares a role name to decide access (checked by a search in CI).

## Documentation updates

- `docs/data-dictionary.md`: `assignment`, `organisation`.
- The OpenAPI snapshot: the new route.
- `docs/architecture/security.md` section 6: the file format, the cell fields and the order of the check, if any detail here changes while building.
- `.claude/rules/access-audit.md`: the commands that regenerate and check the files; "no role names outside `core/permissions`".
- `ops/runbooks/first-deploy.md`: the first-owners step.
- `docs/FIELD-VERIFICATION.md`: the [X] row.

## Handoff

- **S23** receives the files, the check, the caller resolution and the permission world, and enters every existing route.
- **S24** uses the five invite actions and `grant_assignment`; **S24** also uses `invitation.revoke` and `invitation.undo`; **S27** uses `member.manage`, `member.leave`, `member.change_own_number`, the two `same_as` rows and `end_assignment`; **S28** builds the `viewing_on` and `task_bound` hooks and manages `organisation`.
- **S33** uses `second_person`, `with_owner` and `assert_not_own`; **S34** uses `counts.read` with `own_count`; **S36** uses `map.use` and `map.assign` with `unit`; **S41** uses `account.freeze` and `account.unfreeze` for the owner lock; **S42** builds `named_status_viewer`; **S56** builds `core_questions_only`.
- Stand-ins left: synthetic owners (replaced at G1 by the runbook); hooks that answer "not met" (each replaced by the stage named above).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D11 | Default adopted: district level is the admin role over a district |
| D6 | Input with stand-in: synthetic owners, super admins and data team until G1 |
| D5 | Input with stand-in: synthetic hoblis and villages |

## Master plan sections implemented

- Part 4: the roles table (roles, areas, never one owner); the rules that hold for every role; delegation; the permission matrix in full; reserved for the desktop application.
- Part 9: the server rules layer. Part 10: the `assignment` sketch; "who may see what". Part 12: "nothing in the app can delete a record".
- Part 3: PE1, PE2, PE7. Part 18, Stage 3: assignments by role and area; the permission check.

## Progress notes

- [ ] 1 Migration: `assignment`, `organisation`, state columns confirmed
- [ ] 2 Area ancestry through S14's `ancestors`
- [ ] 3 `actions.yaml`, loader, the 34 matrix rows, the comparison test
- [ ] 4 Derived, task-bound and reserved actions
- [ ] 5 `routes.yaml`, class `role`, the two-way route check
- [ ] 6 Caller resolution
- [ ] 7 `authorize` and `scope_filter`
- [ ] 8 Condition hooks and `assert_not_own`
- [ ] 9 Refusal codes and audit
- [ ] 10 `grant_assignment`, `end_assignment`
- [ ] 11 `GET /v1/me/assignments`
- [ ] 12 `bootstrap-owners`, `grant-assignment`
- [ ] 13 Generated action table for the app
- [ ] 14 Permission-world fixture
- [ ] 15 Documentation updates
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

- 2026-12-21: updated for PA-36, PA-37, PA-38 (owner's decisions of 2026-12-21): sanchalaka invites; ask and confirm; suspension; panel action; step-up flags.

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): the derived action `invitation.decide`.
- 2026-12-22: sign-off review (PA-51): the assignment script refuses a third owner.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): one leader manages alone; confirm and panel actions removed; freeze is owner-only.
- 2026-12-21, planning session, no code: the five desk actions added earlier today were withdrawn (S58 adds them, so this stage keeps the plan's four reserved actions; owner's message of 2026-12-21 18:44). Kept: the loader exception for S48's `reserved: true` entries and the matching correction of the reserved-actions criterion, since S48 declares its reserved paths with these four actions.
