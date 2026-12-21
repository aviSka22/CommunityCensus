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

Owner requirement: the phone app gains no report, filter, chart, download or population map because of the desktop application (CLAUDE.md rule 5 stands). Nothing in Phases 1 to 6 builds a desktop screen.

## 2. Who uses it

Expected users (Part 22, owner requirement 2026-12-21): owners, super admins, admins for a district or for the state, the data team, and other senior people an owner names. Signing in proves identity only; every request is decided on the server by role, area and the person's desk grant ([desktop-access-control.md](desktop-access-control.md)). Whether "other senior people" get a read-only analyst role is **OQ-36**, an owner decision needed before S58; until then only the roles above are granted desk access.

## 3. How it is built

| Part | Choice | Label |
| --- | --- | --- |
| Shell | Electron, current stable line at S59, upgraded by the rule of ADR-0028 | Owner decision (Part 22 table; PA-40) |
| Interface | React with TypeScript, the same language and component habits as the phone app; its own desktop component set | Engineering default |
| Languages | English and Kannada, the same i18n mechanics and glossary as the phone app (system-overview section 3) | Engineering default |
| Server contract | `docs/contracts/reports-v1.md` (S48), extended by S58; desk sign-in under `/v1/desk/` | Engineering default |
| Local data | One encrypted SQLite file per member per computer (section 5) | Engineering default |
| Charts and maps | Chosen in S67 and S68, by written criteria recorded in those stages, from libraries that work offline with no outside service; maps draw the committed boundary files (ADR-0013), never a map provider's tiles | Engineering default |
| Packaging | Signed installers: Windows (code-signing certificate), Mac (Developer ID, notarised). Linux not planned. | Engineering default; certificates are inputs at G4 |
| Updates | Signed updates published from CI after a second person's review, the same two-person rule as phone updates (S29) | Engineering default |

