---
paths:
  - "apps/mobile/**/*"
---

# Mobile app

Source: master plan Parts 5 and 11. See also `ui-i18n.md`, `offline-sync.md` and `forms-collection.md` for their areas.

## Shape

- One Expo and TypeScript code base for Android (7 and later) and iPhone (iOS 16.4 and later). Development builds only; Expo Go is never valid evidence, because the encrypted database does not work in it.
- Layers: components (the design system), screens, services (form engine, record store, sync engine, sign-in, announcements), storage and network (the encrypted database, the secure key store, one network client).
- Screens do not talk to storage or the network directly. They go through services.
- One network client. It accepts only the census server's key and one spare.

## Navigation

- Never more than four tabs, each with an icon and a word: Home, My entries, Team (leaders only), Announcements. No side menu. Nothing that works only by swiping.
- One main action per screen, as a full-width button at the bottom.
- A Back button on every screen. No screen more than three steps from its tab.
- A collector never passes through a leader's screens to reach Add household, and never sees a menu item for something their role cannot do.
- Screens for a role (Team, Forms, Status) are loaded only when that role opens them.
- Hiding a screen is never the protection. The server checks every request.

## Low-cost phones

- Limits, timed on the reference phone: the app opens in under 3 seconds; Add household opens in under 1 second; a step changes in under a third of a second; Save completes in under 1 second.
- The download stays under about 40 MB. Memory does not grow across 200 households in one sitting.
- Long lists draw only the rows on screen. Villages are searched in the phone's database, not held in memory.
- Nothing runs in the background except the sync slot the phone grants. No background polling.
- All counting is done on the server.
- A stage that adds a screen records its timing on the reference phone.

## Not in the app, ever

- Reports, filters, data tables, charts, comparisons, downloads, population maps, household dots on a map.
- Chat, replies, groups, messages to families, attendance, tasks, events.
- Any sign-in or profile for families. Tracking a collector between households.

## Conventions added during implementation

None yet.
