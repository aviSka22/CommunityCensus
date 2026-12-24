# S29. Release build pipeline and signing

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A release tag makes CI produce checked, signed and archived builds for Android and iPhone. Every request names the build that sent it. Every change to the app, wording included, goes out as such a build, and a member is told when a newer one is in the store (PA-46). The release checklist and the way back are written. No store upload and no deployment happens in this stage.

**Why.** During the pilot every fix is a new build, so the pipeline must exist before the pilot build. The stores are the only way an app change reaches a phone (PA-46, [ADR-0051](../decisions/0051-app-changes-go-through-the-stores.md)). Upgrade tests need every earlier build kept (Part 16, test 6). Part 19 sets the release order and the way back. Part 16 sets the release gate. The owner asked for distribution that does not rest on the public stores alone (PA-08).

Requirement codes delivered here: none; supports SY8 (old versions keep uploading), OP4 and the release rules of Parts 11, 16 and 19.

## Scope

**In scope.**

- The three build variants, with their IDs, servers and contents (table under Implementation activities).
- The version scheme: a visible version and a build number that only rises; one version module; five headers on every request.
- The release job and its exact artefacts; the checks on the release build; the build archive with source maps, checksums and request fixtures.
- A local build path that needs no outside service, and build-service profiles beside it.
- A check that no build carries a way to change its code outside the stores (PA-46).
- The newer-build signal, so a member who installed from a direct link is told about a new build; store and direct links on the Update screen.
- An operator command that sets the latest and minimum build.
- Documents: the release checklist, one runbook, the secrets inventory entries, ADR-0029.

**Out of scope.**

- Any upload to a store, and creating the store apps: [S31](S31-demo-sign-in-phase3-pilot-build.md) (closed track and TestFlight, gate G1), [S54](S54-android-release-readiness-go-live.md) (Google Play production, G2), [S57](S57-iphone-complete-release-acceptance.md) (App Store, G3).
- Store listing text and pictures: S54, S57. The pilot build itself: S31.
- Upgrades from every released build, the device protocol: [S53](S53-update-rehearsal-upgrade-device-protocol.md).
- Error reports, and reading stack traces with the archived source maps: [S30](S30-observability-pilot-readiness.md).
- The server image, deployment and the first-deploy runbook: S03. Rehearsing a database change on a restore target: S44.
- The Update screen, its start-up gate and the minimum-version rule on the phone: S18 (this stage feeds its available mode). Pinning: S26.
- The one-page procedures "a bad app release" and "lost signing key or store account": S46. A platform upgrade during the count: M01.

## Dependencies and inputs

**Earlier stages.**

- [S21](S21-upgrade-speed-phase2-acceptance.md): the upgrade test (install an archived build, seed drafts and waiting records, install the new build, compare every hash); the phone schema version and the byte-format version as build constants; `check-lock --compare`; the archived Phase 2 build; the size and speed definitions.
- [S26](S26-phone-binding-sessions-pinning-inbox.md): the API pin list (`api-pins.production.json`), whose presence and non-emptiness the release checks assert.

Reached through S21 (each TESTED before this stage starts; not extra dependencies): S01 (three variants with placeholder IDs, the check that no update client is present, CI emulator and simulator jobs, the OpenAPI snapshot); S02 (`config` table, audit with actor types); S03 (compose stack, `ops/secrets-inventory.md`, file-store interface); S06 (backup exclusion, cipher check, migration runner); S09 (the archived Phase 1 build, the request-fixture recorder, the self-check screen); S17 (the check-in answer: minimum build); S18 (the Update available or required screen and the update-status service).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Permanent application ID and bundle ID (OQ-22) | S01's placeholder IDs. The upload preflight refuses a placeholder. It also refuses a production build that carries a `synthetic-` list of places (PA-59). |
| Android upload key and Play App Signing, in the organisation's account (D2) | A signing key made inside each CI run. The upgrade job re-signs the old and the new build with that one key, so no stored key is needed. |
| Apple account, distribution certificate, App Store Connect key (D2) | The iPhone simulator build, and an unsigned device archive that proves the device build compiles |
| The organisation's build account, if one is used (optional; no criterion needs it) | The local build path in CI, which is the normal path |
| The reference phone and one 32-bit ARM phone | Emulator install; the [F] rows wait for a person |
| App name and icon (D17) | S04's placeholders |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md): sections 1 to 6. [security.md](../architecture/security.md): section 7.
- [sync-protocol.md](../architecture/sync-protocol.md): sections 4 and 12. [data-model.md](../architecture/data-model.md): sections 8 and 9. [test-strategy.md](../architecture/test-strategy.md): sections 2, 4 and 6.
- ADR-0028 (toolchain), ADR-0029 (build and distribution), ADR-0018. `.claude/rules/ops.md`, `tests-ci.md`, `mobile-app.md`, `privacy-and-data.md`.

