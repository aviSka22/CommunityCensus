# Release and operations

How the app is built, signed, distributed and updated, and how the server is deployed, backed up and watched. Source: master plan Parts 11, 15, 19 and 20, with PA-07, PA-08, PA-13, PA-16, PA-46 and PA-50. Conventions are in `.claude/rules/ops.md`. Decisions: ADR-0028 (toolchain), ADR-0029 (build and distribution), ADR-0051 (updates through the stores), ADR-0030 and ADR-0054 (deployment), ADR-0031 (observability).

Nothing here claims a deployment has happened. Everything is built and proven against stand-ins, and the real step is a written runbook run when the account or credential exists. Each such step is an [X] row in `docs/FIELD-VERIFICATION.md`.

## 1. Toolchain (checked on 2026-12-19; re-checked when S01 starts)

| Item | Fact or rule | Source |
| --- | --- | --- |
| Expo SDK | 58.0.0 is the latest stable: React Native 0.88, React 19.3, Node 22.13 or later | docs.expo.dev/versions/latest |
| Android | Android 7 and later; compile level 37, target level 36. Google Play requires target level 36 for new apps and updates. | Same page; Google's target-level page |
| iPhone | iOS 16.4 and later; Xcode 26.4 or later | Same page |
| "Android SDK 58" | Does not exist. 58 is the Expo SDK number. | |
| New Architecture | Mandatory since SDK 55. Every native library must support it. | Expo guide |
| Encrypted database | `expo-sqlite` with the build option `useSQLCipher: true`. Without it the key instruction silently does nothing. Not usable in Expo Go. | Expo SQLite page |
| Background work | At the phone's discretion, at least 15 minutes apart, stops when the app is swiped away | Expo BackgroundTask page |

**Rule.** S01 uses the latest stable Expo SDK on the day it starts and records the exact SDK, Node, Python and PostgreSQL versions in ADR-0028. Lockfiles are committed. The full list of native libraries for the first release is installed in S01, so the binary is stable before the pilot. An upgrade is a planned item (M01), never a side effect; S29 and S54 check the stores' minimum target level and upgrade there if needed (PA-51). The minimum Android and iOS versions are not raised during the count.

## 2. Builds

- **Three variants** with different application IDs, so they install side by side: development, preview (testers, on the test environment), production. The pilot build is the production variant: it talks to live, carries no test screens and keeps the permanent ID, so pilot members update in place to the store release (S29; PA-26). The production application ID is permanent once the pilot build is uploaded; it is a decision for the owner before the first store upload (gate G1; OQ-22). Until then a placeholder is used.
- **Version.** A version members can see, plus a build number that only ever rises, set by CI. Every request carries version, build number, platform and system version; the check-in keeps the latest of them for each phone (PA-32).
- **What CI produces on every release tag:** a signed Android App Bundle for Google Play; signed APKs for 32-bit and 64-bit ARM phones; an iPhone simulator build whenever app code changes (S01; PA-48); and a signed iPhone archive (IPA) once Apple credentials exist. CI uses a throwaway signing key; real keys are referenced by secret name only.
- **CI checks on the release build:** not debuggable; operating-system backup off; no clear-text traffic; SQLCipher present; download size reported for both ARM targets (limit about 40 MB).
- **Archive.** Every released build, its source maps and checksum are kept. Upgrade tests install them.
- **Build service.** CI builds by the local path (native project generation, then Gradle, and Xcode on a macOS runner). Expo's build service, which the plan budgets, is optional and never required (PA-49), so there is no lock-in. The service carries code, never family data. The phone app uses no update service and no update plan is paid for (PA-46).

## 3. Signing and key custody

- A phone must never need an uninstall to change how it gets the app, because an uninstall destroys unsent records. So one signing identity per platform, for the whole census.
- Android: Play App Signing, with a separate upload key. Any APK handed out directly is the Play-signed universal APK, never an upload-key build.
- The app signing keys, the receipt keys, the TLS key and its spare, the backup key, both store accounts, the domain, the SMS account and the hosting account's recovery details are each held by two named people from the moment they are created. The list is `ops/secrets-inventory.md`.

## 4. Distribution: what really works

