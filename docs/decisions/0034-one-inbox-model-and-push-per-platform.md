# ADR-0034: One inbox model and push per platform

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 14 (announcements), Part 11 ("Firebase, for push only") and Parts 3, 9 and 12 (who must be told what); PA-03, PA-10, PA-30, PA-31, PA-32; settles OQ-02
- **Related:** ADR-0003; ADR-0015; ADR-0023; ADR-0031; ADR-0038; [system-overview.md](../architecture/system-overview.md), section 6; [screen-map.md](../architecture/screen-map.md) ("What a notice opens"); S19; S26; S41; S55

## Decision

- One inbox model from the start: the tables `announcement` and `announcement_recipient`, the kinds System, Ordinary and Important, and one route, "inbox since marker".
- It is built in three steps on that one model (PA-03): system notices in S26, push in S41, and composing, audiences and muting in S55. Nothing is built twice. Changed 2026-12-21 (PA-30): the earlier text also built counts in S55; the sender now sees no read or acknowledged figure.
- The inbox is the delivery. Push is only the bell. The app fetches the inbox when the check-in at opening, or a push, shows something newer than it holds, and keeps the items in the encrypted database. Read state stays on the phone: opening an item clears its unread mark, an Important item stays at the top of Home until it is opened or ends, and nothing about reading is sent. Changed 2026-12-21 (PA-30, PA-32): the earlier text fetched at every open and sent read and acknowledged marks to the server.
- Push per platform (PA-10): Android phones are reached through Firebase, iPhones through Apple's push service directly. No push goes through a third relay.
- A push carries a title only, in the recipient's language, with no family data. A system notice is stored as a kind and parameters and is worded on the phone.
- A push registration is ended on sign-out, switch-off, freeze, a new phone and a lost-phone report: its token is blanked and the row is kept, because nothing is deleted (S41). Changed 2026-12-20: the earlier text said the registration is deleted.
- The app explains, then asks for the alert permission once. If it is refused, nothing else changes: Home shows the unread count, and every reminder also appears on Home.

## Reason

- The plan puts the inbox and push in its last stage, yet Parts 3, 9 and 12 need leaders and owners to be told things from its third stage. That order could not work.
- The earlier stage files had three models: a notice, an owner alert and an announcement. One model means one table set, one route and one screen.
- The push library gives an Apple token on an iPhone. Firebase alone does not reach iPhones without adding Firebase's iPhone software.
- Some phones drop scheduled alerts, and a member may refuse the permission. So nothing may depend on a push arriving.

## Rejected

- Keeping the inbox and push in the last phase (the plan's order). See the first reason.
- A separate table and route for notices, for owner alerts and for announcements (the earlier stage files).
- Adding Firebase's iPhone software so that one service reaches both platforms. It is one more native library, and Apple's own service already reaches every iPhone.
- Sending through a relay service. A third party would sit between the census server and every phone.
- Silent pushes that carry or fetch data. The phone's system may drop them, and the check-in at every opening already tells the phone when to fetch.
- Read and acknowledged marks sent back from every phone (PA-30). They add a write per member per announcement and figures without real meaning; the member's own unread mark is kept on the phone.
- A field for an audio clip (PA-31). Announcements are text only.

## What follows from it

- ADR-0003's "Firebase, for push only" is refined: Firebase for Android push only, and Apple's service for iPhone push. Neither holds census data (ADR-0015).
- Sync reminders at 24 and 48 hours are local notifications set on the phone. The same reminder shows as a banner on Home.
- Important and security alerts cannot be muted in the app. The phone's own settings can still silence them, and the inbox still shows them.
- What a tap opens is fixed per kind in the screen map. A sender's daily limit is a configuration number ([security.md](../architecture/security.md), section 10).
- Delivery of a push to a real phone needs real accounts and devices, so it is an [X] and [F] check, not an [A] one.
