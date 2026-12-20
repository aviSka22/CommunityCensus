# S26. Phone binding, sessions, the pinned connection and the inbox

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member has one bound phone. A sign-in on a second phone tells every active holder of the level directly above (for an owner, super admin or data team member, all owners); the old phone stops reading, keeps collecting, and its waiting records still arrive, held, on its upload credential. Senior roles' sign-ins end after 30 days, a reused refresh token ends the session and tells the member, and a member quiet for 30 days is flagged to the leaders. The phone shows what each session answer means. The app talks to the API only over a connection pinned to the team's TLS key or its spare. The final inbox model exists: one pair of tables, one "inbox since marker" route, read and acknowledge marks that wait offline, the Inbox and the notice screen, the unread count and the Important slot on Home, and system notices stored as a kind and parameters, worded on the phone.

**Why.** EN6: one active phone per member; a second phone needs a fresh OTP and tells the leader (Part 3; Part 4 "A member's life"). Part 9's sessions and connection layers. Leaders and owners must be told things from this phase, so the inbox moves here (PA-03, [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md)); one model avoids three (TRB-08). Pinning to two keys lets a key change without locking phones out (SEC-09, [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md)).

Requirement codes delivered here: EN6; AN2 (the inbox as the delivery, system kind; push is S41).

## Scope

**In scope.**
- New-phone notice in S05's verify step; the leaders-directly-above query; all owners for owners, super admins and the data team (SEC-13).
- Session rules of security section 2 that S05 left: the 30-day absolute limit for owners, super admins, admins and the data team; the token-reuse notice; `end_sessions` and the binding functions `replace_device` and `mark_device_lost` (routes for the latter are S27's).
- The 30 quiet days rule: a nightly flag to the leaders; the next use needs an OTP.
- The phone's handling of `phone_replaced`, `phone_lost`, `member_switched_off`, `frozen` and `session_expired`.
- The old phone's waiting records arriving Held through the credential, end to end (the engine is S16's).
- Pinning by build plugin, API hosts only; the local "update the app" mode after repeated pin failures; renewed certificate on the same key.
- The inbox: `announcement`, `announcement_recipient`, `GET /v1/inbox`, `POST /v1/inbox/marks`, `send_notice`, the notice-kind registries on server and phone, `inbox_item`, Inbox, Announcement or notice, the Home unread line and Important slot, inbox fields in the check-in answer.
- The notice kinds of this stage: `new_phone_signin`, `token_reuse`, `member_quiet_30_days`, `otp_number_locked`.

**Out of scope.**
- Push, its registration and the unmutable security class in use: S41. Composing, audiences, counts, Important sending and muting: S55.
- Switch-off, number change and the lost-phone action with its screen: [S27](S27-member-lifecycle-held-list.md). Freeze: S41.
- Notice kinds of later stages, registered by them: S27 (lifecycle), S33 (`approval_waiting`, `approval_reminder`, `approval_result`), S38 (`correction_decided`, `record_held_or_returned`), S39 (`record_set_aside`, `family_request_due`, `family_request_updated`), S40 (`verification_sample_ready`), S45 (`monitor.phones_rising`), and "New form version" (screen map) from the stage that publishes forms.
- Leaders' view of last seen and unsent counts: S28.

## Dependencies and inputs

**Earlier stages.**
- [S16](S16-full-sync-engine.md): the engine's credential fallback and `sign_in` pause, the `shared-phone` and `held-on-credential` tests to extend.
- [S17](S17-checkins-secured-trim-reconciliation.md): the check-in answer and run, extended with inbox fields.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): sign-out removing only tokens, the alerts explain-and-ask, the Home reminder slot, the protected-screens list.
- [S23](S23-permission-retrofit-generated-tests.md): `routes.yaml` entries, the generated tests with the five special callers, the PE8 response scan, `contact_view`.
- [S25](S25-onboarding-profile-photo-settings.md): the member's name and roles on the phone (`own_profile`), the leaders-directly-above query behind `leaders_above[]`.

