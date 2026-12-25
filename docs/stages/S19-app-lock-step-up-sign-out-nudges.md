# S19. App lock, step-up proof, guarded sign-out and nudges

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Collecting never asks for a passcode: opening the app, Add household, the form, drafts and Add a helper need no unlock (PA-36, [ADR-0043](../decisions/0043-the-lock-guards-saved-families-not-collecting.md)). A record opened from My entries, the Team tab and the data team area ask for an unlock, with no network, by the phone's own fingerprint, face or screen lock, or by an app PIN only where the phone has no screen lock, and then stay open 15 minutes. The server can demand fresh proof of that unlock for a risky action. Sign-out warns about records still on the phone. The phone reminds the member at 24 hours and warns at 48 hours when families are not yet sent, by a local alert and on Home. Screens that show a named record block screenshots where the phone allows.

**Why.** The offline PIN removes the daily need for an OTP (EN5, Part 3; Part 8, "App lock"); PA-36 limits the lock to what shows saved families and leaders' work, because many volunteers are elderly and a forgotten code must never stop collection. A record that exists only on one phone dies with that phone, so the plan reduces how long records wait (SY9; Part 8, safeguards). The actions on the step-up list of security.md section 3 ask for the unlock again (Part 9, administrative actions; Part 12, guard rails, as changed by PA-36, PA-44 and PA-45), and the server cannot see a local PIN entry (security.md section 3).

Requirement codes delivered here: EN5, SY9; EN4 in part (the PIN step; onboarding is composed in S25).

## Scope

**In scope.**

- Set PIN (first time, change, after Forgot PIN), only where the phone has no screen lock, and Unlock, with the rules of security.md section 3.
- Unlock by the phone's own fingerprint, face or screen lock (PA-36).
- Lock scope: nothing locks to open the app, add a household, fill the form, use drafts or add a helper, and nothing locks while a form is open. A record opened from My entries, the Team tab and the data team area ask to unlock and then stay open 15 minutes; unlocking returns to the same screen.
- Wrong PINs: a growing wait from the fifth, an OTP at the tenth, a wait that survives a clock change. Nothing is ever wiped, and a forgotten PIN never stops collection.
- Step-up proof: the secret, its registration only with a fresh OTP (PA-34), the challenge route, the server helper that guarded routes will use, a probe route outside live, and the phone service behind the risky-action sheet.
- "Why we ask for alerts" explain-and-ask, and the Alert preferences row showing the permission state.
- Nudges: local alerts at 24 and 48 hours, and the same reminder as a Home banner.
- Guarded sign-out.
- Screenshot blocking on the record screens listed under UI and UX.
- Settings rows: App lock, Alert preferences, Sign out.

**Out of scope.**

- Onboarding as one flow, profile, and the 6-digit PIN for the four senior roles in use: S25 (roles arrive in S22).
- The first real guarded action (inviting a taluk leader or higher): S24. Proof on approvals: S33. Which actions ask for step-up: the list in security.md section 3 (PA-36, as changed by PA-44 and PA-45), entered in S22's matrix.
- Push registration and its removal at sign-out: S41. Muting: S55.
- New-phone notices, the session answers `phone_replaced` and `phone_lost` in use, connection pinning: S26.
- Practice mode's own exemptions: S20. Help: S50.
- Upload of another member's records on the upload credential: S16 sends them; S26 and S27 prove the replaced-phone and switched-off cases.

## Dependencies and inputs

**Earlier stages.**

- [S18](S18-home-my-entries-settings-shell.md): the Settings row registry, the Home reminder slot, the waiting queries, Sync details (what a reminder opens), the list of screens that show a named record.

