# The desktop application

The separate Electron application through which a small number of authorised people view, search, count, map and export the census data. It replaces "the analytics application" of master plan Part 22 (PA-40). It is built after the first release, in Phases 7 to 10 (S58 to S70), and nothing in the first release waits for it. Decisions: ADR-0044 (what it is), ADR-0045 (backend foundations now), ADR-0046 (exports), ADR-0047 (access), ADR-0048 (workload isolation). Detail: [desktop-data-access.md](desktop-data-access.md), [desktop-exports.md](desktop-exports.md), [desktop-access-control.md](desktop-access-control.md).

**The principle** (owner requirement, 2026-12-21): the phone app collects the data; the server preserves and manages it; the desktop application helps authorised people understand, inspect, analyse and export it. Three responsibilities, one system, one server, one database.

## 1. What it is, and is not

| It is | It is not |
| --- | --- |
| A desktop program for Windows, then Mac, for about 50 named people (Part 22) | A public application, a website, or a tool for collectors |
| Read-only for census records: households, people, statuses, history | A way to edit, correct, delete or set aside a record. Corrections stay in the phone app's two-person routes (S38, S39). A desk correction would need its own amendment and decision. |
| A client of the same server and the same `/v1` interface, under its own paths | A second server, a second database, a copy of the database, or a direct database connection |
| A holder of encrypted local copies of exported data, for people allowed to export | A replacement for the portable export (S49, ADR-0035), which stays the technical team's custody copy |

Owner requirement: the phone app gains no report, filter, chart, download or population map because of the desktop application (CLAUDE.md rule 5 stands). Nothing in Phases 1 to 6 builds a desktop screen, table, route or session; section 9 lists the few first-release items made for it.

## 2. Who uses it

Expected users (Part 22, owner requirement 2026-12-21): owners, super admins, admins for their districts, the data team, and other senior people an owner names. Signing in proves identity only; every request is decided on the server by role, area and the person's desk grant ([desktop-access-control.md](desktop-access-control.md)). "Other senior people" hold the desk-only role `viewer` (OQ-36, resolved 2026-12-21): an owner assigns it to districts, it does nothing in the phone app, and it never exports names or numbers or reads the audit ([desktop-access-control.md](desktop-access-control.md) section 2).

**Who they are** (assumption, high): senior community administrators, many over 50, not technical, on an office or home Windows computer, often shared, sometimes behind an office proxy, with an Android phone. Section 11 holds the rules that follow from this.

## 3. How it is built

| Part | Choice | Label |
| --- | --- | --- |
| Shell | Electron, current stable line at S59, upgraded by the rule of ADR-0028 | Owner decision (Part 22 table; PA-40) |
| Interface | React with TypeScript, the same language and component habits as the phone app; its own desktop component set | Engineering default |
| Languages | English and Kannada, the same i18n mechanics and glossary as the phone app (system-overview section 3) | Engineering default |
| Server contract | `docs/contracts/reports-v1.md` (S48), extended by S58; desk sign-in under `/v1/desk/` | Engineering default |
| Local data | One encrypted SQLite file per member per computer (section 5) | Engineering default |
| Charts and maps | Chosen in S67 and S68, by written criteria recorded in those stages, from libraries that work offline with no outside service; maps draw the committed boundary files (ADR-0013), never a map provider's tiles | Engineering default |
| Packaging | Signed installers: Windows (code-signing certificate), Mac (Developer ID, notarised). Linux not planned. The Windows installer is one click, for the signed-in Windows user only, with no administrator rights and no choices; uninstalling removes the app's data folder for that user | Engineering default; certificates are inputs at G4 |
| Updates | Signed updates published from CI after an automated guard and a second person's review; while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49). The desktop's own rule, built in S59 (the phone app has no such updates: PA-46). The update files are served from a separate bucket of the existing file store, with no extra server | Engineering default |

