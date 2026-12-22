# S26. Phone binding, sessions, the pinned connection and the inbox

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member has one bound phone. A sign-in on a second phone tells every active holder of the level directly above (for an owner, super admin or data team member, all owners); the old phone stops reading, keeps collecting, and its waiting records still arrive, held, on its upload credential. Senior roles' sign-ins end after 30 days, a reused refresh token ends the session and tells the member, and a member who has not used the app for 30 days signs in again with a code (no flag to anyone: PA-29). The phone shows what each session answer means, and households never wait for a sign-in: after `session_expired`, `member_switched_off` or `frozen` (a locked owner, PA-45) the phone keeps collecting and sends on its upload credential, the server stores, receipts and holds, and the collector sees "Sent", with "with your leader" (PA-34, [ADR-0041](../decisions/0041-sessions-that-never-interrupt-collection.md)). An install marked lost binds again only by a fresh OTP sign-in, as the criteria say. The app talks to the API only over a connection pinned to the team's TLS key or its spare. The final inbox model exists: one pair of tables, one "inbox since marker" route, read state kept on the phone only and never sent (PA-30), the Inbox and the notice screen, the unread count and the Important slot on Home, and system notices stored as a kind and parameters, worded on the phone.

**Why.** EN6: one active phone per member; a second phone needs a fresh OTP and tells the leader (Part 3; Part 4 "A member's life"). Part 9's sessions and connection layers. Leaders and owners must be told things from this phase, so the inbox moves here (PA-03, [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md)); one model avoids three (TRB-08). Pinning to two keys lets a key change without locking phones out (SEC-09, [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md)).

Requirement codes delivered here: EN6; AN2 (the inbox as the delivery, system kind; push is S41); AN3 in part (the Important slot stays on Home until the item is opened, and read state stays on the phone: PA-30).

## Scope

**In scope.**
- New-phone notice in S05's verify step; the leaders-directly-above query; all owners for owners, super admins and the data team (SEC-13).
- Session rules of security section 2 that S05 left: the 30-day absolute limit for owners, super admins, admins and the data team; the token-reuse notice; `end_sessions` and the binding functions `replace_device` and `mark_device_lost` (routes for the latter are S27's).
- The 30 quiet days rule as PA-29 leaves it: the next use needs an OTP, through S05's idle rule when the session is next used; no flag, notice or nightly job.
- The phone's handling of `phone_replaced`, `phone_lost`, `member_switched_off`, `frozen` (a locked owner) and `session_expired`: keep collecting and send on the credential in every case (PA-34).
- Release of an expired session's held households when the same member next signs in on the same phone and lists them by ID and hash (engineering default, OQ-35).
- The old phone's waiting records arriving Held through the credential, end to end (the engine is S16's).
- Pinning by build plugin, API hosts only; the local "update the app" mode after repeated pin failures; renewed certificate on the same key.
- The inbox: `announcement`, `announcement_recipient`, `GET /v1/inbox`, `send_notice`, the notice-kind registries on server and phone, `inbox_item` with its read state kept on the phone, Inbox, Announcement or notice, the Home unread line and Important slot, the inbox marker in the check-in answer.
- The notice kinds of this stage: `new_phone_signin`, `token_reuse`, `otp_number_locked`, and for S24's helper approval `helper_waiting` and `helper_decided` (PA-53).

**Out of scope.**
- Push, its registration and the unmutable security class in use: S41. Composing, audiences, Important sending and muting: S55.
- Switch-off, number change and the lost-phone action with its screen: [S27](S27-member-lifecycle-held-list.md). The owner lock (PA-45): S41. Release of households held for a stop: S38 (PA-44).
- Notice kinds of later stages, registered by them: S27 (lifecycle), S33 (`approval_waiting`, `approval_reminder`, `approval_result`), S38 (`correction_decided`, `record_held_or_returned`), S39 (`record_set_aside`, `family_request_due`, `family_request_updated`), S40 (`verification_sample_ready`), and "New form version" (screen map) from the stage that publishes forms.
- A leaders' view of when phones were seen or what they hold: none exists (PA-29).

## Dependencies and inputs

