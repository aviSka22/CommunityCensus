# S27. Member lifecycle and the held list

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One leader, alone and in one step, can stop and restore a member below them, give, move or end a role, replace a leader, change a number and mark a phone lost (PA-44, [ADR-0049](../decisions/0049-one-administrator-manages-access-below-them.md)). A member can ask to leave from Settings, and one leader completes it. A member changes their own number with an OTP to the new number. Ending a leader role leaves a sanchalaka in that area. The stopped person sees one plain banner on Home (S26). Each action has a reason and an audit entry, and step-up where security.md section 3 lists it. Records from a switched-off member or a lost or replaced phone arrive on the upload credential and wait in a read-only held list for taluk leaders and above, outside the counts. One shared "counted" filter is the only definition of "in the counts". Each member has a short activity history.

**Why.** Members leave, lose phones and change numbers every week in a body of 5,000 to 10,000 (Part 2, gap 19; Part 4, "A member's life in the system"). A switched-off member's waiting records must still arrive, and must not count until a leader has looked at them (Part 8 failure table; Part 10 statuses; D12). Part 12's guard rails give every reversible action an undo. This is a friendly organisation: a stop loses nothing and is undone in one step, so it needs no second person and no cap (PA-44). Part 18 accepts Stage 3 only when a switched-off member's waiting records arrive in the held list and replacing a taluk leader changes nothing below.

Requirement codes delivered here: PE5, PE3 (managing the levels below), PE9 (the activity history).

## Scope

**In scope.**
- Lifecycle routes on S26's `end_sessions`, `replace_device` and `mark_device_lost` and S22's `grant_assignment` and `end_assignment`: switch off (one or many), reactivate, assign a role, end a role, move, replace a leader, change number, mark phone lost. Each is done by one leader and applies at once (PA-44). First commit wins: `member.version` (PA-35).
- The rule "only the levels below": the one check's area scope for `member.manage`, plus the invite action for the role of each assignment acted on. Leaders at the same level cannot act on each other, nobody acts on themselves, and no route here acts on an owner.
- Ending a member's last open role, directly or by replacing them, switches the member off in the same transaction through the one `switch_off` function, so it writes `member.switched_off` (engineering default; their records then arrive held, never refused). Ending a leader role (hobli leader and above) grants a sanchalaka assignment on that area in the same transaction, so it is never the last role (PA-44).
- No notice kind for a stop: a stopped member's session is refused, so an inbox notice could not reach them. S26's Home banner tells them, in plain words and with no button: access is paused, saved families are safe, please speak to your leader (PA-44).
- No cap and no second person, however many members one leader stops (PA-44).
- Number change (SEC-18), by the member with an OTP to the new number, or by one leader above, alone (for example after a lost SIM): uniqueness against members and pending invitations, sessions ended, live codes cancelled, all owners told when the member is an owner, a super admin or in the data team.
- "Ask to leave" (TRA-11): the Settings row, the screen, the route, a notice to the leaders directly above; then one leader stops the member.
- The held list (TRA-08), read only: `GET /v1/held`, the Held records screen, its row and count in a "Waiting for you" group on S24's Team landing.
- The shared "counted" filter in `server/app/core/register/counted.py`, with a CI search for any second definition.
- Activity history: a fixed list of lifecycle audit actions read for one member.
- The Member actions screen; notice kinds `member_asked_to_leave`, `member_number_changed`, `member_file_kept`.
- SEC-01 tests: an upload 45 days after switch-off, a replaced phone, a lost phone; the credential refused everywhere else.

**Out of scope.**
- Members list and Member profile and activity, from which Member actions is normally opened: [S28](S28-team-tab-organisations-viewing-switch.md). The owner lock and the operator command that ends or replaces an owner (PA-45): S41.
- Opening, releasing or returning a held record: [S38](S38-held-records-corrections.md). Records held `unreadable` go to the technical team (S30, S45), never to this list.
- Releasing a member's held households together after a reactivation (the job `held.release_member`): [S38](S38-held-records-corrections.md). Owner alerts for more than 20 switch-offs in an hour: S41.
- Assigning from the taluk card: S36 reuses the assign route built here. Adding an owner: S24 and S33 only.

## Dependencies and inputs