Reached through S18 (each TESTED before this stage starts; not extra dependencies): S01 (native libraries for local authentication, notifications, the secure store, device uptime and screen capture), S02 (route registry, audit, `config` table, repeat-key helper), S04 (PIN pad, risky-action sheet, banner), S05 (OTP flow, sessions, the gate skeleton, the session-end route), S06 (the store's rule that nothing is deleted; the first-run marker), S16 (sync events, Sync now), S13 (drafts, for the sign-out count).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| A real OTP by SMS for Forgot PIN | S05's stand-in OTP route on development and test |
| Real phones with fingerprint and face sensors | Emulator fingerprint and the iPhone simulator's enrolled face in CI; [F] rows for real phones |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |
| Roles, for the 6-digit rule | A function that returns 4 until S22 supplies roles; both lengths tested |
| A native library missing from S01's list (S01 already installs `expo-screen-capture`) | Add it here, record it in ADR-0028; it must land before S29 cuts the pilot build |

## Read first

- [security.md](../architecture/security.md): sections 2, 3, 4, 5, 9, 10 (ADR-0023 and ADR-0024, named there).
- [system-overview.md](../architecture/system-overview.md): sections 2 and 6. [sync-protocol.md](../architecture/sync-protocol.md): section 9, case 10, and "Also defined".
- [screen-map.md](../architecture/screen-map.md): start-up gates, Entry, Settings, "What a notice opens". [design-system.md](../architecture/design-system.md): sections 4, 5, 10.
- `.claude/rules/privacy-and-data.md`, `access-audit.md`, `mobile-app.md`, `ui-i18n.md`, `server-api.md`, `database.md`.

## Implementation activities

1. **PIN service.** In `services/app-lock/`: set, verify and change. The secure store holds, per member, a 32-byte random salt and the SHA-256 of salt and PIN; the PIN itself is stored nowhere. (Engineering default: a slow hash is not used, because the secure store is the protection and a 4-digit PIN cannot be made strong.) Length comes from `requiredPinLength(roles)`: 6 for owner, super admin, admin and data team, otherwise 4. Used only where the phone has no screen lock (PA-36).
2. **Wrong-try counter and waits.** Count per member in the secure store, kept across an app kill. No wait for tries 1 to 4; waits of 30 seconds, 1, 5, 15 and 30 minutes after tries 5 to 9 (engineering default); at 10, only an OTP sign-in unlocks. The wait is counted on time since boot, never on the wall clock; after a phone restart it starts again in full. A correct PIN or an OTP sign-in clears the count.
3. **Lock controller.** A guard on the three protected places only: a record opened from My entries, the Team tab and the data team area (PA-36). Home, Add household, the form, drafts, Add a helper and Sync details are never behind it, and nothing locks while a form is open. One unlock opens the three places for 15 minutes; they close if either time since boot or the wall clock says 15 minutes passed, so a clock trick can only lock sooner. A sync run proceeds whatever the lock state (engineering default: the database key is not tied to the PIN, and a run only uploads the member's own saved records). (Changed: an open change of a saved household is a draft and needs no unlock, PA-70.)
4. **Set PIN and Unlock screens.** Enter and confirm; a mismatch starts over. Unlock has the PIN pad, the fingerprint or face button when switched on, the wait countdown, and Forgot PIN. The "app lock" start-up gate passes every member to Home (PA-36). Set PIN is reached from onboarding (S25) and App lock settings, only where the phone has no screen lock. (Changed: Set PIN also stands before the first saved household on a phone without a screen lock, PA-71. The fingerprint switch is left from before PA-36 and is not built.)
5. **The phone's own unlock.** The system prompt with fingerprint, face or the phone's screen lock accepted (PA-36). Where the phone has no screen lock, the app PIN instead. A failed sensor check never counts as a wrong PIN.
6. **Forgot PIN and the tenth wrong try.** Both run S05's OTP sign-in for the same number (online), then Set PIN. No key, file, draft or credential is touched. Meanwhile Home, Add household, the form and sending work as usual.
7. **Server: step-up.** Migration for the columns and table below; `PUT /v1/me/step-up-secret`; `POST /v1/step-up/challenge`; the dependency `require_step_up` in `server/app/core/stepup/`; the probe route outside live; registry entries, snapshot, interface tests.
8. **Phone: step-up service.** Create the 32-byte secret at each OTP sign-in on this phone (and after Forgot PIN), and register it within that sign-in's 10 minutes (PA-34). If that window passed offline, the risky-action sheet first asks for an OTP sign-in. `prove(request)` asks for the phone's unlock or the app PIN again, fetches a challenge, and returns the two headers. Wire it into the risky-action sheet of S04. (Built as `stepUp.action(method, route, { body })`: the unlock, the challenge, the proof and the repeat after a lost answer belong to one action.)
9. **Alerts explain-and-ask.** "Why we ask for alerts", shown before the first reminder is scheduled; the system prompt is requested once. On Android versions with no prompt, create the reminders channel and skip the screen. Alert preferences shows Allowed or Not allowed and opens the phone's own settings.
10. **Reminder service.** From the saved time of the oldest record that is On this phone, schedule two local alerts with fixed identifiers at 24 and 48 hours; cancel both when nothing waits. Re-plan at app open, Save, a stored receipt, the end of a sync run, and a language change. Title only, no count and no family data. A tap opens Sync details, which is not locked.
11. **Home banner.** In S18's slot: a reminder from 24 hours, a warning from 48, each with Sync now, worked out from the database whether or not alerts are allowed.
12. **Guarded sign-out.** The screen described under UI and UX. Signing out ends the session with S05's route (or locally when offline) and removes the session tokens only.
13. **Screenshot blocking.** A `protect` flag on the screen scaffold, a list of protected routes, and a test that fails when a route that draws the record components is missing from the list. The flag reads a "practice active" value that is false until S20 sets it. Protection is also a build constant, `SCREEN_PROTECTION`: always on in the production variant, off in development and preview builds, which only ever hold synthetic data, so the screenshot matrix captures record screens instead of black images (PA-26). To test it, CI makes one CI-only build of the preview variant with `SCREEN_PROTECTION` on, because a production build cannot sign in before G1 (its key list is empty; PA-49). S29's `assert-build` checks the constant in the production build.
14. **iPhone reinstall.** With no first-run marker (S06), a PIN hash, counter and step-up secret left in the key store are ignored and replaced after the OTP sign-in.
15. **Wording, flows and documents.**

## Files and modules

- `apps/mobile/src/services/app-lock/`, `services/step-up/`, `services/reminders/`, `services/screen-protect/`.
- `apps/mobile/src/screens/entry/` (Set PIN, Unlock, Why we ask for alerts), `screens/settings/` (App lock, Alert preferences, Sign out), the Home banner in `screens/home/`.
- `server/app/core/stepup/`, `server/migrations/`, `server/tests/`; the route files of the module that owns `device` (S05).
- `apps/mobile/src/i18n/en.json`, `kn.json`; Maestro and screenshot flows; the self-check screen (a "lock after 5 seconds" switch, test builds only).

## Database changes

**Server.**

- `device` (S05) gains `step_up_secret` (bytes, nullable) and `step_up_registered_at` (timestamp, nullable). The secret is returned by no route and written to no log.
- New table `step_up_challenge`: `id` (uuid, primary key), `member_id` (uuid, references member), `device_id` (uuid, references device), `nonce` (32 bytes), `created_at` and `expires_at` (timestamps), `used_at` (timestamp, nullable), `result` (text, nullable: `accepted`, `invalid`, `expired`). Index on `device_id, created_at`. Rows are added and marked used; none is removed. UPDATE granted on `used_at` and `result` only (S02's default gives later tables SELECT and INSERT); the `device` columns are covered by S02's UPDATE grant on `device`.
- `config` rows: `step_up_challenge_seconds` 120 (security.md section 10), `step_up_reregister_minutes` 10, `step_up_challenges_per_hour` 20 and `unlock_open_minutes` 15 (engineering defaults; 15 from PA-36).

**Phone.** No table changes; the phone schema version is unchanged. Secure store entries per member: PIN salt and hash (only where the app PIN is in use), wrong-try count and wait, step-up secret, fingerprint choice. Device preferences: whether the alerts prompt has been requested.

## API changes

| Route | Class | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `PUT /v1/me/step-up-secret` | `member`, on the bound phone | `secret` (base64, 32 bytes) | `registered_at` | 401 session codes; 409 `step_up_reregister_refused`; 422 `bad_secret` | `Idempotency-Key`. Audit `stepup.registered` or `stepup.replaced`. |
| `POST /v1/step-up/challenge` | `member` | none | `challenge_id`, `nonce` (base64), `expires_at` | 401; 409 `step_up_not_registered`; 429 `too_many_challenges` | `Idempotency-Key`; a repeat returns the same challenge. No audit. |
| `POST /v1/step-up/probe` | `member`; mounted only when the environment is not live | any JSON body, with the two proof headers | `ok` | the helper's errors | `Idempotency-Key`. Audit `stepup.probe`. |

- **Registering.** Accepted only when the session began with an OTP no more than 10 minutes ago, first time or replacement. A token alone is refused (PA-34).
- **The proof.** Headers `X-Step-Up-Challenge` (the ID) and `X-Step-Up-Proof`: base64 of HMAC-SHA-256, keyed with the secret, over the nonce, the method, the path and the SHA-256 of the request body, joined in that fixed order.
- **`require_step_up`.** Loads the challenge for this member and device, marks it used with one conditional update inside the action's own transaction, and compares in constant time. Errors, all 403: `step_up_required`, `step_up_invalid`, `step_up_expired`, `step_up_replayed`. Any attempt, good or bad, uses the challenge up. Each failure is an audit entry `stepup.failed` with its code.
- **Repeats.** A repeat of a completed action with the same repeat key returns the first answer and checks no proof; the proof is checked only when the action would run.
- The live server refuses to start with the probe enabled. S23 maps the routes to matrix rows.

## UI and UX

| Screen (screen map name) | Entry | States and behaviour |
| --- | --- | --- |
| Set PIN | Onboarding (S25) and App lock settings, where the phone has no screen lock; Forgot PIN | Works offline. Error: mismatch, in words beside the pad. Success: a tick, then the next step. |
| Unlock | Opening a record from My entries, the Team tab or the data team area, when not opened in the last 15 minutes | Works offline. The phone's own prompt; the PIN pad only where the phone has no screen lock. Shows the wait as a countdown; at ten wrong tries shows only "Sign in again with a code", which needs network and says so. |
| Why we ask for alerts | Before the first reminder; onboarding (S25) | Two buttons: Allow alerts, Not now. Works offline. |
| App lock (Settings) | Profile row on Home | Says which unlock is used: the phone's own lock, or the app PIN with Change PIN. |
| Alert preferences, and the permission state | Profile row on Home | State as an icon and a word; a button to the phone's settings. Muting is added in S55. |
| Sign out (guarded) | Profile row on Home | See below. Loading: counts shape. Error: "Could not count the records. They are still on this phone." |

- **Sign out, with anything on the phone.** Says "3 families are not yet sent" and "1 draft is not finished". Main button: Sync now. Then: "They stay on this phone, locked, and are sent when you sign in here again. If the app is removed or its data is cleared, they are destroyed and cannot be brought back." A warning button, Sign out anyway, asks once more. With nothing on the phone: one confirmation.
- **Risky-action sheet.** Its last step calls the step-up service: the phone's unlock or the app PIN, then the request. Offline, it says the action needs network.
- **Protected screens at this stage:** Household questions, Members (one card per person, PA-52), Added questions, Review, Possible duplicate, Resume draft, My entries list, Record view, Held or returned record. Not protected: Home, Settings, Sync details, Where are you meeting this family?, Consent notice, Place, Saved, practice (S20) and Help (S50). On iPhone a screenshot cannot be refused; the library hides the screen in recordings only.
- Empty states do not apply to these screens. Wording keys under `lock.*`, `pin.*`, `alerts.*`, `reminder.*`, `signOut.*`, `stepUp.*`.

## Security and privacy

- Enforce: the rules of security.md section 3; the lock on the three protected places only, never on collecting (PA-36); a proof is single use, lasts 2 minutes and is bound to the member, the device and the exact request.
- Wrong PINs, a PIN reset, sign-out and another member's sign-in delete no key, file, draft or credential (security.md section 5).
- Audit: secret registered or replaced; every failed proof; sign-out (S05's entry). IDs only.
- Never log, report or send: a PIN, its hash or salt, the step-up secret, a nonce or a proof. Reminder texts carry no name, number, count or reference.
- Never store: the PIN; the step-up secret anywhere but the secure store and the `device` row.
- No remote wipe and no wipe after wrong tries, ever.

## Tests

- **Unit (Jest).** PIN set, verify, change; both lengths; the wait table; a clock moved forward a day during a wait; a restart of the phone; the count kept across an app kill; the protected places closed at 900 seconds after an unlock and open at 899; the reminder plan for save, receipt, nothing waiting and a language change; the banner thresholds; proof bytes against shared test vectors (TypeScript and Python); stale key-store entries ignored without the first-run marker.
- **Interface (pytest, real PostgreSQL).** Step-up: a good proof once; replay; expiry at 121 seconds with a frozen clock; a changed body; another member's and another device's challenge; missing headers; two parallel uses; an audit entry per failure; a repeat of a completed action. Registration: a token alone refused for a first secret and for a replacement; accepted within 10 minutes of an OTP; upload credential refused. Start-up: the live configuration with the probe enabled does not start.
- **Maestro, emulator and iPhone simulator.** `lock-basic` (aeroplane mode: a protected place unlocked by PIN and by sensor, 10 runs each); `no-lock-collect` (cold start, Add household, a form left at step 3 for 20 minutes, Save: no unlock prompt; S24 adds the "Add a helper" step, PA-49); `lock-return` (a My entries record, away past the window, unlock, same record); `pin-wrong` (5 and 10 tries, then OTP, fixture `five-saved-two-drafts` intact by hash; a household added and sent while locked out); `forgot-pin`; `sensor-changed`; `step-up-probe`; `alerts-ask` (granted and refused); `sign-out-waiting`; `reinstall-ios`.
- **Tier 2, nightly.** Aeroplane mode on, 3 records waiting, clock moved 24 hours and 1 minute, then 48 hours and 1 minute: the alerts are posted (read from the notification dump); after sync both are cancelled. On a CI-only build of the preview variant with `SCREEN_PROTECTION` on, the secure window flag is present on each protected screen and absent on Home, Settings and Sync details.
- **Screenshot matrix** for the six screens, on a preview build where protection is off, and a log scan for PIN digits, the secret, nonces and proofs.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A fingerprint is added or removed on the phone | The phone's screen lock or the app PIN still unlocks; records are readable (the key is not tied to the sensor) |
| Ten wrong PINs with no network | The three protected places stay locked and ask for a code when network returns; collecting continues; nothing is wiped; waiting records are still sent |
| The clock is set forward during a wait | The wait does not shorten |
| The phone restarts during a wait | The wait starts again in full |
| The secure store fails to read at unlock | Retry, then ask the member to restart the phone; never reset the PIN or the count silently |
| Alerts are refused, or the phone drops scheduled alerts | The Home banner shows the same reminder |
| A reminder is tapped | Sync details opens; it is not locked |
| Sign-out with no network | Tokens are removed locally; the server session ends by itself or at the next contact |
| The reply to a guarded action is lost | The repeat with the same key returns the first answer; no second proof is needed |
| A proof is captured and sent again | Refused as `step_up_replayed`, with an audit entry |
| The secret could not be registered offline | Retried at the next contact; a risky action meanwhile answers `step_up_not_registered` and the sheet says to connect and try again |

## Acceptance criteria

- [A] A 4-digit and a 6-digit PIN can each be set and confirmed; a mismatch is refused; a scan of the app's storage and logs after the flow finds no PIN.
- [A] With aeroplane mode on, a protected place unlocks by the app PIN 10 times in 10 and by the emulator's fingerprint 10 times in 10.
- [A] Cold start opens Home with no unlock, and Add household, the form and a draft show 0 unlock prompts, also with a form left open 20 minutes (`no-lock-collect`; completed for "Add a helper" in S24, PA-49); a protected place closes 900 seconds after an unlock and not at 899 (unit); after closing, the member returns to the same record (`lock-return`).
- [A] Tries 1 to 4 bring no wait; tries 5 to 9 bring 30 seconds, 1, 5, 15 and 30 minutes; a clock moved forward one day shortens no wait; a phone restart restarts the wait; an app kill keeps the count.
- [A] After 10 wrong PINs only an OTP sign-in is offered; after it and a new PIN, all 5 saved records and 2 drafts are present with identical hashes.
- [A] Forgot PIN ends with a new PIN, and the database file, its key, the drafts and the upload credential are unchanged.
- [A] After the emulator's fingerprint is removed and another added, the phone's screen lock or the app PIN unlocks and records open.
- [A] The step-up interface tests pass: 1 acceptance per challenge; replay, expiry at 121 seconds, changed body, wrong member, wrong device and missing headers are each refused with the stated code; of 2 parallel uses exactly 1 succeeds; each failure writes 1 audit entry.
- [A] With a token alone, a first secret and a replacement are both refused (2 of 2); within 10 minutes of an OTP sign-in each is accepted; the upload credential is refused (PA-34).
- [A] The probe route is absent under the live configuration, and the live server does not start with it enabled.
- [A] In `step-up-probe` the sheet asks for the phone's unlock or the app PIN, the probe accepts the proof, and with a wrong PIN no request leaves the phone.
- [A] With 3 records waiting and aeroplane mode on, an alert is posted after 24 hours and another after 48 hours; both are cancelled after a sync; none is scheduled when nothing waits.
- [A] With alerts refused, Home shows the reminder banner from 24 hours and the warning from 48, and neither once all are sent.
- [A] The system prompt for alerts is requested at most once, only after the explaining screen; Alert preferences shows the true state after a grant and after a refusal.
- [A] Sign-out with 3 waiting records and 1 draft names both counts, offers Sync now first and shows the removal sentence in both languages; after Sign out anyway and a new sign-in, the 3 records and the draft are present with identical hashes and the 3 upload.
- [A] On a CI-only build of the preview variant with `SCREEN_PROTECTION` on, on the CI emulator, the secure flag is set on all 9 protected screens and on none of Home, Settings and Sync details; on an ordinary preview build it is set on none (PA-49); the list test fails when a record screen is left out.
- [A] With 3 records waiting and network on, the 3 become Sent while a protected place's Unlock screen is still showing.
- [A] Without the first-run marker, a stale PIN hash in the key store is ignored and an OTP is asked (`reinstall-ios`).
- [A] Screen checklist for Set PIN, Unlock, Why we ask for alerts, App lock, Alert preferences and Sign out: five states where they apply; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [A] The three routes are in the route registry and the OpenAPI snapshot; the log scan finds no PIN, secret, nonce or proof.
- [F] On at least 3 Android phones of the device set, a real fingerprint or face unlocks a protected place offline, and after the sensor's enrolment changes the phone's screen lock still unlocks. Gate G1 (the plan's Stage 2 tests the device set).
- [F] On the reference phone, left unopened in aeroplane mode with records waiting, the 24-hour and 48-hour alerts arrive; for any phone that drops them, the Home banner is seen instead and the phone model is recorded.
- [F] On a real Android phone with a production-variant build (the pilot build), a screenshot of Review is refused or comes out blank.
- [A] After 10 wrong PINs with aeroplane mode on, 3 households are added and saved with 0 unlock prompts, and all 3 are sent when network returns (PA-36).
- [A] On an emulator with a screen lock set, App lock settings never ask for an app PIN; with no screen lock, they ask for 4 digits, and `requiredPinLength` returns 6 for each of the four senior roles and 4 for the rest (unit). Completed for onboarding, with real roles, in S25 (PA-49).

## Completion conditions

- The step-up test vectors are committed once and used by both the TypeScript and the Python tests.
- The list of protected routes is in one file, named in `.claude/rules/mobile-app.md`.
- Any native library added here is recorded in ADR-0028.

## Documentation updates

- `docs/data-dictionary.md`: the two `device` columns, `step_up_challenge`, the three `config` rows.
- OpenAPI snapshot and generated types (three routes).
- `docs/architecture/screen-map.md`: confirm Set PIN, Unlock, Why we ask for alerts, App lock, Alert preferences, Sign out. `docs/architecture/security.md` section 3: the wait table, the proof's field order, the re-registration rule, the repeat rule.
- `.claude/rules/access-audit.md`: how a route asks for a step-up proof. `.claude/rules/mobile-app.md`: the protected-routes list; reminders are re-planned, never polled.
- `docs/FIELD-VERIFICATION.md`: the three [F] rows.

## Handoff

- S24 completes `no-lock-collect` with "Add a helper" and receives `require_step_up` and the phone's `prove()`, and uses them on inviting a taluk leader or higher (PA-36); S27, S28, S33 and every later risky action do the same. S23 maps the routes and adds the special callers.
- S25 composes Set PIN and "Why we ask for alerts" into onboarding, feeds roles to `requiredPinLength`, and asks a member whose role now needs 6 digits for a new PIN, where the app PIN is in use.
- S20 sets the "practice active" value that lifts screenshot blocking and keeps practice out of the reminder plan. S21 verifies the pair, and the sign-out and uninstall rows of the Part 8 failure table.
- S26 adds the session answers that end a session on this phone. S41 registers for push after this stage's permission and removes the registration at sign-out. S55 adds muting to Alert preferences. S28, S37, S38, S39 and S40 add their record screens to the protected list.
- Stand-ins left: the probe route (stays, outside live only); the 4-digit default until S25 feeds roles; Kannada awaiting review (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |
| D12 | Default adopted: nothing here changes the three behaviours; sign-out keeps waiting records on the phone |

## Master plan sections implemented

- Part 8: App lock, as changed by PA-36; safeguards (nudges); failure cases "the member signs out" and "the app is uninstalled or its data cleared" (the sign-out wording).
- Part 9: phone storage layer (app lock, screenshots blocked on record screens); administrative actions (the unlock asked again, for the list in security.md section 3). Part 12: guard rails (a risky action asks again).
- Part 14: permissions and battery (alert permission asked once after an explanation; reminders set on the phone).
- Part 5: Entry screens set PIN, permissions explained (alerts), unlock; Settings app lock, alert preferences, sign out; "Sign out is guarded".
- Part 3: EN5, SY9, EN4 (PIN step). Part 18, Stage 2: "App lock", "Nudges".

## Progress notes

- [ ] 1 PIN service
- [ ] 2 Wrong-try counter and waits
- [ ] 3 Lock controller
- [ ] 4 Set PIN and Unlock screens
- [ ] 5 Fingerprint or face
- [ ] 6 Forgot PIN and the tenth wrong try
- [ ] 7 Server: step-up
- [ ] 8 Phone: step-up service
- [ ] 9 Alerts explain-and-ask
- [ ] 10 Reminder service
- [ ] 11 Home banner
- [ ] 12 Guarded sign-out
- [ ] 13 Screenshot blocking
- [ ] 14 iPhone reinstall
- [ ] 15 Wording, flows and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

- 2026-12-21: updated for PA-34, PA-36 (owner's decisions of 2026-12-21): lock only on saved records and leaders' areas; step-up list; OTP-only secret.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): the step-up list has no panel decision; it includes the owner lock.

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): S24 and S25 parts moved; screen protection tested on a preview build.