**Earlier stages.**
- [S16](S16-full-sync-engine.md): the engine's credential fallback and `sign_in` pause, the `shared-phone` and `held-on-credential` tests to extend.
- [S17](S17-checkins-secured-trim-reconciliation.md): the check-in answer and run, extended with the inbox marker (PA-32).
- [S19](S19-app-lock-step-up-sign-out-nudges.md): sign-out removing only tokens, the alerts explain-and-ask, the Home reminder slot, the protected-screens list.
- [S23](S23-permission-retrofit-generated-tests.md): `routes.yaml` entries, the generated tests with the five special callers, the PE8 response scan, `contact_view`.
- [S25](S25-onboarding-profile-photo-settings.md): the member's name and roles on the phone (`own_profile`), the leaders-directly-above query behind `leaders_above[]`.

Reached through them: S05 (verify, sessions, `device.binding_state`, `session.absolute_expires_at`, the state answers), S22 (assignments, roles and areas), S24 (audit `otp.number_locked`), S18 (Home slots, Announcements tab placeholder, the Update screen), S08 (hold `not_bound_phone`), S03 (`ops/tls/make-keys`, `renew-check`), S04 (components), S02 (audit, repeat keys).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The live TLS key and spare, held by two people (D6, D14) | Keys made by `make-keys` in each CI run; `api-pins.production.json` empty until G1, refused by S29's release checks |
| Two physical phones for a new-phone sign-in | Two emulators in CI; [F] row |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [security.md](../architecture/security.md) sections 2, 4, 6 and 7. [system-overview.md](../architecture/system-overview.md) section 6. [screen-map.md](../architecture/screen-map.md): Announcements, Home, "What a notice opens". [data-model.md](../architecture/data-model.md) sections 2 and 8. [design-system.md](../architecture/design-system.md) sections 5, 6 and 10.
- [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md), [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), [ADR-0041](../decisions/0041-sessions-that-never-interrupt-collection.md), [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md).
- `.claude/rules/access-audit.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`. Master plan Part 4 (a member's life), Part 9 (sessions, connection), Part 14.

## Implementation activities

1. **Prove the platform facts**: on the emulator and simulator, a pinned request to a key outside the pins fails; the failure reaches the network client as a distinguishable error; a request to an unpinned host still works. Record the results in ADR-0022.
2. **Server migration**: the two inbox tables, the sequence `inbox_seq`, `config` rows; grants; data dictionary.
3. **Leaders above** `server/app/core/people/leaders.py`: `leaders_directly_above(member_id)` returns active, unfrozen members holding the nearest level above any of the member's assignments, in an area containing it, going one level higher when a level is empty; for an owner, super admin or data team member, all active owners (data team: engineering default). Reuse S25's query if it is one function; otherwise move it here with its answer unchanged.
4. **Notice service** `server/app/modules/announcements/`: the kind registry (`key` matching `[a-z][a-z0-9_.]*`, parameter schema of IDs, codes, counts, times, a member's display name and the last four digits of a number (PA-53), `class` `security` or `system`, recipients rule, `opens`); `send_notice(kind, member_ids, params, source_key)` writes one `announcement` and its recipient rows in the caller's transaction, refuses unknown kinds and parameters outside the schema, and writes audit `notice.sent` (kind, count). A repeated `source_key` sends nothing. S41 adds push here.
5. **New phone**: in S05's verify transaction, when an earlier bound device of the member becomes `replaced`, or when the member's last phone was marked `lost` (the same phone binding again included; PA-51), send `new_phone_signin` (member ID and name, role, area, time) to `leaders_directly_above`; source key `new_phone:<device id>:<ID of the code used>`, so a repeated verify sends nothing and a phone that binds a second time still tells them (engineering default). **Helper approval** (PA-53): S24's create, when it saves a `waiting_for_leader` row, sends `helper_waiting` (the adder's name, the area, the number's last four) to the leaders directly above the adder over the invitation's area (`leaders_directly_above`, limited to that area), source key `helper_waiting:<invitation id>`; S24's decide sends `helper_decided` (result code, last four) to the adder, source key `helper_decided:<invitation id>`. Both are class `system`; `helper_waiting` opens Pending invitations and `helper_decided` opens Add a helper.
6. **Session rules**: at sign-in set `absolute_expires_at` to 30 days for a member holding owner, super admin, admin or data team; on S05's `session.token_reuse`, send `token_reuse` to the member; `end_sessions(member_id or device_id, reason)`, `replace_device` and `mark_device_lost` (binding state, sessions ended, audit), for S27's routes. `release_after_expiry(member, device, listed)`: at the first check-in after an OTP sign-in on the same bound device, release the households held `no_live_sign_in` for that member and device whose ID and hash the phone lists, through S17's released status event, which writes its `household_release` row (PA-51) (engineering default, OQ-35).
7. **Number locked**: on S24's `otp.number_locked`, send `otp_number_locked` to the leaders above the member holding the number, or to the inviter of a pending invitation.
8. **No quiet check** (PA-29): a member who has not used the app for 30 days gets `session_expired` at the next request through S05's idle rule and signs in with a code. Nothing is flagged, no notice is sent and no job looks for quiet members.
9. **Inbox route** and the check-in field (API changes); `routes.yaml` entry; generated tests.
10. **Phone migration** (phone schema version plus one): `inbox_item`; `phone_status` keys `inbox_marker`, `account_state`.
11. **Phone inbox service** `services/inbox/`: fetch only when the check-in reports an `inbox_marker` above the phone's, when a push arrives (S41) or on Try again, with a session and network (PA-32); store in one transaction; keep read state on the phone only: `read_at` is set when the member opens an item and is never sent (PA-30). The phone notice registry maps each kind to `notices.<camelCaseKind>.title` and `.body` with named parameters and to an `opens` target (`inbox_item`, `record`, `sync_details`, `approvals`, `family_request`, `verification_calls`, `pending_invitations`, `add_helper`); a kind, or a target, this build does not know shows `notices.general.*` and opens the item.
12. **Session answers on the phone**: `phone_replaced`, `phone_lost`, `member_switched_off`, `frozen` (a locked owner) and `session_expired`: remove only this member's tokens, set `account_state`, show the Home banner, keep collecting, send on the credential (S16), with no sign-in before sending (PA-34). A household the server holds reads "Sent", with the line "with your leader"; "Needs attention" is kept for what the collector must do. After the next OTP sign-in on this phone, the first check-in lists the member's households held `no_live_sign_in` by ID and hash.
13. **Pinning** `apps/mobile/plugins/with-api-pins.js`: from build configuration `API_PINS` (host and two SHA-256 public-key hashes per host), write the Android network security configuration (a pin set per host, no expiry) and the iPhone pinned-domains entries. Development: no pins; preview: the CI stack's pair; production: `apps/mobile/config/api-pins.production.json` (live host and S31's demonstration host). The file store and push services are not listed.
14. **Pin failure**: after 3 consecutive pin-class failures to the API host while the phone's own check says the internet is reachable (engineering default, PA-46), set `pin_failure`, pause sending, keep collecting, and open S18's Update screen in a new `connection` mode; a later successful API request clears it. A certificate-date error is not a pin failure and is never counted here: S16's line "Check the phone's date" shows instead (PA-51).
15. **Screens**: Inbox, Announcement or notice, the Home unread line and Important slot, banners, the Update mode; wording; flows; documents.

## Files and modules

- `server/app/modules/announcements/` (`models.py`, `notices.py`, `kinds.py`, `routes.py`), `server/app/core/people/leaders.py`, `server/app/modules/signin/` (hooks), `server/migrations/versions/`, `server/tests/announcements/`, `server/tests/signin/`; `data/reference/permissions/routes.yaml`.
- `apps/mobile/plugins/with-api-pins.js`, `apps/mobile/config/api-pins.production.json`; `src/services/inbox/`, `src/services/auth/account-state.ts`, `src/network/` (pin-failure class), `src/screens/announcements/`, `src/screens/home/` (slots, banners), `src/screens/update/` (mode), `src/storage/migrations/` (one step), `src/i18n/`.

## Database changes

**Server.**

| Table | Columns | Rules |
| --- | --- | --- |
| `announcement` | `id` uuid; `kind` text `system`, `ordinary` or `important`; `notice_kind` text, null unless system; `class` text; `params` jsonb; `title_kn`, `title_en`, `body_kn`, `body_en` text, null; `sender_member_id` uuid, null; `audience` jsonb, null (S55); `source_key` text, unique, null; `created_at` timestamp; `ends_at` timestamp, null | Append-only by grants and trigger. Kept to closure. |
| `announcement_recipient` | `announcement_id`, `member_id` uuid, primary key on both; `seq` big integer from `inbox_seq`, unique | Append-only by grants: nothing about fetching or reading is written back (PA-30). Index (`member_id`, `seq`). |

`config`: `session_absolute_days` 30, `inbox_page` 50, `pin_failures_before_notice` 3.

**Phone**, phone schema version plus one: `inbox_item` (`id` text, primary key; `kind`, `notice_kind`, `class` text; `params` text JSON; `title_kn`, `title_en`, `body_kn`, `body_en` text; `created_at`, `ends_at` text; `seq` integer, indexed; `read_at` text, set on this phone when the item is first opened and never sent).

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/inbox` | `member`, `own_data.use` | `since` (seq, default 0), `limit` 1 to 100 | `items[]`: `id`, `kind`, `notice_kind`, `class`, `params`, the four texts, `created_at`, `ends_at`, `seq`; `marker`; `has_more` | 401 and 403 session codes; 422 `bad_marker`, `bad_limit` | A read that writes nothing; no audit |
| `POST /v1/sync/checkin` (S17), answer adds | as S17 | none | `inbox_marker` (the caller's newest `seq`), with a session only | as S17 | as S17 |
| `POST /v1/sync/checkin` (S17), request adds | as S17 | `held_listed[]` (`record_id`, `payload_hash`, S17's field), at most 200, with a session only | `released[]` IDs | as S17 | as S17; audit `held.released_after_expiry` with the count |

Only the caller's own rows are read, by a filter inside the query. The route refuses the upload credential and is in the OpenAPI snapshot. No route takes read or acknowledged marks (PA-30).

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Inbox | Announcements tab; Home unread line | Shape of rows | "Nothing here yet" | Cached items (W); fetch waits for network | "Could not fetch new items. What you have is still here." with Try again |
| Announcement or notice | Inbox; Home Important slot | Shape | Not applicable | W; nothing is sent | Unknown kind: the general notice wording |

- Inbox: newest first; Important items not yet opened first; unread in bold with a dot and the word "New"; each row a kind icon, title and date. Success: opening an item clears its unread mark on this phone; nothing is sent (PA-30).
- Notice: title and body in the app's language, with a switch to the other language when both exist; a system notice worded from its kind; a button to what the kind opens. There is no acknowledgement button (PA-30).
- Home: "3 new in Announcements" opening Inbox; the Important slot shows the oldest unopened Important title until it is opened or ends; the tab shows the count. Every count is worked out on the phone. Banners: phone replaced, phone lost, switched off, locked (an owner), session expired, each saying "You can keep adding families. They are sent and wait with your leader." Switched off begins with the plain wording S27 gives: access is paused, saved families are safe, please speak to your leader. It has no button (PA-44). Session expired adds "Sign in again when you have network" (PA-34).
- Update available or required gains the `connection` mode: "This app needs an update to connect safely. Your families are safe on this phone." Collection stays open.
- Keys: `inbox.*`, `notices.newPhoneSignin.*`, `notices.tokenReuse.*`, `notices.otpNumberLocked.*`, `notices.general.*`, `home.inbox.*`, `home.account.*`, `update.connection.*`.

## Security and privacy

- Enforce: one bound phone; the credential reads nothing and is refused by the inbox route; pins for the API hosts only; notices carry IDs, codes, counts, times and a member's display name, never family data or a mobile number.
- Never log or audit: tokens, credentials, notice texts, member names. Audit `notice.sent` holds kind and count; session and device changes hold IDs.
- Inbox items live only in the encrypted member database. No owner's or super admin's number in any answer (PE8 scan).

## Tests

| What | How | Expected |
| --- | --- | --- |
| New phone | pytest, permission world | Sanchalaka signs in on phone B: each hobli leader of the area gets 1 notice; a super admin's new phone: every owner gets 1; repeat of the verify: 0 more; after "phone lost", a sign-in on another phone and on the same phone: 1 each |
| Leaders above | pytest | Empty nearest level falls to the next; switched-off and frozen holders get none |
| Old phone upload | Tier 1 and two emulators | Phone A replaced: its 5 waiting records arrive held `not_bound_phone`; A shows the banner and saves a sixth, which also arrives held |
| Session rules | pytest, fake clock | Admin session ends at 30 days though used daily; sanchalaka's does not; token reuse ends the session and sends 1 `token_reuse` |
| No quiet check | pytest, fake clock | A member idle 31 days is answered `session_expired` at the next request; no job named `people.quiet_check`, no flag column and 0 notices about quiet members exist |
| Number locked | pytest with S24's lock | 1 notice to each leader above, or to the inviter |
| Inbox route | Interface tests | Good, bad marker, paging 230 items, another member's items never returned, special callers, upload credential refused; a fetch writes 0 rows |
| Registry | Unit, both sides | Unknown kind and bad parameter refused on the server; on the phone an unknown kind and an unknown target fall back to the general wording |
| Later kinds fit | Unit | Test kinds shaped like S33, S38, S39 and S40's (request ID, record ID with result code, count) store, fetch, word and open their targets |
| Read on the phone | Jest and Maestro | Items opened offline lose their unread mark, still after a restart and once the network returns; 0 requests carry read state |
| Pinning | Emulator (the newest image and an Android API 24, Android 7.0, image, as S01's job) and simulator against the TLS stack | Live key: works; spare key: works; another key from a trusted CA: refused; renewed certificate on the same key: works; file store with another key: works. The same five on API 24, so a pin set or certificate chain that Android 7.0 does not accept fails here, before G1 (the live chain is a line of S03's provider checklist) |
| Never wait for sign-in | Maestro and pytest | For `session_expired`, `member_switched_off` and `frozen`: 2 households saved and sent on the credential, 0 sign-in prompts before sending, held, shown "Sent" with "with your leader"; after an OTP sign-in on the same phone the expired-session ones are released |
| Pin failure | Maestro | 3 failures while the phone's own check says the internet is reachable: the `connection` mode shows; 3 with no internet, or with the phone's date 3 years back: it does not. Add household still works; recovery clears it |
| Screens | Component tests, screenshot matrix | The checklist of design-system section 10 |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A SIM is swapped and someone signs in on a new phone | The old session ends; leaders (or all owners) are told |
| The old phone still holds waiting records | They arrive held on the credential |
| A push never arrives (S41 onward) | The inbox catches up at the next open |
| An item is opened offline | Its unread mark clears on the phone; nothing waits to be sent |
| The server presents an unknown key | Refused; after repeated failures the app asks for an update; collection continues |
| A session expires where no SMS arrives | Collecting and sending continue on the credential; the households wait held until the member signs in again on that phone |
| The TLS certificate is renewed | Same key, same pins; nothing changes |
| A notice kind is newer than the app | The general wording shows; the item opens |

## Acceptance criteria

- [A] A second-phone sign-in ends the first session, sends exactly 1 notice to each active holder of the level directly above (all owners for an owner, super admin or data team member), and a repeat sends 0 more.
- [A] After replacement, 5 of 5 waiting records and 1 new record on the old phone arrive held `not_bound_phone`, and the old phone shows the replaced banner.
- [A] Sessions of owners, super admins, admins and the data team end at 30 days of use; a sanchalaka's does not; token reuse ends the session and sends 1 notice.
- [A] A member idle for 31 days is answered `session_expired` at the next request and signs in with a code, and no flag, notice or job about quiet members exists (PA-29).
- [A] The inbox route passes good and bad tests, returns 0 rows of another member, writes 0 rows when it answers, refuses the upload credential and the five special callers as S23's oracle says, and the PE8 scan finds 0 numbers.
- [A] Ten items opened offline keep their read state across a restart, and 0 requests to the server carry read state (PA-30).
- [A] Notice kinds shaped like those of S33, S38, S39 and S40 (4 of 4) store, fetch and open their targets; an unknown kind shows the general wording.
- [A] The preview build accepts the stack's key and spare, refuses another key from a trusted authority, accepts a renewed certificate on the same key, and reaches the unpinned file store (the newest Android emulator image, the Android API 24 image and the simulator, 4 of 4 each).
- [A] Three pin failures with the internet reachable by the phone's own check show the `connection` mode while Add household still saves; three failures with no internet do not (PA-46).
- [A] Screen checklist for Inbox, Announcement or notice, the changed Home and the Update `connection` mode: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [X] The production build pins the live key and spare made by the key holders (G1).
- [F] With two physical phones, a new-phone sign-in reaches the leader's inbox and the old phone's waiting records arrive held.
- [A] After `session_expired`, `member_switched_off` and `frozen` (3 cases), the phone saves 2 households each and sends them on the credential with 0 sign-in prompts; each arrives held and reads "Sent" with "with your leader", never "Needs attention" (PA-34).
- [A] After an OTP sign-in by the same member on the same phone, the listed households held `no_live_sign_in` are released at the next check-in (3 of 3); a wrong hash, another member's and another device's are not (3 of 3).
- [A] A fresh OTP sign-in from an install whose device row is `lost` binds that phone again and keeps the mark in history (1 of 1), as before PA-34; until then that install's credential uploads arrive held.
- [A] After "phone lost", an OTP sign-in on another phone and one on the same phone (2 of 2) each send exactly 1 `new_phone_signin` to every leader directly above, or to all owners for an owner, super admin or data team member; a repeated verify sends 0 (PA-51).
- [A] A sanchalaka's addition sends exactly 1 `helper_waiting` to each leader directly above the adder over the invitation's area, going one level higher when a level is empty, and a decision sends exactly 1 `helper_decided` to the adder; a repeat of either sends 0 more; neither holds a full number (PA-53).

## Completion conditions

- ADR-0022 records activity 1's results; any platform difference is in OPEN-QUESTIONS.
- No code sends a notice except through `send_notice`, and no notice parameter holds a mobile number or family data (a CI search and the privacy canary when S30 exists).

## Documentation updates

- `docs/data-dictionary.md`: the inbox tables, `config`, `inbox_item`. OpenAPI snapshot: the inbox route and the check-in field.
- [screen-map.md](../architecture/screen-map.md): Inbox and Announcement or notice confirmed; the five kinds of this stage under "What a notice opens". `.claude/rules/mobile-app.md`: the notice registry and key pattern; pins by plugin. `.claude/rules/access-audit.md`: `send_notice` as the only sender.
- `ops/secrets-inventory.md`: the pin list. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S27** builds the lifecycle routes on `end_sessions`, `mark_device_lost` and `replace_device`, and its own notice kinds. **S28** shows each member's binding state (bound, replaced, lost) on the member profile. **S29** refuses a production build with an empty pin list. **S31** adds the demonstration host's pins.
- **S33, S38, S39, S40** register their kinds and wording; **S41** adds push and the security class to `send_notice`; **S55** adds composing, audiences, Important sending and muting to these tables.
- Stand-ins left: CI-made TLS keys and an empty production pin list (G1); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: the two holders of the live TLS key and spare; CI keys until G1 |
| D14 | Input with stand-in: the host's TLS; the compose stack until G1 |
| OQ-16 | Input with stand-in: Kannada for the notices and screens, awaiting a native reader |

## Master plan sections implemented

- Part 3: EN6, AN2 (inbox). Part 4: a member's life (new phone; quiet for 30 days, as PA-29 leaves it; lost phone, its functions). Part 9: sessions and connection layers; a new-phone sign-in by an owner or super admin alerts the owners (inbox part).
- Part 14: the system as a sender; kinds; how one travels (steps 1, 3 and 4, as PA-30 and PA-32 change them); "When push does not arrive". Part 18, Stage 3: phone binding; lifecycle tests (new phone).

## Progress notes

- [ ] 1 Platform facts
- [ ] 2 Server migration
- [ ] 3 Leaders above
- [ ] 4 Notice service and registry
- [ ] 5 New-phone notice
- [ ] 6 Session rules and binding functions
- [ ] 7 Number-locked notice
- [ ] 8 No quiet check (PA-29)
- [ ] 9 Inbox route and check-in field
- [ ] 10 Phone migration
- [ ] 11 Phone inbox service and registry
- [ ] 12 Session answers on the phone
- [ ] 13 Pinning plugin
- [ ] 14 Pin failure
- [ ] 15 Screens, wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): two notice kinds for the helper approval. One criterion appended.
- 2026-12-22: sign-off review (PA-45, PA-51): sign-in after "phone lost" tells leaders; date errors are not pin failures.
- 2026-12-22: updated for PA-44 to PA-46 (owner's decisions of 2026-12-22): locked owner replaces suspended; plain stop banner; pin check without an update host.
- 2026-12-21, planning session, no code: the desk-session filters added earlier today were withdrawn; desk sessions live in their own table (S60), so this stage is again as approved (owner's message of 2026-12-21 18:44).
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: no quiet check, flag or notice; read state stays on the phone, with no marks route and no times on recipient rows; no audio column; the inbox is fetched only when the check-in or a push shows something new; AN3 in part (PA-29 to PA-32). Criteria 4 to 7 rewritten in place.
- 2026-12-21: updated for PA-34, PA-38 (owner's decisions of 2026-12-21): never wait for sign-in; held reads Sent; a found phone binds again as before.
