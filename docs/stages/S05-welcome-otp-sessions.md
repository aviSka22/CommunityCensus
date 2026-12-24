# S05. Welcome, language, OTP sign-in and sessions

Phase 1: First record end to end (master plan Stage 1). Template and rules: [README](README.md).

## Status

**TESTED** 2026-12-23. All 15 [A] criteria pass, on the emulators and the iPhone simulator too; `ci.yml` run 51297229059 and `phone.yml` run 51297229024 are green with every job on 56edfd8, and nothing of this stage changed after it. The nightly run of the same suites waits for the default branch (PROGRESS, "Waiting for the owner").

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
- Sessions as security section 2: opaque tokens, the access lifetime by role, rotation that survives lost replies, the reuse rule, the five state answers, one live session per member on one bound phone (PA-34).
- The member caller resolver for the route class `member` (S02's hook).
- Device code and upload credential issued at the first sign-in on a phone.
- The member-entry script for the technical team.
- Phone: the root navigator (Expo Router), the start-up gate skeleton, the one network client, the session and credential store, the four Entry screens.

**Out of scope.**
- Invitations, conversion of an invited number, the lock after 15 wrong codes, `otp_attempt`, the second SMS provider: [S24](S24-invitations-otp-protection.md).
- Profile set-up and onboarding: [S25](S25-onboarding-profile-photo-settings.md). Set PIN, unlock, guarded sign-out screen, step-up secret: [S19](S19-app-lock-step-up-sign-out-nudges.md).
- Notices to leaders for a new-phone sign-in, a lost-phone report, the 30-day absolute limit by role, pinning: [S26](S26-phone-binding-sessions-pinning-inbox.md). Setting switch-off and number change: [S27](S27-member-lifecycle-held-list.md). The owner lock: [S41](S41-owner-alerts-digest-push-freeze.md).
- Using the upload credential on the sync route: [S08](S08-sync-route-receipts-projector.md) (server), [S09](S09-sender-fault-harness-phase1.md) (phone).
- The encrypted database and its key, made at the first sign-in: [S06](S06-encrypted-store-record-bytes.md). Home: S07 (minimal), [S18](S18-home-my-entries-settings-shell.md).
- The demonstration sign-in (EN7): [S31](S31-demo-sign-in-phase3-pilot-build.md). OTP delivery status: [S45](S45-monitoring-alerts.md).

## Dependencies and inputs

**Earlier stages.**
- [S02](S02-server-data-foundations.md): `member` and `device` shells; the route registry with the closed member resolver hook; the repeat-key helper; the audit writer with actor types and the keyed-hash rule for unknown numbers; the `config` reader; the error catalogue additions `sign_in_required`, `try_later`.
- [S04](S04-design-system-gallery.md): screen scaffold, main and secondary buttons, choice rows, number field, OTP field (one field, six digits, autofill hints), banner, the five state pieces, `setLanguage`, the device preferences store, the glossary, the screenshot harness.

Reached through them: S01 (Expo Router and `expo-secure-store`, `expo-crypto`, `expo-device`, `expo-application` in the binary; the generated API types; the error shape; the four client header names; the emulator and simulator jobs); S03, which comes earlier in roadmap order though it is not a listed dependency (its TLS script `ops/tls/make-keys`, used by the iPhone job of activity 13).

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
4. **OTP request** route: eligibility (an active, unfrozen member with that number), limits, code generation, send, answer. Both answers wait for the same floor (`otp_answer_floor_ms`, default 800) so timing does not tell a member from a stranger. **Limits come first**: the phone and address limits are checked before eligibility, so at a limit every number gets the same 429. The address limits count only numbers that were refused or never verified: an `otp_code` row in state `used` stops counting, and refused numbers, which make no row here, count from S24's `otp_attempt` on (PA-51). **The network address** for every limit is the connection's own address, or the one passed by a balancer named in the typed setting `TRUSTED_BALANCERS` (empty by default); a header sent by the client is never read. IPv6 addresses are grouped by /64 (PA-51).
5. **OTP verify** route: code check, then in one transaction: end any earlier live session of the member; find or create the device row for (member, install); bind it; issue tokens; issue the upload credential when the row is new or the phone says it holds none; set `member.language`. The used code keeps the request's key in `verify_key`, which tells a repeat from a reused code.
   - **Rows lost in a restore** (PA-51). The phone also sends the `member_id`, `device_id` and `device_code` it already holds for that number, if any. When the server does not know that ID and the number may sign in, the missing row is made with it, so records saved on the phone still match; the device code is kept if it is still free (engineering default). A number whose member row already has a different ID (entered again after the restore, perhaps signed in on a new phone first) keeps that ID, and the phone's is added to the row's `former_ids`; S08 accepts records under either (engineering default). The answer's `member_id` is the one the phone sent whenever it is the member's own or a former one, so the phone goes on with the same file (engineering default). An ID that is, or was, another number's is refused: it is ignored, nothing of that member is returned or changed, and the sign-in goes on under the number's own rows (engineering default). One audit entry for each case.
6. **Session service** in `server/app/modules/signin/sessions.py`: token issue, refresh with rotation and the reuse rule, end; the state answers. The access lifetime comes from `access_minutes(member_id)`: `access_token_minutes_field` when every role is sanchalaka or hobli leader, else `access_token_minutes_senior`; the roles come from a hook that returns none until S22 fills it, and no role takes the shorter lifetime (engineering default; [ADR-0041](../decisions/0041-sessions-that-never-interrupt-collection.md)).
7. **Member resolver** in `server/app/core/routes/`: one indexed read of session, member and device by the access-token hash; it answers `sign_in_required` or a state answer, or gives the handler `(member_id, device_id, session_id)`. Replaces S02's closed resolver for class `member`.
8. **Phone network client** `apps/mobile/src/network/client.ts`: base address per variant; https only, except that the development variant may use http to the emulator host (`10.0.2.2`, `localhost`); the preview variant built by CI also trusts one test-only certificate authority, supplied at build time: that run's own, or for a kept build S09's fixed one (PA-49); sends the four S01 headers plus `X-Install-Id`; a fresh `Idempotency-Key` per write; maps the error shape to typed errors; on 401 `sign_in_required` with an access token, refreshes once and retries once.
9. **Session store** `apps/mobile/src/services/auth/`: secure-store entries `install.id`, `member.current`, `session.<member id>` (tokens), `device.<member id>` (device ID and code, and the number they belong to, so activity 5 sends them only for that number), `upload.<member id>` (credential), all "after first unlock, this device only". Nothing here is ever deleted except the session tokens, by S19's sign-out. With no first-run marker (security section 5), old tokens are ignored and a new `install.id` is made; the marker is read through a port that S06 takes over (S05 writes it as `census-db/first-run`).
10. **Root navigator and gates**: Expo Router `app/_layout.tsx` runs the gates in order: encryption check (passes until S06), signed in, app lock (S19), onboarding done (S25), update notice (S18). Each gate is a function of state returning pass or a route. "Signed in" passes when `member.current` is set, even if the session has since expired, so collection never waits for a sign-in. The signed-in area is the route group `app/(app)/`, with a placeholder landing that S07 replaces by the minimal Home and S18 turns into the tabs.
11. **Sign-in event**: `auth.onSignedIn({memberId, deviceId, deviceCode, firstOnThisPhone})`, the hook at which S06 makes the database key.
12. **Screens**: Welcome and language; Mobile number; OTP; This number is not invited. On a first run Welcome is the first screen, and until a language is chosen it is the only screen that opens: any other route, a deep link included, sends the member back to it. (S06's encryption gate runs before it and shows its own screen only when something is wrong, such as a phone with no cipher.) The sign-in flow can also be opened from inside the app ("Sign in again to send", used by S09 and S18) with the current number filled in.
13. **Wording, tests, flows, documents.** On the macOS runner the server for the iPhone job is started without containers: PostgreSQL through `tools/dev/db-up`, the API directly, with a key and certificate from S03's `ops/tls/make-keys`.

## Files and modules

- `server/app/modules/signin/` (`routes.py`, `otp.py`, `limits.py`, `sessions.py`, `devices.py`, `sms/`), `server/app/core/routes/member_resolver.py`, `server/migrations/versions/` (one revision), `server/tests/signin/`.
- `tools/people/add-member`, `tools/ops/otp-peek`.
- `apps/mobile/app/_layout.tsx`, `app/(entry)/` (welcome, mobile, otp, not-invited), `app/(app)/_layout.tsx` and placeholder `index.tsx`; `apps/mobile/src/navigation/gates.ts`; `src/network/client.ts`; `src/services/auth/`; `src/screens/entry/`; `src/i18n/en.json`, `kn.json`; Maestro flows beside S04's.

## Database changes

**Server.** Every time is a timestamp with zone. `mobile_key` is an HMAC-SHA256 of the ten digits with the secret `IDENTIFIER_HASH_KEY`, the same keyed hash the audit trail uses for unknown numbers.

| Table | Columns | Rules |
| --- | --- | --- |
| `member` (adds) | `mobile` text, ten digits, unique; `name` text (set by the script; S25 lets the member set it); `language` text `kn` or `en`, default `kn`; `state` text `active` or `switched_off`, default `active`; `frozen` boolean, default false (true only for a locked owner, PA-45; set by S41); `former_ids` uuid array, not null, default empty (IDs a phone of this member held before a restore; PA-51); `updated_at` timestamp | UPDATE on `member` comes from S02's grants (the whole table); here only `state`, `frozen`, `language`, `former_ids` and `updated_at` are written, and later stages add their own columns. Index on `mobile`. |
| `device` (adds) | `install_id` uuid; `device_code` text, unique; `upload_credential_hash` text, unique, null; `credential_issued_at` timestamp; `binding_state` text `bound`, `replaced` or `lost`, default `bound`; `platform`, `os_version`, `model`, `app_version` text, as at sign-in (no time a phone was last seen is kept: PA-29) | Unique on (`member_id`, `install_id`). Partial unique index: one `bound` device per member. |
| `otp_code` (new) | `id` uuid; `member_id` uuid, references `member`; `mobile_key` text; `code_hash` text (HMAC of the code and the row ID with `OTP_HASH_KEY`); `created_at`, `expires_at` timestamps; `tries_used` integer, default 0; `state` text `live`, `used`, `cancelled`, `exhausted`; `provider` text; `install_id` uuid, null; `address_key` text (keyed hash of the network address); `verify_key` text, null (the `Idempotency-Key` of the verify that used the code) | Added; only `state`, `tries_used` and `verify_key` change. Indexes on (`mobile_key`, `created_at`), (`install_id`, `created_at`), (`address_key`, `created_at`). |
| `session` (new) | `id` uuid; `member_id`, `device_id` uuid; `client_kind` text, default `phone` (reserved for analytics); `access_hash` text, unique; `access_expires_at` timestamp; `refresh_used_hash` text, unique, null (the phone's last-used refresh token); `refresh_pending` text array (hashes issued in exchange for it and not yet used, at most `refresh_pending_max`); `refresh_retired` text array (the last 20 retired hashes, for the reuse rule); GIN indexes on both arrays; `refresh_last_used_at` timestamp; `absolute_expires_at` timestamp, null (set by role from S26); `created_at`, `ended_at` timestamps; `end_reason` text, null | Partial unique index: one live (`ended_at` null) session per member. |

- **Device code** (engineering default): four characters from `23456789ABCDEFGHJKMNPQRSTVWXYZ` (no I, L, O, U), random with retry on a clash, for example `K7FM`; never reused. The household reference is the code, a hyphen and the counter (S06).
- **Tokens and credential**: 32 random bytes, base64url, prefixed `cca_`, `ccr_`, `ccu_` so the log redaction can match them; stored as SHA-256.
- **`config` rows** (security section 10; names as S24 uses them): `otp_resend_wait_seconds` (30, then 60), `otp_sends_per_number_15min` 3, `otp_sends_per_number_day` 6, `otp_sends_per_phone_hour` 10, `otp_numbers_per_phone_day` 5, `otp_sends_per_address_hour` 60, `otp_numbers_per_address_hour` 30, `otp_answer_floor_ms` 800, `access_token_minutes_field` 720 (sanchalakas and hobli leaders), `access_token_minutes_senior` 60 (taluk leaders, admins, super admins, owners and the data team; PA-34), `refresh_pending_max` 10, `refresh_idle_days` 30. Limits are counted from `otp_code` rows, the address limits only from those not `used`.

**Phone.** No database. Secure-store entries as activity 9; the language stays in S04's preferences file.

## API changes

All four are declared in the registry. Every answer uses the S01 error shape.

| Route | Class, repeat rule | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `POST /v1/signin/otp/request` | `public`; `Idempotency-Key` | `mobile` (ten digits; Kannada digits converted on the phone); header `X-Install-Id` | 202: `resend_after_seconds`, `expires_in_seconds` (300) | 403 `not_invited`; 429 `otp_wait`, `otp_number_limit`, `otp_phone_limit`, `otp_address_limit` with `retry_after_seconds`; 503 `try_later` (provider failed; the code is cancelled) |
| `POST /v1/signin/otp/verify` | `public`; natural: a repeat with the same key, install and code within the code's life re-issues this sign-in's secrets and voids the unanswered first ones | `mobile`, `code`, `language`, `has_upload_credential` (boolean), `platform`, `os_version`, `model`; optional `member_id`, `device_id`, `device_code` (those the phone holds for this number); headers `X-Install-Id`, `Idempotency-Key` | 200: `member_id`, `name`, `device_id`, `device_code`, `access_token`, `access_expires_in`, `refresh_token`, `upload_credential` (only when issued, else null), `first_on_this_phone`, `server_time` | 403 `not_invited`; 422 `code_wrong` with `tries_left`, `code_expired`, `code_exhausted`, `code_used` |
| `POST /v1/signin/refresh` | `public` (authenticated by the refresh token in the body, because the access token has expired); natural: the rotation rule | `refresh_token` | 200: new `access_token`, `refresh_token`, `access_expires_in`, `server_time` | 401 `session_expired`; 403 `member_switched_off`, `phone_replaced`, `phone_lost`, `frozen` |
| `POST /v1/signin/end` | `member`; natural: ending an ended session succeeds | none | 204 | 401 `sign_in_required` |

- **Rotation** (security section 2; PA-34): sign-in puts its refresh token in `refresh_pending`. A refresh is accepted with the last-used token or a pending one. A pending token becomes the last-used one, and the other pending tokens and the earlier last-used token are retired. Every accepted refresh issues a new pair whose refresh token joins `refresh_pending`. So a phone whose replies are lost repeats its last-used token, and every token issued for it stays valid until one of them is first used: lost replies never end a session. A retired token ends the session (`end_reason` `token_reuse`), answers `session_expired`, and writes audit `session.token_reuse`; the notice to the member is S26's.
- **State answers**, on every `member` route and on refresh: `member_switched_off` (member state), `frozen` (a locked owner, PA-45), `phone_replaced` or `phone_lost` (binding state), else `session_expired` (ended, idle 30 days, or past `absolute_expires_at`). An expired access token answers 401 `sign_in_required`, and the client refreshes (the phone renews before that, by elapsed time: S16).
- **A sign-in on another phone** ends the earlier session and marks the earlier device `replaced`; its upload credential still works (S08). The leaders' notice is S26's.
- **Audit**: `otp.sent`, `otp.refused` (reason code; number as keyed hash), `otp.failed`, `session.started`, `session.ended`, `session.token_reuse`, `device.bound`, `device.replaced`, `device.credential_issued`, `signin.rows_recreated`, `signin.held_id_refused`. IDs only.
- Codes added to the catalogue with Kannada and English sentences: those above.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Welcome and language | First start | Logo shape | Not applicable | Works (W) | Not applicable | Language applied at once; Continue |
| Mobile number | Welcome; "Sign in again" | None | Field empty, Send code enabled | Strip; Send code says it needs network (N) | The server's sentence beside the field; the number is kept | Moves to OTP |
| OTP | Mobile number | "Checking" on the button | Field empty | As above | Wrong code with tries left; expired or five tries used: "Send a new code" | Signed in; the gates go on |
| This number is not invited | Mobile number | None | Not applicable | Not applicable | Not applicable | One sentence: ask your leader for an invitation, or wait for a leader's approval if a sanchalaka added you (the same sentence for every refused number, PA-53); Try another number |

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
| Eligibility | pytest, real PostgreSQL | Unknown, switched-off and locked (`frozen`) numbers: 403 `not_invited`, no provider call, no `otp_code` row; identical body; answer times within 50 ms of each other over 50 runs |
| Code rules | pytest with a fake clock | Good code signs in; wrong code counts down; sixth try `code_exhausted`; after 300 s `code_expired`; reuse `code_used`; a new code cancels the old |
| Limits | pytest, table of every row | Each limit trips at its number with its code and `retry_after_seconds`; at the address or phone limit a member's and a stranger's number get the same 429; 40 numbers that each verify from one address in an hour all succeed |
| Repeat keys | pytest | Same request key: one SMS. Verify repeated after a lost reply: new secrets, the first ones refused |
| Network address | pytest; forged `X-Forwarded-For`, `Forwarded` and `X-Real-IP`; two IPv6 addresses in one /64 | The forged headers change nothing; a trusted balancer's address is used; the /64 counts as one |
| Rows lost in a restore | pytest: member and device rows removed and the number entered again; the same, signed in on a new phone first; device row only; an ID of another number, own or former | The device row has the phone's ID and code; the phone's member ID is in `former_ids` once, and in the answer; the other member's rows unchanged and nothing of them returned; 1 audit entry each |
| Rotation | pytest | Two and three lost replies in a row: the last-used token still works, and any token issued for it works until one is used; a retired token ends the session and audits |
| Access lifetime | pytest, roles from a test hook | Field roles 720 minutes; any senior role, a mix, or no role 60 |
| State answers | pytest, states set by fixture | Each of the five codes on refresh and on a `member` fixture route; a second-phone sign-in marks the first device `replaced` |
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
| The server was rebuilt from a copy older than this member or phone | The next OTP sign-in makes the missing rows with the phone's own IDs, or keeps its member ID as a former one; its saved records still match (PA-51) |
| The session expires while offline | Collection carries on; sending goes on the upload credential (S08, S16; PA-34); the gate still passes |
| The app is reinstalled on an iPhone | No first-run marker: old tokens ignored, a new install ID, a new device row and code |

## Acceptance criteria

- [A] An active synthetic member signs in on the CI emulator and simulator with a stand-in code; the phone holds a session, a device code and an upload credential (flow `sign-in`, 2 of 2 platforms).
- [A] An unknown number, a switched-off member's and a locked owner's (`frozen`, PA-45) each get 403 `not_invited`, cause 0 provider calls, and the three answers are identical in body.
- [A] The sixth wrong try, a code older than 5 minutes and a reused code are each refused with their own code; a new code cancels the old one.
- [A] Every OTP limit of security section 10 that this stage owns trips at its configured number (7 of 7), the phone and address limits before eligibility, and 40 numbers that each verify from one address in an hour are not refused (PA-51).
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
- [A] With a different forged forwarding header on every request, the address limits still trip at their configured numbers on the connection's own address; two IPv6 addresses in one /64 count as one (PA-51).
- [A] After the device row alone, or the member and device rows, are removed and the number is entered again, before or after a sign-in on a new phone (3 of 3 cases), a sign-in with the phone's IDs leaves a device row with exactly the phone's ID and code, answers with the phone's member ID, and holds that ID as the member's own or in `former_ids`; an ID that is or was another number's is refused, with 0 of that member's rows changed or returned; each case writes 1 audit entry (PA-51).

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

- **S06** receives `member.current`, the device code, the sign-in event and the first-run marker file to own. **S07** replaces the placeholder landing. **S08** receives `device.upload_credential_hash`, `binding_state`, `member.state` and `frozen` for the hold rules, and `former_ids` for its member check (PA-51).
- **S09**'s self-check screen links the toolchain page and the gallery, which have no button of their own any more, so that a person can open them (FV-S01-01, FV-S04-02, FV-S04-03).
- **S09** and **S18** receive the network client, the "Sign in again" entry and the session store. **S19** receives the end route and the rule that only tokens are removed at sign-out.
- **S22** receives the session read and the five answers. **S24** receives the OTP routes, `otp_code`, the provider interface, the limit rows, the script and the rule that a conversion uses the member ID the phone sends when the server does not know it (PA-51). **S26** adds the notices, the absolute limit and pinning on this client.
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

- [x] 1 Migration
- [x] 2 Member-entry script
- [x] 3 SMS providers and `otp-peek`
- [x] 4 OTP request
- [x] 5 OTP verify, device and credential
- [x] 6 Session service
- [x] 7 Member resolver
- [x] 8 Network client
- [x] 9 Session store and first-run rule
- [x] 10 Root navigator and gates
- [x] 11 Sign-in event
- [x] 12 The four screens
- [x] 13 Wording, tests, flows, documents
- [x] tests written and run; actual results recorded below
- [x] each [A] criterion checked and its result recorded
- [x] [F] and [X] criteria entered in FIELD-VERIFICATION
- [x] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. All run in a session on a clean clone: 794 tests of the app, 441 of the server and `tools/`, and 52 against the container stack; 0 failed, 0 skipped. `open` waits for CI.

- A1 | pass | 2 of 2 platforms: both Android images, and the iPhone simulator (iOS 26.5): signed in on the job's own server with a stand-in code; session, device code and upload credential held, also after a restart | `e2e/entry/sign-in.yaml` | 82439f7; iPhone c8a44b5 | run 51208580240, `android-emulator`; run 51192286954, `ios-simulator` | 2026-12-23
- A2 | pass | 3 kinds of number refused on both routes (unknown, switched off, a locked owner): 403 `not_invited`, 0 provider calls, one body | `uv run pytest tests/signin/test_limits.py -k nobody_else` | 94c4e2e | none | 2026-12-22
- A3 | pass | Sixth try `code_exhausted`, after 5 minutes `code_expired` (at 295 seconds it still works), reused `code_used`; the old code is `code_wrong` once a new one is sent | `uv run pytest tests/signin/test_otp.py` | 94c4e2e | none | 2026-12-22
- A4 | pass | 7 of 7 limits at their number, the four of phone and address before eligibility; 40 numbers from one address, each verified, 0 refused | `uv run pytest tests/signin/test_limits.py tests/signin/test_otp.py` | 94c4e2e | none | 2026-12-22
- A5 | pass | After 2 and after 3 lost replies the session lives, and each of the tokens given works until one is used; a retired token ends it, 1 audit entry (2 of 2 cases) | `uv run pytest tests/signin/test_sessions.py` | 94c4e2e | none | 2026-12-22
- A6 | pass | 5 of 5, on refresh and on a `member` route | `uv run pytest tests/signin/test_sessions.py -k five_state` | 94c4e2e | none | 2026-12-22
- A7 | pass | 10,000 codes, 10,000 different; 0 numbers, codes, tokens or credentials in the log and the audit trail of any sign-in test | `uv run pytest tests/signin` | 94c4e2e | none | 2026-12-22
- A8 | pass | Refused for the adapter and for its outbox (2 of 2); `otp-peek` refuses on live | `uv run pytest tests/signin/test_sms.py` | 94c4e2e | none | 2026-12-22
- A9 | pass | 1 query | `uv run pytest tests/signin/test_sessions.py -k one_query` | 94c4e2e | none | 2026-12-22
- A10 | pass | An expired session comes straight in; with no marker the old tokens are ignored and everything is asked for anew | `npx jest src/navigation src/services/auth` | 94c4e2e | none | 2026-12-22
- A11 | pass | In the matrix all 146 pictures of the four screens show with 0 wrong (1,037 of 1,037 pages of the whole matrix). On f25f96e one of the 146 had opened, but its line of counts did not reach the driver; why is not proven, and since 4af451a a run tells the possible causes apart. In Jest all 16 cells of each pass | `tools/phone/screens phone`; `npx jest src/screens src/dev/capture` | 56edfd8 | run 51297229024, `android-emulator` (newest) | 2026-12-23
- A12 | pass | 2 of 2 platforms: Welcome was first, with mark, name and languages, and 5 links led nowhere else before the choice | `e2e/entry/first-run.yaml` | 82439f7; iPhone c8a44b5 | run 51208580240, `android-emulator`; run 51192286954, `ios-simulator` | 2026-12-23
- A13 | pass | 720, 720, 60, 60 and 60 minutes (5 of 5) | `uv run pytest tests/signin/test_sessions.py -k life_of` | 94c4e2e | none | 2026-12-22
- A14 | pass | A new forged header on each request: both address limits trip at their number on the connection's address; two addresses of one /64 count as one | `uv run pytest tests/signin/test_limits.py tests/signin/test_network_address.py` | 94c4e2e | none | 2026-12-22
- A15 | pass | 3 of 3 cases keep the phone's IDs and code; the IDs of another number are refused, 0 of its rows changed or returned; 1 audit entry each | `uv run pytest tests/signin/test_devices.py` | 94c4e2e | none | 2026-12-22

Engineering choices made here, each open to change:

- "30, then 60" is two settings: `otp_resend_wait_seconds` and `otp_resend_wait_later_seconds`. An audit entry names a setting as one of the declared keys, because `otp_sends_per_number_15min` holds digits.
- Old shell rows of `member` and `device` keep empty columns: nothing true could be filled in. `NOT VALID` constraints ask every new or changed row for the number, the installation and the code.
- An error can keep its work (`ApiError(…, keeps_work=True)`): a counted wrong try, a cancelled code and the audit row stay, although the answer is an error. `code_wrong` carries `tries_left` in the new optional `params` of the error shape.
- The database's time decides everywhere. Its tests make rows older; there is no second, fake clock that the queries would not see.
- A failed send counts towards the limits, because a provider that answers late may have sent the SMS. After six tries in a long outage a number waits until the next day; S24's second provider makes that rarer.
- A number already used on a phone or address is not one more "different number". An address limit ignores a number from the moment it signs in.
- MSG91 is asked through its route for registered texts (`/api/v5/flow`): its one-time-code route takes the number and the key in the address. Its documentation could not be reached from the session; the request follows MSG91's own published package, and the [X] check proves it. It is called with `urllib3`, which `boto3` already brings.
- The SMS goes out in the member's language, so there are two registered texts. The app's hash for Android's autofill is a setting, because it depends on the signing key.
- The request holds its database connection while the SMS is sent, at most 5 seconds. It holds no lock that another number needs.
- A second `POST /v1/signin/end` answers `session_expired`: the gate refuses an ended session before the route is reached. It changes nothing, so the phone takes it as done.
- A refresh token that fell out of `refresh_pending` (more than 10 lost replies) is forgotten, not retired: it opens nothing and ends nothing.
- A phone that sends the IDs of another number is not believed about its device ID or code either.
- The phone keeps one more entry, `members.here`: the members who signed in on it, so that a number finds its own IDs again. Every entry names the installation that wrote it, and one of an earlier installation reads as absent.
- Until everything is held, the member is not signed in: `member.current` is written last, after the sign-in event's handlers. An act whose answer was lost is repeated with its own key.
- No app lock stands among the start-up gates. Activity 10 names one (S19), but PA-36 took it away, and it wins.
- When the key store does not answer, the app says so and offers to try again. It never takes silence for "nobody is signed in".
- A test build can be given another server (`API_BASE_URL`) and one test authority (`TEST_AUTHORITY`) when it is built. A production build takes neither.
- An unknown link opens the app and its gates, and the router's own list of pages is switched off. The toolchain check of S01 moved to a page of its own that only test builds have; so has the gallery's button. These test pages stand outside the gates.
- A refused act is said beside its field and not on an error page, so `ScreenStates` no longer asks every screen for one.

What the session saw, in a browser like S04's and not on a phone, in Kannada, Light, at Normal and at 200 percent on 320 points. The five points are in this order: right screen; nothing overlapping or hidden; every glyph drawn; main button visible; wording as this stage says.

| Screen | Normal | 200 percent |
| --- | --- | --- |
| Welcome and language, also with no choice made | pass, pass, pass, pass, pass | the same, after a repair: the mark doubled with the text and pushed the languages off a small phone; it now keeps its size |
| Mobile number, also offline, refused and sending | pass, pass, pass, pass, pass | the same |
| OTP, also checking and refused | pass, pass, pass, pass, pass | the same, after a repair: the word for "Checking" was one long word that reached the edge of its button; it is now two words |
| This number is not invited | pass, pass, pass, pass, pass | the same |
| The app could not open | pass, pass, pass, pass, pass | the same |

This does not replace the look at the emulator's pictures (A11), which waits for CI.

Session log (newest first):

- 2026-12-22: built, activities 1 to 13. IMPLEMENTED; the three open criteria need an emulator, a simulator or a CI run. The matrix test's rule that an error page shows an error now holds for every page and no longer only for S04's sample.
- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): the not-invited sentence also covers a helper waiting for approval; the answer stays one and the same.
- 2026-12-22: sign-off review (PA-51): `former_ids` for a member entered again; limits before eligibility.
- 2026-12-22: sign-off review (PA-49, PA-51): address rule, rows lost in a restore, `verify_key`, iPhone job server; four headers.
- 2026-12-22: updated for PA-45 (owner's decisions of 2026-12-22): `frozen` now means a locked owner; the behaviour is unchanged.
- 2026-12-21, planning session, no code: the desk-session changes added earlier today (client kinds, a nullable `device_id`, the per-client-kind index, the refresh and verify filters, their test and criterion) were withdrawn: desk sessions live in the desktop's own table `desk_session` (S60), so this stage is again as the owner approved it (owner's message of 2026-12-21 18:44). That criterion had no result.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the `device` table keeps no time a phone was last seen (PA-29).
- 2026-12-21, planning session, no code: updated for PA-34 (owner's decisions of 2026-12-21): access lifetime by role; rotation survives lost refresh replies. Criterion 5 rewritten in place; one criterion appended.
