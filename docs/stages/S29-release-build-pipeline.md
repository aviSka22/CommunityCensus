# S29. Release build pipeline, signing and over-the-air updates

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A release tag makes CI produce checked, signed and archived builds for Android and iPhone. Every request names the build that sent it. Wording and small fixes can be published as a signed over-the-air update that is staged, halted and rolled back, and a guard refuses any update that would touch the phone database or the record bytes. The release checklist and the way back are written. No store upload and no deployment happens in this stage.

**Why.** The update channel and its signing certificate are compiled into each build, so the pipeline must exist before the pilot build (PA-07). Upgrade tests need every earlier build kept (Part 16, test 6). Part 11 asks for store releases plus staged, reversible over-the-air updates. Part 19 sets the release order and the way back. Part 16 sets the release gate. The owner asked for distribution that does not rest on the public stores alone (PA-08).

Requirement codes delivered here: none; supports SY8 (old versions keep uploading), OP4 and the release rules of Parts 11, 16 and 19.

## Scope

**In scope.**

- The three build variants, with their IDs, servers, channels and contents (table under Implementation activities).
- The version scheme: a visible version and a build number that only rises; one version module; six headers on every request.
- The release job and its exact artefacts; the checks on the release build; the build archive with source maps, checksums and request fixtures.
- A local build path that needs no outside service, and build-service profiles beside it.
- Update channels, the pilot channel named by the check-in, staged roll-out, halt, roll-back, update signing, the publish job and its guard, and a build-time switch that turns code updates off.
- The newer-build signal, so a member who installed from a direct link is told about a new build; store and direct links on the Update screen.
- An operator command that sets the latest and minimum build.
- Documents: the release checklist, two runbooks, the secrets inventory entries, ADR-0029.

**Out of scope.**

- Any upload to a store, and creating the store apps: [S31](S31-demo-sign-in-phase3-pilot-build.md) (closed track and TestFlight, gate G1), [S54](S54-android-release-readiness-go-live.md) (Google Play production, G2), [S57](S57-iphone-complete-release-acceptance.md) (App Store, G3).
- Store listing text and pictures: S54, S57. The pilot build itself: S31.
- The update rehearsal with the pilot group, upgrades from every released build, the device protocol: [S53](S53-update-rehearsal-upgrade-device-protocol.md).
- Error reports, and reading stack traces with the archived source maps: [S30](S30-observability-pilot-readiness.md).
- The server image, deployment and the first-deploy runbook: S03. Rehearsing a database change on a restore target: S44.
- The Update screen, its start-up gate and the minimum-version rule on the phone: S18 (this stage adds one mode to it). Pinning: S26.
- The one-page procedures "a bad app release" and "lost signing key or store account": S46. A platform upgrade during the count: M01.

## Dependencies and inputs

**Earlier stages.**

- [S21](S21-upgrade-speed-phase2-acceptance.md): the upgrade test (install an archived build, seed drafts and waiting records, install the new build, compare every hash); the phone schema version and the byte-format version as build constants; the specification of the publish guard; the archived Phase 2 build; the size and speed definitions.
- [S26](S26-phone-binding-sessions-pinning-inbox.md): the API pin list (`api-pins.production.json`), whose presence and non-emptiness the release checks assert.

Reached through S21 (each TESTED before this stage starts; not extra dependencies): S01 (three variants with placeholder IDs, the update client with a channel per variant and an embedded certificate, the runtime-version policy, CI emulator and simulator jobs, the OpenAPI snapshot); S02 (`config` table, audit with actor types); S03 (compose stack, `ops/secrets-inventory.md`, file-store interface); S06 (backup exclusion, cipher check, migration runner); S09 (the archived Phase 1 build, the request-fixture recorder, the self-check screen); S17 (the check-in answer: minimum app version, update channel, pilot flag); S18 (the Update available or required screen and the update-status service).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Permanent application ID and bundle ID (OQ-22) | S01's placeholder IDs. The upload preflight refuses a placeholder. |
| Android upload key and Play App Signing, in the organisation's account (D2) | A signing key made inside each CI run. The upgrade job re-signs the old and the new build with that one key, so no stored key is needed. |
| Apple account, distribution certificate, App Store Connect key (D2) | The iPhone simulator build, and an unsigned device archive that proves the device build compiles |
| Build and update service account, and a plan that allows signed updates (OQ-27) | The local build path in CI; the stand-in update server in `tools/release/update-standin/` |
| Update signing key held by two people | S01's CI test key pair. The certificate reaches a build by name from CI's store and is never committed. |
| A second person to review a publish | The publish job's own check that approver and requester differ |
| The reference phone and one 32-bit ARM phone | Emulator install; the [F] rows wait for a person |
| App name and icon (D17) | S04's placeholders |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md): sections 1 to 6. [security.md](../architecture/security.md): section 7.
- [sync-protocol.md](../architecture/sync-protocol.md): sections 4 and 12. [data-model.md](../architecture/data-model.md): sections 8 and 9. [test-strategy.md](../architecture/test-strategy.md): sections 2, 4 and 6.
- ADR-0028 (toolchain), ADR-0029 (build and distribution), ADR-0018. `.claude/rules/ops.md`, `tests-ci.md`, `mobile-app.md`, `privacy-and-data.md`.

