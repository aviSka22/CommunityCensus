# ADR-0028: Toolchain versions and the upgrade rule

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 11 ("Each choice, checked") and Part 20 (a platform upgrade during the count); settles part of OQ-09
- **Related:** ADR-0003; ADR-0016; ADR-0018; ADR-0029; [release-and-operations.md](../architecture/release-and-operations.md), section 1; [system-overview.md](../architecture/system-overview.md), section 1; S01; M01

## Decision

- Stage S01 uses the latest stable Expo SDK on the day it starts. It then writes the exact Expo SDK, React Native, React, Node, Python and PostgreSQL versions into this record.
- **Exact versions:** recorded by S01 on 2026-12-22, in the table below. The next line is planning's snapshot, not a pin.
- Facts verified on 2026-12-19: Expo SDK 58.0.0; React Native 0.88; React 19.3; Node 22.13 or later; Android 7 and later with target level 36; iOS 16.4 and later. "Android SDK 58" does not exist; 58 is the Expo SDK number.
- Lockfiles are committed. The full list of native libraries for the first release is installed in S01, so the binary is stable before the pilot.
- Every native library must support the New Architecture, which is mandatory since SDK 55.
- The encrypted database is `expo-sqlite` with the build option `useSQLCipher: true`. The team works with development builds from the first day; Expo Go cannot run it.
- An upgrade is a planned item (M01 in the roadmap), never a side effect of other work.
- The minimum Android and iOS versions are not raised during the count.
- Changed 2026-12-22 (PA-51): the CI runner, Xcode and emulator images are pinned in S01 with the versions above; the stores' minimum target levels are checked in S29 and S54, where an SDK upgrade is done if one is needed; see [plan-amendments](../plan-amendments.md).

## Versions recorded by S01 (2026-12-22)

