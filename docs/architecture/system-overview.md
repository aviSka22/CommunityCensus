# System overview

How the parts fit: the phone app, the server, the worker and what passes between them. Source: master plan Part 11. This is the architecture note handed over with the system. Details live in the other files of this folder; this file is the map and holds the parts that have no other home: app structure, language mechanics, caching, errors, and the inbox and push.

```mermaid
flowchart TD
  P[Phone app: Expo, React Native, TypeScript] -->|records, check-ins| G[API: one FastAPI program]
  P -->|online screens: team, counts, reviews, inbox| G
  G --> DB[(PostgreSQL with PostGIS)]
  W[One worker] --> DB
  W --> F[File store]
  W --> N[Push: Firebase for Android, Apple for iPhone]
  G --> O[OTP by SMS, two providers]
  DB --> B[Backups: continuous, nightly off-site, monthly offline]
  DK[Later: desktop application, Electron] -.reports contract, desk host.-> DP[Desk process: same image]
  DP -->|reading login, standby if any| DB
```

## 1. What is deliberately left out

Microservices, an orchestrator, a message broker, a cache server, a second database, live sockets and a ready-made sync framework (master plan Part 11). The audits re-checked each choice against its strongest alternative and kept it. Flutter was the strongest alternative to React Native with Expo; it was not better here, because it has no first-party over-the-air channel for wording fixes and would discard the owner's existing React Native code.

## 2. The phone app

**Layers** (master plan Part 11). Each layer talks only to the one below it.

| Layer | Holds | Rule |
| --- | --- | --- |
| Screens | Routes and layout | No storage or network calls. No text, colour or size of their own. |
| Components | The design system ([design-system.md](design-system.md)) | The only place a colour, size or gap is used |
| Services | Form engine, record store, sync engine, sign-in, inbox, places | Plain TypeScript. The record store and sync engine import nothing from React Native. |
| Storage and network | The encrypted database, the secure key store, one network client | One writer; one client |

**Navigation** (ADR-0032). Expo Router, with typed routes and a route group per role, so a role's screens load only when that role opens them. Start-up passes these gates in order: encryption check, signed in, app lock, onboarding done, update notice, then the tabs. While onboarding is not done, the app-lock gate defers to the onboarding controller, which runs Set PIN at its own step (PA-26). Every screen, its entry and its back target are in [screen-map.md](screen-map.md).

**State.** Three kinds, kept apart:

| Kind | Where it lives | Example |
| --- | --- | --- |
| The member's own work | The encrypted database, read by queries | Drafts, records, receipts, inbox |
| What the server knows | Fetched when a screen opens, kept in memory with the time it was fetched, never written to disk | Team lists, counts, review lists |
| Small session state | One small in-memory store | Signed-in member, language, theme, sync run status |

No screen shows other people's records from storage, because none are stored.

**Offline behaviour of each screen** is one of three, stated in the screen map: works fully offline (collection, My entries, Home, Settings, Help, practice); shows the last-fetched numbers with their time (counts, the map); needs network and says so (team work, reviews, approvals, forms).

**Errors.** Every server error carries a code and parameters, and the phone words it from its own language files in the member's language. The server also sends a fallback sentence in both languages, shown only when the phone does not know the code (an older app). The app says what was kept safe and offers one button to try again (PA-26). An unexpected failure in a screen shows the error state of that screen, never a blank page, and posts a scrubbed report.

## 3. Language and text (ADR-0032)

- Two language files, `en.json` and `kn.json`, with identical keys. i18next loads them, with a bundled plural rule, because the JavaScript engine's own plural support is not documented.
- No text is written inside a screen. CI fails on hard-coded text, on a key missing from either file, and on mismatched placeholders. A missing Kannada text falls back to English, never to a raw key.
- The language is chosen first, on the welcome screen, can be changed at any time in Settings, and is remembered on the phone and on the server (for push).
- Dates, times and numbers use the app's own formatters, not the phone's: "19 Dec 2026" and "19 ಡಿಸೆಂ 2026", 12-hour time, always Indian time, lakh and crore grouping. Latin digits in both languages.
- Text is never transformed while it is typed, because that breaks Kannada keyboards. It is normalised at Save ([data-model.md](data-model.md), section 7).
- The consent notice always shows Kannada first.
- A glossary of about 40 fixed terms (household, family, member, sent, on this phone and so on) is written before the first screen, in both languages.
- `tools/i18n` exports a review sheet and tracks which keys a native reader has checked. The pilot gate needs every key in the collection flow checked. Kannada written in a session is marked as awaiting review until then.

## 4. The server

