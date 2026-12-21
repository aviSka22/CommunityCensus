# ADR-0032: Phone app structure, navigation, state and language mechanics

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 5 (screens and navigation), Part 6 ("Language rules") and Part 11 (layers of the phone app); settles part of OQ-09
- **Related:** ADR-0002; ADR-0003; ADR-0009; ADR-0016; ADR-0033; ADR-0034; [system-overview.md](../architecture/system-overview.md), sections 2 and 3; [screen-map.md](../architecture/screen-map.md); `.claude/rules/ui-i18n.md`; S01; S04; S05; S18

## Decision

- Four layers, each talking only to the one below: screens, components, services, storage and network. The record store and the sync engine import nothing from React Native.
- Navigation is Expo Router, with typed routes and a route group per role, so a role's screens load only when that role opens them.
- Start-up passes fixed gates in this order: encryption check, signed in, app lock, onboarding done, update notice, then the tabs. Changed 2026-12-21 (PA-26): while onboarding is not done, the app-lock gate passes the member on to the onboarding controller, which runs Set PIN after Profile set-up (Part 5). Changed 2026-12-21 (PA-36): no app-lock gate stands before the tabs; the unlock is asked at a record opened from My entries, the Team tab and the data team area, and Set PIN runs only on a phone with no screen lock; see ADR-0043.
- Three kinds of state, kept apart. The member's own work lives in the encrypted database. What the server knows is fetched when a screen opens, kept in memory with the time it was fetched, and never written to disk. Small session state sits in one in-memory store.
- Language: `en.json` and `kn.json` with identical keys, loaded by i18next with a bundled plural rule. No text is written inside a screen. A missing Kannada text falls back to English, never to a raw key.
- Dates, times and numbers use the app's own formatters, not the phone's: always Indian time, lakh and crore grouping, Latin digits in both languages.
- [screen-map.md](../architecture/screen-map.md) is the one list of screens: who sees each, how it is reached, how it behaves offline and which stage builds it. There are no links into the app from outside it in the first release.

## Reason

- The plan lists screens but gives no navigation map. How Settings is reached, what the Team landing holds and where the data team works were undefined, and the stages need about 14 screens that Part 5 does not list.
- On a low-cost phone (ADR-0016) a role's screens must load only when that role opens them.
- The JavaScript engine's own plural support is not documented, and the phone's formatters follow the phone's language, not the member's choice.
- Server data that is never written to disk keeps ADR-0009: no screen can show other people's records from storage.

## Rejected

- Hand-configured React Navigation (the alternative the audit weighed). Routes would not be typed, and the grouping by role would be written by hand.
- One store for records, server data and session state. A fetched list of other people's records could then reach the disk.
- The phone's own date, number and plural formatting. The same screen would read differently from phone to phone.
- Showing a raw key when a Kannada text is missing. The member would see a code instead of a sentence.
- Transforming text while it is typed. That breaks Kannada keyboards; text is normalised at Save instead.

## What follows from it

- CI fails on hard-coded text, on a key missing from either file and on mismatched placeholders.
- A glossary of about 40 fixed terms is written before the first screen. Kannada written in a session is marked as awaiting review, and `tools/i18n` tracks which keys a native reader has checked.
- Every screen states one of three offline behaviours: works fully offline, shows the last-fetched figures with their time, or needs network and says so.
- A stage that adds or changes a screen updates its row in the screen map.
- The rule that no screen is more than three steps from its tab is kept by design: the district-to-taluk view is one screen with a breadcrumb, and the taluk card is a bottom sheet.
