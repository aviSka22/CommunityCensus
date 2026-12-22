# S24. Invitations and OTP protection

Phase 3: People, roles and access, then the pilot (master plan Stage 3). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member invites one mobile number to one role over one area, from the app: any member may add a sanchalaka in their own area from Home's "Add a helper" button, with no passcode or limit, and leaders add the roles below them as before (PA-37, [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md)). A sanchalaka's own addition waits until any one leader above approves it with one tap; until then the number cannot sign in (PA-53, [ADR-0055](../decisions/0055-a-leader-approves-a-helper-before-they-join.md)). The invitation lasts 7 days, can be shared again or cancelled, and is used once; the adder may undo the addition within 30 days. The member shares a link from the phone's own share sheet; the link opens a plain page with the store buttons and carries no secret. A code is sent only to a number that holds a live invitation or a membership, and the first sign-in of an invited number makes it a member with its assignment. The OTP limits of security.md section 10 are all enforced, and the second resend goes out through a second SMS provider. Leaders get the Team tab, with Invite and Pending invitations in it.

**Why.** An invitation is a record tied to one number, and the link alone opens nothing (Part 2, gap 9; Part 4, "Invitation links"). Each level invites the levels below it inside its own area (PE3), and any member may add a sanchalaka in their own area, and a leader above approves a sanchalaka's addition before that person joins (PA-37, PA-53). OTP flooding, a guessed code and a swapped SIM are the sign-in threats of Part 9, and one SMS route failing on an onboarding day would leave hundreds of new members outside (Part 11; Part 21, risk 17). Until now members were entered by a script (S05).

Requirement codes delivered here: EN3; PE3 in part (inviting the levels below; managing them is in a later stage of this phase).

## Scope

**In scope.**

- The `invitation` table and six routes: create, list, share again (resend), cancel (revoke), undo, decide (approve or do not approve, PA-53).
- The rules of the five invite rows of the Part 4 matrix, with the sanchalaka's cell amended by PA-37, through `action_by` on the invited role. Role `owner` maps to `owner.add` and answers `needs_second_person` until S33.
- An invitation for a number that is already an active member adds the assignment at once.
- Conversion: the first OTP sign-in of an invited number creates the member and grants every live invitation's assignment.
- OTP eligibility by live invitation or active, unfrozen membership, with the one answer `not_invited`.
- The full limits table of security.md section 10 for OTP, counted per number, per phone and per network address, with distinct numbers counted as well as sends.
- The second OTP provider: automatic on the second resend and when the first provider fails; one configuration value to change the order.
- The invitation page, `GET /join`.
- The Team tab shell, the Team landing with its People group, Invite, Pending invitations.
- Step-up proof on creating a taluk leader or higher invitation only; none for sanchalakas, hobli leaders, sharing again, cancel or undo (PA-36). Audit of every invitation event.
- Home's second button, "Add a helper" ("Add people" for leaders), added by this stage to S18's Home screen, the same way S25 completes the profile row: number typed or picked from the phone's contacts, Add, Share. A sanchalaka's addition then reads "Waiting for a leader's approval"; leaders approve in Pending invitations (PA-53).

**Out of scope.**

- Profile, photo and onboarding after the code: [S25](S25-onboarding-profile-photo-settings.md).
- Telling a leader that a number was locked, and a new-phone sign-in: [S26](S26-phone-binding-sessions-pinning-inbox.md).
- Reactivating a switched-off member, replacing a leader: [S27](S27-member-lifecycle-held-list.md).
- Adding organisations and inviting under one from the screen: [S28](S28-team-tab-organisations-viewing-switch.md). The column and the request field exist here.
- The second owner's confirmation for a new owner: [S33](S33-approvals-audit-trail.md). Invite from the taluk card: [S36](S36-map-screen-assignment.md).
- Invitations from an uploaded list: outline item A09; the desktop application is read-only and does not include it (PA-40).

## Dependencies and inputs

**Earlier stages.**

- [S18](S18-home-my-entries-settings-shell.md): the tab shell, to which the Team tab is added; the session store that holds the signed-in member.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): `require_step_up` on the server; `prove()` and the risky-action sheet on the phone.
- [S23](S23-permission-retrofit-generated-tests.md): the generator, oracle, request-builder pattern, response recorder and `contact_view`; an entry in `routes.yaml` for every route of S01 to S22.

