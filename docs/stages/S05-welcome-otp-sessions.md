# S05. Welcome, language, OTP sign-in and sessions

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member whose number the technical team entered by script opens the app, picks Kannada or English, types the number, receives a six-digit code and is signed in on that phone. The server holds the session as two opaque tokens, checks the member's state and the phone's binding on every request, and at the first sign-in on a phone issues a device code and an upload credential. A number that may not sign in sees one screen, "This number is not invited". The app has its root navigator with the start-up gates in their fixed order, and one network client.

**Why.** Sign-in is on the riskiest path that Phase 1 proves end to end (Part 17; Part 18, Stage 1: "Welcome, language and OTP sign-in for members entered by the technical team"). Only invited or member numbers may ever receive a code (EN2; Part 9, sign-in layer). A switched-off member's phone must still upload, so the credential that does only that is issued at the first sign-in, before any record exists (PA-19, [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md)). Every record carries the device code in its household reference, so the code must exist before the first Save (data-model section 1).

Requirement codes delivered here: EN1, EN2.

## Scope

**In scope.**
- Server tables `otp_code` and `session`; the rest of `member` and `device` (S02 left shells).
- Four routes: OTP request, OTP verify, session refresh, session end.
- OTP rules of [security.md](../architecture/security.md) section 1: six digits, 5 minutes, five tries, hashed, single use, a new code cancels the old; one answer `not_invited` for every refused number.
- The OTP limits of security section 10 that count sends and distinct numbers per number, per phone and per network address. The lock after 15 wrong codes, `otp_attempt` and the second provider are S24's.
- The SMS provider interface, the MSG91 adapter and the stand-in adapter (live refuses to start with it); the operator command that reads a stand-in code.
- Sessions as security section 2: opaque tokens, the access lifetime by role, rotation that survives lost replies, the reuse rule, the five state answers, one live phone session per member on one bound phone (PA-34); the one-live-session rule holds per member and client kind, so a later desk session (S60) and the phone session never end each other (PA-43).
- The member caller resolver for the route class `member` (S02's hook).
- Device code and upload credential issued at the first sign-in on a phone.
- The member-entry script for the technical team.
- Phone: the root navigator (Expo Router), the start-up gate skeleton, the one network client, the session and credential store, the four Entry screens.

**Out of scope.**
- Invitations, conversion of an invited number, the lock after 15 wrong codes, `otp_attempt`, the second SMS provider: [S24](S24-invitations-otp-protection.md).
- Profile set-up and onboarding: [S25](S25-onboarding-profile-photo-settings.md). Set PIN, unlock, guarded sign-out screen, step-up secret: [S19](S19-app-lock-step-up-sign-out-nudges.md).
- Notices to leaders for a new-phone sign-in, a lost-phone report, the 30-day absolute limit by role, pinning: [S26](S26-phone-binding-sessions-pinning-inbox.md). Setting switch-off and number change: [S27](S27-member-lifecycle-held-list.md). Freeze: [S41](S41-owner-alerts-digest-push-freeze.md).
- Using the upload credential on the sync route: [S08](S08-sync-route-receipts-projector.md) (server), [S09](S09-sender-fault-harness-phase1.md) (phone).
- The encrypted database and its key, made at the first sign-in: [S06](S06-encrypted-store-record-bytes.md). Home: S07 (minimal), [S18](S18-home-my-entries-settings-shell.md).
- The demonstration sign-in (EN7): [S31](S31-demo-sign-in-phase3-pilot-build.md). OTP delivery status: [S45](S45-monitoring-alerts.md).

## Dependencies and inputs

**Earlier stages.**
- [S02](S02-server-data-foundations.md): `member` and `device` shells; the route registry with the closed member resolver hook; the repeat-key helper; the audit writer with actor types and the keyed-hash rule for unknown numbers; the `config` reader; the error catalogue additions `sign_in_required`, `try_later`.
- [S04](S04-design-system-gallery.md): screen scaffold, main and secondary buttons, choice rows, number field, OTP field (one field, six digits, autofill hints), banner, the five state pieces, `setLanguage`, the device preferences store, the glossary, the screenshot harness.

Reached through them: S01 (Expo Router and `expo-secure-store`, `expo-crypto`, `expo-device`, `expo-application` in the binary; the generated API types; the error shape; the five client header names; the emulator and simulator jobs).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| SMS sender, OTP template registration and the MSG91 account (Part 11; owned under D2) | The `standin` adapter on development and test; the MSG91 adapter tested against a local fake; a real SMS is an [X] row |
| SMS wording, registered with the template (UX-12) | Placeholder: "<code> is your Community Census sign-in code. Do not share it." with the Android autofill hash; final wording with D17 |
| Logo and name (EN1, D17) | S04's placeholder mark and "Community Census" |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |
| Members to sign in | Synthetic members entered with `tools/people/add-member`; numbers in the synthetic range of S01 |
| A real phone | The CI emulator and simulator; [F] rows for a person |

## Read first

- [security.md](../architecture/security.md) sections 1, 2, 4, 5 (first-run marker), 9 and 10. [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), [ADR-0015](../decisions/0015-data-in-india-push-and-otp.md), [ADR-0032](../decisions/0032-phone-app-structure-navigation-state-and-language-mechanics.md).
- [screen-map.md](../architecture/screen-map.md): start-up gates, Entry. [design-system.md](../architecture/design-system.md) sections 4, 5, 8 and 10. [data-model.md](../architecture/data-model.md) sections 1 and 2.
- [system-overview.md](../architecture/system-overview.md) sections 2 to 4. `.claude/rules/access-audit.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`.
- Master plan Part 3 (EN1, EN2), Part 5 (entry flow), Part 9 (sign-in and sessions layers), Part 11 (MSG91).

## Implementation activities

1. **Migration** (`member`, `device` columns; `otp_code`; `session`; `config` rows) with the data dictionary.
2. **Member-entry script** `tools/people/add-member --mobile --name --language`: writes an active member, actor `technical`, audit `member.created`. Refuses a number outside ten digits or one already held.
3. **SMS providers** in `server/app/modules/signin/sms/`: interface `send(mobile, text) -> provider_message_id`; `msg91` adapter (timeout 5 seconds, no retry inside); `standin` adapter writing the code to a file in `OTP_STANDIN_OUTBOX_DIR`. Live refuses to start with `OTP_PROVIDER=standin` or the outbox setting present. `tools/ops/otp-peek --mobile <n>` reads the newest stand-in code, off live only.
4. **OTP request** route: eligibility (an active, unfrozen member with that number), limits, code generation, send, answer. Both answers wait for the same floor (`otp_answer_floor_ms`, default 800) so timing does not tell a member from a stranger.
5. **OTP verify** route: code check, then in one transaction: end any earlier live `phone` session of the member (a live `desk` session is left alone, PA-43); find or create the device row for (member, install); bind it; issue tokens; issue the upload credential when the row is new or the phone says it holds none; set `member.language`.
6. **Session service** in `server/app/modules/signin/sessions.py`: token issue, refresh with rotation and the reuse rule, end; the state answers. The access lifetime comes from `access_minutes(member_id)`: `access_token_minutes_field` when every role is sanchalaka or hobli leader, else `access_token_minutes_senior`; the roles come from a hook that returns none until S22 fills it, and no role takes the shorter lifetime (engineering default; [ADR-0041](../decisions/0041-sessions-that-never-interrupt-collection.md)).
7. **Member resolver** in `server/app/core/routes/`: one indexed read of session, member and device by the access-token hash; it hands the gate the session's `client_kind`, so that a `desk` session on a `phone` route is refused with 403 `wrong_client` (S02) before any device is read; otherwise it answers `sign_in_required` or a state answer, or gives the handler `(member_id, device_id, session_id)`. Replaces S02's closed resolver for class `member`.
8. **Phone network client** `apps/mobile/src/network/client.ts`: base address per variant; https only, except that the development variant may use http to the emulator host (`10.0.2.2`, `localhost`); the preview variant built by CI also trusts that run's certificate authority, supplied at build time; sends the five S01 headers plus `X-Install-Id`; a fresh `Idempotency-Key` per write; maps the error shape to typed errors; on 401 `sign_in_required` with an access token, refreshes once and retries once.
9. **Session store** `apps/mobile/src/services/auth/`: secure-store entries `install.id`, `member.current`, `session.<member id>` (tokens), `device.<member id>` (device ID and code), `upload.<member id>` (credential), all "after first unlock, this device only". Nothing here is ever deleted except the session tokens, by S19's sign-out. With no first-run marker (security section 5), old tokens are ignored and a new `install.id` is made; the marker is read through a port that S06 takes over (S05 writes it as `census-db/first-run`).
10. **Root navigator and gates**: Expo Router `app/_layout.tsx` runs the gates in order: encryption check (passes until S06), signed in, app lock (S19), onboarding done (S25), update notice (S18). Each gate is a function of state returning pass or a route. "Signed in" passes when `member.current` is set, even if the session has since expired, so collection never waits for a sign-in. The signed-in area is the route group `app/(app)/`, with a placeholder landing that S07 replaces by the minimal Home and S18 turns into the tabs.
11. **Sign-in event**: `auth.onSignedIn({memberId, deviceId, deviceCode, firstOnThisPhone})`, the hook at which S06 makes the database key.
12. **Screens**: Welcome and language; Mobile number; OTP; This number is not invited. On a first run Welcome is the first screen, and until a language is chosen it is the only screen that opens: any other route, a deep link included, sends the member back to it. (S06's encryption gate runs before it and shows its own screen only when something is wrong, such as a phone with no cipher.) The sign-in flow can also be opened from inside the app ("Sign in again to send", used by S09 and S18) with the current number filled in.
13. **Wording, tests, flows, documents.**

## Files and modules

- `server/app/modules/signin/` (`routes.py`, `otp.py`, `limits.py`, `sessions.py`, `devices.py`, `sms/`), `server/app/core/routes/member_resolver.py`, `server/migrations/versions/` (one revision), `server/tests/signin/`.
- `tools/people/add-member`, `tools/ops/otp-peek`.
- `apps/mobile/app/_layout.tsx`, `app/(entry)/` (welcome, mobile, otp, not-invited), `app/(app)/_layout.tsx` and placeholder `index.tsx`; `apps/mobile/src/navigation/gates.ts`; `src/network/client.ts`; `src/services/auth/`; `src/screens/entry/`; `src/i18n/en.json`, `kn.json`; Maestro flows beside S04's.

## Database changes

**Server.** Every time is a timestamp with zone. `mobile_key` is an HMAC-SHA256 of the ten digits with the secret `IDENTIFIER_HASH_KEY`, the same keyed hash the audit trail uses for unknown numbers.

| Table | Columns | Rules |
| --- | --- | --- |
| `member` (adds) | `mobile` text, ten digits, unique; `name` text (set by the script; S25 lets the member set it); `language` text `kn` or `en`, default `kn`; `state` text `active` or `switched_off`, default `active`; `frozen` boolean, default false; `updated_at` timestamp | UPDATE on `member` comes from S02's grants (the whole table); here only `state`, `frozen`, `language` and `updated_at` are written, and later stages add their own columns. Index on `mobile`. |
| `device` (adds) | `install_id` uuid; `device_code` text, unique; `upload_credential_hash` text, unique, null; `credential_issued_at` timestamp; `binding_state` text `bound`, `replaced` or `lost`, default `bound`; `platform`, `os_version`, `model`, `app_version` text, as at sign-in (no time a phone was last seen is kept: PA-29) | Unique on (`member_id`, `install_id`). Partial unique index: one `bound` device per member. |
| `otp_code` (new) | `id` uuid; `member_id` uuid, references `member`; `mobile_key` text; `code_hash` text (HMAC of the code and the row ID with `OTP_HASH_KEY`); `created_at`, `expires_at` timestamps; `tries_used` integer, default 0; `state` text `live`, `used`, `cancelled`, `exhausted`; `provider` text; `install_id` uuid, null; `address_key` text (keyed hash of the network address) | Added; only `state` and `tries_used` change. Indexes on (`mobile_key`, `created_at`), (`install_id`, `created_at`), (`address_key`, `created_at`). |
| `session` (new) | `id` uuid; `member_id` uuid; `device_id` uuid, nullable (see the check); `client_kind` text, `phone` or `desk`, default `phone` (desk sessions are created only from S60, PA-43; a desk session's `device_id` is null and S58 adds `desk_computer_id`); `access_hash` text, unique; `access_expires_at` timestamp; `refresh_used_hash` text, unique, null (the phone's last-used refresh token); `refresh_pending` text array (hashes issued in exchange for it and not yet used, at most `refresh_pending_max`); `refresh_retired` text array (the last 20 retired hashes, for the reuse rule); GIN indexes on both arrays; `refresh_last_used_at` timestamp; `absolute_expires_at` timestamp, null (set by role from S26); `created_at`, `ended_at` timestamps; `end_reason` text, null | Partial unique index: one live (`ended_at` null) session per member and `client_kind`, so a later desk session never ends the phone's (PA-43). A check: `device_id` is not null when `client_kind` is `phone`. |

- **Device code** (engineering default): four characters from `23456789ABCDEFGHJKMNPQRSTVWXYZ` (no I, L, O, U), random with retry on a clash, for example `K7FM`; never reused. The household reference is the code, a hyphen and the counter (S06).
- **Tokens and credential**: 32 random bytes, base64url, prefixed `cca_`, `ccr_`, `ccu_` so the log redaction can match them; stored as SHA-256.
- **`config` rows** (security section 10; names as S24 uses them): `otp_resend_wait_seconds` (30, then 60), `otp_sends_per_number_15min` 3, `otp_sends_per_number_day` 6, `otp_sends_per_phone_hour` 10, `otp_numbers_per_phone_day` 5, `otp_sends_per_address_hour` 60, `otp_numbers_per_address_hour` 30, `otp_answer_floor_ms` 800, `access_token_minutes_field` 720 (sanchalakas and hobli leaders), `access_token_minutes_senior` 60 (taluk leaders, admins, super admins, owners and the data team; PA-34), `refresh_pending_max` 10, `refresh_idle_days` 30. Limits are counted from `otp_code` rows.

**Phone.** No database. Secure-store entries as activity 9; the language stays in S04's preferences file.

## API changes

All four are declared in the registry. Every answer uses the S01 error shape.

| Route | Class, repeat rule | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `POST /v1/signin/otp/request` | `public`; `Idempotency-Key` | `mobile` (ten digits; Kannada digits converted on the phone); header `X-Install-Id` | 202: `resend_after_seconds`, `expires_in_seconds` (300) | 403 `not_invited`; 429 `otp_wait`, `otp_number_limit`, `otp_phone_limit`, `otp_address_limit` with `retry_after_seconds`; 503 `try_later` (provider failed; the code is cancelled) |
| `POST /v1/signin/otp/verify` | `public`; natural: a repeat with the same key, install and code within the code's life re-issues this sign-in's secrets and voids the unanswered first ones | `mobile`, `code`, `language`, `has_upload_credential` (boolean), `platform`, `os_version`, `model`; header `X-Install-Id` | 200: `member_id`, `name`, `device_id`, `device_code`, `access_token`, `access_expires_in`, `refresh_token`, `upload_credential` (only when issued, else null), `first_on_this_phone`, `server_time` | 403 `not_invited`; 422 `code_wrong` with `tries_left`, `code_expired`, `code_exhausted`, `code_used` |
| `POST /v1/signin/refresh` | `public` (authenticated by the refresh token in the body, because the access token has expired); natural: the rotation rule | `refresh_token` (it finds only `phone` sessions; a desk session's token answers `session_expired`, PA-43) | 200: new `access_token`, `refresh_token`, `access_expires_in`, `server_time` | 401 `session_expired`; 403 `member_switched_off`, `phone_replaced`, `phone_lost`, `frozen` |
| `POST /v1/signin/end` | `member`; natural: ending an ended session succeeds | none | 204 | 401 `sign_in_required` |

- **Rotation** (security section 2; PA-34): sign-in puts its refresh token in `refresh_pending`. A refresh is accepted with the last-used token or a pending one. A pending token becomes the last-used one, and the other pending tokens and the earlier last-used token are retired. Every accepted refresh issues a new pair whose refresh token joins `refresh_pending`. So a phone whose replies are lost repeats its last-used token, and every token issued for it stays valid until one of them is first used: lost replies never end a session. A retired token ends the session (`end_reason` `token_reuse`), answers `session_expired`, and writes audit `session.token_reuse`; the notice to the member is S26's.
- **State answers**, on every `member` route and on refresh: `member_switched_off` (member state), `frozen`, `phone_replaced` or `phone_lost` (binding state), else `session_expired` (ended, idle 30 days, or past `absolute_expires_at`). An expired access token answers 401 `sign_in_required`, and the client refreshes (the phone renews before that, by elapsed time: S16).
- **A sign-in on another phone** ends the earlier phone session and marks the earlier device `replaced`; its upload credential still works (S08). The leaders' notice is S26's.
- **Audit**: `otp.sent`, `otp.refused` (reason code; number as keyed hash), `otp.failed`, `session.started`, `session.ended`, `session.token_reuse`, `device.bound`, `device.replaced`, `device.credential_issued`. IDs only.
- Codes added to the catalogue with Kannada and English sentences: those above.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Welcome and language | First start | Logo shape | Not applicable | Works (W) | Not applicable | Language applied at once; Continue |
| Mobile number | Welcome; "Sign in again" | None | Field empty, Send code enabled | Strip; Send code says it needs network (N) | The server's sentence beside the field; the number is kept | Moves to OTP |
| OTP | Mobile number | "Checking" on the button | Field empty | As above | Wrong code with tries left; expired or five tries used: "Send a new code" | Signed in; the gates go on |
| This number is not invited | Mobile number | None | Not applicable | Not applicable | Not applicable | One sentence: ask your leader for an invitation; Try another number |

- Welcome shows the placeholder mark and name, then two large choice rows, "ಕನ್ನಡ" first and "English", nothing chosen in advance. The choice is saved before Continue.
- The OTP field is one field with platform autofill; the resend line counts down from 30, then 60.
- Kannada digits typed into either field are converted to Latin digits. Keys under `entry.welcome.*`, `entry.mobile.*`, `entry.otp.*`, `entry.notInvited.*`, and the error codes.

## Security and privacy

- Enforce: a code only for an eligible number; one wording and the same answer floor for every refusal; codes stored only as keyed hashes and usable once; the stand-in adapter, its outbox and `otp-peek` exist only off live, and live refuses to start with them.
- Enforce: tokens and the credential stored only as hashes; the credential is never accepted by a `member` route; nothing on the phone is deleted by any sign-in step.
- Never log or store in audit: a mobile number, a code, a token, the credential, the SMS text. The redaction rule of S01 gains the three prefixes.
- Every OTP refusal, failed code and token reuse is an audit entry.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Eligibility | pytest, real PostgreSQL | Unknown, switched-off and frozen numbers: 403 `not_invited`, no provider call, no `otp_code` row; identical body; answer times within 50 ms of each other over 50 runs |
| Code rules | pytest with a fake clock | Good code signs in; wrong code counts down; sixth try `code_exhausted`; after 300 s `code_expired`; reuse `code_used`; a new code cancels the old |
| Limits | pytest, table of every row | Each limit trips at its number with its code and `retry_after_seconds`; 30 different numbers from one address in an hour all succeed |
| Repeat keys | pytest | Same request key: one SMS. Verify repeated after a lost reply: new secrets, the first ones refused |
| Rotation | pytest | Two and three lost replies in a row: the last-used token still works, and any token issued for it works until one is used; a retired token ends the session and audits |
| Access lifetime | pytest, roles from a test hook | Field roles 720 minutes; any senior role, a mix, or no role 60 |
| State answers | pytest, states set by fixture | Each of the five codes on refresh and on a `member` fixture route; a second-phone sign-in marks the first device `replaced` |
| Client kind | pytest; a `desk` session row inserted by a fixture (`device_id` null) | A phone sign-in and a phone refresh leave the live desk session live; a second live `phone` session for one member is refused by the index; a `phone` session with a null `device_id` is refused by the check; the desk session's access token on a `member` route answers 403 `wrong_client`, and its refresh token on the refresh route answers `session_expired` (PA-43) |
| Device code, credential | pytest, 10,000 devices | Codes unique, alphabet only; credential hash stored, value never in a row or log |
| Stand-in on live | pytest on the settings class | Start refused with `OTP_PROVIDER=standin` or the outbox set; `otp-peek` refuses on live |
| MSG91 adapter | pytest against a local fake | Request shape as the provider documents; a timeout gives `try_later` |
| Log scan | pytest over captured logs | 0 numbers, codes, tokens, credentials |
| Session store and client | Jest | Entries written with the right options; no first-run marker ignores old tokens; refresh-and-retry once on 401 |
| Gates | Jest | Order fixed; "signed in" passes with an expired session |
| Flows | Maestro, emulator and simulator, code read with `otp-peek` | `first-run` (fresh install: Welcome first, with the mark, the name and the two language rows; Continue and deep links to the other Entry screens and the signed-in area lead nowhere else before a language is chosen), `sign-in`, `not-invited`, `wrong-code`, `language-switch`, `second-member` |
| Screens | Component tests, screenshot matrix | The checklist of design-system section 10 |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| The SMS provider is down or slow | 503 `try_later`; the code is cancelled; the member sees a plain sentence and can try again |
| No network on Mobile number or OTP | The offline strip; the typed number is kept |
| The verify reply is lost | The phone repeats with the same key; it gets fresh secrets for the same sign-in |
| Refresh replies are lost, once or several times in a row | The last-used token still works; each token issued for it works until one is used (PA-34) |
| A stolen old refresh token is used | The session ends and the event is audited |
| The session expires while offline | Collection carries on; sending goes on the upload credential (S08, S16; PA-34); the gate still passes |
| The app is reinstalled on an iPhone | No first-run marker: old tokens ignored, a new install ID, a new device row and code |

## Acceptance criteria

- [A] An active synthetic member signs in on the CI emulator and simulator with a stand-in code; the phone holds a session, a device code and an upload credential (flow `sign-in`, 2 of 2 platforms).
- [A] An unknown, a switched-off and a frozen number each get 403 `not_invited`, cause 0 provider calls, and the three answers are identical in body.
- [A] The sixth wrong try, a code older than 5 minutes and a reused code are each refused with their own code; a new code cancels the old one.
- [A] Every OTP limit of security section 10 that this stage owns trips at its configured number (7 of 7), and 30 numbers from one address in an hour are not refused.
- [A] Token rotation: after 2 and after 3 lost refresh replies in a row the session survives, each token issued for the last-used one working until one of them is first used; a retired token ends the session and writes 1 audit entry (PA-34).
- [A] The five state answers come back for the five states on refresh and on a `member` route (5 of 5).
- [A] 10,000 device codes are unique; no token, credential, code or number appears in 1 run of the log scan over the whole suite.
- [A] The server refuses to start in the live environment with the stand-in adapter or its outbox configured, and `otp-peek` refuses on live.
- [A] Every request to a `member` route loads session, member and device in 1 query (asserted by a query counter).
- [A] "Signed in" passes at start with an expired session, and with no first-run marker old tokens are ignored.
- [A] Screen checklist for Welcome and language, Mobile number, OTP and This number is not invited: five states as described; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [X] A real code arrives by SMS through MSG91 on a registered sender and template (stand-in proven now; hosted test environment at G1).
- [F] On a physical Android phone, the code is offered by the keyboard's autofill. Gate G1.
- [F] On a physical iPhone, the code is offered by the keyboard's autofill. Checked with S57's iPhone rows. Gate G3.
- [A] On a first run the first screen is Welcome, with the logo and the app's name (placeholders until D17) and the language choice, and no other screen can be reached before a language is chosen (flow `first-run`, a flow assertion on the CI emulator and simulator, 2 of 2 platforms).
- [A] The access token lasts 720 minutes for a sanchalaka and for a hobli leader, and 60 minutes for a taluk leader, a member holding both kinds of role and a member with no role yet (5 of 5, roles from a test hook; PA-34).
- [A] With a fixture `desk` session live for a member, that member's phone sign-in and refresh leave it live (1 of 1); the database refuses a second live `phone` session for one member and a `phone` session with no device (2 of 2); the desk session is refused on a `member` route with 403 `wrong_client` and on the refresh route with `session_expired` (2 of 2) (PA-43).

## Completion conditions

- The member resolver replaces S02's closed resolver; the device-upload resolver is still closed until S08.
- Every Kannada sentence added is marked awaiting review; the SMS template wording is recorded as a placeholder for D17.
- The variant rules of the network client (clear text only in development; the CI certificate authority only in CI-made preview builds) are written down for S29's release-build checks.

## Documentation updates

- `docs/data-dictionary.md`: the four tables, the `config` rows, the keyed-hash rule.
- `server/openapi/v1.json`: four routes and their codes. Screen map: confirm the four Entry rows.
- `.claude/rules/access-audit.md`: the token prefixes and the resolver. `.claude/rules/mobile-app.md`: the gate list, the secure-store entry names, the network client as the only caller of `fetch`.
- `ops/secrets-inventory.md`: `IDENTIFIER_HASH_KEY`, `OTP_HASH_KEY`, the MSG91 key (names only). `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.
- `tools/i18n/sources.yaml`: the SMS text, so its Kannada is reviewed and counted like the app's (PA-26).

## Handoff

- **S06** receives `member.current`, the device code, the sign-in event and the first-run marker file to own. **S07** replaces the placeholder landing. **S08** receives `device.upload_credential_hash`, `binding_state`, `member.state` and `frozen` for the hold rules.
- **S09** and **S18** receive the network client, the "Sign in again" entry and the session store. **S19** receives the end route and the rule that only tokens are removed at sign-out.
- **S22** receives the session read and the five answers. **S24** receives the OTP routes, `otp_code`, the provider interface, the limit rows and the script. **S26** adds the notices, the absolute limit and pinning on this client.
- Stand-ins left in place: the `standin` SMS adapter (real sender before G1); placeholder name and SMS wording (D17); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D2 | Input with stand-in: the body that owns the SMS account; the stand-in adapter until then (G1) |
| D17 | Owner decision before G2: the name on Welcome and in the SMS; placeholders until then |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |

## Master plan sections implemented

- Part 3: EN1, EN2. Part 5: Welcome and language, Mobile number, OTP; the entry flow. Part 6: language first, both languages.
- Part 9: sign-in layer (eligible numbers only, six digits, 5 minutes, five tries, limits per number, phone and address); sessions layer (short token, renewing token tied to the phone, one phone per member).
- Part 11: MSG91 for OTP. Part 18, Stage 1: "Welcome, language and OTP sign-in for members entered by the technical team".

## Progress notes

- [ ] 1 Migration
- [ ] 2 Member-entry script
- [ ] 3 SMS providers and `otp-peek`
- [ ] 4 OTP request
- [ ] 5 OTP verify, device and credential
- [ ] 6 Session service
- [ ] 7 Member resolver
- [ ] 8 Network client
- [ ] 9 Session store and first-run rule
- [ ] 10 Root navigator and gates
- [ ] 11 Sign-in event
- [ ] 12 The four screens
- [ ] 13 Wording, tests, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): sign-in ends only `phone` sessions; refresh finds only `phone` sessions; the resolver hands the gate the client kind; `device_id` nullable under the check; one test row and one criterion appended.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the `device` table keeps no time a phone was last seen (PA-29).
- 2026-12-21, planning session, no code: updated for PA-34 (owner's decisions of 2026-12-21): access lifetime by role; rotation survives lost refresh replies. Criterion 5 rewritten in place; one criterion appended.