The repository gains `apps/desktop/` in S59 (ADR-0002 layout; the rules files' `paths:` lists change in that commit).

## 4. Electron security baseline (S59, checked again in S70)

Hiding a button is never security: the server refuses what a person may not do, whatever the desktop sends.

- **Renderer locked down.** `contextIsolation` on, `sandbox` on, `nodeIntegration` off, `webSecurity` on, no `remote`. The renderer loads only the packaged files; navigation away, new windows and `webview` are refused; every permission request (camera, location, notifications, clipboard read) is denied. The `app://` handler serves only packaged files (no path escapes); `shell.openExternal` never takes an address from the renderer; a single-instance lock keeps one main process.
- **Content Security Policy** `default-src 'self'`; no inline script, no `eval`; `connect-src` none from the renderer.
- **One narrow bridge.** The preload script exposes a small typed API. The main process checks every message against a schema and the sender frame. The renderer never holds a token, a key or a file path outside the app's own folder.
- **All network in the main process**, through one client on Electron's own network stack (so the computer's proxy settings apply) that pins the desk host's two public-key hashes, kept in the desktop's own pin file (security.md section 7 rules), and talks only to the desk host and the update host (the update bucket of the existing file store, S59). Whether the desk host shares the phone host's key is an operations choice (D14); the desktop never reads the phone's pin list. An office proxy that inspects secure connections fails the pin check, and the app says so in plain words.
- **No background life.** Closing the window quits the app on Windows and Mac: no tray icon, no start at login, no helper process, no timer left running.
- **No printing or capture of screens.** Screens cannot be printed (no print menu, `window.print` never called); paper copies of aggregates go through S68's audited PDF summaries. For a person holding the `records` right, the window is excluded from screenshots and screen sharing (Electron content protection; Windows 10 version 2004 or later, and Mac). A photograph of the screen cannot be stopped; the access page says so.
- **Electron fuses** set at build: run-as-Node off, `NODE_OPTIONS` off, inspector arguments off, cookie encryption on, load only from the packaged archive, archive integrity validation on.
- **Secrets** (refresh token, the local secret of section 5) are stored with the operating system's protected storage through Electron `safeStorage`, never in plain files or the renderer's storage.
- **Updates and installers** are code-signed; the app refuses an update that fails signature checks.
- **Dependencies** are pinned, audited in CI, and the Electron version is kept inside its supported window.

## 5. Data on the computer

- **What may be stored.** Only what an export run delivered (desktop-exports section 4), plus the person's settings. Browsing, search and statistics are read from the server each time and kept in memory only, as in the phone app (system-overview section 2, "What the server knows").
- **The local dataset.** One encrypted SQLite file per member per computer, in the app's data folder. Its key is derived from two parts: a random local secret kept in `safeStorage`, and a key part the server releases only to a live, signed-in desk session on a bound computer. Neither part alone opens the file. **Engineering default**: so the computer of a person whose access was ended or stopped, or of a locked owner, can no longer open what it holds; the cost is that the dataset opens only online. Part 22's table said the opposite ("whatever was stored on their computer stays there"); this default narrows that risk for the dataset, not for files already saved out.
- **Saved-out files** (CSV, Excel, an encrypted package for an external drive) are made only on a deliberate action with a stated purpose, and the server is told before the file is written (desktop-exports section 6). A file that has left the app cannot be recalled; its watermark and the server's checksum exist to trace a leak and to prove what the original said (Part 22).
- **Idle lock.** The window locks after 30 idle minutes (Part 22), when the computer sleeps or its screen locks, and every time the app is opened again; unlocking asks for the authenticator code only. After 12 hours the session ends and the person signs in again. So a second person who opens the app on a shared computer or shared Windows account meets the lock, never the first person's data.
- **Shared Windows accounts.** Each member's dataset and secrets are separate files named by member; another member's session cannot obtain the first member's key part, so it cannot open the first member's dataset even under the same Windows account.
- **Clock.** Durations (idle time, token life) use the computer's monotonic clock and shown times use the server's; a computer clock far off cannot extend a session. A clock wrong enough to break the secure connection gets its own plain message (S59).
- **No offline work.** The dataset key needs the server's part, so the app works only online (engineering default; Part 22 said offline was possible, not required).

## 6. What the person sees

Areas of the application, each built in a stage:

| Area | Holds | Stage |
| --- | --- | --- |
| Sign-in and lock | Mobile number, OTP, authenticator code; computer binding | S60 |
| Home | Data freshness ("committed to the server up to ledger number N at time T"), counts for the person's area, export reminders | S61 |
| Records | Area tree (state, district, taluk, hobli, village), household list in pages, household and person detail, history of versions | S61 |
| Search | By name, mobile number, household reference, village | S62 |
| Statistics | Combinable filters, totals, percentages, distributions, crosses of two dimensions | S63 |
| Downloads (exports) | Downloads and their updates, progress, checks, history, saved files | S65, S66 |
| Maps | District and taluk maps for counts and profile distributions | S67 |
| Charts and reports | Comparisons, trends, collector reports, saved views, PDF summaries | S68 |
| Owner tools | Desk grants, the export register, audit search | S69 |