Reached through them (each TESTED before this stage starts; not extra dependencies): S05 (OTP request and verify routes, `otp_code`, the provider interface, the stand-in route, the "This number is not invited" screen, the script that enters members); S22 (the five invite actions, `invitation.resend`, `invitation.revoke`, `invitation.undo`, `grant_assignment`, `end_assignment`, `GET /v1/me/assignments`, the generated action table); S14 (the area picker and `area`); S17 (the check-in answer, which carries the roles hash, PA-33); S02 (audit, `config`, repeat key); S01 (`expo-contacts` in the native list, for picking a number; typing it always works).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| A second SMS provider account, and the registered sender and template | Two stand-in adapters, `standin_a` and `standin_b`, on development and test; real delivery is an [X] row |
| Store links for the page (OQ-22, D17) | Placeholder links from `config` |
| The domain the page is served from (D2, D14) | The local stack's address |
| Kannada wording of the page, the share text and the screens (OQ-16) | Written in the session, marked awaiting review |
| Organisation name and logo on the page (D17) | S04's placeholders |

## Read first

- [security.md](../architecture/security.md): sections 1, 3, 6, 9 and 10. ADR-0023, ADR-0026.
- [screen-map.md](../architecture/screen-map.md): Tabs, Team, the last line of "What a notice opens". [design-system.md](../architecture/design-system.md): sections 4, 5, 8, 10.
- [system-overview.md](../architecture/system-overview.md): sections 2 and 4. [data-model.md](../architecture/data-model.md): sections 1, 2, 7.
- Master plan Part 4 ("A member's life in the system", "Invitation links"), Part 9 (sign-in layer), Part 12 (guard rails).
- Rules: `access-audit.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: `invitation`, `otp_attempt`, `otp_lock`, the `config` rows that S05 has not created (below); data dictionary.
2. **Eligibility.** One function decides whether a number may get a code: an active, unfrozen member, or a pending invitation not past `expires_at`. Unknown, expired, revoked, waiting for a leader, not approved, switched off and frozen all answer `not_invited`, with the same timing and no SMS, as S05 does.
3. **Create and decide.** `POST /v1/invitations` with the cases under API changes. Role and area level must agree (S22's rule), and the area must lie inside the caller's scope for the invited role's action. When the caller holds no hobli leader or higher role over the area, the row is saved as `waiting_for_leader` (PA-53). Decide: any one leader above over that area approves or does not approve (`declined`); never the inviter. On approval a new number's row becomes `pending` and its 7 days start; for a number that is already an active member the assignment is granted then and the row becomes `used`, with `used_at`, `member_id` and `assignment_id`. The create cases are checked again at approval. A waiting row never lapses and nothing counts or limits requests.
4. **List, share again, cancel, undo.** Share again restarts the 7 days and adds one to `resend_count`; it is allowed on a pending or expired invitation. Cancel (the revoke route) is final, works on a waiting row too, and allowed only to the inviter or a leader above the inviter, never a peer (PA-37). Undo: the inviter alone, within 30 days of `created_at`, or of `decided_at` where a leader approved (PA-53), ends the assignment the invitation granted with S22's `end_assignment` (reason `undone_by_adder`); from S27 on, ending the helper's only role also switches them off through S27's one function, so nobody stays signed in with no role; the helper's households stay counted and the people they added stay (PA-44).
5. **Conversion.** Inside S05's OTP verify transaction: if the number has no member, create one (active), with the `member_id` the phone sends when the server does not know that ID (a member lost in a restore and invited again; S05, PA-51); then for every pending, unexpired invitation of that number call `grant_assignment` (S22) and mark the invitation `used` with the member and assignment IDs. An invitation is used once.
6. **Limits.** Move every OTP limit to the rows of security.md section 10, read from `config`. Where S05 already enforces a row, keep its code and add only the missing rows and tests. The phone and address limits are checked before eligibility (activity 2), so at a limit every number gets the same 429. The address limit, for sends and for distinct numbers, counts only numbers that were refused or never verified: a number whose code was accepted in that hour (an `otp_code` row in state `used`) stops counting, so an onboarding day behind one shared address is not locked out (PA-51). The address is the one S05 defines. Each send, wrong code and refusal writes an `otp_attempt` row. Fifteen wrong codes in a day write an `otp_lock` for 1 hour and an audit entry `otp.number_locked`.
7. **Second provider.** Within one sign-in attempt the first send and the first resend use the first provider; the second resend uses the second. A send that the first provider refuses goes to the second at once. `otp_primary_provider` swaps the order without a release.
8. **The page.** `GET /join`: one static page, Kannada first, then English: the organisation's name, two lines of instructions, two store buttons. No script, no cookie, no form, no query value read, no link into the app.
9. **Team tab shell.** A `(team)` route group, loaded only when opened. The tab shows for hobli leaders and above: a role holding a Team action other than `invite.sanchalaka`. The landing shows the People group with the rows the role has.
10. **Own assignments on the phone.** Phone table `own_profile` (below), filled from `GET /v1/me/assignments` at sign-in, and again only when the roles hash in the check-in answer differs from the stored one (PA-33), so the tab and the role choices are right at an offline start.
11. **Invite screen**, with the confirmation sheet and the share sheet. **Pending invitations screen**, with "Waiting for your approval" first: each row has Approve and Do not approve, one tap each. **Add a helper**: the Home button and its screen, with the member's own invitations listed below, each with its state in plain words (Share again, Cancel, Undo).
12. **Permission entries and tests**: `routes.yaml`, request builders, interface tests, flows, screenshot matrix. Documentation updates.

## Files and modules

- `server/app/modules/people/invitations/` (`routes.py`, `service.py`, `page/join.html`), `server/app/modules/signin/` (eligibility, limits, provider choice, conversion), `server/migrations/`, `server/tests/`.
- `data/reference/permissions/routes.yaml`; `server/tests/permissions/requests/`.
- `apps/mobile/src/screens/team/` (landing, `invite/`, `pending/`), the tab and `(team)` route files, `apps/mobile/src/services/team/` (invitations client, share text), `services/own-profile/`, `storage/` (migration), `i18n/`.
- `tools/people/` (the member-entry script keeps working, now writing an invitation and converting it).

## Database changes

**`invitation`** (new). Rows are added; only the state columns change; nothing is deleted. UPDATE granted to the server login on `state`, `expires_at`, `resend_count`, `last_shared_at`, the three revoke columns, the three use columns and the two decision columns only.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key, made by the server |
| `mobile` | text | Not null; ten Latin digits |
| `role` | text | Not null; one of the seven roles |
| `area_id` | uuid | Not null; references `area` |
| `organisation_id` | uuid | Null; references `organisation` |
| `invited_by` | uuid | Not null; references `member` |
| `created_at`, `expires_at` | timestamp with zone | Not null; `expires_at` is 7 days after creation, approval or the last share, and is ignored while the row waits for a leader (PA-53) |
| `state` | text | `pending`, `used`, `revoked`, `waiting_for_leader`, `declined` (PA-53), or `awaiting_approval` (set only by S33). Expired is not stored: it is `pending` past `expires_at`. |
| `decided_by`, `decided_at` | uuid, timestamp | Null until a leader approves or does not approve (PA-53) |
| `resend_count`, `last_shared_at` | integer, timestamp | Default 0; null |
| `revoked_by`, `revoked_at`, `revoke_reason` | uuid, timestamp, text | Null until revoked; the reason is a code |
| `used_at`, `member_id`, `assignment_id` | timestamp, uuid, uuid | Null until used |
| `replaces_assignment_id` | uuid | Null; used by S27 |

- Unique: one pending or waiting row per `mobile`, `role` and `area_id` (partial unique index).
- Indexes: `mobile` where pending; `area_id, role, state`; `invited_by, created_at`.

**`otp_attempt`** (new, added only): `id` big integer; `at` timestamp; `kind` text (`send`, `wrong_code`, `refused`); `mobile_key` text (keyed hash of the number); `install_id` uuid, null; `address_key` text (keyed hash of the network address); `provider` text, null; `limit_code` text, null. Indexes on each of the three keys with `at`.

**`otp_lock`** (new, added only): `id` uuid; `mobile_key` text; `locked_at`, `locked_until` timestamps; `reason` text. Index on `mobile_key, locked_until`.

**`config` rows** added here: `invitation_valid_days` 7; `otp_wrong_codes_day` 15; `otp_lock_minutes` 60; `otp_primary_provider`; `join_store_link_android`, `join_store_link_ios`. S05's rows, which this stage reads and does not add again: `otp_resend_wait_seconds` 30 then 60; `otp_sends_per_number_15min` 3; `otp_sends_per_number_day` 6; `otp_sends_per_phone_hour` 10; `otp_numbers_per_phone_day` 5; `otp_sends_per_address_hour` 60; `otp_numbers_per_address_hour` 30 (and `otp_answer_floor_ms`). The migration inserts a row only when its key does not exist.

**Phone.** New table `own_profile`, one row: `assignments_json` text, `roles_hash` text, `fetched_at` timestamp. Additive; the phone schema version rises by one through the migration runner of S06.

## API changes

| Route | Class and action | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/invitations` | `role`; `action_by` `role`: `sanchalaka`, `hobli_leader`, `taluk_leader`, `admin` to their invite actions, `super_admin` and `data_team` to `invite.super_admin_data_team`, `owner` to `owner.add`. Subject: area. Step-up for `taluk_leader` and above only (PA-36). | `mobile`, `role`, `area_id`, `organisation_id` (optional) | `result`: `invited`, `waiting_for_leader`, `already_invited` or `assignment_added`; `invitation` (`id`, `mobile_last4`, `role`, `area`, `state`, `expires_at`) or `assignment`; `share_link` | 403 `not_allowed`, `needs_second_person`, step-up codes; 404 `not_found` (area outside scope); 409 `already_has_assignment`, `number_inactive_member`; 422 `bad_mobile`, `role_area_mismatch`, `organisation_not_found` | `Idempotency-Key`. Audit `invitation.created` or `assignment.granted`. |
| `GET /v1/invitations` | `role`; the five invite actions; subject: list; a member whose only invite action is `invite.sanchalaka` sees their own invitations (engineering default) | `state` (default `pending`, expired and, for a caller who may decide, `waiting_for_leader`; a member's own invitations come in every state, PA-53), `cursor`, `limit` 1 to 50 | `items[]`: `id`, `mobile_last4`, `role`, `area`, `organisation`, `state` (`pending`, `expired`, `used`, `revoked`, `waiting_for_leader`, `declined`), `can_decide`, `created_at`, `expires_at`, `resend_count`, `invited_by` (name only); `next_cursor`; `fetched_at` | 422 `bad_cursor` | A read. No audit. |
| `POST /v1/invitations/{id}/resend` | `role`; `invitation.resend` (the inviter); no step-up (PA-36). | none | `invitation`; `share_link` | 404 `not_found`; 409 `invitation_closed` | `Idempotency-Key`. Audit `invitation.resent`. |
| `POST /v1/invitations/{id}/revoke` | `role`; `invitation.revoke` (inviter or a leader above; PA-37). No step-up. | `reason_code`: `wrong_number`, `not_needed`, `other` | `invitation` | 403 `condition_not_met` (a peer); 404 `not_found`; 409 `invitation_closed`; 422 `bad_reason` | `Idempotency-Key`. Audit `invitation.revoked`. |
| `POST /v1/invitations/{id}/undo` | `role`; `invitation.undo` (the inviter). No step-up. | none | `invitation`, `assignment_ended_at` | 403 `condition_not_met`; 409 `undo_window_passed` (after 30 days), `not_used` | `Idempotency-Key`. Audit `invitation.undone`, `assignment.ended`. |
| `POST /v1/invitations/{id}/decide` | `role`; `invitation.decide` (a leader above over the invitation's area, never the inviter; PA-53). No step-up. | `decision`: `approve` or `decline` | `invitation` | 403 `not_allowed` (no leader role), `condition_not_met` (the inviter); 404 `not_found` (outside scope); 409 `invitation_closed` (not waiting), `already_has_assignment`, `number_inactive_member` (on approve, checked again); 422 `bad_decision` | `Idempotency-Key`. Audit `invitation.approved` or `invitation.declined`. |
| `GET /join` | `public` | none | The page (HTML) | none | A read. No audit. |

- **Create, by case.** A caller with no leader role over the area: the errors are answered at once, and a case that would succeed is saved as `waiting_for_leader` and takes effect on approval (PA-53). New number: a pending invitation. The same number, role and area already pending: `already_invited` with the existing row. Already waiting: a caller who may decide it approves it by this create, so a leader who is present adds the person at once; any other caller gets `already_invited` with the waiting row. An active member: the assignment is granted at once (`assignment_added`); the member's name is returned only if the caller could already see that member (S23's contact view). A switched-off member: `number_inactive_member`.
- **The list** returns invitations whose role the caller may invite and whose area lies inside the caller's scope for that role, waiting rows first for a caller who may decide them; the limit is in the query (five `scope_filter` terms joined by "or").
- **`share_link`** is the same address for every invitation. It holds no ID, number or token.
- **Changed, S05's routes.** OTP request: eligibility as activity 2; errors 429 with `otp_wait`, `otp_number_limit`, `otp_phone_limit`, `otp_address_limit`, `otp_number_locked`, each with `retry_after_seconds`. OTP verify: conversion as activity 5. The fields stay as S05 defines them: conversion reads the optional `member_id`, `device_id` and `device_code` of the request (PA-51).

## UI and UX

| Screen (screen map name) | Roles and entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Team landing (shell) | Hobli leaders and above; the Team tab | Shape of rows | Not applicable: People always has Invite | Rows show; each says it needs network | "Could not load. Nothing was changed." with Try again |
| Invite | Team landing, People | None needed | Not applicable | Says it needs network; keeps what was typed | The server's sentence; the form stays filled |
| Add a helper | Every member; Home's second button | None needed | Own list: "No one added yet" | Says it needs network; keeps what was typed | The server's sentence; the form stays filled |
| Pending invitations | Team landing, People | Shape of rows | "No invitations are waiting" with Invite | Needs network and says so; shows no old list | As Team landing |

- **Invite.** Three questions in one scroll: mobile number (number keypad; Kannada digits converted); role, as choice rows holding only the roles the member may invite; area, the picker of S14 limited to the member's own areas and the level the role needs. Main button: Invite.
- **Confirmation** (the risky-action sheet): the number in groups of digits, the role and the area in words, "This person will be able to sign in and collect." Then, for a taluk leader or higher only, "Confirm it is you" (PA-36).
- **Success**: a tick, "Invitation ready", and Share. Share opens the phone's share sheet with two lines in Kannada and English and the link. A second button, Invite another, keeps the role and area.
- **Already a member**: "This person is already a member. The new role has been added." No share step.
- **Pending invitations.** Each row: last four digits, role, area, "expires in 3 days" or "expired", who invited. Actions: Share again; Cancel, with a reason, for the inviter and leaders above the inviter; Undo for the inviter within 30 days.
- **Add a helper.** Mobile number (typed, or picked from contacts), Add, then Share. Role is sanchalaka and area is the member's own; a leader's "Add people" opens Invite. No passcode (PA-36). A sanchalaka's row reads "Waiting for a leader's approval", then "Approved", "Joined" or "Not approved"; Share is offered from the start, since the link opens nothing by itself (PA-53).
- The tab bar shows Team between My entries and Announcements, for leaders only. A sanchalaka and the data team see three tabs.
- Wording keys under `team.*`, `invite.*`, `pending.*`, `join.*` (the share text), and the new OTP limit codes under `otp.*`.

## Security and privacy

- Enforce: nobody invites a role their matrix row does not give, or an area outside their own. The server decides; the role choices on the screen are only a convenience.
- The link and the page carry no secret. Entry depends only on the invited number receiving its code.
- One answer, `not_invited`, for every refused number. The answer and its timing do not show whether a number is known.
- Limits count distinct numbers as well as sends, and a number that has signed in stops counting against its address, so a hall of new members on one address is not locked out (PA-51). An install identifier can be reset by an attacker; the per-address and per-number limits are the backstop.
- Audit: created, resent, revoked, used; every OTP refusal and lock. IDs only; a number that is not a member's is stored in the audit trail as a keyed hash.
- Never log: a mobile number, a code, the share text. Never return: an invitee's full number in a list (last four only).
- The create answer can show a leader that a number is already a member. This is accepted: only numbers the leader could invite, each attempt audited.
- There is no invitation SMS. Nothing is sent to the invited number until that number itself asks for a code.

## Tests

- **Generated permission cases** for the six `role` routes (33 each, 198 in all), including: a sanchalaka invites a sanchalaka in their own area only; a sanchalaka cannot decide any request and a leader cannot decide one outside their area (PA-53); a peer cannot cancel a peer's invitation; a taluk leader cannot invite a taluk leader; a hobli leader invites only sanchalakas in their hobli; an admin cannot invite outside their district; the data team invites nobody.
- **Interface (pytest, real PostgreSQL).** Create: each case and each error; repeat with the same key. Expiry: with the clock moved 7 days and 1 second, the number gets `not_invited`. Revoke, then a code request: `not_invited`, 0 messages at the stand-in. S05's eligibility cases (unknown, switched off, frozen) still answer `not_invited` with identical bodies. Used once: after conversion the invitation is `used` and a second member cannot be made from it. Two invitations for one number: both assignments exist after one sign-in. Share again on an expired invitation: the number is admitted again. Role `owner`: `needs_second_person`.
- **Forwarded link.** A number with no invitation asks for a code: `not_invited`; the stand-in providers hold 0 messages for it.
- **Limits**, one test per row of security.md section 10 that concerns OTP, with a frozen clock; the hall case: 40 invited numbers sign in one after another from one address in an hour and none is refused; the probing case: after 30 unknown numbers from one address, a stranger's and a member's number get the same 429; 15 wrong codes lock the number for 60 minutes.
- **Providers.** Send 1 and 2 reach `standin_a`, send 3 reaches `standin_b`; with `standin_a` failing, send 1 reaches `standin_b`; the configuration value swaps the order.
- **The page.** The source holds no script tag, form, cookie header, number or identifier; it is the same bytes for any query string.
- **Maestro, emulator.** `team-tab-by-role` (7 roles: 3 or 4 tabs); `invite-sanchalaka` (invite, no passcode, the share text captured by a test-build hook, pending row, cancel); `add-helper-home` (a sanchalaka adds a sanchalaka from Home by a picked contact, shares, sees "Waiting for a leader's approval"; a taluk leader approves in Pending invitations; the row reads "Approved"; undo); `no-lock-collect` (S19's flow, now with "Add a helper"); `invited-first-sign-in` (a clean install signs in with the invited number and holds the assignment); `not-invited`.
- **Load marker.** In a sanchalaka's session no module under `screens/team/` is evaluated.
- **Screenshot matrix** for the three screens and the two sheets. Fixtures: the permission world; `invitations-mixed` (pending, expired, used, revoked).

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The link is forwarded to someone else | They see the page and the store. Their number gets no code. |
| No leader answers a helper's request | It stays waiting and never lapses; every leader above over that area can approve it; a leader who is present can add the helper themselves at once (PA-53) |
| The member typed a wrong number | Cancel it. If that person already signed in, the adder undoes it within 30 days; after that, one leader above ends the role or stops them (S27, PA-44). |
| The first SMS provider is down | The second carries the code; the technical team can swap the order. Members who already have a PIN are not affected. |
| An invitation is revoked after the link was shared | The number gets `not_invited` |
| The inviter is moved or switched off before the invitee signs in | The invitation stands: access follows the area, not the inviter (Part 4) |
| The code is verified a second after the invitation expires | Refused as `not_invited`; the leader shares again |
| Two leaders invite the same number to two areas | Both stand; one sign-in grants both assignments |
| The reply to Invite is lost | The repeat with the same key returns the first answer; one invitation exists |
| A hall of new members shares one network address | Numbers that have signed in do not count; only the 31st number in an hour that has not signed in waits |

## Acceptance criteria

- [A] The generated cases for the six `role` routes pass: 198 cases, 0 differences from the oracle (PA-53).
- [A] For each of the 7 roles, the roles offered on Invite equal the roles the matrix lets that role invite, and the server refuses every other role and every area outside the caller's own.
- [A] An invitation is refused 7 days and 1 second after creation, and admitted again after Share again.
- [A] After revoke, a code request for that number answers `not_invited` and the providers hold 0 messages.
- [A] A number with no invitation and no membership gets `not_invited` and 0 messages (the forwarded-link case).
- [A] The first sign-in of an invited number creates 1 member and the invited assignment, with the member ID the phone sends when the server does not know it (PA-51); the invitation is `used`; a second conversion is impossible.
- [A] Inviting an active member's number grants the assignment at once and writes `assignment.granted`; inviting role `owner` answers `needs_second_person`.
- [A] Each OTP limit row of security.md section 10 is refused at its number with its code: 4th send in 15 minutes, 7th in a day, 11th from one phone in an hour, 6th number from one phone in a day, 61st send and 31st number from one address in an hour, counting only numbers refused or never verified (PA-51); 15 wrong codes lock for 60 minutes.
- [A] The second resend is carried by the second provider, and a failed first provider is replaced within the same request (2 tests).
- [A] The page source holds no script, form, cookie, number or identifier, and is byte-identical for any query string.
- [A] `team-tab-by-role` shows 4 tabs for owner, super admin, admin, taluk leader and hobli leader, and 3 for sanchalaka and data team.
- [A] In a sanchalaka's session on the emulator's release build, the Team load marker stays unset.
- [A] Creating a taluk leader or higher invitation is refused without a step-up proof; creating a sanchalaka or hobli leader invitation, sharing again, cancel and undo need none (PA-36); each writes 1 audit entry holding no number.
- [A] Screen checklist for Team landing, Invite, Pending invitations and Add a helper: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [A] The seven routes are in the route registry, `routes.yaml` and the OpenAPI snapshot; the PE8 scan of S23 still finds 0.
- [F] On two real phones: a leader shares an invitation to WhatsApp, the second phone opens the link, sees the page in Kannada and English, and signs in with the invited number.
- [X] A real code is delivered through each of the two SMS providers on the test environment (stand-in now: the two stand-in adapters).
- [X] The page is served at the organisation's address with the real store links (stand-in now: the local stack and placeholder links).
- [A] In `add-helper-home` a sanchalaka adds a sanchalaka from Home in 3 steps (number, Add, Share) with 0 passcode prompts; the row reads "Waiting for a leader's approval" and the number gets `not_invited` with 0 messages until a leader approves (PA-53).
- [A] An unused invitation is cancelled by its inviter and by a leader above the inviter, and a peer's cancel is refused (3 cases).
- [A] The inviter's undo ends the assignment on day 29 and answers `undo_window_passed` on day 31, counted from the approval where a leader approved (PA-53); anyone else's undo is refused; the helper's households stay counted.
- [A] Over 10 check-ins with an unchanged roles hash the phone calls `GET /v1/me/assignments` 0 times; after a role change, once.
- [A] `no-lock-collect` goes on from Home to "Add a helper", Add and Share with 0 unlock prompts (moved from S19, PA-49).
- [A] The 31st unknown number from one address in an hour gets 429 `otp_address_limit`; a stranger's and a member's number asked for next get the same status, code and fields; 40 invited numbers that each sign in from one address in an hour are never refused (PA-51).
- [A] A sanchalaka's addition is saved as `waiting_for_leader`; one approval by a hobli leader, a taluk leader or an admin over that area (3 of 3) makes it `pending` with no step-up, and the first sign-in then grants the assignment; the inviter, a peer sanchalaka and a leader outside the area are refused (3 of 3); a decline leaves `not_invited`; the row still waits after the clock moves 60 days; each decision writes 1 audit entry with who decided; a leader's create for a number that is waiting approves it; approving an active member's number grants the assignment and marks the row `used` (PA-53).
- [A] A hobli leader's or higher leader's own addition of a sanchalaka is `pending` at once, with 0 approval steps (PA-53).

## Completion conditions

- The script that enters members now goes through the invitation and conversion code; no second way to create a member exists.
- Every limit is a `config` row, and the list equals security.md section 10.
- Every Kannada key added here, and the page text, is marked awaiting review.

## Documentation updates

- `docs/data-dictionary.md`: `invitation`, `otp_attempt`, `otp_lock`, the `config` rows, the phone table `own_profile`.
- OpenAPI snapshot and generated types. `docs/architecture/screen-map.md`: Team landing (shell), Invite, Pending invitations.
- `docs/architecture/security.md` section 1: the provider order rule; section 10 if a default changes while building.
- `.claude/rules/access-audit.md`: members are created only by conversion. `ops/runbooks/`: swapping the OTP provider order.
- `ops/secrets-inventory.md`: the second provider's credential, by name. `docs/FIELD-VERIFICATION.md`: the [F] and two [X] rows.
- `tools/i18n/sources.yaml`: the invitation page's Kannada (PA-26).

## Handoff

- **S25** starts onboarding where conversion ends, adds name and photo columns to `own_profile`, and completes the profile of a member who has no name yet.
- **S26** sends the "number locked" notice from the `otp.number_locked` event, treats a sign-in on a second phone, and sends `helper_waiting` and `helper_decided` from this stage's create and decide (PA-53).
- **S27** uses `replaces_assignment_id` and the invite route when a leader is replaced by a new number, and applies its last-role rule after an undo. **S28** fills the other groups of the Team landing and adds the organisation choice to Invite.
- **S33** replaces `needs_second_person` for role `owner` with an approval request, using state `awaiting_approval`. **S36** opens Invite from the taluk card with the area filled in.
- Stand-ins left: stand-in SMS adapters (real providers at gate G1); placeholder store links and page address (gate G1); Kannada awaiting review (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |
| OQ-22 | Input with stand-in: placeholder store links until the permanent application ID is chosen |
| D17 | Input with stand-in: placeholder organisation and app name on the page; owner decision before gate G2 |
| D2 | Input with stand-in: the page's address and the SMS sender belong to the owning body; needed at G1 |
| D11 | Default adopted: an admin is invited for a district, or for a taluk under an organisation |

## Master plan sections implemented

- Part 4: "A member's life in the system" (Invite; First sign-in, as far as the member and assignment); "Invitation links"; the five invite rows of the matrix.
- Part 9: the sign-in layer (invited or member numbers only, limits, a second OTP route). Part 11: MSG91 plus a second route. Part 12: invite in the Team tab; guard rails.
- Part 5: the Team tab for leaders; screens invite and pending invitations. Part 3: EN3, PE3 (invite). Part 21: risk 17.
- Part 18, Stage 3: "Invitations and their links"; "The invitation page"; tests "Invitation expiry and revoking. OTP limits."; the forwarded-link acceptance line.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Eligibility with one answer
- [ ] 3 Create, with its cases, and decide
- [ ] 4 List, share again, revoke
- [ ] 5 Conversion inside OTP verify
- [ ] 6 The full limits table, `otp_attempt`, `otp_lock`
- [ ] 7 Second provider
- [ ] 8 The page
- [ ] 9 Team tab shell
- [ ] 10 `own_profile` on the phone
- [ ] 11 Invite and Pending invitations screens
- [ ] 12 Permission entries, tests, documentation updates
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

- 2026-12-21: updated for PA-33, PA-36, PA-37 (owner's decisions of 2026-12-21): any member adds sanchalakas from Home; cancel, undo; fewer step-ups.
- 2026-12-22: updated for PA-44 (owner's decisions of 2026-12-22): after the undo window one leader acts, with no request.

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): a sanchalaka's addition waits for one leader's approval; the decide route. Criteria 1, 15 and 19 rewritten in place; two appended.
- 2026-12-22: sign-off review (PA-51): conversion takes the phone's member ID; contacts library is S01's.
- 2026-12-22: sign-off review (PA-49, PA-51): limits before eligibility; verified numbers stop counting; helper flow.
- 2026-12-22: final review fix for PA-44: an undone helper with no other role is switched off from S27 on.