## Implementation activities

1. **Variants.** Confirm S01's three variants in the app configuration and add what is missing:

   | Variant | Application ID | Talks to | Update channels | Test-only screens (gallery, self-check) | Used by |
   | --- | --- | --- | --- | --- | --- |
   | development | placeholder + `.dev` | The local stack or the test environment | `development` | Yes | Developers and CI |
   | preview | placeholder + `.preview` | The test environment (synthetic data only) | `preview`, `preview-pilot` | Yes | Internal testers, the device set, rehearsals |
   | production | The permanent ID (OQ-22); the placeholder until then | Live; a demonstration number switches the install to test (S31) | `production`, `production-pilot` | No | The pilot on the closed track and TestFlight, then every member |

   The pilot build is the production variant. Pilot members record real families, so their build must talk to live, carry no test screens and keep the permanent ID, and no phone must ever need a second install or an uninstall when the app opens to everyone (release-and-operations section 3). Engineering default, recorded in ADR-0029.
2. **Version module and build number.** `services/app-version/` is the one source of: visible version (`MAJOR.MINOR.PATCH`), build number, variant, update ID (or `embedded`), platform, system version, phone schema version, byte-format version. `ops/release/builds.json` is the index of released builds: tag, version, build number, runtime version, the two constants, commit. `tools/release/cut` writes the next entry (highest build number plus one) and the tag `v<version>-b<build>`. The same number is Android's version code and the iPhone build number. CI builds between releases use the next number. Nobody writes a build number by hand. Engineering default for the visible version: 0.9.x for the pilot, 1.0.0 for the Android opening, 1.1.0 for the complete first release.
3. **Headers on every request.** The one network client adds `X-App-Version`, `X-App-Build`, `X-App-Variant`, `X-Update-Id`, `X-Platform`, `X-OS-Version`, all read from the version module. A server middleware checks their shape, puts them in the request context for the logs, and never refuses a request that lacks them. On an environment marked live it refuses a request whose `X-App-Variant` is `development` or `preview` with `variant_not_allowed`, so a build without screen protection never holds real families (engineering default; PA-26).
4. **Release job.** `.github/workflows/release.yml` runs on a release tag, on the local path: generate the native projects, build with Gradle on Linux and with Xcode on a macOS runner. It signs with the real keys when their secret names are set and with the run's own key otherwise, and says which in `build-info.json`. It produces exactly:
   - one Android App Bundle (`armeabi-v7a`, `arm64-v8a`, and `x86_64` for the emulator);
   - two signed APKs, one for each ARM target;
   - an APK set for the CI emulator, cut from the bundle by the bundle tool;
   - one iPhone simulator build in release configuration, and one unsigned iPhone device archive (compile proof only);
   - a signed iPhone archive (IPA) only when Apple credentials exist ([X]);
   - JavaScript source maps for both platforms; `SHA256SUMS`; `build-info.json`; the request fixtures of this build (S09's recorder).
5. **Checks on the release build.** `tools/release/assert-build` reads the built manifest, the APK contents and the iPhone property list and fails unless: the build is not debuggable; operating-system backup and device transfer are off (S06); no clear-text traffic is allowed and no update-test exception is present; the SQLCipher library is present for every target; the production variant holds no gallery, self-check screen, development menu or stand-in marker switch; the build is signed. For the production variant also: the receipt-key list is not empty and holds no key made in CI (S09); the API pin list, S26's `api-pins.production.json`, is not empty and holds no CI pin; the bundled place list is not the synthetic one (S14); the network configuration trusts no CI certificate authority (S05); screen protection is on (S19, PA-26). It reports the Play download size for each ARM target and fails above 40 MB. Eleven deliberately bad fixture builds, one per check, prove that each check can fail, and one good fixture build, made with fixture keys and pins, proves they can all pass. Until the G1 inputs exist (the live receipt keys, the TLS key's pins, the official place lists), the real tagged production artefacts fail exactly those checks and the release job publishes nothing; the report names what is missing.
6. **Install, smoke, upgrade.** The same job installs the APK set on the emulator and the simulator build on the iPhone simulator, runs S01's smoke flow with the start-up cipher check, then runs S21's upgrade test from every build in the index.
7. **Archive.** After every check passes, the artefacts of step 4 are attached to the tag as release assets, and the job verifies that the index entry matches. S09's Phase 1 build and S21's Phase 2 build are moved into the same archive with their checksums. A build that failed a check is never archived.
8. **Build-service profiles.** `eas.json` profiles for the three variants, validated in CI. Running them on the service is [X].
9. **Channels.** A build uses its variant's main channel. When the check-in answer names the pilot channel (S17, OQ-19) the app asks the update client for that channel through its request-header override; it accepts only the two names of its own variant and reports any other value. If the SDK in use has no such override, record it in ADR-0029; the pilot step of a roll-out is then the service's smallest share. A build-time switch `OTA_CODE_UPDATES=off` removes the update check entirely.
10. **Stand-in update server and the update-test build.** `tools/release/update-standin/` speaks the update client's protocol: signed manifests, assets, channels, a share from 0 to 100 decided by a hash of the client ID, and the roll-back-to-embedded instruction. The update-test build is a preview build with one extra setting that lets it reach the stand-in on the emulator's loopback address. It is built per CI run and never archived; step 5 proves a tagged build cannot carry the setting.
11. **Publish job and guard.** `.github/workflows/ota-publish.yml`, started by hand with: target build, channel, action (`publish`, `promote <share>`, `halt`, `rollback`), requester and approver. `tools/release/publish-guard` refuses unless: the target build is in the index; the update's runtime version, phone schema version and byte-format version equal the target's; the change touches no native file and no phone migration; the update is signed; approver and requester differ; the automated tests passed on the commit. Order of a roll-out: pilot channel, then the main channel at a share (engineering default 10, then 50), then everyone, at least one day apart. Stop conditions are in the release checklist.
12. **Newer-build signal.** The check-in answer gains the fields under API changes. The update-status service (S18) gains a third input: a newer store build. The Update screen's button opens the store link when the phone has a store app that handles it, and the direct link otherwise. `ops/release/app-versions` sets the values and writes an audit entry.
13. **Documents.** `docs/release-checklist.md`; `ops/runbooks/release-app.md` and `ota-update.md`; the secrets inventory entries; ADR-0029 completed; the real commands in the rules files.

