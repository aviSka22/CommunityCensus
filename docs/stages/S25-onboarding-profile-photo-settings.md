# S25. Onboarding, profile, photo and settings

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A newly invited member goes from the first open of the app to Home in the order of Part 5: Welcome with language and text size chosen together (PA-39), mobile number, OTP, Profile set-up (name and an optional photo), Set PIN only where the phone has no screen lock (PA-36), then why alerts and location are asked. Onboarding resumes at the step where it stopped. The photo is shrunk on the phone to a few tens of KB, stored in the private file store with its metadata stripped on the server, and reached only through links that expire in 5 minutes. Home's profile row shows the member's photo or initials, name, role and assigned area. Settings gains Profile, and Privacy notice and about.

**Why.** Nine in ten members must finish their first sign-in without the technical team (Part 18, Stage 3 and pilot acceptance). EN4 asks for onboarding in four steps; EN8 for name, photo, role and area on Home; PE9 for a profile for every member. The file store is the plan's place for profile photos (Part 11).

Requirement codes delivered here: EN4, EN8 (completed: photo, role and area; the name came in S18), PE9 (the member's own profile; the activity history and the leader's view are S27 and S28).

## Scope

**In scope.**
- The onboarding flow: one controller behind the "onboarding done" start-up gate that composes the screens of earlier stages (Welcome, language, mobile number and OTP of S05; Set PIN and Why we ask for alerts of S19; Why we ask for location of S15) with Profile set-up, built here. It remembers the step reached, per member.
- Profile set-up: name (required) and an optional photo from the camera or the gallery, cropped square and shrunk on the phone.
- Server: the member's name and photo, a `member_photo` history table, the photo in the S03 file store, metadata stripped on the server, 5-minute links.
- Routes: read own profile, change name, upload photo, remove photo.
- Home's profile row completed: photo or initials, name, role and area from `own_profile`.
- Settings: the Profile screen (name, photo, own number, roles and areas, the leaders directly above with their contact as S23's contact view allows) and the Privacy notice and about screen.
- Roles fed to S19's `requiredPinLength`; a member whose role now needs 6 digits sets a new PIN at the next unlock.
- Text size offered beside the language at first start: the Normal, Large and Extra large rows added to S05's Welcome and language screen, written to the device preferences store (PA-39).
- A member who already exists but has no name (entered by script before S24, or converted from an invitation) is taken through Profile set-up once.

**Out of scope.**
- "Ask to leave": S27. Help: S50. Practice: S20. Alert muting: S55.
- Activity history and the member profile seen by a leader, and who may see another member's photo: S27, S28. S28 uses this stage's photo-link helper.
- Phone binding rules, one live session, new-phone notices: S26. The first sign-in's tie to the phone is S05's and stays as it is.
- Push registration after the alerts permission: S41. Changing a mobile number (the member's own with a code to the new number, or by one leader above; PA-44): S27.
- The privacy-policy web page for the store listing: S54.

## Dependencies and inputs

**Earlier stages.**
- [S03](S03-deployable-package-backup-scripts.md): the file-store interface (`put`, `get`, `exists`, `link`), the `files` bucket, `files.link_seconds` 300, the stand-in S3-compatible store in the compose stack.
- [S18](S18-home-my-entries-settings-shell.md): the Home profile row (initials and name), the Settings row registry, the tab shell, the device preferences store, the pattern of a change sent at the next contact (language).
- [S24](S24-invitations-otp-protection.md): conversion of an invitation into a member at first sign-in; the phone table `own_profile` filled from `GET /v1/me/assignments` at sign-in and when the roles hash in the check-in changes (PA-33).
- [S15](S15-location-duplicate-warnings.md): "Why we ask for location" and its once-only rule, shown as an onboarding step.

Reached through them, not direct dependencies: S04 (photo or initials, PIN pad, choice row, text field, dialog, screenshot harness), S05 (Welcome and language, Mobile number, OTP, This number is not invited, the root navigator and start-up gate skeleton, `member`, sessions), S19 (Set PIN, Why we ask for alerts, `requiredPinLength`, the app-lock gate), S22 (`GET /v1/me/assignments`, `leaders_above.read`, the one check), S23 (`contact_view`, the generator, the PE8 response scan).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The member privacy notice reviewed by the lawyer (D3) | Placeholder wording covering who keeps what about a member and why, marked awaiting legal and Kannada review |
| App name, organisation name and logo (D17) | S04's placeholders |
| A native reader for the new wording (OQ-16) | Session-written Kannada, marked awaiting review |
| A hosted file store in India (D14) | The S3-compatible store of the S03 compose stack |
| Real phones with cameras; first-time members | Emulator camera and gallery fixtures; the [F] rows wait |

## Read first

- [screen-map.md](../architecture/screen-map.md): start-up gates, Entry, Home, Settings. [design-system.md](../architecture/design-system.md) sections 4, 5, 8, 9 and 10.
- [security.md](../architecture/security.md) sections 2, 3, 6 (derived rows: own data; leaders directly above, never an owner's or super admin's number), 9 and 10 (file links 5 minutes).
- [system-overview.md](../architecture/system-overview.md) sections 2 to 5. [data-model.md](../architecture/data-model.md) sections 2 and 8.
- [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), [ADR-0026](../decisions/0026-permission-matrix-as-data-derived-rows-and-task-bound-reads.md), [ADR-0032](../decisions/0032-phone-app-structure-navigation-state-and-language-mechanics.md).
- `.claude/rules/mobile-app.md`, `ui-i18n.md`, `server-api.md`, `access-audit.md`, `privacy-and-data.md`, `database.md`.
- Master plan Part 4 (first sign-in), Part 5 (entry flow; what each role sees; Settings), Part 11 (file store; pictures), Part 9 (least data; where data sits).

## Implementation activities

1. **Server migration:** the `member` columns and `member_photo` below, one `config` row; data dictionary in the same commit.
2. **Metadata stripping.** `server/app/core/files/jpeg_clean.py`: a pure function that checks a JPEG (baseline or progressive, at most 512 by 512 pixels) and rewrites it keeping only the segments needed to draw it (start, quantisation and Huffman tables, frame, scan data, end, and an APP0 header); every other APPn segment (EXIF and its GPS, XMP, ICC) and every comment is dropped. No image library is needed (engineering default).
3. **Profile service and routes** in `server/app/modules/people/profile/`: read, name, photo, remove; `photo_link(member_id)` for later stages; registry entries, `routes.yaml` rows, OpenAPI snapshot, interface tests, generated permission cases.
4. **Phone migration** through the S06 runner: `own_profile` gains the columns below.
5. **Profile service on the phone** (`services/profile/`): fetch `GET /v1/me/profile` at sign-in, when the roles hash in the check-in answer changes, and when the Profile screen opens, never at every check-in (PA-33); a pending name or photo sent at the next contact; the photo kept locally so Home draws it offline.
6. **Photo capture.** Camera or gallery through the image picker; square crop; resize to 256 by 256; JPEG at quality 0.6, lowered step by step until the file is 40 KB or less (engineering default for "a few tens of KB"). The camera prompt is the phone's own, asked only when Take photo is tapped.
7. **Profile set-up screen.**
8. **Onboarding controller.** `services/onboarding/`: steps `signin`, `profile`, `pin`, `alerts`, `location`, `done`, stored per member in the device preferences store. It fills S05's "onboarding done" gate. It runs Profile set-up before Set PIN (Part 5 order). No app-lock gate stands before the tabs (PA-36): the `pin` step runs only when S19's check finds no fingerprint, face or screen lock on the phone, and is skipped otherwise; its wording follows S19's (ADR-0043). Alerts and location are skipped when already asked (S15, S19 rules).
9. **Existing members.** A member with a PIN and no name is shown Profile set-up once at the next start; nothing else is repeated.
10. **Home profile row.** Photo or initials (S04), name, the role word and area name of the first assignment, and "+{n} more" when there are several.
11. **Settings rows and screens:** Profile, Privacy notice and about.
12. **PIN length.** Feed the roles in `own_profile` to `requiredPinLength`; when it rises to 6 and the stored PIN has 4 digits, the next unlock leads to Set PIN in change mode with one line saying why.
13. **Tests, onboarding flows, wording, documents.**

## Files and modules

- `server/app/modules/people/profile/` (`service.py`, `routes.py`, `links.py`), `server/app/core/files/jpeg_clean.py`, `server/migrations/`, `server/tests/profile/` (fixtures: a synthetic face-free test card JPEG with EXIF GPS, a PNG, a 2 MB JPEG, a truncated file).
- `data/reference/permissions/routes.yaml`; `server/tests/permissions/requests/`.
- `apps/mobile/src/services/onboarding/`, `services/profile/` (`store.ts`, `photo.ts`, `sync.ts`, tests). `apps/mobile/src/storage/migrations/`.
- `apps/mobile/src/screens/entry/profile-setup`, `screens/settings/` (`profile`, `privacy-about`), `screens/home/` (profile row). `apps/mobile/src/i18n/en.json`, `kn.json`. Maestro flows `onboarding-clean`, `onboarding-kill-each-step`, `profile-change`, `pin-length-rise`, `existing-member-no-name`.

## Database changes

**Server.**

| Table | Columns | Rules |
| --- | --- | --- |
| `member` (S05) | Adds `name_set_at` timestamp with zone, null; `photo_id` uuid, null, references `member_photo`. `name` text is S05's column, null until set; this stage sets it (NFC, trimmed, 2 to 60 characters, any script) | `name` and `photo_id` change only through this stage's routes, each change audited. S02's UPDATE grant on `member` covers them. |
| `member_photo` | `id` uuid, primary key (also the file-store key, under `photo/`); `member_id` uuid, references `member`; `size_bytes` integer; `sha256` text; `width`, `height` smallint; `created_at` timestamp with zone; `replaced_at` timestamp with zone, null | Rows added, never deleted; only `replaced_at` is set, once. UPDATE granted on `replaced_at` only. Index (`member_id`, `created_at`). |

- `config`: `photo_max_bytes` 102400 (a hard upper bound; the phone aims at 40 KB).
- File store: one object per `member_photo` row, key `photo/<id>`, content type `image/jpeg`, in the private `files` bucket. A replaced or removed photo's object stays in the store until the retention decision (D15); no delete is added here.

**Phone**, in the member's database, through the S06 runner (phone schema version plus one). `own_profile` (S24) gains: `name` text; `photo_jpeg` blob, null; `photo_sha256` text; `pending` text (JSON: a name or photo change not yet sent); `leaders_json` text; `profile_fetched_at` text. The onboarding step lives in the device preferences store, keyed by member ID, because it is needed before unlock.

## API changes

All four are class `member`, own data only (derived row "a route serving only the caller's own data", action `own_data.use`; `leaders_above.read` for the leaders part). Refused to the upload credential, anonymous callers, switched-off members and a locked owner (`frozen`). No personal data in any path.

| Route | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- |
| `GET /v1/me/profile` | none | `member_id`; `name`; `mobile` (own number in full); `photo` (`id`, `sha256`, `link`, `link_expires_at`) or null; `assignments[]` as `GET /v1/me/assignments`; `leaders_above[]` (`name`, `role`, `mobile` or null, through `contact_view` with purpose `call`) | Session codes of S05 | A read. No audit: own data, no named record. |
| `PUT /v1/me/profile` | `name` | The profile as above | 422 `bad_name` (empty after trimming, under 2 or over 60 characters, or a control character) | `Idempotency-Key`. Audit `member.profile_changed` (no name). |
| `PUT /v1/me/photo` | Body: the JPEG bytes, content type `image/jpeg` | `photo` (`id`, `sha256`, `size_bytes`, `link`, `link_expires_at`) | 413 `photo_too_large`; 415 `not_jpeg`; 422 `bad_image` (cannot be read, or larger than 512 by 512); 503 `try_later` (file store down) | `Idempotency-Key`; a repeat returns the first answer and stores nothing new. Audit `member.photo_changed` (photo ID). |
| `POST /v1/me/photo/remove` | none | `photo`: null | none beyond session codes | `Idempotency-Key`. Audit `member.photo_removed`. |

- The server strips metadata before `put`; the stored `sha256` is of the cleaned bytes. A link is made only when an answer is built, valid for `files.link_seconds`.
- `photo_link(member_id)` returns a fresh link or null; it checks nothing itself, so only routes that already passed their own permission check may call it (S28).
- Each route is in the registry, `routes.yaml`, the OpenAPI snapshot and the generated permission cases.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Profile set-up (name, optional photo) | After OTP at first sign-in; next start for a member with no name | Shape of the two rows | Initials in place of a photo; name empty | Name kept on the phone and sent at the next contact; photo kept and sent later | "Could not send your photo. It will be sent later." Next stays enabled | Moves to Set PIN |
| Profile | Settings | Shape | No photo: initials and Add photo | Shows the last-fetched profile with its time; changes say they need network | "Could not save. Nothing was changed." with Try again | Tick and the new name or photo |
| Privacy notice and about | Settings | None needed | Not applicable | Works | Not applicable | Not applicable |

- **Profile set-up.** "Your name" (required, any script, autocorrect off). "Add a photo of yourself (optional)" with Take photo and Choose photo; after choosing, the square photo with Change and Remove. One line: "Only your leaders see your photo." Main button Next. Skip for the photo is the default: nothing is selected for it.
- **Profile.** Photo or initials, name (Change), own mobile number (read only here; changing it is S27's), each role and area in words, and "Your leaders": name and role of each leader directly above, with a Call button only where a number is returned.
- **Privacy notice and about.** The member privacy notice (placeholder text), the current family consent notice in both languages (read-only, from the form definition), then About: app name, version, build number, form version, place list version, and in non-live builds the environment's name.
- **Home profile row**: as activity 10; tapping it opens Settings as before.
- **Onboarding order on screen:** Welcome and language (with text size, PA-39), Mobile number, OTP, Profile set-up, Set PIN (only on a phone with no screen lock, PA-36), Why we ask for alerts, Why we ask for location, Home. Back on Profile set-up does not return to OTP; it leaves the app with the step remembered.
- Wording keys added under `onboarding.*`, `profile.*`, `privacy.*`, `about.*`.

## Security and privacy

- A photo is the member's own, never a family's (Part 2). The wording says so; nothing else in the app accepts a picture.
- Metadata is stripped on the server whatever the phone sends; location, camera and time data never reach the store. Object keys are random IDs. The bucket is private; links expire in 5 minutes and are never logged or cached on the server.
- `leaders_above` follows `contact_view`: never an owner's or super admin's number to anyone below (PE8); S23's response scan covers the route.
- Audit: name changed, photo changed, photo removed; IDs only, never the name.
- Never log: the name, the photo bytes, a link. Profile and Privacy screens hold no family data and are not on the screenshot-protected list.
- Removing a photo stops it being shown at once; the stored object is kept until D15 decides retention (recorded as an assumption).

## Tests

| What | How | Expected |
| --- | --- | --- |
| Metadata stripping | pytest on fixtures | EXIF, GPS, XMP and comments gone; the image still decodes to the same pixels; PNG and truncated files refused |
| Routes | Interface tests: good, bad, repeat, signed out, upload credential, switched off | As the contract; a repeat stores one photo; one audit entry per change |
| Permission cases | S23 generator for the four routes | Own data only; 0 differences from the oracle |
| Leaders above | pytest with the permission world | A sanchalaka sees the hobli leader's number; an owner's or super admin's number is null; the PE8 scan finds 0 |
| Fetch moments | Jest with a fake network | 10 check-ins with an unchanged roles hash: 0 profile requests; a changed hash: 1; opening Profile: 1 |
| Links | pytest on the compose stack | A link works, stops after 300 seconds, and an anonymous read of the key is refused |
| Shrinking | Jest on the photo service with a 12-megapixel fixture | 256 by 256, at most 40 KB, no EXIF |
| Onboarding | Maestro `onboarding-clean` in both languages on a clean emulator, invited number from the S24 fixture | Reaches Home with name, photo, role and area shown |
| Resume | Maestro `onboarding-kill-each-step` | Killed at each of the 6 steps, it resumes at that step; no step is shown twice once done |
| Offline set-up | Maestro, network cut after OTP | Name and photo kept; Home shows them; both reach the server at the next contact |
| PIN length | Maestro `pin-length-rise` | A sanchalaka given an admin assignment is asked for a 6-digit PIN at the next unlock |
| Existing member | Maestro `existing-member-no-name` | Profile set-up once, then Home; PIN not asked again |
| Screenshot matrix | Emulator | Three screens and the Home profile row in 2 languages, 2 themes, 3 sizes and 200 percent |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| No network after the OTP | Onboarding continues; name and photo are sent at the next contact; Home shows them from the phone |
| The photo upload fails | Initials on the server side until a retry succeeds; the member is not stopped |
| The app is killed during Set PIN | Resumes at Set PIN; the member is not locked out |
| Alerts or location refused | Onboarding still completes; S19 and S15 show the state later |
| The camera is refused | Choose photo still works; the photo is optional |
| A phone sends a photo with location data | Stripped on the server before storage |
| The file store is down | `PUT /v1/me/photo` answers 503 `try_later`; the phone keeps the photo pending |
| The member's role changes to one needing 6 digits | On a phone with no screen lock, asked for a new PIN at the next unlock of a saved record, the Team tab or the data team area; collection never waits (PA-36) |

## Acceptance criteria

- [A] `onboarding-clean` reaches Home on a clean emulator in both languages, and Home's profile row shows the photo, the name, the role word and the area name.
- [A] Killed at each of the 6 onboarding steps, the app resumes at that step in 6 of 6 cases, and a completed step is not shown again.
- [A] From a 12-megapixel source the phone produces a 256 by 256 JPEG of at most 40 KB with no EXIF block; the server refuses a photo over 102,400 bytes with `photo_too_large`.
- [A] A stored photo holds no EXIF, GPS, XMP or comment segment, for a fixture that holds all four, and its pixels equal the upload's.
- [A] A photo link works within 300 seconds and fails after; an anonymous read of the object key is refused.
- [A] The four routes pass good, bad and repeat tests; each change writes one audit entry that holds no name; the upload credential, anonymous and switched-off callers are refused.
- [A] The generated permission cases for the four routes show 0 differences, and the PE8 scan of `GET /v1/me/profile` finds no owner's or super admin's number for any lower role.
- [A] With the network cut after the OTP, onboarding completes, and the name and photo reach the server at the next contact.
- [A] A member with a PIN and no name sees Profile set-up once and is not asked for a PIN again.
- [A] A member whose role now needs 6 digits is asked for a new 6-digit PIN at the next unlock, and a 4-digit PIN is refused for that member.
- [A] Settings shows Profile, and Privacy notice and about; the About part shows version, build, form version and place list version equal to the build and the phone's data.
- [A] Screen checklist for Profile set-up, Profile, Privacy notice and about, and the Home profile row: five states where they apply; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [F] An invited tester with a clean low-cost phone reaches Home through onboarding without help in under 5 minutes, in Kannada.
- [F] On a real phone, a photo taken with the camera shows on Home and on the Profile screen within one minute of being taken.
- [X] Photos are stored and linked in the hosted file store in India, by runbook. Proven now on the S03 compose stack.
- [A] On an emulator with a screen lock set, `onboarding-clean` reaches Home with no Set PIN step and no unlock; with no screen lock, Set PIN is shown once after Profile set-up; in both, Add household then opens with nothing asked (PA-36).
- [A] The first start shows language and the three text sizes on one screen; the chosen size applies before the Mobile number screen and survives a restart (PA-39).
- [A] With no screen lock on the emulator, onboarding asks a sanchalaka for a 4-digit PIN and each of the four senior roles for 6 digits (5 of 5); with a screen lock set, neither onboarding nor App lock asks for an app PIN (5 of 5) (moved from S19, PA-49).

## Completion conditions

- No code path creates a member without conversion (S24), and no screen asks for a name outside Profile set-up and Profile.
- The privacy notice text is marked awaiting legal (D3) and Kannada review; nothing presents it as final.
- The stored size of the test photo is recorded in Progress notes.

## Documentation updates

- `docs/data-dictionary.md`: the `member` columns, `member_photo`, the `config` row, the `own_profile` columns. OpenAPI snapshot: the four routes.
- [screen-map.md](../architecture/screen-map.md): Profile set-up, Profile, Privacy notice and about; Home "profile row completed". Note there the onboarding order (Profile set-up before Set PIN for a new member).
- `.claude/rules/privacy-and-data.md`: profile photos are the member's own, stripped on the server, linked for 5 minutes. `.claude/rules/mobile-app.md`: the onboarding controller is the only owner of first-sign-in order.
- `ops/secrets-inventory.md`: no new secret (the file-store keys exist). `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S26** binds the phone and ends other sessions on the same profile; its notices name the member by this stage's name. **S27** adds "Ask to leave" to the Settings registry and the activity history (PE9).
- **S28** shows other members' photos through `photo_link` behind its own permission checks, and shows role and area in team lists. **S31** adds the demonstration line to Privacy notice and about.
- **S41** registers for push after the alerts step of onboarding. **S50** links Help to onboarding topics. **S54** writes the store privacy-policy page from the same notice text.
- Stand-ins left in place: placeholder privacy notice (D3, G1); placeholder app name and logo (D17, G2); Kannada awaiting review (G1); replaced photos kept until D15.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D3 | Input with stand-in: the member privacy notice awaits the lawyer's view before G1 |
| D17 | Input with stand-in: placeholder app and organisation name on About and Welcome; owner decision before G2 |
| D15 | Owner decision before G3: how long replaced or removed photos are kept; until then they are kept |
| OQ-16 | Input with stand-in: Kannada wording awaits a native reader before G1 |

## Master plan sections implemented

- Part 4: "A member's life in the system", first sign-in (OTP, profile, PIN). Part 5: the entry flow diagram; screens profile, permissions explained (composed), Settings profile and privacy notice and about; "What each role sees" (name, photo, assigned area on Home).
- Part 11: the file store for profile photos with links that expire in minutes; "A profile photo is shrunk on the phone to a few tens of KB before upload".
- Part 3: EN4, EN8, PE9 (profile). Part 2 point 13. Part 18, Stage 3: "Onboarding, profile and photo".

## Progress notes

- [ ] 1 Server migration
- [ ] 2 Metadata stripping
- [ ] 3 Profile service and routes
- [ ] 4 Phone migration
- [ ] 5 Profile service on the phone
- [ ] 6 Photo capture
- [ ] 7 Profile set-up screen
- [ ] 8 Onboarding controller
- [ ] 9 Existing members
- [ ] 10 Home profile row
- [ ] 11 Settings rows and screens
- [ ] 12 PIN length
- [ ] 13 Tests, flows, wording, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48, PA-49): profile fetched only when needed; onboarding PIN criterion from S19.
- 2026-12-22, planning session, no code: updated for PA-44, PA-45, PA-46 (owner's decisions of 2026-12-22): update ID removed from About; number change and locked owner worded. Criterion 11 rewritten in place.
- 2026-12-21, planning session, no code: updated for PA-36, PA-39 (owner's decisions of 2026-12-21): language and text size together; Set PIN only without screen lock. Two criteria appended.