| Route | Use | Limits |
| --- | --- | --- |
| Google Play, production track, India | Main route for Android | Needs the organisation's developer account |
| Google Play, closed track | The pilot | Testers are invited by email address |
| Play-signed APK by direct link | Fallback for Android phones without Play access | The member must allow installs from that source, and Play Protect may warn. From 2027 Google is extending developer verification to all installs on certified phones: the developer must be verified and the package registered, so this route also needs the organisation's verified identity. No India date was published when checked. Updates do not arrive by themselves: the app's own version check tells the member. |
| Apple App Store, unlisted distribution | Main route for iPhone: reachable only by a direct link, which suits an invitation-only app | Needs the organisation's Apple account and full App Review; requested from Apple by form |
| Apple App Store, public listing | Fallback if unlisted distribution is refused | Full App Review |
| TestFlight | The pilot only | 10,000 testers; a build stops working after 90 days, which would strand unsent records, so it is never the main route |
| Ad hoc installs | The device set only | About 100 registered devices a year (not verified at Apple's own pages) |
| Apple Enterprise Program | Not used | For an organisation's own employees only |

There is no way to install an iPhone app outside these routes in India.

## 5. App updates through the stores (PA-46, [ADR-0051](../decisions/0051-app-changes-go-through-the-stores.md))

- **One way.** Code and interface wording reach a phone only inside a new build from the Play Store or the App Store, or the Play-signed APK by direct link (PA-08). There are no over-the-air updates.
- **What changes without a new build is data only:** form definitions and place lists, fetched from the census server in the sync run. So a wrong question, option or place name is corrected from the server, as a new form version or list. A wording mistake or a small fix in the app waits for a store release and for each member to update; during the pilot every fix is a new build.
- **How a member learns of a new version.** The check-in answer carries the minimum build, the latest build and the store links, set by the technical team with an audited command (S17, S29). When the latest build is higher than the phone's, the app shows a plain notice whose button opens the store, or the direct link on a phone without one (S18).
- **Staged.** A new build goes to a small share of members first, then to everyone.
- **Form test group** (OQ-19): members flagged on the server by the technical team with an audited operator command (`test-group`, S10); the check-in tells the phone. The Forms area of S56 does not change who sets it (PA-26).
- **Way back from a bad build.** A store build cannot be replaced by an older one. Halt the roll-out, or release a fixed build with a higher number. Stored records are never part of what is rolled back.
- **Old versions** keep uploading for the whole census. A minimum version applies to new collection only and never stops a saved household from being sent (PA-34). CI replays the recorded requests of every released version against the current server.

## 6. Deployment (PA-16, PA-50)

- **One container image**, run three ways: the API, the worker, and the migration job. No orchestrator. From S58 a fourth way, the desk process for the desktop application (ADR-0048). The desktop's installers, code signing and signed updates are built in S59 and are published from CI after the automated guard passes and a second person has reviewed them; while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49). Desktop release steps are added to this file by S59 and S70.
- **One plain Linux server per environment** ([ADR-0054](../decisions/0054-one-plain-server-per-environment-and-the-handover-package.md)). `ops/compose/live.yaml` runs the API, the worker and the migration job from the image, with no database and no store in it: the database is the provider's managed PostgreSQL, and files and the off-site copy use object storage. System timers (`ops/timers/`) run the scheduled jobs that are outside the worker.
- **A second compose file for local work and CI** (`compose.yaml`) adds PostgreSQL with PostGIS, and an S3-compatible store with object lock standing in for the file store and the off-site copy.
- **`ops/deploy/provision`** takes a blank Ubuntu LTS server to a running system: runtime, service user, timers, configuration from an environment file, migrate, deploy, smoke test. It can be run again safely. CI proves it on a blank machine from S03 (`tools/checks/stack-tests`), and S70 proves it for every process.
- **The certificate** is renewed by a timer on the same key, so the pinned hashes do not change.
- **Configuration** is typed and read from the environment; the server refuses to start when a required name is missing or when a development-only option is set on live. `ops/env/` holds example files with names only.
- **Environments:** development, test (mirrors live, synthetic data only), live. Real family data exists only on live.
- **Provider checklist** (`ops/provider-checklist.md`): region in India; PostgreSQL version; PostGIS and each extension used; no superuser needed; point-in-time restore; a standby in another zone that loses no committed transaction on failover, or else a failover is handled as a restore (sync-protocol section 10); write-once storage in a second account; TLS ending on a key the team holds, with a certificate chain that Android 7.0's own trust store accepts (or its root shipped as a trust anchor in the app's network security configuration), because Android 7.0 is the floor; a connection limit above the pool sizes.
- **First deployment** is `ops/runbooks/first-deploy.md`: a short numbered checklist of what a person must do in the consoles (account, managed database, object storage, DNS record, secrets, the SMS provider's low-balance alert, the organisation's contact for alerts), then one run of `provision`. Alerts for server down, certificate expiry and spending also go to that contact (S45). From S31 the smoke test (`ops/smoke/`) uses the demonstration sign-in and a synthetic record on test, and read-only checks on live.
- **Each release** follows the release checklist: all automated tests pass; the upgrade test; any database change rehearsed on a restore target; a restore point marked; a staged roll-out; the smoke test; a written way back.
- **Technical-team access:** named personal accounts, two-step sign-in on every provider, database access only through a logged route.