## Implementation activities

1. **Variants.** Confirm S01's three variants in the app configuration and add what is missing:

   | Variant | Application ID | Talks to | Test-only screens (gallery, self-check) | Used by |
   | --- | --- | --- | --- | --- |
   | development | placeholder + `.dev` | The local stack or the test environment | Yes | Developers and CI |
   | preview | placeholder + `.preview` | The test environment (synthetic data only) | Yes | Internal testers, the device set, rehearsals |
   | production | The permanent ID (OQ-22); the placeholder until then | Live; a demonstration number switches the install to test (S31) | No | The pilot on the closed track and TestFlight, then every member |

   The pilot build is the production variant. Pilot members record real families, so their build must talk to live, carry no test screens and keep the permanent ID, and no phone must ever need a second install or an uninstall when the app opens to everyone (release-and-operations section 3). Engineering default, recorded in ADR-0029.
2. **Version module and build number.** `services/app-version/` is the one source of: visible version (`MAJOR.MINOR.PATCH`), build number, variant, platform, system version, phone schema version, byte-format version. `ops/release/builds.json` is the index of released builds: tag, version, build number, the two constants, commit. `tools/release/cut` writes the next entry (highest build number plus one) and the tag `v<version>-b<build>`. The same number is Android's version code and the iPhone build number. CI builds between releases use the next number. Nobody writes a build number by hand. Engineering default for the visible version: 0.9.x for the pilot, 1.0.0 for the Android opening, 1.1.0 for the complete first release.
3. **Headers on every request.** The one network client adds `X-App-Version`, `X-App-Build`, `X-App-Variant`, `X-Platform`, `X-OS-Version`, all read from the version module. A server middleware checks their shape, puts them in the request context for the logs, and never refuses a request that lacks them. On an environment marked live it refuses a request whose `X-App-Variant` is `development` or `preview` with `variant_not_allowed`, so a build without screen protection never holds real families (engineering default; PA-26).
4. **Release job.** `.github/workflows/release.yml` runs on a release tag, on the local path: generate the native projects, build with Gradle on Linux and with Xcode on a macOS runner. It signs with the real keys when their secret names are set and with the run's own key otherwise, and says which in `build-info.json`. It produces exactly:
   - one Android App Bundle (`armeabi-v7a`, `arm64-v8a`, and `x86_64` for the emulator);
   - two signed APKs, one for each ARM target;
   - an APK set for the CI emulator, cut from the bundle by the bundle tool;
   - one iPhone simulator build in release configuration, and one unsigned iPhone device archive (compile proof only);
   - a signed iPhone archive (IPA) only when Apple credentials exist ([X]);
   - JavaScript source maps for both platforms; `SHA256SUMS`; `build-info.json`; the request fixtures of this build (S09's recorder).
5. **Checks on the release build.** `tools/release/assert-build` reads the built manifest, the APK contents and the iPhone property list and fails unless: the build is not debuggable; operating-system backup and device transfer are off (S06); no clear-text traffic is allowed; the SQLCipher library is present for every target; the production variant holds no gallery, self-check screen, development menu or stand-in marker switch; the build is signed. For the production variant also: the receipt-key list is not empty and holds no key made in CI and no test-only key (S09); the API pin list, S26's `api-pins.production.json`, is not empty and holds no CI pin; the bundled place list is not the synthetic one (S14); the network configuration trusts no CI certificate authority (S05); screen protection is on (S19's constant `SCREEN_PROTECTION` is true; PA-26). It reports the Play download size for each ARM target and fails above 40 MB. Eleven deliberately bad fixture builds, one per check, prove that each check can fail, and one good fixture build, made with fixture keys and pins, proves they can all pass. Until the G1 inputs exist (the live receipt keys, the TLS key's pins, the official place lists), the real tagged production artefacts fail exactly those checks. The report names what is missing, the job ends green, and activity 7 archives the build marked "not publishable" (PA-49).
6. **Install, smoke, upgrade.** The same job installs the APK set on the emulator and the simulator build on the iPhone simulator, runs S01's smoke flow with the start-up cipher check, then runs S21's upgrade test from every build in the index. Until the G1 inputs exist, these runs and every later acceptance flow use the stand-in build: a production-variant build of the same commit made with stand-in hosts and places and S09's fixed test-only keys (PA-49). It is what "the tagged build" means below for anything that must run.
7. **Archive.** When every check passes, or when a production build fails only the three G1 inputs (receipt keys, API pins, the place list), the artefacts of step 4 are attached to the tag as release assets, and the job verifies that the index entry matches. In the second case the index entry and `build-info.json` say "not publishable", `tools/release/preflight` refuses the build for any upload, and the stand-in build is archived beside it for later upgrade tests (PA-49; the last point is an engineering default). S09's Phase 1 build and S21's Phase 2 build are moved into the same archive with their checksums; kept builds use S09's fixed test-only keys. A build that failed any other check is never archived. Cutting and archiving a build needs no person.
8. **Build-service profiles.** `eas.json` profiles for the three variants, validated in CI. The service is optional: CI builds by the local path. Running the profiles on it is [X].
9. **Stores only.** The release checks look for an update client in the dependency list, the built manifest and the property list, and find none (PA-46). At this stage the session also checks the stores' current minimum target level; if the pinned SDK no longer meets it, the SDK upgrade is done here, with S21's upgrade test (ADR-0028, PA-51). A roll-out in the store console goes out by shares (engineering default 10, then 50, then everyone, at least one day apart). Stop conditions are in the release checklist.
10. **Newer-build signal.** The check-in answer gains the fields under API changes; the phone keeps them in `phone_status`, where S18's update-status service reads them. The Update screen's button opens the store link when the phone has a store app that handles it, and the direct link otherwise. `ops/release/app-versions` sets the values and writes an audit entry.
11. **Documents.** `docs/release-checklist.md`; `ops/runbooks/release-app.md`; the secrets inventory entries; ADR-0029 completed; the real commands in the rules files.

## Files and modules

- `apps/mobile/src/services/app-version/`, `services/update-status/` (S18), `network/` (headers), app configuration and `eas.json`.
- `server/app/core/client_info/` (middleware), `server/app/modules/sync/` (check-in answer), `server/app/core/ops/app_versions.py`, `server/tests/`.
- `tools/release/` (`cut`, `assert-build`, `preflight`, `symbolicate`), `ops/release/builds.json`.
- `.github/workflows/release.yml`; Maestro flows beside S01's.
- `docs/release-checklist.md`, `docs/release-records/`, `ops/runbooks/release-app.md`, `ops/secrets-inventory.md`.

## Database changes

**Server.** No new table. New `config` rows (S02), per platform and variant: `app.<platform>.<variant>.latest_build` (whole number), `.latest_version` (text), `.store_url` (text), `.direct_url` (text, empty when the direct route is off). The minimum build for new collection stays where S17 put it. The data dictionary lists the keys.

**Phone.** No table change; the phone schema version is unchanged. The answer's four new fields are kept as `phone_status` keys.

## API changes

No new route.

| Change | Detail |
| --- | --- |
| Five request headers, every route | Optional. `X-App-Build` is a whole number; the others are short text of letters, digits, dots and hyphens (64 characters at most). A header that fails the shape is logged as `invalid` and ignored. Declared once in the OpenAPI snapshot. |
| `POST /v1/sync/checkin` answer (S17), added fields | `latest_build`, `latest_version`, `store_url`, `direct_url`, chosen by the caller's platform and variant. Adding fields does not break a released build. |
| `ops/release/app-versions set` (a command in the server image, not a route) | Arguments: platform, variant, latest build, latest version, minimum build, store link, direct link. Refuses a minimum above the latest, and a latest that is not in `builds.json`. Writes one audit entry, actor type "named technical person". |

## UI and UX

One screen changes: **Update available or required** (screen map, Home group; from S18). Its available mode now has its real source and links: "A newer version is ready" with one button, Update. Loading: none. Empty: not shown when the build is current. Offline: shown from the last check-in; the button says it needs network. Error: the link could not open, so the link text is shown. Success: the store or the download page opens. The notice can be dismissed once per version (S18's rule), and it never blocks collection or upload. Wording keys under `update.store.*`, Kannada marked awaiting review. No other screen changes; the About line reads the version module.

## Security and privacy

- Enforce: real keys and certificates are referenced by secret name only; values live in CI's secret store and with the two key holders. Nothing signing-related is committed.
- Enforce: a build is made and signed only by the release job in CI. Before a build is uploaded to a store, a second person reviews the release checklist; while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49). The app has no other way to receive code (PA-46). Stored records are never part of going back from a bad build.
- Enforce: one signing identity per platform for the whole census. No instruction, screen or runbook ever tells a member to uninstall.
- Log: the five header values with each request line; every change of latest or minimum build (audit).
- Never log or store: key material, passwords. The build service carries code only, never family data.

## Tests

- **Unit (Jest).** Version module; header injection; newer-build decisions (below, equal, above); store or direct link choice.
- **Unit and interface (pytest).** Header middleware (present, absent, malformed; on live, `development` and `preview` refused, `production` and an absent header served); check-in answer fields per platform and variant; the operator command (good, minimum above latest, unknown build, audit entry).
- **Script tests.** `assert-build`: the eleven bad fixture builds and the good one. `cut`: a lower or equal build number is refused.
- **CI release job on a test tag.** Artefact list; checks; sizes; install and smoke on the emulator and the iPhone simulator; upgrade from the Phase 1 and Phase 2 builds with fixture `upgrade-seed` (S21).
- **Stores only.** Script over the dependency list, lockfile, app configuration, workflows, tagged artefacts, OpenAPI snapshot and secrets inventory; the emulator's network log of the smoke flow.
- **Replay.** Request fixtures of every archived build against the current server; fixtures of the tagged build recorded.
- **Screenshot matrix and Maestro** for the Update screen's available mode.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A release build is debuggable, lacks SQLCipher or allows clear text | `assert-build` fails the job. Nothing is archived. |
| A production build would ship with no pinning, a CI receipt key, the synthetic place list, a CI certificate authority or screen protection off | `assert-build` names the check. If only G1 inputs are missing (keys, pins, places), the build is archived as not publishable and the preflight refuses it; any other failure fails the job and nothing is archived (PA-49). |
| The archived build and the new build carry different signatures | The upgrade job re-signs both with the run's key before installing |
| A wording mistake or a small fault is found | It is fixed in the next build and waits for the store and for each member to update (accepted by the owner, PA-46). A wrong question, option or place name is corrected from the server as data (S10, S14). |
| A bad store build reaches a share of members | Halt the staged roll-out; release a fixed build with a higher number. A store build is never replaced by an older one. |
| A member installed from a direct link | The newer-build signal shows the notice; the button opens the direct link, or the store when one is present |
| The store updates the app while a form is open | The draft is on the phone already and reopens after the restart (S13); saved records are untouched |

## Acceptance criteria

- [A] The three variants install side by side on one emulator, and each reports its own variant and server through the version module and in its `build-info.json` (3 of 3); development and preview also show them on the self-check screen.
- [A] A release tag produces every artefact of activity 4 (10 kinds without the IPA); the job fails if one is missing or a checksum differs.
- [A] `assert-build` passes on the good fixture production build and fails with the right reason on each of the 11 bad fixture builds; on the tagged production artefacts made before the G1 inputs exist, it fails only on the receipt keys, the API pins and the place list, names each, and the build is archived marked "not publishable" (PA-49).
- [A] The Play download size is at most 40 MB for `armeabi-v7a` and for `arm64-v8a`; both numbers are recorded.
- [A] The tagged APK set (the stand-in build of activity 6 until the G1 inputs exist, PA-49) passes the smoke flow, with the cipher check, on the emulator; the simulator build passes it on the iPhone simulator; the unsigned device archive compiles.
- [A] Upgrade from each archived build (Phase 1, Phase 2) to the tagged build: every revision hash equal and every draft reopened (2 of 2 builds, 0 differences). Kept builds use S09's fixed test-only keys (PA-49).
- [A] A tag whose build number is not higher than every number in the index fails; the app configuration holds no hand-written build number (lint).
- [A] Every request in the smoke flow carries the five headers (100 percent, from the emulator's network log); the Phase 1 fixtures, which have none, still pass.
- [A] Replay of the fixtures of every archived build passes (0 failures), and the tagged build's fixtures are stored in the archive.
- [A] `expo-updates` is in neither the app's dependency list nor its lockfile, and the app configuration of each variant holds no update address, channel or certificate (3 of 3 variants; PA-46).
- [A] The tagged Android manifest and iPhone property list hold 0 update-client settings (PA-46).
- [A] No workflow publishes app code or wording outside a store build, and `tools/release/` holds no publish guard and no stand-in update server (0 found; PA-46).
- [A] In the smoke flow the tagged build's own requests go only to its variant's census server (0 to any other host, from the emulator's network log).
- [A] The OpenAPI snapshot has no `X-Update-Id` header, no `update_id` field and no `update_channel` field (0 of 3; PA-46).
- [A] With `latest_build` above the build the available mode shows, with the store link on an image that has a store app and the direct link on one that has none; with it equal, nothing shows.
- [A] `app-versions set` stores the values, writes 1 audit entry, and refuses a minimum above the latest and a build that is not in the index.
- [A] The upload preflight refuses a placeholder application ID, a build that is not in the archive and a build archived as not publishable (3 of 3; PA-49).
- [A] `eas.json` and the app configuration pass validation.
- [A] Screen checklist for Update available or required in its available mode: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; works offline as the screen map says.
- [A] `docs/release-checklist.md` holds the lines listed under Completion conditions, and every automated line names its command.
- [X] The Android build is signed with the organisation's upload key and the app is enrolled in Play App Signing (`release-app.md`, part A). Stand-in: the run's key.
- [X] A signed IPA is built with the organisation's Apple credentials (`release-app.md`, part B). Stand-in: the simulator build and the unsigned archive. Needed for an iPhone pilot only if the Apple account is ready (S31); required at Gate G3.
- [X] If the organisation uses a build service, the same tag builds on it (`release-app.md`, part C); otherwise it is recorded that none is used. Stand-in: the local path.
- [A] `release-app.md` gives the way back from a bad build (halt the roll-out in the store console; release a fixed build with a higher number), and `ops/runbooks/` holds no `ota-update.md` (PA-46).
- [A] `ops/secrets-inventory.md`, `ops/env/` and the workflows name no update certificate, update signing key or update-service token (0 found; PA-46).
- [X] The Play-signed universal APK can be downloaded, and installs over a Play install with no uninstall (`release-app.md`, part D). Not verified until the first upload; if Play does not offer it, the direct route is recorded as unavailable.
- [X] A second copy of the archive is kept in the hosted file store (`release-app.md`, part E). Stand-in: the compose store.
- [F] Two named people hold each signing key and each store account from the moment it is created; `ops/secrets-inventory.md` names them.
- [F] The tagged ARM builds install and pass the self-check on the reference phone and on one 32-bit ARM phone.
- [A] On an environment marked live, a request with `X-App-Variant` `development` or `preview` is refused `variant_not_allowed` (2 of 2), and one with `production` or no header is served.

## Completion conditions

- `docs/release-checklist.md` exists with these lines: candidate tag and change list; database, phone-schema or byte-format change (yes or no); all automated tests; upgrade test; fixture replay; database change rehearsed on a restore target (PA-13); restore point marked; build checks and sizes; staged roll-out plan with its watchers and stop conditions; smoke test; the written way back and who decides; timing (one planned release a week at most, never on the busiest collection day); keys; before an upload, the second person's review or, while only one technical person is named, that person's approval with the reason (PA-49); after the release (latest build raised only at 100 percent, archive entry complete).
- Stop conditions written in the checklist (engineering defaults): sync success for the new build under 98 in 100 over 15 minutes; any severity 1 report; fatal app errors in more than 1 session in 100; any migration or receipt error from the new build.
- The way back is written as release-and-operations section 5 defines it: halt the roll-out, or release a fixed build with a higher number. The server's way back is the previous image (PA-16).
- The limits of each distribution route (release-and-operations section 4) are copied into no file; the runbooks link to that section.

## Documentation updates

- `docs/release-checklist.md` (new; handed over with the system, Part 20). `ops/runbooks/release-app.md` (new).
- `ops/secrets-inventory.md`: upload key, Play App Signing, Apple certificate and App Store Connect key, build-service token if one is used, with holders and rotation.
- ADR-0029: variants, the pilot build as the production variant, version scheme, archive.
- OpenAPI snapshot (headers; check-in fields). `docs/data-dictionary.md` (config keys). `docs/architecture/screen-map.md` (Update screen note).
- `.claude/rules/ops.md` and `tests-ci.md`: the real release and upgrade commands. `docs/FIELD-VERIFICATION.md`: the five [X] and two [F] rows.

## Handoff

- S30 receives the five headers for its logs and reports, and the archived source maps with `tools/release/symbolicate`.
- S31 receives the pipeline, the preflight and the runbook, and cuts the pilot build as the production variant.
- S53 receives the archive and the upgrade job.
- S54 and S57 receive the release checklist, `app-versions`, the store and direct link fields, and parts A to E of `release-app.md`.
- Stand-ins left in place: placeholder IDs (replaced at G1 by OQ-22); the run's signing key (real upload key at G1); no IPA (Apple credentials, G1 for TestFlight if ready, otherwise G3).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-22 | Owner decision before gate G1: the permanent application ID and bundle ID, and which account publishes first. Placeholder until then. |
| OQ-27 | Closed by the owner (PA-46): no over-the-air updates; store builds only. |
| D2 | Input with stand-in: store accounts in the organisation's name; CI keys and the local path until then. |
| D17 | Input with stand-in: placeholder name and icon. |

## Master plan sections implemented

- Part 11: "App updates" as PA-46 leaves it (store releases only; never a database change without the upgrade tests); size limit of about 40 MB.
- Part 16: test 6 (upgrade) for every archived build; the release gate. Part 8: old versions keep uploading; a minimum version for new collection only.
- Part 19: "Releases" (order, timing, way back, old versions). Part 15: signing keys held by two named people. Part 20: the release checklist as a hand-over document.

## Progress notes

- [ ] 1 Variants
- [ ] 2 Version module and build number
- [ ] 3 Headers on every request
- [ ] 4 Release job and artefacts
- [ ] 5 Checks on the release build
- [ ] 6 Install, smoke, upgrade
- [ ] 7 Archive
- [ ] 8 Build-service profiles
- [ ] 9 Stores only: the check
- [ ] 10 Newer-build signal and operator command
- [ ] 11 Documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-51): not-publishable archive, review only before an upload, target level checked.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): over-the-air channels, publish job, guard and stand-in server removed; twelve criteria rewritten in place.