| Item | Version | Pinned in |
| --- | --- | --- |
| Expo SDK; React Native; React | 58 (`expo` 58.1.5); 0.88.2; 19.3.0. SDK 59 was a pre-release on the day | `apps/mobile/package-lock.json` |
| Node; npm | 24.22.3; the npm it ships. Not Node 22: its support ends in April 2027, during the count | `.nvmrc` |
| Python; uv | 3.13.18; 0.11.32 | `server/.python-version`; the workflows. This uv cannot fetch 3.13.18 (its list ends at 3.13.14), so CI takes Python from GitHub's `setup-python` 7.1.0 |
| PostgreSQL; PostGIS | 18; 3.6. The pair the three large hosts with an Indian region list for their PostgreSQL service (Amazon RDS 3.6.3, Google Cloud SQL 3.6.4, Azure 3.6.4, by web search on the day; the Indian region itself is checked with the provider checklist, D14). PostgreSQL 17 is split between PostGIS 3.5 and 3.6 | The image digest in `tools/dev/db-image` |
| Android | Compile level 37, target 36, floor 24; build tools 37.0.0; NDK 27.1.12297006; Gradle 9.4.1; JDK 17 | `app.config.ts`; the SDK's own template; the workflows |
| iPhone | Floor 16.4; Xcode 26.6 | `app.config.ts`; the workflows |
| Native libraries (all from the SDK's own installer; versions in the lockfile) | `expo-application`, `-background-task`, `-build-properties`, `-constants`, `-contacts`, `-crypto`, `-dev-client`, `-device`, `-file-system`, `-font`, `-image-manipulator`, `-image-picker`, `-linking`, `-local-authentication`, `-localization`, `-location`, `-network`, `-notifications`, `-router`, `-screen-capture`, `-secure-store`, `-splash-screen`, `-sqlite` (SQLCipher on, full-text search off: ADR-0036), `-status-bar`, `-system-ui`, `-task-manager`; `react-native-safe-area-context`, `-screens`, `-svg` | `apps/mobile/package.json` |
| Local native module (S06) | `modules/backup-exclusion`, iPhone only: sets and reads the exclude-from-backup attribute of a folder, which `expo-file-system` does not offer | `apps/mobile/modules/` |
| Local native module (S09) | `modules/process-start`: says how long ago the process of the app began, for the time to open the app. No library of the SDK tells it. Nothing in the app as members have it asks | `apps/mobile/modules/` |
| SQLite of the tests (S06) | Node's own `node:sqlite` (SQLite 3.54.x), behind the same port as the phone's; no package. It has no cipher: the adapter stands in for what the app sees of one | `.nvmrc` |
| JSON Schema in the app's tests (S06) | `ajv` 8, for the record format's schema; not in the app | `package-lock.json` |
| Left out of the binary | Gesture Handler, Reanimated and Worklets. npm installs them as peers of the router's drawer, which the app never uses (no side menu); leaving them out keeps the download smaller and the build shorter | `expo.autolinking.exclude` in `package.json` |
| Signature check | `@noble/curves` 2.5.2, plain TypeScript | `package.json` |
| Packing a batch (S16) | `fflate` 0.8.3, plain JavaScript without a dependency. Only its `gzipSync` is used, because neither system packs what an app sends. 0.8.4 was two weeks old on 2026-12-23 and changes nothing that is used here. 20 usual households went from 42 KB to 11 KB | `package.json` |
| Signing on the server (S08) | `cryptography` 51, for Ed25519, which the standard library of Python does not have. OpenSSL comes inside its wheel, so the image needs nothing more | `server/uv.lock` |
| CI machines | GitHub Actions; `ubuntu-24.04`, and `macos-26` for the iPhone job; emulator images `google_apis` x86_64 of API 24 and API 37.2 (the newest stable one on 2026-12-22). The images of API 36.1 to 37.2 run on GitHub's machines only with the emulator's features `GLDirectMem` and `HasSharedSlotsHostMemoryAllocator` switched on; without them their display service ends every 15 seconds or so (tried with four emulators, 36.1.9 to 37.4.5; the settings were found in run 51147069531). **Not yet proven** by a green phone run | `.github/workflows/` |
| Load on the server (S08) | Locust 2.48.0, in the dependency group `load` and an environment of its own. The image, the server and its tests never have it | `server/uv.lock` |
| Contract | oasdiff 1.46.0, with the rules it is mild about raised to errors; types by openapi-typescript 7.13.0 | `tools/dev/tools.lock`; `tools/openapi/severity-levels.txt`; `package-lock.json` |
| Scans | gitleaks 8.30.1 (secrets); osv-scanner 2.8.1 (both lockfiles); semgrep 1.190.0 with its public rules at one commit (our code) | `tools/dev/tools.lock`; `tools/scan/` |
| Phone tools | Maestro 2.14.0; bundletool 1.18.3; ccache 4.14.4 for the Macs of CI, where it keeps the compiler's results between the builds of the iPhone job. It is no part of any app, and a kept build does not use it | `tools/dev/tools.lock` |
| Network state | `expo-network` | `package.json` |

## Reason

- Versions move every few months. A number fixed during planning could be stale on the first day of work; a rule cannot.
- Google Play requires target level 36 for new apps and updates, and SDK 58 meets it.
- Installing every native library at the start means no later stage changes the binary shortly before real members use it.

## Rejected

- Flutter, the strongest alternative to React Native with Expo. It is not better here: it has no first-party over-the-air channel for wording fixes, and it would discard the owner's existing React Native code.
- Changed 2026-12-22 (PA-46): the over-the-air reason no longer counts, because no such updates are used; the other reason (the owner's existing React Native code) still stands; see [ADR-0051](0051-app-changes-go-through-the-stores.md).
- Pinning SDK 58 in planning. S01 may start after a newer stable release.
- Upgrading whenever a release appears. Each upgrade puts the store on every phone at risk; the plan budgets one planned upgrade, away from the peak.
- Raising the minimum Android version to drop old phones. Most members are expected to carry low-cost phones (ADR-0016).

## What follows from it

- S01 proves the CI emulator and simulator jobs on the versions it records (ADR-0018).
- Background work runs at the phone's discretion, at least 15 minutes apart. Nothing depends on it.
- If a store raises its required target level during the count, that is M01's trigger.