## Files and modules

- `apps/mobile/src/services/app-version/`, `services/update-status/` (S18), `network/` (headers), app configuration and `eas.json`.
- `server/app/core/client_info/` (middleware), `server/app/modules/sync/` (check-in answer), `server/app/core/ops/app_versions.py`, `server/tests/`.
- `tools/release/` (`cut`, `assert-build`, `publish-guard`, `preflight`, `update-standin/`, `symbolicate`), `ops/release/builds.json`.
- `.github/workflows/release.yml`, `ota-publish.yml`; Maestro flows beside S01's.
- `docs/release-checklist.md`, `docs/release-records/`, `ops/runbooks/release-app.md`, `ops/runbooks/ota-update.md`, `ops/secrets-inventory.md`.

## Database changes

**Server.** No new table. New `config` rows (S02), per platform and variant: `app.<platform>.<variant>.latest_build` (whole number), `.latest_version` (text), `.store_url` (text), `.direct_url` (text, empty when the direct route is off). The minimum build for new collection stays where S17 put it. The data dictionary lists the keys.

**Phone.** None. The phone schema version is unchanged.

## API changes

No new route.

| Change | Detail |
| --- | --- |
| Six request headers, every route | Optional. `X-App-Build` is a whole number; the others are short text of letters, digits, dots and hyphens (64 characters at most). A header that fails the shape is logged as `invalid` and ignored. Declared once in the OpenAPI snapshot. |
| `POST /v1/sync/checkin` answer (S17), added fields | `latest_build`, `latest_version`, `store_url`, `direct_url`, chosen by the caller's platform and variant. Adding fields does not break a released build. |
| `ops/release/app-versions set` (a command in the server image, not a route) | Arguments: platform, variant, latest build, latest version, minimum build, store link, direct link. Refuses a minimum above the latest, and a latest that is not in `builds.json`. Writes one audit entry, actor type "named technical person". |