Reached through them: S05 (verify, sessions, `device.binding_state`, `session.absolute_expires_at`, the state answers), S22 (assignments, roles and areas), S24 (audit `otp.number_locked`), S18 (Home slots, Announcements tab placeholder, the Update screen), S08 (hold `not_bound_phone`), S03 (`ops/tls/make-keys`, `renew-check`), S04 (components), S02 (audit, `job_schedule`, repeat keys).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The live TLS key and spare, held by two people (D6, D14) | Keys made by `make-keys` in each CI run; `api-pins.production.json` empty until G1, refused by S29's release checks |
| Two physical phones for a new-phone sign-in | Two emulators in CI; [F] row |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [security.md](../architecture/security.md) sections 2, 4, 6 and 7. [system-overview.md](../architecture/system-overview.md) section 6. [screen-map.md](../architecture/screen-map.md): Announcements, Home, "What a notice opens". [data-model.md](../architecture/data-model.md) sections 2 and 8. [design-system.md](../architecture/design-system.md) sections 5, 6 and 10.
- [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md), [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), [ADR-0022](../decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md).
- `.claude/rules/access-audit.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`. Master plan Part 4 (a member's life), Part 9 (sessions, connection), Part 14.

## Implementation activities

1. **Prove the platform facts**: on the emulator and simulator, a pinned request to a key outside the pins fails; the failure reaches the network client as a distinguishable error; a request to an unpinned host still works. Record the results in ADR-0022.
2. **Server migration**: the two inbox tables, the sequence `inbox_seq`, `member.quiet_flagged_at`, `config` and `job_schedule` rows; grants; data dictionary.
3. **Leaders above** `server/app/core/people/leaders.py`: `leaders_directly_above(member_id)` returns active, unfrozen members holding the nearest level above any of the member's assignments, in an area containing it, going one level higher when a level is empty; for an owner, super admin or data team member, all active owners (data team: engineering default). Reuse S25's query if it is one function; otherwise move it here with its answer unchanged.
4. **Notice service** `server/app/modules/announcements/`: the kind registry (`key` matching `[a-z][a-z0-9_.]*`, parameter schema of IDs, codes, counts, times and a member's display name, `class` `security` or `system`, recipients rule, `opens`); `send_notice(kind, member_ids, params, source_key)` writes one `announcement` and its recipient rows in the caller's transaction, refuses unknown kinds and parameters outside the schema, and writes audit `notice.sent` (kind, count). A repeated `source_key` sends nothing. S41 adds push here.
5. **New phone**: in S05's verify transaction, when an earlier bound device of the member becomes `replaced`, send `new_phone_signin` (member ID and name, role, area, time) to `leaders_directly_above`; source key `new_phone:<new device id>`.
6. **Session rules**: at sign-in set `absolute_expires_at` to 30 days for a member holding owner, super admin, admin or data team; on S05's `session.token_reuse`, send `token_reuse` to the member; `end_sessions(member_id or device_id, reason)`, `replace_device` and `mark_device_lost` (binding state, sessions ended, audit), for S27's routes.
7. **Number locked**: on S24's `otp.number_locked`, send `otp_number_locked` to the leaders above the member holding the number, or to the inviter of a pending invitation.
8. **Quiet 30 days**: job `people.quiet_check` daily: an active member with no session use, check-in or device contact for 30 days and no flag since gets `quiet_flagged_at` and `member_quiet_30_days` to the leaders; the flag clears at the next sign-in. The OTP at next use is S05's idle rule.
9. **Inbox routes** and the check-in fields (API changes); `routes.yaml` entries; generated tests.
10. **Phone migration** (phone schema version plus one): `inbox_item`; `phone_status` keys `inbox_marker`, `account_state`.
11. **Phone inbox service** `services/inbox/`: fetch at every app open with a session and network, and when the check-in reports a newer marker; store in one transaction; queue read and acknowledge marks offline, send them at each contact, mark them sent on the answer. The phone notice registry maps each kind to `notices.<camelCaseKind>.title` and `.body` with named parameters and to an `opens` target (`inbox_item`, `record`, `sync_details`, `approvals`, `family_request`, `verification_calls`); a kind, or a target, this build does not know shows `notices.general.*` and opens the item.
12. **Session answers on the phone**: `phone_replaced`, `phone_lost`, `member_switched_off`: remove only this member's tokens, set `account_state`, show the Home banner, keep collecting, send on the credential (S16). `frozen`: banner only; records wait. `session_expired`: S18's "sign in again" banner.
13. **Pinning** `apps/mobile/plugins/with-api-pins.js`: from build configuration `API_PINS` (host and two SHA-256 public-key hashes per host), write the Android network security configuration (a pin set per host, no expiry) and the iPhone pinned-domains entries. Development: no pins; preview: the CI stack's pair; production: `apps/mobile/config/api-pins.production.json` (live host and S31's demonstration host). The file store, push services and update service are not listed.
14. **Pin failure**: after 3 consecutive pin-class failures to the API host while a request to the update service's host succeeds, set `pin_failure`, pause sending, keep collecting, and open S18's Update screen in a new `connection` mode; a later successful API request clears it.
15. **Screens**: Inbox, Announcement or notice, the Home unread line and Important slot, banners, the Update mode; wording; flows; documents.

## Files and modules

- `server/app/modules/announcements/` (`models.py`, `notices.py`, `kinds.py`, `routes.py`), `server/app/core/people/leaders.py`, `server/app/modules/signin/` (hooks), `server/app/worker/jobs/quiet_check.py`, `server/migrations/versions/`, `server/tests/announcements/`, `server/tests/signin/`; `data/reference/permissions/routes.yaml`.
- `apps/mobile/plugins/with-api-pins.js`, `apps/mobile/config/api-pins.production.json`; `src/services/inbox/`, `src/services/auth/account-state.ts`, `src/network/` (pin-failure class), `src/screens/announcements/`, `src/screens/home/` (slots, banners), `src/screens/update/` (mode), `src/storage/migrations/` (one step), `src/i18n/`.

## Database changes

**Server.**

| Table | Columns | Rules |
| --- | --- | --- |
| `announcement` | `id` uuid; `kind` text `system`, `ordinary` or `important`; `notice_kind` text, null unless system; `class` text; `params` jsonb; `title_kn`, `title_en`, `body_kn`, `body_en` text, null; `sender_member_id` uuid, null; `audience` jsonb, null (S55); `source_key` text, unique, null; `audio_file_id` uuid, null (reserved, X01); `created_at` timestamp; `ends_at` timestamp, null | Append-only by grants and trigger. Kept to closure. |
| `announcement_recipient` | `announcement_id`, `member_id` uuid, primary key on both; `seq` big integer from `inbox_seq`, unique; `fetched_at`, `read_at`, `acknowledged_at` timestamp, null | UPDATE granted on the three times only; a time once set never changes. Index (`member_id`, `seq`). |
| `member` (adds) | `quiet_flagged_at` timestamp, null | |

`config`: `session_absolute_days` 30, `quiet_days` 30, `inbox_page` 50, `pin_failures_before_notice` 3. `job_schedule`: `people.quiet_check` daily 04:00 Indian time.

**Phone**, phone schema version plus one: `inbox_item` (`id` text, primary key; `kind`, `notice_kind`, `class` text; `params` text JSON; `title_kn`, `title_en`, `body_kn`, `body_en` text; `created_at`, `ends_at` text; `seq` integer, indexed; `read_at`, `ack_at` text; `read_sent`, `ack_sent` integer 0 or 1).

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/inbox` | `member`, `own_data.use` | `since` (seq, default 0), `limit` 1 to 100 | `items[]`: `id`, `kind`, `notice_kind`, `class`, `params`, the four texts, `created_at`, `ends_at`, `seq`, `read_at`, `acknowledged_at`; `marker`; `has_more`; `unread_count` | 401 and 403 session codes; 422 `bad_marker`, `bad_limit` | A read; sets `fetched_at`; no audit |
| `POST /v1/inbox/marks` | `member`, `own_data.use` | `marks[]` (1 to 200): `announcement_id`, `mark` `read` or `acknowledged`, `at` | `results[]`: `announcement_id`, `ok` or `not_found` | 401, 403; 422 `invalid_request` | `Idempotency-Key`; a mark already set keeps its first time. No audit. |
| `POST /v1/sync/checkin` (S17), answer adds | as S17 | none | `inbox_unread`, `inbox_marker`, with a session only | as S17 | as S17 |

Only the caller's own rows are read or marked, by a filter inside the query; another member's ID answers `not_found`. Both routes refuse the upload credential and are in the OpenAPI snapshot.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Inbox | Announcements tab; Home unread line | Shape of rows | "Nothing here yet" | Cached items (W); fetch waits for network | "Could not fetch new items. What you have is still here." with Try again |
| Announcement or notice | Inbox; Home Important slot | Shape | Not applicable | W; marks wait and are sent later | Unknown kind: the general notice wording |

- Inbox: newest first; Important items not yet acknowledged first; unread in bold with a dot and the word "New"; each row a kind icon, title and date. Success: opening marks Read. The word on screen is "Read", as Part 14 says.
- Notice: title and body in the app's language, with a switch to the other language when both exist; a system notice worded from its kind; "I have read this" on an Important item; a button to what the kind opens.
- Home: "3 new in Announcements" opening Inbox; the Important slot shows the oldest unacknowledged Important title until it is acknowledged or ends; the tab shows the count. Banners: phone replaced, phone lost, switched off, frozen, each saying records stay safe and what happens to them.
- Update available or required gains the `connection` mode: "This app needs an update to connect safely. Your families are safe on this phone." Collection stays open.
- Keys: `inbox.*`, `notices.newPhoneSignin.*`, `notices.tokenReuse.*`, `notices.memberQuiet30Days.*`, `notices.otpNumberLocked.*`, `notices.general.*`, `home.inbox.*`, `home.account.*`, `update.connection.*`.

## Security and privacy

- Enforce: one bound phone; the credential reads nothing and is refused by both inbox routes; pins for the API hosts only; notices carry IDs, codes, counts, times and a member's display name, never family data or a mobile number.
- Never log or audit: tokens, credentials, notice texts, member names. Audit `notice.sent` holds kind and count; session and device changes hold IDs.
- Inbox items live only in the encrypted member database. No owner's or super admin's number in any answer (PE8 scan).

## Tests

| What | How | Expected |
| --- | --- | --- |
| New phone | pytest, permission world | Sanchalaka signs in on phone B: each hobli leader of the area gets 1 notice; a super admin's new phone: every owner gets 1; repeat of the verify: 0 more |
| Leaders above | pytest | Empty nearest level falls to the next; switched-off and frozen holders get none |
| Old phone upload | Tier 1 and two emulators | Phone A replaced: its 5 waiting records arrive held `not_bound_phone`; A shows the banner and saves a sixth, which also arrives held |
| Session rules | pytest, fake clock | Admin session ends at 30 days though used daily; sanchalaka's does not; token reuse ends the session and sends 1 `token_reuse` |
| Quiet 30 days | pytest, fake clock | Day 29: nothing; day 30: 1 flag and 1 notice per leader; day 31: no repeat; sign-in clears |
| Number locked | pytest with S24's lock | 1 notice to each leader above, or to the inviter |
| Inbox routes | Interface tests | Good, bad marker, paging 230 items, repeat marks, another member's ID `not_found`, special callers, upload credential refused |
| Registry | Unit, both sides | Unknown kind and bad parameter refused on the server; on the phone an unknown kind and an unknown target fall back to the general wording |
| Later kinds fit | Unit | Test kinds shaped like S33, S38, S39, S40 and S45's (request ID, record ID with result code, count, area ID with counts) store, fetch, word and open their targets |
| Offline marks | Jest and Maestro | Read and acknowledged offline, restart, network: sent once; server times equal the phone's |
| Pinning | Emulator (the newest image and an Android API 24, Android 7.0, image, as S01's job) and simulator against the TLS stack | Live key: works; spare key: works; another key from a trusted CA: refused; renewed certificate on the same key: works; file store with another key: works. The same five on API 24, so a pin set or certificate chain that Android 7.0 does not accept fails here, before G1 (the live chain is a line of S03's provider checklist) |
| Pin failure | Maestro | 3 failures with the update host reachable: the `connection` mode shows; Add household still works; recovery clears it |
| Screens | Component tests, screenshot matrix | The checklist of design-system section 10 |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A SIM is swapped and someone signs in on a new phone | The old session ends; leaders (or all owners) are told |
| The old phone still holds waiting records | They arrive held on the credential |
| A push never arrives (S41 onward) | The inbox catches up at the next open |
| Marks are made offline | They wait and are sent once |
| The server presents an unknown key | Refused; after repeated failures the app asks for an update; collection continues |
| The TLS certificate is renewed | Same key, same pins; nothing changes |
| A notice kind is newer than the app | The general wording shows; the item opens |

## Acceptance criteria

- [A] A second-phone sign-in ends the first session, sends exactly 1 notice to each active holder of the level directly above (all owners for an owner, super admin or data team member), and a repeat sends 0 more.
- [A] After replacement, 5 of 5 waiting records and 1 new record on the old phone arrive held `not_bound_phone`, and the old phone shows the replaced banner.
- [A] Sessions of owners, super admins, admins and the data team end at 30 days of use; a sanchalaka's does not; token reuse ends the session and sends 1 notice.
- [A] The quiet check flags a member on day 30, not day 29, once, and the flag clears at sign-in.
- [A] Both inbox routes pass good, bad and repeat tests, return 0 rows of another member, refuse the upload credential and the five special callers as S23's oracle says, and the PE8 scan finds 0 numbers.
- [A] Ten marks made offline across a restart reach the server once each with their phone times.
- [A] Notice kinds shaped like those of S33, S38, S39, S40 and S45 (5 of 5) store, fetch and open their targets; an unknown kind shows the general wording.
- [A] The preview build accepts the stack's key and spare, refuses another key from a trusted authority, accepts a renewed certificate on the same key, and reaches the unpinned file store (the newest Android emulator image, the Android API 24 image and the simulator, 4 of 4 each).
- [A] Three pin failures show the `connection` mode while Add household still saves.
- [A] Screen checklist for Inbox, Announcement or notice, the changed Home and the Update `connection` mode: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [X] The production build pins the live key and spare made by the key holders (G1).
- [F] With two physical phones, a new-phone sign-in reaches the leader's inbox and the old phone's waiting records arrive held.

## Completion conditions

- ADR-0022 records activity 1's results; any platform difference is in OPEN-QUESTIONS.
- No code sends a notice except through `send_notice`, and no notice parameter holds a mobile number or family data (a CI search and the privacy canary when S30 exists).

## Documentation updates

- `docs/data-dictionary.md`: the inbox tables, `member.quiet_flagged_at`, `config`, `inbox_item`. OpenAPI snapshot: two routes and the check-in fields.
- [screen-map.md](../architecture/screen-map.md): Inbox and Announcement or notice confirmed; the four kinds of this stage under "What a notice opens". `.claude/rules/mobile-app.md`: the notice registry and key pattern; pins by plugin. `.claude/rules/access-audit.md`: `send_notice` as the only sender.
- `ops/secrets-inventory.md`: the pin list. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S27** builds the lifecycle routes on `end_sessions`, `mark_device_lost` and `replace_device`, and its own notice kinds. **S28** reads binding state for the leaders' view. **S29** refuses a production build with an empty pin list. **S31** adds the demonstration host's pins.
- **S33, S38, S39, S40, S45** register their kinds and wording; **S41** adds push and the security class to `send_notice`; **S55** adds composing, audiences, Important sending, counts and muting to these tables.
- Stand-ins left: CI-made TLS keys and an empty production pin list (G1); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: the two holders of the live TLS key and spare; CI keys until G1 |
| D14 | Input with stand-in: the host's TLS; the compose stack until G1 |
| OQ-16 | Input with stand-in: Kannada for the notices and screens, awaiting a native reader |

## Master plan sections implemented

- Part 3: EN6, AN2 (inbox). Part 4: a member's life (new phone; quiet for 30 days; lost phone, its functions). Part 9: sessions and connection layers; a new-phone sign-in by an owner or super admin alerts the owners (inbox part).
- Part 14: the system as a sender; kinds; how one travels (steps 1, 3 and 4); "When push does not arrive". Part 18, Stage 3: phone binding; lifecycle tests (new phone).

## Progress notes

- [ ] 1 Platform facts
- [ ] 2 Server migration
- [ ] 3 Leaders above
- [ ] 4 Notice service and registry
- [ ] 5 New-phone notice
- [ ] 6 Session rules and binding functions
- [ ] 7 Number-locked notice
- [ ] 8 Quiet 30 days
- [ ] 9 Inbox routes and check-in fields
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

Session log (newest first): none yet.
