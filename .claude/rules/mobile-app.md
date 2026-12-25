---
paths:
  - "apps/mobile/**/*"
---

# Mobile app

The design is `docs/architecture/system-overview.md` sections 2 and 3, with `screen-map.md`. Source: master plan Parts 5 and 11. See also `ui-i18n.md`, `offline-sync.md` and `forms-collection.md` for their areas.

## Shape

- One Expo and TypeScript code base for Android (7 and later) and iPhone (iOS 16.4 and later). Exact versions are in `docs/decisions/0028`. Development builds only; Expo Go is never valid evidence, because the encrypted database does not work in it.
- Layers: screens, components (the design system), services (form engine, record store, sync engine, sign-in, inbox, places), storage and network. Each talks only to the layer below.
- Screens do not talk to storage or the network. They hold no text, colour or size of their own.
- One network client, pinned to the census server's key and one spare.
- The full list of native libraries is fixed in S01. Adding one later needs a store release and a note in the stage file.

## Navigation

- Expo Router, with a route group per role, so a role's screens load only when that role opens them.
- Start-up gates, in order: encryption check, signed in, onboarding done, update notice, tabs. No app lock before the tabs or during collection; the unlock is asked at a record opened from My entries, the Team tab and the data team area (PA-36; screen-map). Onboarding runs Set PIN after Profile set-up, only on a phone with no screen lock.
- Never more than four tabs, each with an icon and a word: Home, My entries, Team (leaders only), Announcements. No side menu. Nothing that works only by swiping.
- One main action per screen, as a full-width button at the bottom. A Back button on every screen.
- The profile row on Home is the one way into Settings, Help, practice and the data team's area.
- A collector never passes through a leader's screens to reach Add household, and never sees an item for something their role cannot do.
- Every screen has a row in `docs/architecture/screen-map.md`. Adding or changing a screen updates it.
- Hiding a screen is never the protection. The server checks every request.

## State

- The member's own work lives in the encrypted database and is read by queries.
- What the server knows is fetched when a screen opens, kept in memory with its fetch time, and never written to disk.
- Other people's records are never stored on the phone.
- Each screen is one of: works offline; shows last-fetched figures with their time; needs network and says so.

## Low-cost phones

- Limits, timed on the reference phone with a release build: the app opens in under 3 seconds (cold start, median of 10); Add household opens in under 1 second; a step changes in under a third of a second; Save completes in under 1 second.
- The download stays under about 40 MB for each ARM target. Memory does not grow across 200 households in one sitting.
- Long lists draw only the rows on screen. Villages are searched in the bundled places database, not held in memory.
- Nothing runs in the background except the sync slot the phone grants. No background polling.
- All counting is done on the server.

## Updates

- Every change to the app, interface wording included, is a store release or the Play-signed APK by direct link. No over-the-air updates (PA-46). Form definitions and place lists are data and still come from the census server.
- A phone must never need an uninstall to move between ways of getting the app.

## Not in the app, ever

- Reports, filters, data tables, charts, comparisons, downloads, population maps, household dots on a map.
- Chat, replies, groups, messages to families, attendance, tasks, events.
- Any sign-in or profile for families. Tracking a collector between households.

## Conventions added during implementation