- One FastAPI program in modules: sign-in, people, forms, sync, ledger, quality, overview, announcements, and a reports module that stays empty; later stages add owners, status, extracts, the weekly sheet, legal and records (ADR-0002). Shared code (configuration, database access, the route registry, the permission check, audit, approvals, areas) lives in `core`. Modules call each other's functions; they do not read each other's tables.
- From S58 the same image also runs as a desk process for the desktop application, with its own host name, pool and reading login; the phone API mounts no desk route (ADR-0048; [desktop-data-access.md](desktop-data-access.md) section 5).
- One worker runs jobs from the `job` table: audit checkpoints, duplicate scoring, daily totals, nightly reconciliation and the ledger check, the off-site copy, push sending in chunks so the one worker is never held, digests, and the daily retention of by-products (PA-35; data-model section 3).
- OTP delivery statuses arrive by the SMS provider's delivery webhook on one authenticated route that carries a request ID and a status and no mobile number; nothing is polled (PA-35).
- **Interface rules.** One versioned interface, `/v1`, alive for the whole census: add, never break. Every write carries a unique key, except the check-in, which is safe to repeat by its file counter and event IDs (PA-33). When two people change the same member, role, organisation or request at once, the first to commit wins and nothing is merged (PA-35). Lists come in pages, with the area limit inside the query. The OpenAPI file is committed, and CI fails on a breaking change.
- **Configuration** is typed and checked at start. Adjustable numbers live in one `config` table ([security.md](security.md), section 10).

## 5. Caching and network use

- Almost no caching on the server: a table of daily totals per area, refreshed every few minutes, serves the overview and the map.
- The phone fetches only what changed since its last contact: forms, place lists, the inbox, the secured marker, the status of its own records. Each has a version or marker.
- The phone does no polling. It sends when the app opens, when a record is saved, when network returns, on Sync now and when a push arrives, households first; it checks in only at the moments of [sync-protocol.md](sync-protocol.md) section 4, from the background at most once a day when nothing waits (PA-33).
- Lists of people carry a photo ID; the phone fetches each photo once and keeps it (PA-35).
- The server does all counting. A phone receives a few numbers, a page of a list, or one record, never a data set.

## 6. The inbox and push (ADR-0034, PA-03, PA-10)

- **One inbox model** from the start: `announcement` and `announcement_recipient`, with kinds System, Ordinary and Important, and one route, "inbox since marker". S26 builds it for system notices; S41 adds push; S55 adds composing, audiences and muting. Nothing is built twice.
- **The inbox is the delivery; push is only the bell.** The app fetches the inbox when the check-in at opening, or a push, shows something newer (PA-32). Inbox items are kept in the encrypted database. Read state stays on the phone: opening an item clears its unread mark, an Important item stays at the top of Home until opened, and nothing about reading is sent (PA-30).
- **Push.** Android through Firebase; iPhone through Apple's service directly. The payload is a title only, in the recipient's language, with no family data. System notices are stored as a kind and parameters and worded on the phone.
- A phone registers for push when its token or language changes and once a month (PA-35). A push registration is ended on sign-out, switch-off, suspension, a new phone and a lost-phone report: its token is blanked and the row is kept, because nothing is deleted (ADR-0034; S41).
- **Permission.** The app explains, then asks once (S19). If refused, nothing else changes: Home shows the unread count, and every reminder also appears on Home.
- **Reminders** to sync at 24 and 48 hours are local notifications set on the phone and need no network. Because some phones drop scheduled alerts, the same reminder shows as a banner on Home.
- **What a tap opens** is fixed per kind in the screen map. There are no links into the app from outside it in the first release.
- **Limits.** A sender has a few broadcasts a day. Important and security alerts cannot be muted in the app; the phone's own settings can still silence them, and the inbox still shows them.

## 7. Where each concern is specified

| Concern | Document |
| --- | --- |
| Record states, the protocol, every failure case | [sync-protocol.md](sync-protocol.md) |
| Tables, identifiers, areas, names, schema change | [data-model.md](data-model.md) |
| Sign-in, sessions, access, keys, approvals, audit, limits | [security.md](security.md) |
| Tokens, components, forms on screen, accessibility | [design-system.md](design-system.md) |
| Every screen, its entry and its offline behaviour | [screen-map.md](screen-map.md) |
| Builds, distribution, deployment, backups, monitoring | [release-and-operations.md](release-and-operations.md) |
| Test levels and field verification | [test-strategy.md](test-strategy.md) |
| The portable export | [data-export.md](data-export.md) |
| The desktop application: what it is, its Electron security, local data | [desktop-application.md](desktop-application.md) |
| The data's journey, reading, counting and load | [desktop-data-access.md](desktop-data-access.md) |
| Desktop exports | [desktop-exports.md](desktop-exports.md) |
| Desktop access, privacy and the law | [desktop-access-control.md](desktop-access-control.md) |