**Earlier stages.**
- [S23](S23-permission-retrofit-generated-tests.md): `routes.yaml` entries, the generator and oracle with the five special callers, request builders, the recorder and PE8 scan, `contact_view`.
- [S26](S26-phone-binding-sessions-pinning-inbox.md): `end_sessions`, `replace_device`, `mark_device_lost`, `leaders_directly_above`, `send_notice` and the kind registries on both sides, the session-answer banners, the credential upload into Held proven end to end.

Reached through them: S22 (`member.manage` and its two `same_as` rows, `held.review`, `grant_assignment`, `end_assignment`, `assignment.replaces_assignment_id`, the one check), S24 (Team landing shell, `invitation` with `replaces_assignment_id`, the create route), S25 (member name, Settings row registry), S19 (`require_step_up`, `prove()`, the risky-action sheet), S08 (hold reasons on `household`), S05 (`member.state`, `member.mobile`, `otp_code`), S02 (audit writer, `config`, repeat keys).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Real leaders and members (D6) | The permission world of S22 plus fixture `lifecycle-world` |
| Two physical phones for the switch-off and lost-phone cases | Two emulators in CI; [F] row |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [security.md](../architecture/security.md) sections 2, 4, 6 (who may stop, restore, move, end a role, change a number and mark a phone lost) and 9; sections 3 (step-up list) and 10. [sync-protocol.md](../architecture/sync-protocol.md) section 7 (hold rules) and section 9 ("Member switched off, or a new phone").
- [data-model.md](../architecture/data-model.md) sections 2 and 5 (statuses; the one counted filter). [screen-map.md](../architecture/screen-map.md): Team, Settings, "What a notice opens".
- ADR-0023, ADR-0026, [ADR-0049](../decisions/0049-one-administrator-manages-access-below-them.md). `docs/plan-amendments.md` PA-19, PA-35, PA-36, PA-44, PA-45.
- Master plan Part 4 (roles; "A member's life in the system"; matrix rows on deactivating and held records), Part 8 (failure table), Part 10 (statuses), Part 12 (guard rails).
- Rules: `access-audit.md`, `server-api.md`, `database.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: the `member` columns, the held-list index, `config` rows; `data/reference/reasons/lifecycle.yaml`; data dictionary.
2. **Counted filter** `core/register/counted.py`: `COUNTED_HOUSEHOLD` (status Active) and `COUNTED_PERSON` (person status Active inside a counted household) as SQL expressions and query helpers; a CI search fails any other comparison of household or person status to `active` in a query outside this file, the projector and the event appliers. S15's "already counted" lookup (Active or Held) is a duplicate check, not a count, and keeps its rule.
3. **Manage rule** `core/permissions/manage.py`: `can_manage(caller, assignment)` is true when `authorize(member.manage)` covers the assignment's area and the caller holds the invite action for its role there (S24's map). Acting on a whole member needs every open assignment manageable; a member with no open assignment is judged by their last ended one, and one who never had an assignment (a desk viewer, S58) is managed by owners only (engineering default), so the rule is never true by emptiness. Nobody acts on themselves (`own_member`); owners are managed by no route here, and the assign route refuses an owner as its member as well.
4. **Lifecycle service** `modules/people/lifecycle/`: one function per action, each in one transaction with its audit entry: `switch_off`, `reactivate`, `assign`, `end_role`, `move`, `replace`, `change_number`, `phone_lost`. Switch-off sets `state`, ends sessions, cancels live codes and closes a leave request; assignments stay open, so reactivation restores them. Every write checks and raises `member.version`; a stale one is refused `changed_meanwhile` with the current state, and nothing is merged (PA-35).
5. **One leader, one step** (PA-44): every lifecycle route applies the manage rule and takes effect at once. Every path that switches someone off calls the one `switch_off` function; S24's undo, changed here, calls it too when it ends the helper's last role. The person learns of it from S26's Home banner. Nothing counts or limits how many members one leader stops. Any leader who could have stopped a member may reactivate them; roles return as they were.
6. **Number change**, by one leader or by the member after an OTP to the new number (S05's code service, purpose `number_change`, the same limits; the member's own change also needs the step-up proof on the first call, and the second accepts only the code that call sent; PA-51): refuse a number held by another member or a pending invitation; set `mobile` and `mobile_changed_at`; end sessions; cancel live codes; send `member_number_changed` to all active owners when the member is an owner, a super admin or in the data team (PA-51).
7. **Ask to leave**: the route; `member_asked_to_leave` to `leaders_directly_above`, source key `leave:<member>:<requested_at>`. **Kept file** (PA-47): when the check-in (S17's handler, changed here) writes a `phone_event` of kind `store_event`, it also sends `member_file_kept` to that member's `leaders_directly_above`, source key `kept:<member>:<file_no>`, so one notice for each kept file and no new request.
8. **Held list**: the query over `household` with `scope_filter` on `held.review`, reasons `member_inactive`, `not_bound_phone`, `no_live_sign_in` only, oldest received first.
9. **Activity**: `activity(member_id)` reads `audit_event` by subject for the listed actions (API changes), newest first, 50 a page.
10. **Routes**: registry, `routes.yaml`, request builders, OpenAPI snapshot, interface tests.
11. **Notice kinds** on server and phone, with wording and the new `opens` target `member` (Member actions here; S28 points it at Member profile).
12. **Phone**: Member actions, its sheets, Held records, the Team landing group and row, Ask to leave; flows; screenshot matrix; documents.

## Files and modules

- `server/app/core/register/counted.py`, `server/app/core/permissions/manage.py`, `server/app/modules/people/lifecycle/` (`service.py`, `routes.py`, `activity.py`), `server/app/modules/quality/held/list.py`, `server/migrations/versions/`, `server/tests/lifecycle/`, `server/tests/held/`.
- `data/reference/permissions/routes.yaml`, `data/reference/reasons/lifecycle.yaml`, `server/tests/permissions/requests/`; `tools/synthetic/` (`lifecycle-world`).
- `apps/mobile/src/screens/team/` (`member-actions/`, `held/`, landing group), `src/screens/settings/ask-to-leave/`, `src/services/team/lifecycle.ts`, `src/services/inbox/kinds.ts`, `src/i18n/`.

## Database changes

**Server.**

| Table | Columns | Rules |
| --- | --- | --- |
| `member` (adds) | `version` integer, default 1 (PA-35); `switched_off_at` timestamp with zone, null; `switched_off_by` uuid, null; `switch_off_reason` text, null; `leave_requested_at` timestamp with zone, null; `leave_reason_code` text, null; `mobile_changed_at` timestamp with zone, null | Changed only by the lifecycle service. Reactivation clears the three switch-off columns; history is in the audit trail. |
| `assignment` (S22) | `end_reason` codes: `ended`, `moved`, `replaced`, `undone_by_adder` | No new column |
| `household` (index) | Partial index on (`taluk_id`, `received_at`) where status is held | Additive |

`config`: `switch_off_request_max` 100 (members named in one call, not a limit on stops), `held_page` 50, `activity_page` 50. Reason codes (switch-off, reactivate, end, move, replace, number, phone lost, leave) in `lifecycle.yaml`, loaded at start.

**Phone**: none. The held list, member details and the leave request are fetched when a screen opens and kept in memory only.

## API changes

All `role` routes take `Idempotency-Key` for writes; switch-off, ending a role, moving, replacing and changing a number take a step-up proof, and giving a role does only for taluk leader and above (security section 3, PA-36); errors include the session codes, 403 `not_allowed`, 404 `not_found` (also outside scope), 403 `not_below` (an assignment the caller may not manage), 403 `own_member`, step-up codes, 409 `changed_meanwhile`, 422 `bad_reason`. Every route takes effect at once (PA-44).

| Route | Action, subject | Request | Answer | More errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/members/switch-off` | `member.manage`; member, each of `body.member_ids` | `member_ids[]` 1 to 100, `reason_code`, `note` | `switched_off[]`, `already_off[]` | none | `member.switched_off` per member |
| `POST /v1/members/{id}/reactivate` | `member.reactivate`; member | `reason_code`; `assignment` (`role`, `area_id`), required when none is open | `member` state, `assignments[]` | 409 `not_switched_off`, `no_assignment` | `member.reactivated` |
| `POST /v1/members/{id}/assignments` | `action_by` `body.role` to the invite actions; area | `role`, `area_id`, `organisation_id` | `assignment` | 409 `member_switched_off`, `already_has_assignment`; 422 `role_area_mismatch`, `role_not_assignable` (owner) | `assignment.granted` |
| `POST /v1/assignments/{id}/end` | `member.manage`; the assignment's area | `reason_code`; `sanchalaka_area_id` when the role's area is above a taluk | `assignment`; `member_switched_off` true when it was the last | 409 `already_ended` | `assignment.ended`; `member.switched_off` when it was the last |
| `POST /v1/assignments/{id}/move` | `member.manage` on it, and the invite action for the new role and area | `role`, `area_id`, `organisation_id`, `reason_code` | old `assignment` (ended `moved`), new `assignment` | 409 `already_ended`; 422 `role_area_mismatch`, `same_place` | `assignment.moved` |
| `POST /v1/assignments/{id}/replace` | `member.manage` on it, and its invite action | `member_id` or `mobile`, `reason_code`; `sanchalaka_area_id` when the role's area is above a taluk | old `assignment` (ended `replaced`, holder left a sanchalaka); new `assignment`, or `invitation` and `share_link` | 409 `already_ended`, `member_switched_off`; 422 `bad_mobile`, `one_of_member_or_mobile` | `assignment.replaced`; `member.switched_off` when the old holder had no other role |
| `POST /v1/members/{id}/change-number` | `member.manage`; member | `mobile`, `reason_code` | `member_id`, `mobile_last4` | 409 `number_in_use`; 422 `bad_mobile`, `same_number` | `member.number_changed` |
| `POST /v1/members/{id}/phone-lost` | `member.mark_phone_lost`; member | `reason_code` (`lost`, `stolen`, `broken`) | `reported_at` | 409 `no_bound_phone` | `device.marked_lost` |
| `GET /v1/members/{id}/actions` | `team.read`; member | none | `name`, `state`, `leave_requested_at`, `assignments[]` (`id`, `role`, area names, organisation, `starts_at`, `can_manage`), `phone` (`binding_state`), `can` (`switch_off`, `reactivate`, `change_number`, `phone_lost`, `assign`) | none | none |
| `GET /v1/members/{id}/activity` | `team.read`; member | `cursor` | `items[]` (`at`, `code`, `actor_name`, `role`, `area_id`, `reason_code`); `next_cursor` | 422 `bad_cursor` | none |
| `GET /v1/held` | `held.review`; list | `area_id`, `cursor`, `limit` 1 to 50 | `items[]`: `household_id`, `reference`, village and taluk names, `hold_reason`, `collected_by` (`member_id`, `name`), `collected_on`, `received_at`; `total`, `by_reason`; `next_cursor`; `fetched_at` | 422 `bad_cursor` | none (no named record) |
| `POST /v1/me/leave-request` | `member`; `own_data.use` | `ask` (true or false), `reason_code` | `leave_requested_at` or null | none | `member.leave_requested` or `member.leave_withdrawn` |
| `POST /v1/me/number`, `POST /v1/me/number/verify` | `member`; `member.change_own_number` | `mobile`, with the step-up proof (PA-51); then `code` | `sent`; then `mobile_last4` | 403 step-up codes; 429 OTP limits; 409 `number_in_use`; 422 `bad_code` | `member.number_changed` |