- `src/storage/device-prefs/` keeps the choices and flags that belong to the phone, not to a member, in a plain file (S04). It holds no personal data. A stage that adds one adds its key to the typed list there and its module to the allow-list in `eslint/boundaries.mjs`. What is chosen in Settings goes through `src/services/settings`, which also tells the server a new language: at once, and after a request without an answer again at the next contact (S18).
- **The server** is reached only through `src/network/client.ts`, whose types come from the contract; a lint rule refuses `fetch` anywhere else. A service imports `server` from `src/services/auth`. A write whose answer was lost is repeated with the same `repeatKey` (S05).
- **Errors:** a service throws `ServerError` or `NoAnswer`; a screen shows `problemOf(error).words` beside the field and never reads the network's types. A new code gets its text `error.<code>` and its line in `src/services/problem.ts`; one that is not listed shows the server's own sentence.
- **Who is signed in** is `useAuth()`. The session may be over while a member is signed in: only what needs the server stops. `auth.onSignedIn` is waited for before the sign-in counts.
- **Secure store entries** (`src/services/auth/entries.ts`): `install.id`, `member.current`, `members.here`, and `session.`, `device.`, `upload.`, `pin.` and `step-up.` (S19) with a member ID. All after the first unlock, on this device only. Each names the installation that wrote it, and nothing removes one except S19's sign-out, which removes only a session.
- **The app lock** (S19, `src/services/app-lock/`) stands before three places and nothing else: a page that shows a saved household goes into `app/(app)/(locked)/`, whose layout asks before each page, and a tab or an area of leaders draws what it holds inside `Locked` (`src/navigation/locked.tsx`). Such a page is not there while it is locked, and is taken away when the 15 minutes are over, so what has to outlast that stands in its address. No service asks the lock: a form, a draft, Save and the sending go on whatever it says.
- **A risky action** (S19, `src/services/step-up/`) is made with `stepUp.action(method, route, { body })` and never sent with `server.send`: it takes an unlock of its own, proves it to the server, and sends the very same request again where no answer came. A page gives it to `useConfirmation`, and `proofPart` draws the last step in `RiskyActionSheet`; `src/dev/step-up/ProbeScreen.tsx` is the example. An action lives as long as its sheet: a page that goes on with one after the app was ended keeps its body and its key itself.
- **Gates** are functions in `src/navigation/gates.ts`, in the fixed order; a stage fills in its own. They run at every start and every link. A screen before the gates goes in `app/(entry)/`, one behind them in `app/(app)/`. The update notice stands in place of every screen, once in a run of the app, and is given in `src/navigation/update-notice.ts` (S18).
- **Tabs** (S18) are listed in `src/navigation/tabs.tsx`; each landing page draws the bar itself (`AppTabs`), so that its main action stands above it. Back leads from any tab to Home, then out of the app. A page that covers the tabs goes beside `(tabs)` in `app/(app)/`, and has them under it when a link opens it.
- **Home and Settings** (S18) have places that later stages fill without a change to either layout: `HOME_SLOTS` in `src/screens/home/slots.tsx` (the announcement and the banner above everything, the second button under Add household), and a row of `SETTINGS_ROWS` in `src/screens/settings/rows.ts` for each page of Settings, added with its page and never before it.
- **What is on the phone** (S18) is read through `src/services/entries/`: counts, lists and what waits. A page calls `useEntries(look)`, which reads again when a household is saved, changed or sent, and after each run; nothing else counts them. Of other members' households there is a number and no more. What only the server has of the member's own is `src/services/own-entries/`: in memory alone, never in the member's file.
- **Every page that shows a saved household** goes in `app/(app)/(locked)/`, whose layout is the app lock (S19). It holds the ID in its address and nothing else, for the lock takes it away and draws it anew. A form that lies over a page is opened with `over`, and leads back there (S18).
- **A list that can grow long** gives its rows to `Screen` as `rows`, with the height that none of them is below. It never holds more than 30 of them (S18).
- **An app that is too old** (S18): `src/services/update-status/` decides from what the check-in wrote in `phone_status`, and asks nobody. A page with a button for a new household takes it from `useAddHousehold`, whose `tooOld` stops it. A draft, a change and the sending are never stopped.
- **Addresses and trust, by variant** (S29 checks them in the release build): clear text only from a development build to `10.0.2.2` and `localhost`; `API_BASE_URL` gives a test build another server; `TEST_AUTHORITY` makes a preview build trust one more authority; `WITHOUT_CIPHER` makes one that must refuse to collect (S06); `RECEIPT_PUBLIC_KEYS` names the keys whose receipts a test build believes (S09). The configuration refuses each of them for production, whose receipt keys are in `config/receipt-keys.production.json`.
- `data/reference/` can be imported by the app: `metro.config.js` watches it.
- **Test pages for the flows** (S07, S12): `fill?household=n` leads to Review with household `n` of `tools/synthetic/phase1-households-20.json` in the form, and from 20 on with others like them; `fill?household=family-of-five` (or `family-of-sixteen`) with that family, and `family-of-five-7` with another one like it. Where the app asks whether the phone holds the family already, the page stops there and says `known` (S15). `&until=members` stops at the cards, or at any other page; `&at=<question>` answers that one last, so that the form opens there again; `&beside=yes` begins a further form; `&without=head` leaves a form that Save must refuse. `reopen` opens the newest unfinished form as Resume does, and says its page, its question and a hash of what was given (S13). `server` asks the census server through the app's own client until it is ready (S09). Each opening writes its lines to the phone's log once.
- **The self-check screen** (S09) is `self-check`, in `src/dev/self-check/`. In a test build the last row of Settings opens it, by the address that the build's configuration names. A stage that adds a part writes one file there and one line in `sections.ts`, with its texts under `self_check.`. A line shows a number, a time, an ID, a code or a hash that was measured when the screen was read, never a name or an answer. It has the test ID `check-<part>-<line>` and goes to the log under the same name; its verdict is `ok-…` or `failed-…`. `self-check?do=<action>` presses a button. `measure-form` enters ten families of five through the drawn pages and comes back to show the medians (S12). `fill-phone` enters households until there are 500, and `measure-pages` then times My entries and the page of a household, ten times each (S18). It counts on from what the phone holds, as `enter-households` does, so no family comes twice (S15). `search` counts where in the member's database the name and the number stand that the flow `decline` types (S13).
- **The time to open the app** (S09) runs from the start of the process, which `modules/process-start` reads, to Home with its count. `src/services/app-open` keeps the last ten, in test builds only. A start by a link, through the sign-in or past a closed gate is not counted.
- `collection.timing` measures Add household, a step and Save from the tap to the drawn page. A mark is a name and milliseconds, never an answer.
- **For flows with the lock** (S19): a flow that opens a saved household runs `e2e/parts/unlock.yaml` right after the tap, which chooses or enters the PIN of the app where the phone has no screen lock. The self-check buttons `lock-soon` and `lock-usual` close the three places after 5 seconds or after 15 minutes, and `step-up-probe` is a risky action that changes nothing.
- What only a test build may hold goes under the folders that `metro.config.js` lists, or into a file `x.test-build.ts`, which a test build and the fault harness take in the place of `x.ts` (S17); `tools/phone/production-bundle` proves that a production bundle lacks them.