Every figure shows when it was last refreshed; nothing is called real time (Part 22). Every view states that it shows committed server data only (desktop-data-access section 1).

## 7. What stays out (owner requirement unless marked)

- Editing, correcting, deleting, withdrawing or erasing records from the desktop.
- Maps or exports of single households' coordinates (Part 22: "areas only"); coordinates are not an export field ([desktop-access-control.md](desktop-access-control.md), section 3).
- Direct database connections, database copies on a computer, and any second database or analytics engine (Part 11, "Deliberately left out").
- Desk versions of duplicate review, held records and invitations from a list (Part 22's A05 and part of A09): they write, and stay outline items (after-first-release-outline) until separately justified.
- Offline desk work, Linux builds, and a public or web version (engineering default).
- Printing screens, background running, and anything the phone app would have to change for (sections 4 and 9).

## 8. What Phases 7 to 10 add to the server

All additive (data-model section 9). Every route is declared in the route registry with `client: desk` (a field S58 adds; every phone route keeps the default `phone`), mounted only in the desk process, and checked by the one permission check (security.md section 6). The data routes keep the `/v1/reports/` prefix of the reports contract (S48); sign-in and computers use `/v1/desk/`.

| Stage | Tables | Routes |
| --- | --- | --- |
| S58 | The route registry's `client` field; `desk_grant` (member, rights, given by, the second owner's confirmation: `confirmed_by`, `confirmed_at`, `confirm_totp_step`; starts, expires, renewed, ended, version); `desk_computer` (member, label, platform, app version, secret hash, wrapped key part and wrap key ID, bound, last seen, revoked); `desk_viewer_area` (member, district, given by, ended); the five desk actions; the reading login `census_reader`; the desk writing login `census_desk` (no grant on record tables or on `session`, `otp_code` and the approvals tables); desk `config` rows | `GET /v1/desk/me`; the two health routes made `client: both`; `POST /v1/desk/viewers`, `POST /v1/desk/viewers/{member_id}/end`; `GET /v1/desk/grants`, `/grants/candidates`; `POST /v1/desk/grants`; `POST /v1/desk/grants/{id}/renew`, `/end`, `/decisions` |
| S60 | `desk_session` (member, computer, token hashes, rotation, 12-hour end; S05's `session` is not used); `member_totp` (member, wrapped secret, confirmed, last used step); `desk_otp_code` (the desk's own OTP codes, same shape as S05's `otp_code`, which is not changed) | `POST /v1/desk/session/otp`, `/verify`, `/refresh`, `/end`; `POST /v1/desk/totp`, `/totp/reset`; `GET`, `POST /v1/desk/computers`; `POST /v1/desk/computers/{id}/revoke`; `GET /v1/desk/computers/{id}/key-part` |
| S61 | None | `GET /v1/reports/areas/{area_id}/households`; `GET /v1/reports/records/{household_id}`; `GET /v1/reports/freshness` |
| S62 | The search proof indexes S48 recorded for Q22 to Q25 | `POST /v1/reports/records/search` |
| S63 | Report indexes (from S48's list); summaries switched on and refreshed on demand, with the one-row table `report_demand` | `GET /v1/reports/totals` |
| S64 | `export_series`, `desk_export_run`, `desk_export_chunk`; the export proof indexes S48 recorded for Q35 to Q38 | `GET`, `POST /v1/reports/export-series`; `POST /v1/reports/export-series/{id}/runs`, `/close`; `GET /v1/reports/exports/{run_id}`; `GET /v1/reports/exports/{run_id}/chunks/{n}`; `POST /v1/reports/exports/{run_id}/complete` |
| S65 | None | S60's `GET /v1/desk/computers/{id}/key-part` also answers the household IDs erased since the local dataset's erasure mark, blanked before the dataset is shown |
| S66 | `desk_file_save`; `desk_file_erasure_notice` | `POST /v1/reports/exports/{run_id}/saves`; `GET /v1/reports/saves/notices`; `POST /v1/reports/saves/{id}/deleted` |
| S67 | `constituency` (assembly and Lok Sabha, number, names); links on villages (`area.assembly_id`, `area.lok_sabha_id`), from an input list | None beyond `totals` with constituency dimensions |
| S68 | None (saved views are kept on the computer) | `GET /v1/reports/trends`; `GET /v1/reports/collectors`; both take S63's `save` mode for an audited PDF of aggregates |
| S69 | None | `GET /v1/reports/audit`; `GET /v1/reports/export-register` |

The phone app's routes, tables and behaviour do not change in Phases 7 to 10.

## 9. Kept apart from the phone app (owner requirement, 2026-12-21 18:44)

The desktop shares the server and the data, nothing else:

- **Code.** `apps/desktop/` never imports from `apps/mobile/` and the reverse (a CI check); formatters and wording rules are copied, not shared. Desktop CI runs only on changes under `apps/desktop/`, and the phone's workflows ignore that folder.
- **Server.** Desk routes are `client: desk` and mounted only in the desk process on its own host name (ADR-0048). Desk sign-in uses its own OTP table and counters (`desk_otp_code`), `member_totp` and its own session table (`desk_session`); export rights are confirmed on `desk_grant` itself. The phone's sign-in module, its `session` and `otp_code` tables and S33's approvals are not changed (S58, S60). Nothing in Phases 7 to 10 changes a phone route, a phone table's columns, the phone's sync answer or a phone screen, with one settled exception: the phone's OTP request treats a number whose only role is `viewer` as not invited (S58), which changes nothing for any existing member. S70's `check-separation` proves it.
- **First release.** Only four things in Phases 1 to 6 are made for the desktop, because they cannot be added later: the consent notice names the desk purposes (S10, S13); the frozen option lists' content note (S06, S10); the change-feed rule (`.claude/rules/database.md`) with S48's test and its Q35 to Q38; and the standby question on S03's host checklist. Everything else, the route registry's `client` field and the desk actions included, is built in S58 to S70.
- **Releases.** Its own build pipeline, pin file, update host and version line; a desktop release never needs a phone release, and the reverse.

## 10. Server traffic (owner requirement: no added server load)

The desktop talks to the server only when the person does something, or while a download or save they started is running. No timer calls the server.

| Situation | Requests to the desk host | Label |
| --- | --- | --- |
| Window open, unlocked, untouched | At most 1 token refresh in the first 15 minutes, then 0 | Engineering default; tested in S60 |
| Window locked, closed, or computer asleep | 0 (closing quits the app) | Engineering default |
| Ordinary use | One request per action, plus at most 4 token refreshes an hour | Engineering default |
| Full statewide download (about 300 parts) | About 305 in all: create, manifest, key part, one per part, completion, 2 refreshes; at most 2 at once; about 600 an hour while it runs | Estimate; measured in S70 |
| Weekly update of a district (assumption: a few thousand changed households) | Under 10 | Estimate |
| Update check | 1 at start and 1 every 6 hours while unlocked, to the update host only (static files) | Engineering default |

Retries: a failed request waits 2, 4, 8 up to 60 seconds with random spread, honours the server's `retry_after_seconds`, and after 10 failures in a row stops and asks the person to press Try again. Nothing is fetched to show a badge, a count or a notice in the background: Home reads `GET /v1/desk/me` once per sign-in or unlock, and notices are read when Home or Saved files is opened (at most once in 5 minutes).

## 11. Made for people who are not technical

- **Plain words** (the interface never shows the term in brackets): a download (series), an update of a download (run), part n of m (chunk), "up to date as of 3:12 pm, update number 4,51,203" (ledger number H; never "reference", which names a household), this computer is linked to your account (bound), protected file (encrypted). English and Kannada throughout, the installer's few words included.
- **Defaults instead of questions.** The safest common choice is preselected; "More choices" holds the rest. A first download covers all the person's areas with the profile fields.
- **One way back from every problem**, without the technical team for routine cases:

| Problem | What the person does |
| --- | --- |
| Lost or changed phone (authenticator) | Asks any owner, who resets it after a phone call; the person sets it up again within 24 hours (S60) |
| Lost or stolen computer | Removes it from another linked computer, or any owner does; its data cannot be opened (S60, S65) |
| Too many computers after a reinstall | Picks the old computer to replace while linking the new one (S60) |
| Access expired | Home warns 30 days ahead; an owner renews; downloads continue where they stopped (S64) |
| Forgot a file's password | Saves the file again; the lost one stays unreadable (S66) |
| Data file moved by antivirus or damaged | The app says so and offers a fresh download (S65) |

- **Help** pages inside the app, short, in both languages, readable offline: setting up the authenticator, losing a phone or computer, downloading, saving and opening protected files, pen drives (S59 frame; pages written in S60, S65, S66).
