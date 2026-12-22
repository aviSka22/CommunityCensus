# S60. Desk sign-in, computer binding, idle lock and grants

Phase 7: Desktop foundation (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A person with a live desk grant signs in to the desktop with their mobile number, an OTP and an authenticator code, names the computer once, and sees a Home that says who they are, which areas they cover and which rights they hold. The session lives 12 hours at most, its access token 15 minutes, and its refresh token works only on that bound computer. After 30 idle minutes the window locks and asks for the authenticator code again. Each person may bind at most 2 computers; owners can revoke one and reset a person's authenticator. The server releases the computer's key part only to a live desk session on that computer. Owners give, ask, confirm, renew and end grants from desktop screens, proving each step with their authenticator code. Ending a grant, switching a member off or locking an owner's account refuses the next request and the key part.

**Why.** Part 22: "Sign-in by OTP plus an authenticator code, with sessions that end after 30 idle minutes", and "only a person an owner has assigned". ADR-0047 sets the 12-hour end, the bound computer and the key part that makes local data unopenable after revocation (desktop-application section 5). S58 left the desk proof as a test stand-in; this stage supplies the real one.

Requirement codes delivered here: none; supports PA-40, PA-41 and master plan Part 22.

## Scope

**In scope.**

- Server: desk OTP in the desk module with its own table and counters, sending through S05's provider interface, with its own limits set to S24's values, so the phone's sign-in module and tables stay unchanged (desktop-application section 9); the authenticator (TOTP, RFC 6238); desk sessions in their own table `desk_session` (never the phone's `session` table); computer binding; the key-part route; owner routes to list and revoke computers and reset an authenticator; `TotpDeskProof` replacing S58's test proof outside tests.
- Desktop: sign-in, authenticator setup, naming the computer, the lock screen, a minimal Home, "Access ended"; owner screens for grants, and the owner's "Add a viewer" step on S58's two viewer routes; tokens in the main process, the refresh token and computer secret in `safeStorage`.
- The `viewer` role at sign-in (OQ-36 resolved): desk sign-in like any grant holder.
- Recovery without the technical team (desktop-access-control section 7): the authenticator reset window, replacing a computer while linking, removing one's own computer; the plain message for every refusal; the token-refresh rule that keeps an idle window silent (desktop-application section 10); capture protection by right; Help pages "Setting up the authenticator" and "Lost phone or computer".

**Out of scope.**

- Records, freshness and the area tree: S61. The local dataset and its use of the key part: S65.
- Audit search and the export register on the owner screens: S69. The outside security test: S70.
- Any change to the phone's sign-in screens or routes.

## Dependencies and inputs

**Earlier stages.**

- [S58](S58-desk-server-surface.md): the desk process, resolver and its `DeskSessionSource` port, and `require_right`; `desk_grant` with its confirmation columns, `desk_computer`, `desk_viewer_area`; the desk proof interface and `X-Desk-Proof`; the grant routes, the two viewer routes and the contract v1.1; the limiter.
- [S59](S59-electron-shell-security-build.md): the Electron shell, the bridge and its schema checks, the pinned main-process client, i18n, desktop components, the desktop screen checklist, CI builds and the security suite.

Reached through them (TESTED before this stage starts): the SMS provider interface and the OTP limit numbers (S05, S24); S05's token rotation rule, reused here as a design (S05's session code and table are not used); switch-off state and the owner lock (S27, S41); the audit writer, `config` and the refusal alarm (S02, S41); `assert_not_own` and the generated tests (S22, S23).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| SMS provider on the test environment (D14) | S05's `standin` provider and `tools/ops/otp-peek` |
| Authenticator apps on the testers' phones | `tools/desk/totp-code --secret` in tests; a person uses a real app for the [F] row |
| Real Windows and Mac computers | CI's Windows and Mac runners |
| The host's secret store for the wrapping keys (D14) | Keys made per CI run, named in `ops/secrets-inventory.md` |
| Named owners and desk users (D6) | Synthetic members of `desk-world` |

## Read first