The repository gains `apps/desktop/` in S59 (ADR-0002 layout; the rules files' `paths:` lists change in that commit).

## 4. Electron security baseline (S59, checked again in S70)

Hiding a button is never security: the server refuses what a person may not do, whatever the desktop sends.

- **Renderer locked down.** `contextIsolation` on, `sandbox` on, `nodeIntegration` off, `webSecurity` on, no `remote`. The renderer loads only the packaged files; navigation away, new windows and `webview` are refused; every permission request (camera, location, notifications, clipboard read) is denied. The `app://` handler serves only packaged files (no path escapes); `shell.openExternal` never takes an address from the renderer; a single-instance lock keeps one main process.
- **Content Security Policy** `default-src 'self'`; no inline script, no `eval`; `connect-src` none from the renderer.
- **One narrow bridge.** The preload script exposes a small typed API. The main process checks every message against a schema and the sender frame. The renderer never holds a token, a key or a file path outside the app's own folder.
- **All network in the main process**, through one client that pins the API host's two public-key hashes (the same pins as the phone, security.md section 7) and talks only to the API host and the update host.
- **Electron fuses** set at build: run-as-Node off, `NODE_OPTIONS` off, inspector arguments off, cookie encryption on, load only from the packaged archive, archive integrity validation on.
- **Secrets** (refresh token, the local secret of section 5) are stored with the operating system's protected storage through Electron `safeStorage`, never in plain files or the renderer's storage.
- **Updates and installers** are code-signed; the app refuses an update that fails signature checks.
- **Dependencies** are pinned, audited in CI, and the Electron version is kept inside its supported window.

## 5. Data on the computer

- **What may be stored.** Only what an export run delivered (desktop-exports section 4), plus the person's settings. Browsing, search and statistics are read from the server each time and kept in memory only, as in the phone app (system-overview section 2, "What the server knows").
- **The local dataset.** One encrypted SQLite file per member per computer, in the app's data folder. Its key is derived from two parts: a random local secret kept in `safeStorage`, and a key part the server releases only to a live, signed-in desk session on a bound computer. Neither part alone opens the file. **Engineering default**: so a revoked or suspended person's computer can no longer open what it holds; the cost is that the dataset opens only online. Part 22's table said the opposite ("whatever was stored on their computer stays there"); this default narrows that risk for the dataset, not for files already saved out.
- **Saved-out files** (CSV, Excel, an encrypted package for an external drive) are made only on a deliberate action with a stated purpose, and the server is told before the file is written (desktop-exports section 6). A file that has left the app cannot be recalled; its watermark and the server's checksum exist to trace a leak and to prove what the original said (Part 22).
- **Idle lock.** The window locks after 30 idle minutes (Part 22) and asks for the authenticator code again; after 12 hours the session ends.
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
| Exports | Export series, runs, progress, verification, history, saved files | S65, S66 |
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

## 8. What Phases 7 to 10 add to the server

All additive (data-model section 9). Every route is declared in the route registry with `client: desk`, mounted only in the desk process, and checked by the one permission check (security.md section 6). The data routes keep the `/v1/reports/` prefix of the reports contract (S48); sign-in and computers use `/v1/desk/`.

| Stage | Tables | Routes |
| --- | --- | --- |
| S58 | `desk_grant` (member, rights, given by, approval, starts, expires, ended, version); `desk_computer` (member, label, platform, app version, secret hash, wrapped key part and wrap key ID, bound, last seen, revoked); `session.desk_computer_id`; desk proof columns on `approval_decision`; the reading login `census_reader`; the desk writing login `census_desk` (no grant on record tables); desk `config` rows; approval kind `desk_export_grant` | `GET /v1/desk/me`; the two health routes made `client: both`; `GET /v1/desk/grants`, `/grants/candidates`; `POST /v1/desk/grants`; `POST /v1/desk/grants/{id}/renew`, `/end`, `/decisions` |
| S60 | `member_totp` (member, wrapped secret, confirmed, last used step); `otp_code.purpose` (`phone` or `desk`, default `phone`) | `POST /v1/desk/session/otp`, `/verify`, `/refresh`, `/end`; `POST /v1/desk/totp`, `/totp/reset`; `GET`, `POST /v1/desk/computers`; `POST /v1/desk/computers/{id}/revoke`; `GET /v1/desk/computers/{id}/key-part` |
| S61 | None | `GET /v1/reports/areas/{area_id}/households`; `GET /v1/reports/records/{household_id}`; `GET /v1/reports/freshness` |
| S62 | The search proof indexes S48 recorded for Q22 to Q25 | `POST /v1/reports/records/search` |
| S63 | Report indexes (from S48's list), summaries switched on | `GET /v1/reports/totals` |
| S64 | `export_series`, `desk_export_run`, `desk_export_chunk`; the export proof indexes S48 recorded for Q35 to Q38 | `GET`, `POST /v1/reports/export-series`; `POST /v1/reports/export-series/{id}/runs`, `/close`; `GET /v1/reports/exports/{run_id}`; `GET /v1/reports/exports/{run_id}/chunks/{n}`; `POST /v1/reports/exports/{run_id}/complete` |
| S66 | `desk_file_save`; `desk_file_erasure_notice` | `POST /v1/reports/exports/{run_id}/saves`; `GET /v1/reports/saves/notices`; `POST /v1/reports/saves/{id}/deleted` |
| S67 | `constituency` (assembly and Lok Sabha, number, names); links on villages (`area.assembly_id`, `area.lok_sabha_id`), from an input list | None beyond `totals` with constituency dimensions |
| S68 | None (saved views are kept on the computer) | `GET /v1/reports/trends`; `GET /v1/reports/collectors`; both take S63's `save` mode for an audited PDF of aggregates |
| S69 | None | `GET /v1/reports/audit`; `GET /v1/reports/export-register` |

The phone app's routes, tables and behaviour do not change in Phases 7 to 10.