## 7. Backups and restore

Five layers, as master plan Part 15. In detail:

1. The nightly off-site copy is a logical dump taken from an exported snapshot, so it is independent of the hosting provider. It is encrypted to a public key whose private half is held by the two key holders, off the database host.
2. The highest ledger number in that snapshot goes into a manifest stored with the copy. Before the copy is encrypted, PostgreSQL's restore program reads every ledger entry and every record out of its finished file; each is computed again, and the manifest says up to which number all were right (S17). The secured marker is published only from the manifest, after the stored object is read back and its checksum matches, and only when nothing in the copy was missing or changed ([sync-protocol.md](sync-protocol.md), section 10).
3. The copy is held in write-once storage for 90 days. The lock is set from S44, after the pilot (PA-23); during the pilot the copy is in the second storage account and verified by read-back each night (S03), and a live copy has been restored before real data (S31). Bringing the lock forward to before the pilot is the owner's option (OPEN-QUESTIONS Part A).
4. An automated restore-and-verify runs weekly; the full drill runs monthly: restore to a restore target, compare the household count, the last ledger number and its hash, verify the whole chain, apply the erasure list, record the time and result on the status card.
5. **Restore target** (PA-13): a short-lived, isolated database inside the live account, unreachable by test builds, destroyed after the run, with the destruction logged.
6. The monthly offline copy also carries the portable export ([data-export.md](data-export.md)). The last three offline copies are kept.

After any restore, grants, function owners and triggers are compared with a database migrated from empty and the chain is verified before the epoch is raised; the retention job never removes the newest 7 verified copies (PA-51, S44).

Targets: lose no more than 5 minutes of data; be running again within 4 hours.

## 8. Watching the system (ADR-0031)

- **Logs** are structured: request ID, member ID, route, status, milliseconds. Never content.
- **App errors** are posted with an allow-list of fields to the server's own diagnostics route and stored in the one database. Native crash rates come from the stores' consoles. A hosted error service abroad is rejected: it leaves India and captures screen text by default.
- **From outside:** one uptime check, a heartbeat from each nightly job (a missed heartbeat alerts, because a dead server cannot report itself), and one alert channel that reaches the technical team by phone.
- **A CI canary** seeds marked synthetic names, numbers, codes and tokens, runs the suite, then scans logs, diagnostics, push payloads and audit rows. Any hit fails the build.
- **Alerts and thresholds** are those of master plan Part 20, plus TLS certificate and domain expiry. OTP delivery statuses arrive by the provider's delivery webhook, never by polling; Part 20's delivery measure is shown with the share of codes entered within 5 minutes and the send failures beside it (PA-35; S45).
- Built before the pilot (S30); completed in S45.

## 9. Procedures and routine

One page each, in `ops/runbooks/`: the ten of master plan Part 15, plus changing a key or certificate, and updating place lists. Each states the trigger, the first fifteen minutes, the steps, who decides, who is told, and how recovery is confirmed. The breach page is drafted before the pilot. A routine calendar lists the nightly, daily, weekly, monthly and yearly jobs of Parts 15 and 20, renewals included, and the daily retention of by-products ([data-model.md](data-model.md) section 3; PA-35).

## 10. Sizing

A busy day is under one submission a second on average. One small application server and a small managed database are expected to be enough; "the server carries 10,000 members" is a hypothesis until S51 measures it (PA-35). Targets, measured in S51: 100 submissions a second for 10 minutes with no errors and 95 in 100 answers under 1 second; the basic overview under 2 seconds; 10,000 check-ins in an hour. Every route is measured at the 50th, 95th and 99th percentile and the maximum, with the ledger lock's held and waited times on the database with its synchronous standby, uploads during the nightly copy, the first-marker trim wave, a restore followed by every phone sending again, an inbox fetch storm, an aged database, an 8-hour run and a deadlock test. The lock times with the standby, the nightly-copy run, the trim wave, a scaled restore storm and the deadlock test are required before gate G1. Load runs follow the check-in moments of PA-33, not a check-in per save. CI holds a smoke level from S08: 20 records a second for 2 minutes; the highest rate reached is recorded, not gated (PA-49).

## 11. Handed over with the system

An architecture note (this folder), the runbooks, the data dictionary, the administrators' guide in Kannada, the release checklist, the secrets inventory, and the source code.