- `docs/architecture/desktop-application.md` sections 4, 5, 6, 9, 10 and 11; `desktop-access-control.md` sections 1, 2, 5 and 7; `security.md` sections 1, 2, 3, 9 and 10.
- Decisions: ADR-0047, ADR-0041 (rotation), ADR-0023. RFC 6238 and RFC 4226 (TOTP and HOTP).
- Rules: `access-audit.md`, `server-api.md`, `desktop-app.md`, `ui-i18n.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: `desk_session`; `member_totp`; `desk_otp_code`; the `config` rows; grants to `census_desk`; data dictionary. No phone table changes.
2. **TOTP** `server/app/modules/desk/totp.py`: 20-byte random secret, HMAC-SHA-1, 30-second steps, 6 digits, a step either side accepted; a step at or below `last_used_step` refused (`proof_replayed`); the secret wrapped with AES-256-GCM by `DESK_TOTP_WRAP_KEY` from the host's secret store and unwrapped only in memory for a check. Five wrong codes in 15 minutes lock desk sign-in and proofs for that member for 15 minutes (engineering default) and write an audit entry that counts toward the refusal alarm. After an owner's reset, a new setup is accepted only within `desk_totp_reset_hours` (24) of the reset; later, sign-in answers `totp_reset_expired` until an owner resets again.
3. **Desk OTP** `server/app/modules/desk/otp.py`: codes in `desk_otp_code`, with its own limit counters, counted on its own rows only and set by its own `config` rows (`desk_otp_*`, the same values as S24's by default), and the same answer floor, so desk sign-ins never use up a phone's limits or the reverse; sent through S05's provider interface (called, not changed). Eligibility: a member with a live desk grant (any role, `viewer` included) or a live owner assignment. The phone's `otp_code`, `otp_attempt`, routes and module are not touched, so a desk code can never verify on a phone route or the reverse.
4. **Desk sessions** in `server/app/modules/desk/sessions.py`, rows in `desk_session` (below), never in S05's `session`: access token 15 minutes; `absolute_expires_at` 12 hours after sign-in; S05's rotation rule, plus: the refresh needs the computer secret of the bound computer, and is refused with `desk_idle_locked` when more than 30 minutes have passed since the last refresh (the session stays, waiting for unlock). One live desk session per member (a partial unique index on `desk_session`): a sign-in on another computer ends the first desk session (reason `signed_in_elsewhere`); the phone session lives in another table and is never touched. Registered as the real `DeskSessionSource` for S58's resolver outside tests.
5. **Computer binding**: an unbound desk session reaches only `POST /v1/desk/computers`, `GET /v1/desk/me` and `/session/end` (registry flag `unbound_ok`); every other desk route answers `computer_not_bound`. Binding makes a 32-byte computer secret (returned once, stored as SHA-256) and a 32-byte key part (stored wrapped by `DESK_KEY_WRAP_KEY`), and binds the session. At most 2 live computers per member (engineering default). At the limit, `computer_limit` returns the member's own live computers (label, platform, last seen); the person picks one and binding again with `replace_computer_id` revokes it and binds the new computer in one step (own computers only; audited as both actions and shown in the owners' digest).
6. **Key part** route, released only to a live desk session bound to that computer, member active and not a locked owner (`frozen`), grant live with `export`; `Cache-Control: no-store`.
7. **Owner routes**: list a member's computers, revoke a computer (owner, or the member for their own), reset an authenticator (owner, never their own). Revoking ends that computer's desk session. The reset dialog first asks the owner to tick "I spoke to this person on their known number" (procedure, S69).
8. **`TotpDeskProof`** registered as the desk proof outside tests; S58's grant tests rerun with it.
9. **Main-process session** `apps/desktop/main/session/`: tokens in memory; refresh token, computer ID, computer secret and the member's display name in one file per member, `session.<member_id>`, encrypted with `safeStorage` (sign-in refused where `safeStorage` is unavailable); one refresh at a time. **Refresh rule** (desktop-application section 10): a minute before the access token ends, refresh only if the window is unlocked and either the person gave input in the last 15 minutes or a download or save they started is running; otherwise let it lapse and refresh on the next action while still unlocked. No other timer calls the server. Opening the app with a stored session shows the lock screen ("Continue as {name}", or "Sign in as someone else"), never the data. Durations use the monotonic clock. After `GET /v1/desk/me`, content protection (S59) stays on if the person holds `records` and goes off otherwise.
10. **Idle lock**: the renderer reports input through a throttled bridge operation (`activity`, at most every 30 seconds; local only, never sent to the server); after 30 minutes without input, when the computer sleeps or its screen locks, or when the app is opened again, the main process drops the access token, stops any download (S65) and shows the lock screen. Unlock sends the authenticator code.
11. **Bridge operations** added: `auth.otpRequest`, `auth.verify`, `auth.totpSetup`, `auth.totpConfirm`, `auth.bind`, `auth.unlock`, `auth.signOut`, `me.get`, `grants.*`, `viewers.*`, `computers.*`, `totp.reset`, `activity`; each with its schema.
12. **Screens** (below) with keys under `desk.signin.*`, `desk.totp.*`, `desk.lock.*`, `desk.home.*`, `desk.grants.*`, `desk.errors.*`; Settings gains "Remove this computer from my account" (revokes it with the authenticator code, then deletes the session file and, from S65, its datasets) and "Sign out".
13. **Tests, audit catalogue, contract and documents.**

## Files and modules

- `server/app/modules/desk/` (`totp.py`, `otp.py`, `sessions.py`, `computers.py`, `signin_routes.py`, `proof.py`); `server/migrations/`; `server/tests/desk/`. No file under `server/app/modules/signin/` changes.
- `apps/desktop/main/session/`, `main/idle.ts`, `main/ipc.ts`; `apps/desktop/preload/bridge.ts`; `apps/desktop/renderer/screens/` (`signin/`, `totp/`, `computer/`, `lock/`, `home/`, `grants/`, `ended/`); `renderer/i18n/`; `apps/desktop/tests/`.
- `tools/desk/totp-code`; `data/reference/audit/actions.yaml`; `docs/contracts/reports-v1.md`.

## Database changes

**`desk_session`** (new): `id` uuid; `member_id` uuid; `desk_computer_id` uuid, null until bound, references `desk_computer`; `access_hash` text, unique; `access_expires_at`; `refresh_used_hash` text, unique, null; `refresh_pending`, `refresh_retired` text arrays (S05's rotation design); `refresh_last_used_at`; `absolute_expires_at` (12 hours); `created_at`, `ended_at`, `end_reason`. Partial unique index: one live (`ended_at` null) session per member. No row is deleted. `census_desk` SELECT, INSERT and UPDATE; `census_reader` none. S05's `session` is not changed and gets no desk row.

**`member_totp`** (new): `id` uuid; `member_id` uuid; `wrapped_secret` bytes; `key_wrap_id` text; `setup_token_hash` text, null; `setup_expires_at` timestamp, null; `created_at`, `confirmed_at` (null until the first good code) timestamps; `last_used_step` big integer, null; `reset_at`, `reset_by`, null. Partial unique index on `member_id` where `reset_at` is null. No row is deleted; a reset closes the row and the next setup adds one. `census_reader` has no grant on it; `census_desk` (S58) gets SELECT, INSERT and UPDATE on it, on `desk_session` and on `desk_otp_code`, in this migration.

**`desk_otp_code`** (new): the columns of S05's `otp_code` (`id`, `member_id`, `mobile_key`, `code_hash`, `created_at`, `expires_at`, `tries_used`, `state`, `provider`, `address_key`), with its indexes; only `state` and `tries_used` change. S05's `otp_code` is not changed.

**`config`** (engineering defaults): `desk_access_minutes` 15; `desk_session_hours` 12; `desk_idle_minutes` 30; `desk_computers_max` 2; `desk_totp_wrong_max` 5 in `desk_totp_wrong_window_minutes` 15, lock `desk_totp_lock_minutes` 15; `desk_setup_minutes` 10; `desk_totp_reset_hours` 24; `desk_otp_*`, the desk's own OTP limits, with S24's values.

Phone database: none. On the computer: the encrypted session file only.

## API changes

All `client: desk`, in the desk process. Sign-in routes are class `public` (desk); the others pass the three locks. Writes carry `Idempotency-Key`.

| Route | Class or action | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `POST /v1/desk/session/otp` | public | `mobile` | 202 `resend_after_seconds`, `expires_in_seconds` | 403 `desk_not_allowed` (no live grant and not an owner, or no desk role; same answer floor); S05's 429 limit codes; 503 `try_later` | `otp.sent`, `otp.refused` |
| `POST /v1/desk/session/verify` | public | `mode` `sign_in`: `mobile`, `code`, `totp_code` (when set up), `computer_id` and header `X-Desk-Computer-Secret` (when bound); or `mode` `unlock`: `refresh_token`, `totp_code`, the secret header | `next` (`totp_setup` with `setup_token`; `bind_computer`; `home`), `access_token`, `access_expires_in`, `refresh_token`, `session_expires_at`, `server_time` | 422 S05's code errors; 403 `totp_wrong` with `tries_left`, `totp_locked`, `totp_reset_expired`, `proof_replayed`, `desk_not_allowed`, `computer_revoked`; 401 `session_expired` | `desk_session.started`, `desk.unlocked`, `desk_totp.failed` |
| `POST /v1/desk/totp` | public, with `setup_token` | `setup_token`; then `setup_token`, `totp_code` | first: `secret_base32`, `otpauth_uri` (once); then: tokens and `next` as verify | 410 `setup_expired`; 409 `already_set_up`; 403 `totp_wrong` | `desk_totp.created`, `desk_totp.confirmed` |
| `POST /v1/desk/session/refresh` | public, by refresh token | `refresh_token`; `X-Desk-Computer-Secret` | new token pair, `access_expires_in` | 401 `session_expired`; 403 `desk_idle_locked`, `computer_revoked`, `grant_required`, `member_switched_off`, `frozen` | `desk_session.token_reuse` on reuse |
| `POST /v1/desk/session/end` | desk session | none | 204 | none | `desk_session.ended` |
| `POST /v1/desk/computers` | desk session, `unbound_ok` | `label` (1 to 40 characters), `platform`, `app_version`, `replace_computer_id` (own, optional) | 201 `computer_id`, `computer_secret` (once) | 409 `computer_limit` with `computers[]` (own: id, label, platform, last_seen_at), `already_bound`; 404 `replace_computer_id` not own | `desk_computer.bound`; `desk_computer.revoked` on replace |
| `GET /v1/desk/computers/{id}/key-part` | `desk.me` (own); right `export` | none | `key_part` (base64, 32 bytes), `computer_id` | 403 `not_this_computer`, `grant_right_missing`; 404; from S65, 429 `try_later` until the standby has caught up | `desk.key_part_released` |
| `GET /v1/desk/computers` | `desk.grant` (owner) | `member_id` | `items[]`: id, label, platform, app_version, bound_at, last_seen_at, revoked_at | 404 | none |
| `POST /v1/desk/computers/{id}/revoke` | `desk.grant`, or own | `reason_code`; `X-Desk-Proof` | the computer, revoked | 409 `already_revoked` | `desk_computer.revoked` |
| `POST /v1/desk/totp/reset` | `desk.grant` (owner, not own) | `member_id`, `reason_code`; `X-Desk-Proof` | 204 | 403 `own_records`; 404 | `desk_totp.reset` |

`GET /v1/desk/me` (S58) now also returns the computer and `session_expires_at`. The phone's OTP routes, table and code are not changed.

## UI and UX

| Screen (desktop screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Sign in (number, code, authenticator code) | Start; after sign-out or the 12-hour end | Button shows progress | Not applicable | "No internet connection. Signing in needs the internet." | The server's sentence for each code; "No desk access for this number. Ask an owner." |
| Set up the authenticator | First sign-in | Shape | Not applicable | As above | "The setup expired. Sign in again." |
| Name this computer | First sign-in on a computer | Button progress | Not applicable | As above | At the limit: "You already use 2 computers. Pick the one this computer replaces." with each computer's name and last use, and Replace |
| Lock screen | 30 idle minutes; computer sleep | Button progress | Not applicable | As above, the window stays locked | "The code was not right. N tries left." |
| Home (minimal) | After sign-in | Shape | Not applicable | "Not connected. Figures and records need the internet." | "Could not load. Nothing was changed." with Try again |
| Access ended | Any `grant_required`, `frozen`, `member_switched_off`, `computer_revoked`, `signed_in_elsewhere`, `totp_reset_expired` | Not applicable | Not applicable | Not applicable | Not applicable: one sentence per reason (below) and "Sign out" |
| Desk access (owner: grants list) | Side navigation, owners only | Table shape | "No one has desk access yet." with Give access | As Home | As Home |
| Grant detail (owner) | A row | Shape | Not applicable | As Home | As Home; `version_conflict` shows the current state |
| Give or ask, Confirm, Renew, End (owner dialogs) | Grants list, grant detail | Button progress | Not applicable | Buttons say they need the internet | The server's sentence; nothing changed |
| Add a viewer (owner dialog) | Desk access, "Add a viewer"; grant detail, "Remove districts" | Button progress | Not applicable | As above | One sentence per S58 code: `member_not_active` "This person's access is paused or their account is locked. Ask an owner to restore it first."; `invitation_pending` "This number has an app invitation not yet used. Add the districts after the person's first sign-in in the app."; `not_a_district` "Pick districts only, not the whole state."; `bad_mobile` "Type a 10-digit mobile number." |

- **Setup**, three numbered steps on one screen, with a picture for each: "1. On your phone, install Google Authenticator or Microsoft Authenticator (both free) from the Play Store or App Store. 2. In that app, tap + and then Scan a QR code, and point the phone at this screen. 3. Type the 6-digit code the app shows." Below the QR: "Cannot scan? Type this key instead" with the key in groups of four letters. A link opens the Help page. The main process draws the QR as an image; the renderer clears both on leaving the screen and never stores them.
- **Name this computer** is filled with the computer's own name, which the person may change; one button, Continue.
- **Lock screen**: "Locked to keep the data safe. Type the 6-digit code from your authenticator app." Under it: "Not {name}? Sign in as someone else" and "Lost your phone? Ask an owner to reset your authenticator."
- **Access ended**, one sentence per reason: expired grant, "Your desk access ended on {date}. Ask an owner to renew it. Your downloads are kept and continue after renewal."; ended grant, "Your desk access has ended. Ask an owner if you need it again."; `computer_revoked`, "This computer was removed from your account, so the data on it cannot be opened. Ask an owner if this is a mistake."; `member_switched_off`, "Your access is paused. Ask an owner."; `frozen` (a locked owner, PA-45), "Your account is locked. Please speak to another owner."; `signed_in_elsewhere`, "You signed in on another computer, so you were signed out here."; `totp_reset_expired`, "Your authenticator reset has expired. Ask an owner to reset it again." No code name is ever shown.
- **Home** shows the name, roles, areas (names), rights in words ("See figures", "See named records", "Export: profile, names, mobile numbers", "Audit"), "Access until 18 June 2027", the computer's name and "Signed in until 9:40 pm". From 30 days before the end: "Your access ends on 18 June 2027. Ask an owner to renew it."
- **Grants list** tabs: Live, Waiting for a second owner, Ending within 30 days, Ended. Rows: name, roles, areas, rights, until, who gave. "Waiting" rows the caller can decide show Confirm and Decline.
- **Give or ask**: pick a person from the candidates list, tick rights (export rights say "needs a second owner"), pick a reason, type the authenticator code. The button reads "Give access" or "Ask a second owner".
- **Grant detail** lists computers with Remove, and "Reset authenticator" (not on one's own detail).
- **Add a viewer** (`POST /v1/desk/viewers`, and `/viewers/{member_id}/end` for "Remove districts"): the mobile number, a name (used only for a new number), one or more districts (the state is not offered), a reason, the authenticator code. The next step gives the viewer access on the same screen (`stats`, `records`, or `export`, which needs a second owner). It says: "A viewer uses only this desktop application, never the phone app."
- Every dialog that writes asks for the authenticator code. Keyboard: Enter submits, Escape cancels.

## Security and privacy

- Tokens never reach the renderer; the refresh token and computer secret exist only in the `safeStorage` file and main-process memory; none is logged.
- The refresh works only with the bound computer's secret; a copied session file on another computer is useless without the operating system's protected storage.
- The key part is released only to the computer it belongs to, over a pinned connection; it is never written to disk by this stage.
- The TOTP secret is wrapped at rest and shown once; reset needs an owner who is not the person, and is audited.
- A grant's end, a switch-off, an owner lock or a revoked computer refuses the next request, refresh and key part.
- OTP codes for the desk cannot sign in a phone, and phone codes cannot sign in a desk: they live in different tables, and the phone's sign-in code is not changed.
- Every opening of the app meets the lock; one member's session never obtains another member's key part, also under a shared Windows account.
- An authenticator reset needs an owner who is not the person, is reported in the digest, and expires after 24 hours unused.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| TOTP algorithm | Unit | the 6 SHA-1 vectors of RFC 6238 Appendix B (8 digits) and their 6-digit forms pass; steps −1, 0, +1 accepted; −2 and +2 refused; a reused step refused |
| Wrong-code lock | Interface, injected clock | 5 wrong codes lock for 15 minutes; a good code during the lock refused; 1 audit entry per failure |
| Sign-in flow | Interface | No grant and not an owner: `desk_not_allowed`; an owner with no grant signs in and Home shows no rights and the Desk access screen; first sign-in: setup, confirm, bind, Home; later sign-in with the bound computer: Home directly |
| Separate codes | Interface | A desk code at the phone verify route and a phone code at the desk verify route: refused (2 of 2); the phone's own sign-in tests still pass unchanged |
| Sessions | Interface, injected clock | Access expires at 15 minutes; refresh with the wrong computer secret refused; a gap over 30 minutes gives `desk_idle_locked`, then unlock works; at 12 hours `session_expired`; a desk sign-in leaves the phone session live |
| Computers | Interface | A third computer: `computer_limit`; an unbound session reaches only the 3 allowed routes; revoke ends the session |
| Key part | Interface | Released to the bound computer with `export`; refused to another computer, without `export`, after grant end, owner lock, switch-off and revocation (5 refusals) |
| Generated permission tests | Generated | Every new route × roles × special callers × phone session; S58's grant routes rerun with `TotpDeskProof` |
| Main process | Unit (Vitest) | Tokens absent from every bridge reply (schema scan); the session file is written only through `safeStorage`; one refresh at a time |
| Idle lock | End to end, Playwright Electron, clock moved | 30 minutes without input locks; input at 29 minutes does not; a simulated screen lock locks |
| Screens | Component, screenshot matrix, end to end on the local stack | Every screen in five states, both languages, both themes, three sizes and 200 percent zoom; keyboard-only flows for sign-in and give access |
| Revocation | End to end | An owner ends a grant in one window; the holder's next action shows Access ended within one request |
| Idle traffic | End to end, clock moved, request log of the local desk host | Unlocked and untouched for 2 hours: at most 1 refresh; with a test download running, refreshes continue until the 30-minute lock, then stop; locked for 2 hours: 0 requests |
| Reopen and shared account | End to end, two members, one Windows account | Quit and reopen after 1 minute: the lock screen; member B signs in on the same account and is refused member A's key part; A's session file is untouched |
| Replace and reset window | Interface, injected clock | At the limit, replacing an own computer binds the new one and revokes the old; another member's computer ID: 404; after a reset, setup at 23 hours succeeds and at 25 hours gives `totp_reset_expired` |
| Viewer | Interface | A `viewer` with a live grant receives a desk code and reaches Home; a `viewer` without a grant gets `desk_not_allowed` |
| Protection and words | End to end; i18n lint | Content protection on for a holder of `records`, off for a `stats`-only holder; every refusal code has an English and a Kannada sentence; 0 code names on screen |
| Phone untouched | CI diff check; database | 0 changed files under `server/app/modules/signin/`, 0 migrations that alter `otp_code`, `otp_attempt` or `session`; after the sign-in flows, 0 rows of `session` belong to a desk sign-in |
| Viewer step | Interface and end to end | An owner adds a viewer to two districts and gives `stats`; each S58 refusal shows its sentence (4 of 4); Remove districts on the last district ends the grant and the viewer's next action shows Access ended |
| Own OTP limits | Interface | Desk codes up to the limit leave the phone's counters for that number at 0, and phone codes leave the desk's at 0 |

Fixtures: `desk-world` (S58); a stand-in SMS outbox; fixed TOTP secrets for tests.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The person loses the authenticator phone | Another owner resets it after a phone call; the person sets it up again within 24 hours; the digest shows the reset |
| Two people share one Windows account | Each has their own session file; the app always opens at the lock; neither can open the other's data |
| The app is reinstalled and the old link is gone | Linking again at the limit offers to replace the old computer |
| A computer is lost or stolen | An owner (or the person) removes it; its session ends and its key part is never released again |
| The clock on the computer is wrong | TOTP is checked on the server's clock; a one-step drift is allowed; the error says to check the phone's time |
| Reply to a refresh is lost | S05's rotation rule: the earlier token still works until one is used |
| An attacker has the refresh token but not the computer | Refused without the computer secret; reuse of an old token ends the session |
| Someone guesses codes | 5 wrong codes lock for 15 minutes; the refusal alarm reaches owners |
| `safeStorage` is unavailable | Sign-in is refused with "This computer cannot store the sign-in safely" |

## Acceptance criteria

- [A] The TOTP checker passes the RFC 6238 SHA-1 vectors, accepts steps −1, 0 and +1, refuses −2, +2 and a reused step (3 refusals).
- [A] A full first sign-in (OTP, setup, confirm, bind) and a later sign-in on the bound computer both reach Home, a member who is not an owner and has no live grant gets `desk_not_allowed`, and an owner with no grant signs in and is refused `grant_required` on every route that declares a `desk_right`.
- [A] Desk and phone OTP codes are not interchangeable (2 refusals), and the phone's sign-in tests pass with 0 changes.
- [A] With the clock moved: access ends at 15 minutes, a 31-minute gap gives `desk_idle_locked` and unlock with a good code continues the session, and the session ends at 12 hours; a desk sign-in leaves the phone session live.
- [A] A third computer is refused; an unbound session reaches exactly 3 routes; refresh with another computer's secret is refused.
- [A] The key part is released only to its bound computer with `export`, and refused in each of 5 revocation cases.
- [A] 5 wrong authenticator codes lock for 15 minutes and write 5 audit entries; an owner's reset lets the person set up again; a reset of one's own authenticator is refused.
- [A] Tokens and secrets appear in 0 bridge replies and 0 log lines (scan of the end-to-end run, privacy canary included).
- [A] The idle lock triggers at 30 minutes without input and on a screen lock, and not at 29 minutes.
- [A] Ending a grant refuses the holder's next request and shows Access ended (end to end), and the generated permission tests pass for all 10 new routes with phone sessions refused.
- [A] Desktop screen checklist for the 10 screens and dialogs: five states, both languages with identical keys and no hard-coded text, both themes, three text sizes and 200 percent zoom, keyboard-only use, screen-reader names, contrast at least 4.5 to 1, targets at least 32 by 32.
- [X] On the hosted test environment, an owner gives `stats` and asks for `export`, a second owner confirms on another computer, and the holder signs in and receives the key part. Stand-in: the local stack with two desktop instances on CI runners. Gate G4.
- [F] Two named people sign in on a real Windows computer and a real Mac with their own authenticator apps, lock and unlock, and one owner revokes the other's computer. Gate G4.
- [A] An unlocked, untouched window sends at most 1 refresh in 2 hours, and a locked window 0 requests; with a download running, refreshes stop at the 30-minute lock.
- [A] Reopening the app always shows the lock, and under one shared Windows account a second member is refused the first member's key part.
- [A] Replacing an own computer at the limit succeeds in one step, another member's computer cannot be named, and an authenticator reset expires after 24 hours (setup at 23 hours accepted, at 25 hours refused).
- [A] A `viewer` with a live grant signs in to the desktop, and without one is refused `desk_not_allowed`.
- [A] Content protection follows the `records` right (2 of 2), every refusal code shows a plain sentence in both languages, and 0 code names appear on screen.
- [A] The stage changes 0 files under `server/app/modules/signin/` and 0 phone OTP tables.
- [F] A senior administrator who is not technical, with only the Help page, sets up the authenticator on their own phone and signs in within 15 minutes, and does it again after an owner's reset. Gate G4.
- [A] Desk sessions are rows of `desk_session` only: after every sign-in test 0 `session` rows belong to a desk sign-in, a second live desk session for one member is refused by the index, and desk and phone OTP limits count separately (2 of 2).
- [A] An owner adds a viewer through "Add a viewer" and gives access, each of S58's 4 viewer refusals shows its plain sentence, and removing the last district shows the viewer Access ended at their next action.

## Completion conditions

- `security.md` gains a desk sign-in section (OTP, TOTP, lifetimes, binding, key part) and its numbers in section 10.
- The contract's v1.1 section lists every route of this stage.

## Documentation updates

- `docs/data-dictionary.md`: `member_totp`, `desk_otp_code`, `config` rows. `data-model.md` section 2.
- OpenAPI snapshot, `routes.yaml`, `docs/contracts/reports-v1.md`; `screen-map.md` desktop section (10 rows).
- `desktop-application.md` section 8 if a route detail changed; `.claude/rules/desktop-app.md` (token handling, idle lock); `access-audit.md` (desk audit actions); `ops/secrets-inventory.md` (`DESK_TOTP_WRAP_KEY`); the "Desk part" of `ops/runbooks/first-deploy.md` and `ops/env/desk.example` gain the same key (S58; PA-50); FIELD-VERIFICATION rows.

## Handoff

- **S61 onward** run inside a signed-in, bound, unlockable desk session; every screen handles Access ended and the lock.
- **S65** fetches the key part and combines it with its local secret.
- **S69** adds the export register and audit search to the owner screens.
- Stand-ins left: the SMS stand-in on test, runner computers, per-run wrapping keys (G4 inputs).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-36 | Resolved 2026-12-21: the desk-only `viewer` signs in here like any grant holder; its phone sign-in refusal is S58's |
| D14 | Input with stand-in: the host's secret store and SMS provider on test |
| D6 | Input with stand-in: synthetic owners and desk users |

## Master plan sections implemented

- Part 22: who gets in (assigned by an owner; OTP plus an authenticator code; sessions that end after 30 idle minutes).
- Part 9: sign-in and sessions; two people for export rights (PA-41); the audit trail.
- PA-40, PA-41; ADR-0047; desktop-application sections 4 and 5.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 TOTP
- [ ] 3 Desk OTP in its own table
- [ ] 4 Desk sessions
- [ ] 5 Computer binding
- [ ] 6 Key-part route
- [ ] 7 Owner routes
- [ ] 8 TotpDeskProof
- [ ] 9 Main-process session
- [ ] 10 Idle lock
- [ ] 11 Bridge operations
- [ ] 12 Screens
- [ ] 13 Tests, audit catalogue, contract, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-50, PA-51, PA-52): wrapping key in the first deployment; key part waits; "paused" wording.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): suspension replaced by switch-off and the owner lock; `frozen` wording changed.
- 2026-12-21, planning session, no code: desktop kept separate. Desk sessions moved into their own table `desk_session` (S05's `session` is no longer changed), with S58's resolver reading them through its port; desk OTP limits counted on `desk_otp_code` with their own `config` rows; the owner's "Add a viewer" step on S58's viewer routes; audit names `desk_session.*`. Screen count 9 to 10 in criterion 11; two criteria appended.
- 2026-12-21, planning revalidation (owner's message of 18:44). Desk OTP moved to its own table so the phone's sign-in code and tables are not touched; the refresh rule rewritten so an idle window is silent and a running download is not cut before the lock; the app always opens at the lock (shared Windows accounts); replace-on-link, a 24-hour reset window, plain refusal sentences, Help pages, capture protection and the `viewer` role added, with tests and criteria. Criterion 3's "phone's sign-in tests pass with 0 changes" still holds; nothing was weakened. No code exists.