## UI and UX

One screen changes: **Update available or required** (screen map, Home group; from S18). It gains the store mode: "A newer version is ready" with one button, Update. Loading: none. Empty: not shown when the build is current. Offline: shown from the last check-in; the button says it needs network. Error: the link could not open, so the link text is shown. Success: the store or the download page opens. The notice can be dismissed once per version (S18's rule), and it never blocks collection or upload. Wording keys under `update.store.*`, Kannada marked awaiting review. No other screen changes; the About line reads the version module.

## Security and privacy

- Enforce: real keys and certificates are referenced by secret name only; values live in CI's secret store and with the two key holders. Nothing signing-related is committed.
- Enforce: publishing an update happens only from CI, signed, after a second person's review (security.md section 7). An unsigned update, or one signed by another key, is refused by the app.
- Enforce: an update never carries a change to the phone database or the byte format. Stored records are never part of a roll-back.
- Enforce: one signing identity per platform for the whole census. No instruction, screen or runbook ever tells a member to uninstall.
- Log: the six header values with each request line; every publish, promote, halt and roll-back with requester and approver; every change of latest or minimum build (audit).
- Never log or store: key material, passwords, a member's identity in the update service. The build and update services carry code only, never family data.

## Tests

- **Unit (Jest).** Version module; header injection; channel choice (own two names accepted, others ignored); newer-build decisions (below, equal, above); store or direct link choice.
- **Unit and interface (pytest).** Header middleware (present, absent, malformed; on live, `development` and `preview` refused, `production` and an absent header served); check-in answer fields per platform and variant; the operator command (good, minimum above latest, unknown build, audit entry).
- **Script tests.** `publish-guard`: one good case and eight bad ones (unknown target; runtime, schema or byte-format differs; native file changed; phone migration changed; unsigned; approver equals requester). `assert-build`: the eleven bad fixture builds and the good one. `cut`: a lower or equal build number is refused.
- **CI release job on a test tag.** Artefact list; checks; sizes; install and smoke on the emulator and the iPhone simulator; upgrade from the Phase 1 and Phase 2 builds with fixture `upgrade-seed` (S21).
- **Update flows on the emulator, stand-in server.** Fixture `update-seed`: 3 drafts, 20 waiting records, 10 received. Pilot channel only; share 0, 50, 100; roll-back; wrong key; unsigned; wrong runtime version; update ready with a form open. Hashes, drafts and receipts compared at each checkpoint.
- **Replay.** Request fixtures of every archived build against the current server; fixtures of the tagged build recorded.
- **Screenshot matrix and Maestro** for the Update screen's store mode.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A release build is debuggable, lacks SQLCipher or allows clear text | `assert-build` fails the job. Nothing is archived. |
| A production build would ship with no pinning, a CI receipt key, the synthetic place list, a CI certificate authority or screen protection off | `assert-build` fails the job and names the check; nothing is archived or published. |
| The archived build and the new build carry different signatures | The upgrade job re-signs both with the run's key before installing |
| An update would change the phone database or the byte format | The guard refuses it. The change goes out as a store build with the full upgrade tests. |
| A bad update reaches the pilot group | Halt; roll back to the embedded code. Records, drafts and receipts are untouched. A fixed update follows. |
| A bad store build reaches a share of members | Halt the staged roll-out; release a fixed build with a higher number. A store build is never replaced by an older one. |
| The update service is down or unreachable | The app runs the code it has. Nothing in collection or sync waits for it. |
| Signed updates are not offered on the service plan (OQ-27) | Code updates are switched off at build time. Wording is then delivered as versioned language files from the census server through S17's reference-data fetch; the design is written in ADR-0029 and built only in that case. |
| The update signing key is lost or exposed | Publishing stops. A store build carries the new certificate (procedure in S46). |
| A member installed from a direct link | The newer-build signal shows the notice; the button opens the direct link, or the store when one is present |
| An update is ready while a form is open | It is applied only when no form is open or at the next cold start (S18) |

## Acceptance criteria

- [A] The three variants install side by side on one emulator, and each reports its own variant, channel and server through the version module and in its `build-info.json` (3 of 3); development and preview also show them on the self-check screen.
- [A] A release tag produces every artefact of activity 4 (10 kinds without the IPA); the job fails if one is missing or a checksum differs.
- [A] `assert-build` passes on the good fixture production build and fails with the right reason on each of the 11 bad fixture builds; on the tagged production artefacts made before the G1 inputs exist, it fails only on the receipt keys, the API pins and the place list, and names each.
- [A] The Play download size is at most 40 MB for `armeabi-v7a` and for `arm64-v8a`; both numbers are recorded.
- [A] The tagged APK set passes the smoke flow, with the cipher check, on the emulator; the simulator build passes it on the iPhone simulator; the unsigned device archive compiles.
- [A] Upgrade from each archived build (Phase 1, Phase 2) to the tagged build: every revision hash equal and every draft reopened (2 of 2 builds, 0 differences).
- [A] A tag whose build number is not higher than every number in the index fails; the app configuration holds no hand-written build number (lint).
- [A] Every request in the smoke flow carries the six headers (100 percent, from the emulator's network log); the Phase 1 fixtures, which have none, still pass.
- [A] Replay of the fixtures of every archived build passes (0 failures), and the tagged build's fixtures are stored in the archive.
- [A] Update flows: the pilot-channel install runs the update within two cold starts and the main-channel install does not; at share 100 both do; after roll-back both run the embedded code. Hashes, drafts and receipts are identical at all 4 checkpoints.
- [A] An update signed by another key, an unsigned update, and one for another runtime version are each refused (3 of 3), and the app keeps the code it had.
- [A] `publish-guard` passes the good case and refuses the 8 bad ones (9 of 9).
- [A] Built with code updates off, the app makes 0 requests to the update host during the smoke flow.
- [A] A channel name outside the variant's two is ignored and reported (4 unit cases).
- [A] With `latest_build` above the build the store mode shows, with the store link on an image that has a store app and the direct link on one that has none; with it equal, nothing shows.
- [A] `app-versions set` stores the values, writes 1 audit entry, and refuses a minimum above the latest and a build that is not in the index.
- [A] The upload preflight refuses a placeholder application ID and a build that is not in the archive (2 of 2).
- [A] `eas.json` and the app configuration pass validation.
- [A] Screen checklist for Update available or required in store mode: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; works offline as the screen map says.
- [A] `docs/release-checklist.md` holds the lines listed under Completion conditions, and every automated line names its command.
- [X] The Android build is signed with the organisation's upload key and the app is enrolled in Play App Signing (`release-app.md`, part A). Stand-in: the run's key.
- [X] A signed IPA is built with the organisation's Apple credentials (`release-app.md`, part B). Stand-in: the simulator build and the unsigned archive. Needed for an iPhone pilot only if the Apple account is ready (S31); required at Gate G3.
- [X] The same tag builds on the build service (`release-app.md`, part C). Stand-in: the local path.
- [X] Publish, share, halt and roll-back work on the hosted update service with the real signing key (`ota-update.md`), or it is recorded that the plan tier is not taken and code updates are switched off (OQ-27). Stand-in: the stand-in server.
- [X] The production update channel is a protected CI environment whose reviewer is not the requester (`ota-update.md`, step 1), or it is recorded that code updates are switched off (OQ-27). Stand-in: the guard's check.
- [X] The Play-signed universal APK can be downloaded, and installs over a Play install with no uninstall (`release-app.md`, part D). Not verified until the first upload; if Play does not offer it, the direct route is recorded as unavailable.
- [X] A second copy of the archive is kept in the hosted file store (`release-app.md`, part E). Stand-in: the compose store.
- [F] Two named people hold each signing key, the update key and each store account from the moment it is created; `ops/secrets-inventory.md` names them.
- [F] The tagged ARM builds install and pass the self-check on the reference phone and on one 32-bit ARM phone.
- [A] On an environment marked live, a request with `X-App-Variant` `development` or `preview` is refused `variant_not_allowed` (2 of 2), and one with `production` or no header is served.

## Completion conditions

- `docs/release-checklist.md` exists with these lines: candidate tag and change list; database, phone-schema or byte-format change (yes or no); all automated tests; upgrade test; fixture replay; database change rehearsed on a restore target (PA-13); restore point marked; build checks and sizes; staged roll-out plan with its watchers and stop conditions; smoke test; the written way back and who decides; timing (one planned release a week at most, never on the busiest collection day); keys and the second person's review; after the release (latest build raised only at 100 percent, archive entry complete).
- Stop conditions written in the checklist (engineering defaults): sync success for the new build under 98 in 100 over 15 minutes; any severity 1 report; fatal app errors in more than 1 session in 100; any migration or receipt error from the new build.
- The way back is written as release-and-operations section 5 defines it: halt the roll-out, roll back the update, or release a fixed build with a higher number. The server's way back is the previous image (PA-16).
- The limits of each distribution route (release-and-operations section 4) are copied into no file; the runbooks link to that section.

## Documentation updates

- `docs/release-checklist.md` (new; handed over with the system, Part 20). `ops/runbooks/release-app.md`, `ops/runbooks/ota-update.md` (new).
- `ops/secrets-inventory.md`: upload key, Play App Signing, Apple certificate and App Store Connect key, update signing key, build-service token, with holders and rotation.
- ADR-0029: variants, the pilot build as the production variant, version scheme, archive, channel names, the header override finding, the OQ-27 fallback design.
- OpenAPI snapshot (headers; check-in fields). `docs/data-dictionary.md` (config keys). `docs/architecture/screen-map.md` (Update screen note).
- `.claude/rules/ops.md` and `tests-ci.md`: the real release, publish and upgrade commands. `docs/FIELD-VERIFICATION.md`: the seven [X] and two [F] rows.

## Handoff

- S30 receives the six headers for its logs and reports, and the archived source maps with `tools/release/symbolicate`.
- S31 receives the pipeline, the preflight and the runbooks, and cuts the pilot build as the production variant.
- S53 receives the archive, the upgrade job, the stand-in update server, the publish job and the guard.
- S54 and S57 receive the release checklist, `app-versions`, the store and direct link fields, and parts A to E of `release-app.md`.
- Stand-ins left in place: placeholder IDs (replaced at G1 by OQ-22); the run's signing key (real upload key at G1); CI test update key (real key at G1); the stand-in update server (hosted service at G1, rehearsed in S53); no IPA (Apple credentials, G1 for TestFlight if ready, otherwise G3).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-22 | Owner decision before gate G1: the permanent application ID and bundle ID, and which account publishes first. Placeholder until then. |
| OQ-27 | Default adopted: signed updates. If the plan tier does not allow them, code updates are switched off and wording comes from the census server. |
| OQ-19 | Default adopted: the check-in names the update channel for flagged members. |
| D2 | Input with stand-in: store accounts in the organisation's name; CI keys and the local path until then. |
| D17 | Input with stand-in: placeholder name and icon. |

## Master plan sections implemented

- Part 11: "App updates" (store releases plus staged, reversible over-the-air updates; never a database change without the upgrade tests); size limit of about 40 MB.
- Part 16: test 6 (upgrade) for every archived build; the release gate. Part 8: old versions keep uploading; a minimum version for new collection only.
- Part 19: "Releases" (order, timing, way back, old versions). Part 12: wording corrected without a store release. Part 15: signing keys held by two named people. Part 20: the release checklist as a hand-over document.

## Progress notes

- [ ] 1 Variants
- [ ] 2 Version module and build number
- [ ] 3 Headers on every request
- [ ] 4 Release job and artefacts
- [ ] 5 Checks on the release build
- [ ] 6 Install, smoke, upgrade
- [ ] 7 Archive
- [ ] 8 Build-service profiles
- [ ] 9 Channels and the code-update switch
- [ ] 10 Stand-in update server and update-test build
- [ ] 11 Publish job and guard
- [ ] 12 Newer-build signal and operator command
- [ ] 13 Documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): none yet.
