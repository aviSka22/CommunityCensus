# S59. Electron shell, security baseline, build, signing and updates

Phase 7: Desktop foundation (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** `apps/desktop/` exists as an Electron application for Windows and Mac that opens a "Not signed in" window, asks the test environment's desk host for `GET /v1/health` through a main-process client that pins the desk host's two keys from the desktop's own pin file and follows the computer's proxy settings, and shows the answer. It installs for one Windows user with one click and no administrator rights, quits when its window closes, and leaves nothing running. Every point of the security baseline in desktop-application section 4 is set and checked by an automated CI test. CI builds Windows and Mac installers on every change, unsigned for now; a release tag produces archived builds, and signed updates are published from CI only after the guard passes and a second person's review (while only one technical person is named, that person may approve after the automated guard passes, and writes the reason: PA-49). English and Kannada, desktop design tokens and the first desktop components follow the phone's mechanics. There is no sign-in yet.

**Why.** Part 22 lists installers, signing certificates and updates as the price of a desktop application. The owner chose Electron (PA-40); ADR-0044 makes its security baseline part of this stage, tested again in S70. A renderer that can reach the network, Node or a token would undo the server's controls. The desktop's updates are published under its own two-person rule, built in this stage (engineering default; the phone app has no updates outside the stores, PA-46), and the Electron version follows ADR-0028's upgrade rule.

Requirement codes delivered here: none; supports PA-40 and master plan Part 22.

## Scope

**In scope.**

- The `apps/desktop/` layout (`main/`, `preload/`, `renderer/`, `tests/`), its toolchain and lockfile, as activities below.
- The security baseline of desktop-application section 4, each point with an automated check.
- The main-process API client with two-pin certificate checking; the typed bridge with schema checks on every message.
- i18n mechanics (en and kn, identical keys), the desktop design tokens and a first component set, keyboard and contrast rules.
- The "Not signed in" shell, the Settings panel (language, theme, text size), the update notice.
- CI builds for Windows (x64) and Mac (arm64 and x64); the release job, archive and checksums; signing with stand-ins; the update host and the publish job with its reviewer rule; staged roll-out and halt.
- The Electron version policy and its CI check.
- Separation from the phone app (desktop-application section 9): the import boundary and CI path filters.
- The traffic rules of desktop-application section 10 for the shell: no timer calls the server; the shared retry helper.
- Office conditions: system proxy, an inspecting proxy, a wrong computer clock, no network at start, a per-user installer and a clean uninstall.
- No printing of screens; screen-capture protection (switched by S60 from the person's rights); the Help panel frame (pages from S60, S65, S66).

**Out of scope.**

- Sign-in, sessions, computer binding, the lock screen, grants screens: S60. Any data screen: S61 onward.
- The local dataset and its key: S65. Saving files: S66.
- The outside security test of the desktop and the G4 release: S70. Owner procedures for a lost computer: S69.
- Any change to the phone app or its build: none in Phases 7 to 10.

## Dependencies and inputs

**Earlier stages.**

- [S29](S29-release-build-pipeline.md): the release-tag pattern, `SHA256SUMS`, `build-info.json`, the build archive and index, the release checklist and the secrets inventory entries. The desktop's publish job, its guard and its protected CI environment are its own and are built here (activity 15; PA-46).
- [S58](S58-desk-server-surface.md): the desk process and its host name; `GET /v1/health` mounted there as `client: both`; the contract v1.1 (header names, error shape, `try_later`).

Reached through them (TESTED before this stage starts): the API pin list and its two hashes (S26); the error shape and the client header names (S01); the language glossary and `tools/i18n` (S04); the design system values (S04); the privacy canary (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Windows code-signing certificate (on a hardware or cloud key) | Unsigned builds; for the update test, a self-signed certificate made in each CI run and trusted only on that runner |
| Apple Developer ID and notarisation key (the organisation's Apple account) | Ad hoc signed Mac builds, not notarised; Mac update tests wait ([X]) |
| The update host (D14): a separate bucket of the existing file store, readable by anyone and holding only installers and update metadata, never a photo or export; no extra server (engineering default) | `tools/release/desktop-update-standin/`, a static HTTPS server on the runner |
| A second person to review a publish | The guard's rule for one named technical person (activity 15; PA-49) |
| Windows and Mac test computers | CI's Windows and Mac runners |
| The live desk host's TLS key (D14) | The local stack's keys from `make-keys`; production pins empty and refused by the release checks |
| Kannada wording by a native reader (OQ-16) | Written in the session, marked awaiting review |

## Read first

- `docs/architecture/desktop-application.md` sections 3, 4, 5, 9, 10 and 11; `security.md` section 7; `release-and-operations.md` sections 1 to 5; `system-overview.md` section 3; `design-system.md` sections 1, 2, 3, 5 and 9; `test-strategy.md` sections 2 and 6.
- Decisions: ADR-0044, ADR-0028, ADR-0029, ADR-0047; ADR-0002 (layout). PA-40.
- Rules: `ui-i18n.md`, `tests-ci.md`, `privacy-and-data.md`; the new `desktop-app.md` written here.

## Implementation activities

1. **Layout and toolchain** (engineering defaults): Electron's current stable line on the day the stage starts, TypeScript, React, Vite for the renderer, electron-builder for packaging and electron-updater for updates, `@electron/fuses`, Vitest and React Testing Library, Playwright's Electron driver for end-to-end tests. Exact versions written into `release-and-operations.md` section 1. Lockfile committed. The rules files' `paths:` lists gain `apps/desktop/` and `.claude/rules/desktop-app.md` is written.
2. **Window and renderer lockdown** `main/window.ts`: `contextIsolation`, `sandbox`, `webSecurity` on; `nodeIntegration`, `nodeIntegrationInWorker`, `webviewTag`, `allowRunningInsecureContent` off; the renderer loads only `app://` packaged files through a custom protocol; `will-navigate`, `will-redirect` and `setWindowOpenHandler` refuse everything; `setPermissionRequestHandler` and `setPermissionCheckHandler` deny all; DevTools off in production builds. The `app://` handler serves only files inside the packaged renderer folder after normalising the path (no `..`, no encoded dots, no absolute path); `shell.openExternal` is never called with an address from the renderer; `app.requestSingleInstanceLock()` makes a second start hand over to the first, so one main process owns the session and, from S65, the local dataset. Closing the window quits the app on both platforms (`window-all-closed` quits on Mac too); no tray, no login item, no helper process. No application menu item prints; Ctrl+P and Cmd+P are swallowed in `before-input-event`; `window.print` is never called. `main/capture.ts` sets `setContentProtection(true)` from window creation; S60 turns it off only for a person without the `records` right.
3. **Content Security Policy** sent as a response header by the `app://` protocol: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`. No inline script, no `eval`.
4. **Bridge** `preload/bridge.ts`: exposes `window.census` with a fixed list of operations (`health`, `settings.get`, `settings.set`, `update.state`, `update.restart`; S60 adds more). `main/ipc.ts` checks the sender frame is the main window's top frame at an `app://` address, and checks every message against its schema (zod); a failure is refused, counted and logged without its content. No token, key or file path crosses the bridge.
5. **Fuses** set at build: `RunAsNode` off, `EnableNodeOptionsEnvironmentVariable` off, `EnableNodeCliInspectArguments` off, `EnableCookieEncryption` on, `OnlyLoadAppFromAsar` on, `EnableEmbeddedAsarIntegrityValidation` on.
6. **API client** `main/api/client.ts`, the only code that opens a connection: Electron's `net` module on a dedicated in-memory session, so Windows' and Mac's proxy settings (including PAC files and the office's own sign-in to the proxy) apply; the session's `setCertificateVerifyProc` keeps normal certificate checks and also compares the SHA-256 of the server's public key with the two pins for that host in `apps/desktop/config/desk-pins.<env>.json`, the desktop's own file (it never reads the phone's). Hosts allowed: the desk host and the update host only (the update host is not pinned; its files are signature-checked). Adds S01's header names with desktop values (`X-App-Variant` `desk-production` and so on), a fresh `Idempotency-Key` per write, the error shape to typed errors. A CI check asserts the production pin file holds exactly 2 distinct pins for the desk host. Plain messages: a pin failure behind an inspecting proxy ("This network checks secure connections, so the app cannot confirm the census server. Use another network, for example a phone's hotspot, or ask the office's IT staff to let the census server through."); a proxy asking for a password the computer does not supply (the same advice; the app never asks for a proxy password); a certificate date error ("This computer's date or time is wrong. Set it to automatic in the computer's settings and try again."). When the health answer's server time differs from the computer's by more than 5 minutes, a banner says so; nothing depends on the computer's clock (desktop-application section 5).
6a. **Retry helper** `main/api/retry.ts`, used by every later stage: waits 2, 4, 8 up to 60 seconds with random spread of up to a quarter; honours `retry_after_seconds` of `try_later`; after 10 failures in a row stops and hands the screen a Try again state. No code may call the server from a timer except the token refresh of S60 and the update check (desktop-application section 10); a lint rule refuses `setInterval` and `setTimeout` around client calls elsewhere.
7. **Variants**: development (local stack, no pins, DevTools on), preview (test environment, the CI stack's pins), production (live desk host, the production pins). One variant per installer; the variant is shown on the "About" line.
8. **i18n**: i18next with `renderer/i18n/en.json` and `kn.json`; the phone's formatters (dates, 12-hour Indian time, lakh and crore grouping) copied into `renderer/format/`, with a CI test that the phone's and the desktop's give the same strings for 20 cases; `tools/i18n` covers `apps/desktop/`; the glossary is the phone's.
9. **Tokens and components** `renderer/design/`: the colours, type families and spacing of design-system sections 1 to 3; the same sizes (reading text and labels 16, headings 18, titles 22; nothing smaller than 16); text size Normal, Large (1.15), Extra large (1.3); Light and Dark themes. Components: app frame (side navigation, top bar), button (main, secondary, text, warning), text field, select, table with keyboard navigation, tree, tabs, dialog, banner, empty state, loading shape, error panel, status pill, figure with its refresh time. A gallery window in development builds.
10. **Shell screens**: Not signed in (with the server check), Settings, the update notice, the Help panel (bundled pages in both languages, readable offline; this stage writes "Installing and starting"); their five states and wording keys under `desk.shell.*`, `desk.settings.*`, `desk.update.*`, `desk.help.*`. The server check runs once at start, again only on Try again or once when the operating system reports the network back; never on a timer.
11. **Security test suite** `apps/desktop/tests/security/` (below), run in CI on the packaged build of each platform.
12. **Builds in CI** `.github/workflows/desktop.yml` on changes under `apps/desktop/` only (the phone's workflows gain `paths-ignore: apps/desktop/**`); `tools/checks/app-boundary` fails on any import between `apps/desktop/` and `apps/mobile/`; lint, unit, component, security suite, packaged builds on `windows-latest` (NSIS one-click installer, x64, per user, no administrator rights, `deleteAppDataOnUninstall` on) and `macos-latest` (dmg and zip, arm64 and x64), the end-to-end smoke against the local stack.
13. **Release job** `.github/workflows/desktop-release.yml` on a tag `desktop-vMAJOR.MINOR.PATCH`: build number from the index `ops/release/desktop-builds.json` (only rising), signs when the certificate secret names are set and says which in `build-info.json`, notarises the Mac build when the Apple key exists, writes `SHA256SUMS`, archives installers, update metadata and source maps beside the phone archive.
14. **Updates**: electron-updater checks the update host at start and every 6 hours while the window is open and unlocked (never the desk host, never while locked); downloads in the background; verifies the code signature (Windows publisher name equals the organisation's certificate subject; Mac code signature of the same team) and the SHA-512 in the metadata; installs only after the person presses "Restart now" or at the next quit. While a save is being written (S66), Restart now waits and says "Finishing your save first"; a download in progress (S65) is told and continues from its next part after the restart. Unsigned builds never apply an update. Downgrades refused.
15. **Publish job and guard** `.github/workflows/desktop-publish.yml`, started by hand with target build, action (`publish <share>`, `promote <share>`, `halt`) and requester; it runs in the protected environment `desktop-release`; `tools/release/desktop-publish-guard` refuses an unarchived build, an unsigned build and a build number not above the published one. The approver is a second person; while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49). The guard reads the named technical people from `ops/release/desktop-publishers.json` (engineering default) and refuses an approver equal to the requester when two are named, or when no reason is given; the reason is kept in the build index. Share uses the metadata's staging percentage. The way back is halt and a fixed build with a higher number.
16. **Electron version policy** (ADR-0028): a scheduled CI job each month compares the pinned major with the supported window published by the Electron project and fails when the pinned major has under 60 days of support left; an upgrade is a planned item, never a side effect.
17. **Documents**: `ops/runbooks/release-desktop.md` (sign, notarise, publish, halt); release checklist lines for the desktop; secrets inventory names; the update bucket and its DNS record in the "Desk part" of `ops/runbooks/first-deploy.md` (S58; PA-50).

**Yearly costs this stage adds** (figures to be confirmed by the owner; none is stated here): the Windows code-signing certificate with its hardware or cloud key, and the Apple Developer membership (the same one the iPhone app needs).

## Files and modules

- `apps/desktop/main/` (`index.ts`, `window.ts`, `protocol.ts`, `ipc.ts`, `api/client.ts`, `updates.ts`, `settings.ts`), `apps/desktop/preload/bridge.ts`, `apps/desktop/renderer/` (`app/`, `design/`, `screens/shell/`, `i18n/en.json`, `kn.json`), `apps/desktop/config/desk-pins.*.json`, `main/capture.ts`, `main/api/retry.ts`, `renderer/help/`, `apps/desktop/electron-builder.yml`, `apps/desktop/tests/` (`unit/`, `component/`, `security/`, `e2e/`).
- `.github/workflows/desktop.yml`, `desktop-release.yml`, `desktop-publish.yml`, `desktop-electron-support.yml`.
- `tools/release/desktop-publish-guard`, `tools/checks/app-boundary`, `tools/release/desktop-update-standin/`, `tools/i18n/` (desktop paths); `ops/release/desktop-builds.json`, `desktop-publishers.json`; `ops/runbooks/release-desktop.md`, `first-deploy.md` (desk part); `ops/secrets-inventory.md`; `.claude/rules/desktop-app.md`.

## Database changes

None. The desktop stores only its settings (language, theme, text size, window size) in a JSON file in the app's data folder.

## API changes

None. The shell calls `GET /v1/health` on the desk host (S01's answer: status, server version, server time).

## UI and UX

| Screen (desktop screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Not signed in | App start | "Checking the census server" with a loading shape | Not applicable | "No internet connection. The app needs the internet to work." with Try again | Pin failure: "This computer could not confirm it is talking to the census server. Do not continue. Contact the technical team." Other failures: "The census server did not answer." with Try again |
| Settings (panel) | Top bar, Settings | Not applicable | Not applicable | Works offline (local settings) | "Could not save the setting." |
| Update notice (banner) | After a verified download | Not applicable | Not applicable | Not shown | "The update could not be checked and was not installed." |

- Content of Not signed in: the app name, "Connected to the census server", the server version and its time in Indian time, "Sign-in comes in the next version" (replaced in S60). A language switch (ಕನ್ನಡ, English) sits on the first screen.
- Desktop screen checklist (used by every desk screen stage): five states; English and Kannada with no hard-coded text and identical keys; both themes; three text sizes and 200 percent window zoom with nothing clipped; every control reachable and usable by keyboard alone (Tab order follows reading order, visible focus ring, Enter and Space activate, Escape closes a dialog); every control named for screen readers in both languages; contrast 4.5 to 1 by script; pointer targets at least 32 by 32 (engineering default); its row in the desktop screen map.
- The desktop screen map is a new section of `docs/architecture/screen-map.md`.

## Security and privacy

- Everything in desktop-application section 4 is enforced and tested here; a failing check fails CI.
- The renderer never holds a token, a key or a path; it cannot open a connection (`connect-src 'none'`).
- Logs: a local file, rotated, no request bodies, no tokens, no personal data; the privacy canary scans the end-to-end test's logs. No crash reporter or outside telemetry (engineering default).
- Signing secrets live only in CI's secret store and with two named holders; no certificate or key is committed.
- An unsigned build is labelled "Test build, not for real data" on every window and refuses the production variant.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Web preferences | Security suite, Playwright Electron, packaged build | Reads `getLastWebPreferences()` of every window: the 7 settings of activity 2 as required, 0 exceptions |
| Navigation and windows | Security suite | Navigation to an outside address, `window.open`, a `webview` and a redirect are each refused (4 of 4); the page stays on `app://` |
| Protocol and instance | Security suite | `app://` requests with `..`, `%2e%2e`, an absolute path, a path outside the renderer folder and a missing file each answer 404 (5 of 5); a second start of the app opens no second main process |
| Permissions | Security suite | Camera, location, notifications and clipboard read requested from the renderer: 4 denied |
| CSP | Security suite | The header is present on every `app://` response; an inline script and a `fetch` from the renderer are blocked (2 of 2) |
| Bridge | Unit and security suite | 10 malformed messages and 1 message from a non-main frame are refused and counted; `window.census` has exactly the listed operations; `require`, `process` and `ipcRenderer` are undefined in the renderer |
| Fuses | Security suite | `@electron/fuses` read on each packaged binary: 6 of 6 as set |
| Pinning | Integration | A local TLS server with a key outside the pins: refused; with the pinned key: accepted; a host not on the list: refused |
| Health | End to end, local stack | The shell shows "Connected" and the server version from the desk host |
| i18n | Unit, CI | Identical keys in `en.json` and `kn.json`; 0 hard-coded strings in `renderer/` (lint); placeholders match |
| Screens | Component and screenshot matrix | 3 screens × 5 states × 2 languages × 2 themes × 3 text sizes and 200 percent zoom; axe finds 0 violations; keyboard-only flow reaches every control |
| Release | CI, tag on a test branch | Installers, metadata, `SHA256SUMS`, `build-info.json` for both platforms; a lower build number fails |
| Updates | End to end on Windows runner, stand-in host | Run-signed build updates to a higher run-signed build after "Restart now"; a build signed by another certificate, an unsigned one and a lower version are refused (3 of 3) |
| Publish guard | Unit | 2 good cases pass (another approver; the one named person with a reason); 5 bad cases refused (unarchived, unsigned, number not higher, own approval with two people named, own approval with no reason) |
| Halt and variants | Unit and end to end, stand-in host | `halt` sets the share to 0 and the host stops offering the build; a development or preview build refuses the production host, and an unsigned build refuses the production variant (3 of 3) |
| Electron support | Unit, fixture support table | A pinned major with 59 days left fails the job; 61 days passes |
| Office network | Integration, local CONNECT proxy and an inspecting proxy | Through the system proxy the health check succeeds; through the inspecting proxy it is refused with its message; with the clock 2 years ahead the clock message appears; with the clock 10 minutes off the banner appears and the shell works (4 of 4) |
| No background, no timers | End to end, Windows and Mac runners, request log of the stand-in host | After closing the window, 0 app processes remain, and no tray icon or login item exists; with the shell idle for 60 simulated minutes, 1 health request in all; the lint finds 0 timer-driven client calls |
| Print and capture | Security suite | Ctrl+P and Cmd+P print nothing; `isContentProtected()` is true from window creation |
| Separation | CI | `app-boundary` finds 0 imports either way; a test commit under `apps/desktop/` starts 0 phone jobs and one under `apps/mobile/` starts 0 desktop jobs |
| Installer | End to end, Windows runner as a standard user | Installs without administrator rights, starts, and after uninstall the app's data folder holds 0 files |

Fixtures: the local stack of S03 with the desk process (S58); `make-keys` TLS pairs; a run-signed and an other-signed build.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The pin check fails with a working network | The shell stops and says so; nothing is sent; the event is logged without addresses of people |
| An update fails its signature check | Not installed; the current version keeps working; the notice says so |
| A bad update is published | Halt (share 0); publish a fixed build with a higher number; downgrades are not used |
| Electron falls out of support during the count | The monthly job fails; the upgrade is planned and tested like any release |
| A certificate expires or is lost | The runbook's steps: revoke, new certificate, new build; existing installs keep working until the next update |
| A renderer bug tries to reach Node or the network | Blocked by sandbox, CSP and the bridge; the security suite catches the regression |

## Acceptance criteria

- [A] The security suite passes on the packaged Windows and Mac builds: 7 web preferences, 4 navigation refusals, 4 permission denials, 2 CSP blocks, 11 bridge refusals and 6 fuses, with 0 exceptions.
- [A] The renderer has no `require`, `process` or `ipcRenderer`, and `window.census` exposes exactly 5 operations.
- [A] The `app://` handler refuses 5 of 5 path escapes and unknown files with 404, and a second start of the app leaves exactly 1 main process.
- [A] The API client refuses an unpinned key and an unlisted host and accepts the pinned key (3 of 3); the desktop's production pin file holds 2 distinct pins for the desk host (CI check).
- [A] The shell shows the desk host's server version and time from `GET /v1/health` on the local stack, and each error state appears when its fault is injected (3 of 3).
- [A] `en.json` and `kn.json` have identical keys and placeholders, and the lint finds 0 hard-coded strings under `renderer/`.
- [A] Desktop screen checklist for Not signed in, Settings and the update notice: five states, both languages, both themes, three text sizes and 200 percent zoom, keyboard-only use, screen-reader names, contrast at least 4.5 to 1, targets at least 32 by 32 (axe: 0 violations).
- [A] A tag produces Windows and Mac installers, update metadata, `SHA256SUMS` and `build-info.json`, archived and indexed; a tag with a build number not above the index fails.
- [A] On the Windows runner, a run-signed build updates to a higher run-signed build only after "Restart now", and refuses another certificate, an unsigned build and a lower version (3 of 3).
- [A] The publish guard passes the 2 good cases and refuses the 5 bad ones listed under Tests (7 of 7; PA-49), and an unsigned build never applies an update.
- [A] The privacy canary finds 0 marked values in the desktop's logs from the end-to-end run.
- [X] Windows installers are signed with the organisation's certificate and Mac builds are signed with its Developer ID and notarised; both install on a clean computer without a warning. Stand-in: unsigned and ad hoc signed builds on CI runners. Gate G4.
- [X] A Mac build updates from the hosted update host after signature checks. Stand-in: the Windows update test on the stand-in host. Gate G4.
- [X] The production publish runs in the protected environment with a second person's approval, or, while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49), against the hosted update host. Stand-in: the guard's check on the stand-in host. Gate G4.
- [F] On one real Windows computer and one real Mac, a person installs the signed build, sees the Not signed in screen connect to the test environment, and uses it by keyboard alone in both languages. Gate G4.
- [A] `halt` stops the stand-in host offering a build, a development or preview build refuses the production host, an unsigned build refuses the production variant (3 of 3), and the Electron support job fails at 59 days left and passes at 61.
- [A] Through a system proxy the shell connects; an inspecting proxy, a clock 2 years off and a clock 10 minutes off each give their own plain message or banner (4 of 4), and none says only "did not answer".
- [A] After the window closes, 0 app processes, tray icons or login items remain on Windows and Mac, and an idle shell sends 1 request to the desk host in 60 simulated minutes.
- [A] `app-boundary` finds 0 imports between `apps/desktop/` and `apps/mobile/`, and a desktop-only change starts 0 phone CI jobs and a phone-only change 0 desktop jobs.
- [A] The Windows installer runs as a standard user with no administrator prompt, and uninstalling leaves 0 files in the app's data folder.
- [A] Print commands print nothing and the window is content-protected from creation.
- [F] On a real Windows computer behind an office proxy, a person installs and connects, and a person who is not technical reads the inspecting-proxy message and says what to do next. Gate G4.

## Completion conditions

- `release-and-operations.md` section 1 holds the exact Electron, Node and packaging versions.
- `docs/release-checklist.md` has the desktop lines, each automated line naming its command.

## Documentation updates

- `docs/architecture/desktop-application.md` section 4: any detail changed while building; `screen-map.md`: the desktop section with three rows; `release-and-operations.md` sections 1 to 5: the desktop builds, signing, update host and way back.
- `.claude/rules/desktop-app.md` (new) and its row in CLAUDE.md's rules table; `paths:` lists; `ui-i18n.md` (the desktop screen checklist).
- `ops/secrets-inventory.md`; `ops/runbooks/release-desktop.md`; `docs/release-checklist.md`; FIELD-VERIFICATION: the [X] and [F] rows.

## Handoff

- **S60** adds sign-in, the lock and the owner screens to this shell, and bridge operations for them; tokens stay in the main process.
- **S61 to S68** build screens with these components and the desktop screen checklist.
- **S70** repeats the security suite and adds the outside test.
- Stand-ins left: unsigned and ad hoc builds, the stand-in update host, CI runners as test computers (G4 inputs).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the update host and the live desk host's keys |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 22: "Installers for Windows and Mac, signing certificates, updates"; the Electron choice (PA-40).
- Part 11: app updates (signed, staged, able to be halted), for the desktop only (PA-46); Part 19: releases and the way back; Part 16: the release gate.
- ADR-0028 (toolchain and upgrade rule), ADR-0029 (signing and the build archive), ADR-0044.

## Progress notes

- [ ] 1 Layout and toolchain
- [ ] 2 Window and renderer lockdown
- [ ] 3 Content Security Policy
- [ ] 4 Bridge with schema checks
- [ ] 5 Fuses
- [ ] 6 API client with pinning
- [ ] 6a Retry helper and no-timer lint
- [ ] 7 Variants
- [ ] 8 i18n
- [ ] 9 Tokens and components
- [ ] 10 Shell screens
- [ ] 11 Security test suite
- [ ] 12 CI builds
- [ ] 13 Release job and archive
- [ ] 14 Updates
- [ ] 15 Publish job and guard
- [ ] 16 Electron version policy
- [ ] 17 Documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-50): one named maintainer may approve; updates served from the file store.
- 2026-12-22: updated for PA-46 (owner's decision of 2026-12-22): the publish job, guard and two-person rule are the desktop's own, not S29's.
- 2026-12-21, planning revalidation (owner's message of 18:44: simple, no added load, completely separate from the phone app). Added proxy and clock handling, the retry helper and no-timer rule, quit on close, per-user installer and clean uninstall, no printing, capture protection, the Help frame, the separation checks, and tests and criteria for halt, variants and the Electron policy (which had none). The pin criterion's "the desktop's production pins equal the phone's" now reads "its own pin file holds 2 distinct pins": that coupling is removed by the owner's instruction that the desktop share nothing with the phone app but the server and the data. No code exists.