- Activity lists these audit actions only: invitation used, assignment granted, ended, moved, replaced, switched off, reactivated, number changed, phone marked lost, new-phone sign-in, leave requested and withdrawn. Never a number, code or note.
- A replace by `mobile` calls S24's create with `replaces_assignment_id`; the old role ends at once. No answer holds a full mobile number; names come through `contact_view`.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| + Member actions | Notice "asked to leave"; held list row (the collector); Member profile from S28 | Shape | Not applicable | N: says so; nothing queued | "Nothing was changed." with the server's sentence and Try again |
| Held records (read only) | Team landing, "Waiting for you" | Shape of rows | "No held records" | N | "Could not load. Nothing was changed." |
| + Ask to leave | Settings | Shape while the state loads | Not applicable | N | As above |
| Team landing ("Waiting for you" group added) | Tab | S24 | S24 | L | S24 |

- **Member actions.** Name, state, roles and areas, the state reading "Paused" when access is paused (PA-52), the phone's binding state in words (in use, replaced, reported lost), a leave request if any. Nothing says when the phone was last seen or what it holds (PA-29). Buttons by `can`: Pause access, Restore, Give a role, End this role, Move, Replace, Change number, Phone lost. Each opens the risky-action sheet: what will change in words, a coded reason, then "Confirm it is you" where security.md section 3 lists it. Pause access says "Their records stay. Anything still on their phone will arrive for review. You can restore them at any time." Ending a leader role says the person stays a sanchalaka there. Phone lost says "Families not yet sent from that phone are lost. Visit them again from the paper tally. If the SIM is gone too, press Pause access until they have a new SIM."
- **Held records.** Rows: reference, village, collector, reason in words, collected date; counts by reason on top; one line: "These families are safe and not counted. Reviewing them arrives in a later version." No family name.
- **Notice to a leader** (`member_file_kept`, PA-47): "Some earlier saved work on [name]'s phone could not be opened. It is kept safe and they can carry on. If families turn out to be missing, those houses may need another visit."
- **Home banner for a stopped member** (S26's banner, worded here): "Your access is paused. Your saved families are safe. Please speak to your leader." No button, no blame and no reason shown (PA-44).
- **Ask to leave.** What happens (your records stay; a leader will pause your access; anything waiting will still be sent), an optional reason, Send; when sent, "Your leaders have been told" and Withdraw.
- Keys under `lifecycle.*`, `held.list.*`, `leave.*`, `notices.memberAskedToLeave.*`, `notices.memberNumberChanged.*`. The banner's words are under S26's `home.account.*`.

## Security and privacy

- Enforce on the server: area scope, the levels-below rule, no action on oneself, on a leader at the same level or on an owner, step-up as security.md section 3 lists, first commit wins. Screens only hide buttons.
- Switch-off, number change and a lost phone end sessions on the next request (one indexed read, S05). The upload credential keeps working for sending and check-in only, and what it brings is held (PA-19).
- Never log or audit: a mobile number (old or new), a code, a note. Audit holds IDs and reason codes. The held list carries no family name or number.
- The member's name in a notice is a display name only, as S26's parameter schema allows.

## Tests

Fixture `lifecycle-world`: the permission world plus a taluk leader with 10 members below, 5 records waiting on a sanchalaka's emulator, and one member in each hold reason.

| What | How | Expected |
| --- | --- | --- |
| Generated permission cases | S23 generator, 14 routes | 0 differences; hobli leader manages sanchalakas only; nobody manages an owner |
| Switch-off with waiting records | Two emulators, Tier 1 | After one leader's stop, 5 of 5 arrive `held(member_inactive)`, all on the held list, 0 counted |
| Upload 45 days later | pytest, fake clock | Credential accepted; held; refused on every `member` and `role` route |
| Reactivate | pytest | While switched off an OTP request answers `not_invited`; after reactivation the next OTP sign-in succeeds and the open assignments grant again; the 5 records held `member_inactive` stay Held and uncounted at this stage (S38 adds the job that releases them together) |
| Replaced and lost phone | pytest and emulator | Uploads held `not_bound_phone`; the next session request is refused `phone_lost` |
| Replace a taluk leader | pytest | Assignments, access answers and records of the 10 members below identical before and after |
| Move between taluks | pytest | Old ends `moved`; new starts; the member's households keep their area IDs |
| Last role ended | pytest | Member switched off in the same transaction; a later upload is held |
| One leader is enough | pytest, fake clock | A stop, a role end, a move, a replacement and a number change by one leader above each apply at once; a leader at the same level, a leader outside the area and the person themselves are refused; 25 stops by one leader in an hour all apply |
| Leader role ended; versions | pytest | The holder keeps a sanchalaka assignment on that area; two concurrent changes on one member: 1 applies, 1 `changed_meanwhile` |
| Number change | pytest | By one leader and by the member's own OTP: old number `not_invited` and 0 messages; new number gets a code; sessions ended; owners told for an owner and a super admin, not for a sanchalaka; the member's own change without a proof refused; duplicate refused |
| Counted filter | pytest, all five statuses; CI search | Only Active counted; a planted second definition fails CI |
| Held list | Interface; field scan | Scope by area; `unreadable` absent; no head name or mobile in any answer |
| Activity and audit | pytest | Each action writes 1 audit row and appears once in activity; no number in either |
| Ask to leave | pytest, Maestro | 1 notice per leader above; repeat sends 0; one leader's stop applies at once and clears the request |
| Stopped banner | pytest, Jest | A stop sends 0 inbox notices to the person; on `member_switched_off` the Home banner shows the three plain sentences, no reason and no button |
| Screens | Maestro `member-switch-off`, `held-list`, `ask-to-leave`, `lost-phone`; screenshot matrix | Flows pass; checklist states captured |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A member leaves with records unsent | Switched off; the phone keeps sending on the credential; records wait held; history stays |
| A phone is lost | Access ends at the next request; the paper tally names the houses to visit again (no count of what the phone held is shown: PA-29) |
| A leader is replaced while members below are offline | Nothing changes for them; access follows the area |
| A leader tries to switch off a whole taluk at once | Each stop applies and loses no record; any leader who could have stopped those people restores them in one step, and the owners are told past 20 in an hour (S41) |
| Two leaders disagree about a stop, or it was an accident | A leader above, or the same leader, restores the member in one step; roles return as they were (PA-44) |
| A number is changed to one already in use | Refused `number_in_use`; nothing changes |
| A reply is lost | The repeat key returns the first answer; one change |
| A member's last role is ended by mistake | Reactivate with a role; the held records are released together by S38's job |

## Acceptance criteria

- [A] After one leader's stop, the member's 5 waiting records all arrive, all 5 show on the held list with reason `member_inactive`, and 0 are counted.
- [A] Replacing a taluk leader leaves the assignments, access answers and records of all 10 members below unchanged.
- [A] After "phone lost", the next request from that phone's session is refused `phone_lost`, while an upload on its credential is stored and held.
- [A] An upload on the credential 45 days after switch-off is stored and held, and the credential is refused on every non-upload route.
- [A] After a number change the old number gets `not_invited` with 0 messages, the new number gets a code, all sessions have ended, and owners receive 1 notice for an owner, super admin or data team member and 0 otherwise.
- [A] No switch-off cap exists (PA-44): 25 stops by one leader within 60 minutes all apply at once with no second person, and no `bulk_cap` code or cap row exists.
- [A] Generated cases for the 14 routes show 0 differences; no route lets a member act on themselves or on an owner.
- [A] Every lifecycle action writes exactly 1 audit entry with no number and appears once in the member's activity.
- [A] Only Active households and their Active people pass the counted filter over a fixture with all five statuses, and CI finds no second definition.
- [A] The held list answers contain no head's name and no mobile number, and omit `unreadable`.
- [A] Ask to leave sends 1 notice to each leader directly above; a repeat sends 0.
- [A] Screen checklist for Member actions, Held records, Ask to leave and the changed Team landing: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [F] With two physical phones, a member switched off with waiting records sees the banner, and the records reach the leader's held list.
- [A] After reactivation the member's next OTP sign-in succeeds (it answered `not_invited` while switched off), and the 5 records held `member_inactive` stay Held and outside the counts (0 of 5 changed by the reactivation), because the job `held.release_member` does not exist yet; S38 builds that job and rewrites this check, S27's reactivation criterion (the 14th in this list), to expect their release (PA-44).
- [A] A move between taluks ends the old assignment with reason `moved` and starts the new one, and every household the member collected keeps its area IDs (0 changed).
- [A] One leader above stops a member, ends a role, moves, replaces and changes a number, and each takes effect in that one call (5 of 5) with 1 audit entry naming the leader; a leader at the same level, a leader outside the area and the member themselves are refused (3 of 3). The generated route list has 0 paths under `/v1/access-requests` and the schema has no `access_request` table (PA-44).
- [A] A member who asked to leave is stopped by one leader at once; a member changes their own number after an OTP to the new number, with no leader involved.
- [A] Ending a leader role leaves the person a sanchalaka assignment in that area (3 roles tested), and their households and the people they added are unchanged (0 changed).
- [A] A stop sends 0 inbox notices to the stopped person, and on `member_switched_off` their Home banner shows the three plain sentences with no reason and no button; the schema has no `access_objection` table and the check-in has no `objection` field (PA-44).
- [A] Of two concurrent changes on one member, exactly 1 commits and the other answers `changed_meanwhile` with the current state (PA-35).
- [A] Every path that switches a member off (a stop, ending a sanchalaka's last role, a replacement, the adder's undo of a helper's only role) calls the one `switch_off` and writes `member.switched_off` exactly once (4 of 4), and none is refused for count (PA-44).
- [A] A check-in that reports a kept file (a `store_event` with a `file_no`) sends exactly 1 `member_file_kept` notice to each leader directly above that member; the same event sent again sends 0 (PA-47).
- [A] After a stop the member's 5 already-received households are still Active and in the counts (0 changed); after the restore the same assignments are open again; a leader of another area is refused the restore, and a member with no open assignment is judged by their last ended one (a leader outside it is refused; PA-44).
- [A] Replacing a district admin leaves the old holder a sanchalaka in the taluk named by `sanchalaka_area_id`, and the route refuses the replacement without it (PA-44).
- [A] `POST /v1/me/number` without a step-up proof is refused `step_up_required`, sends 0 codes and changes 0 rows; with a proof the change completes (PA-51).
- [A] An owner's change of their own number sends exactly 1 `member_number_changed` notice to every active owner (PA-51).

## Completion conditions

- An undo table is in Progress notes: switch-off (reactivate), role ended (give a role), move (move back), number change (change back), phone lost (no undo: a found phone is bound again by a fresh sign-in; the mark stays in history), replace (replace again).
- `switch_off` is the only function that switches a member off, and no lifecycle action waits for a second person.

## Documentation updates

- `docs/data-dictionary.md`: the `member` columns, the index, `config` rows. OpenAPI snapshot: 14 routes.
- [screen-map.md](../architecture/screen-map.md): Member actions entries, Held records (read only), Ask to leave; "What a notice opens": asked to leave opens the member. [data-model.md](../architecture/data-model.md) section 5: the file that holds the counted filter.
- `.claude/rules/access-audit.md`: the levels-below rule and `can_manage`; `database.md`: the counted filter is the only definition. `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S28** opens Member actions from Member profile, shows activity there, and points the `member` notice target at the profile. **S31** quotes the switch-off and replace flows in the Phase 3 list.
- **S38** builds the job `held.release_member`, enqueued by every reactivation whatever its reason code; it releases together that member's households held as `member_inactive` or `no_live_sign_in` and received since the stop. Those held `not_bound_phone` still wait for a leader. Until S38 they all stay held. **S33** has no part in access any more. **S34, S37, S39, S40, S48** use the counted filter. **S36** calls the assign route from the taluk card. **S38** adds review and the "Returned" section to Held records. **S41** adds the owner lock, the owners' notice when one person switches off more than 20 members in an hour, and the operator command `ops/people/owner-change` for ending or replacing an owner (PA-45).
- Stand-ins left: synthetic leaders (D6, G1); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D12 | Default adopted: a switched-off member's waiting records are held for review |
| OQ-18 | Default adopted: only member or phone state, or an unreadable record, holds a record |
| D6 | Input with stand-in: synthetic leaders and members until G1 |
| OQ-16 | Input with stand-in: Kannada awaiting a native reader |

## Master plan sections implemented

- Part 4: "A member's life in the system" (new number; lost phone; move or new role; replace a leader; leaves the organisation); matrix rows "Deactivate, replace or move a member below" and "Review held records of a deactivated member" (the list).
- Part 8: failure table, member switched off. Part 10: statuses (Held; the counts). Part 12: guard rails (undo, reason and proof; the bulk rule dropped by PA-44). Part 9: sessions end on deactivation or a lost-phone report.
- Part 3: PE3, PE5, PE9. Part 18, Stage 3: member lifecycle; the held list; lifecycle tests; "a switched-off member's waiting records arrive in the held list"; "replacing a taluk leader changes nothing for the members below".

## Progress notes

- [ ] 1 Migration, reason codes, data dictionary
- [ ] 2 Counted filter and its CI search
- [ ] 3 Manage rule
- [ ] 4 Lifecycle service
- [ ] 5 One leader, one step; the one `switch_off` and the Home banner (PA-44)
- [ ] 6 Number change
- [ ] 7 Ask to leave
- [ ] 8 Held list
- [ ] 9 Activity history
- [ ] 10 Routes, builders, interface tests
- [ ] 11 Notice kinds and wording
- [ ] 12 Phone screens, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51, PA-52): proof on own number change; owners told; "Pause access" words.
- 2026-12-22: final review fixes for PA-44: Home banner instead of a notice; undo switches off; members with no open role; replace names the taluk.
- 2026-12-22: updated for PA-47 (owner's decisions of 2026-12-22): the leader directly above is told of a kept file.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): one leader acts alone; requests, objection and panel removed; restore job handed to S38.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the lost-phone answer and member actions carry no last seen or waiting count; no quiet flag in the activity list (PA-29).
- 2026-12-21: updated for PA-34, PA-35, PA-38 (owner's decisions of 2026-12-21): two to stop; own number change; objection; no bulk cap.
