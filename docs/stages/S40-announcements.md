# S40. Announcements

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Leaders send short text announcements down the chain to an area, a role or one member. Every one lands in the in-app inbox, push is only the bell, important ones stay pinned until acknowledged, and the sender sees three counts.

**Why.** Leaders need to send instructions down the chain inside the app (Part 14). A missed push loses nothing because the inbox is the delivery.

Requirement codes delivered here: AN1, AN2, AN3, AN4.

## In scope

- An announcement: a title, a body in Kannada, English or both, an optional end date, room for an audio clip later (not built).
- Audiences exactly as the table in Part 14, downward only, inside the sender's area; worked out from area and role at the moment of sending.
- Kinds: ordinary (can be muted), important (pinned on Home until "I have read this", cannot be muted, admins and above only), system (from S20 and S32).
- Inbox, announcement, compose, and sent-with-counts screens; unread count on Home.
- Counts for the sender: sent, read, acknowledged. "Read" means opened and the screen uses that word.
- Muting ordinary alerts; important and security alerts cannot be muted (AN4).
- A limit of a few broadcasts a day per sender.
- Send to a taluk's members from the map's taluk card.
- No replies, no chat, no groups, no messages to families. The app does no checking in the background.

## Out of scope

- Voice announcements and per-member read lists (Priority 3).

## Dependencies

Earlier stages:

- [S27](S27-district-taluk-map-assignment.md): The district and taluk map with assignment
- [S32](S32-owner-alerts-digest-freeze.md): Owner alerts, the daily digest, push and account freeze

Needed from outside the session:

- The announcement rule signed by senders (plan dependency for Stage 6). S27 is needed only for sending from the taluk card.

## Areas and files touched

- `server/app/modules/announcements/**`, `apps/mobile/src/screens/announcements/**`, `apps/mobile/src/screens/home/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `announcement` (sender, audience, kind, title, body, end date, audio reference unused), `announcement_status` (member, read at, acknowledged at).
- API (proposed): send, list inbox since marker, mark read, acknowledge, sent list with counts, mute preferences.

## Deliverables

- The announcements module and the four screens.

## Tests required

- Audience tests for every sender role in the Part 14 table, including attempts to send upward or outside the area.
- Push switched off: the announcement appears at the next open.
- An important announcement stays pinned until acknowledged and ignores mute.
- The daily limit is enforced.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Push not delivered: the inbox catches up at the next open; the sender sees who has not acknowledged only as counts.
- A member moves area after the announcement was sent: the audience was fixed at sending.

## Acceptance criteria

- An announcement to one taluk reaches only that taluk's members (checked on a synthetic state of 3 taluks), and with push off it still appears at the next open.
- Sent, read and acknowledged counts equal the status rows on the server.
- A sanchalaka has no compose screen and the server refuses a send from one.
- Important and security alerts arrive with ordinary alerts muted.
- The broadcast after the daily limit is refused with a plain message.

## Exit conditions

- The announcement rule for senders exists and is signed (people's step), or is recorded as open before the state opens.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-08 | propose and confirm | Broadcasts allowed per sender per day. |
| OQ-02 | assumption | Builds on the notices list and push from S20 and S32. |

## Master plan sections implemented

- Part 14 (all). Part 3, AN1 to AN4. Part 5 (announcement screens). Part 13 (send from the taluk card). Part 18, Stage 6.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] An announcement
- [ ] Audiences exactly as the table in Part 14, downward only, inside the sender's area; worked out from area and role at the moment of sending
- [ ] Kinds
- [ ] Inbox, announcement, compose, and sent-with-counts screens; unread count on Home
- [ ] Counts for the sender: sent, read, acknowledged. "Read" means opened and the screen uses that word
- [ ] Muting ordinary alerts; important and security alerts cannot be muted (AN4)
- [ ] A limit of a few broadcasts a day per sender
- [ ] Send to a taluk's members from the map's taluk card
- [ ] No replies, no chat, no groups, no messages to families. The app does no checking in the background
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
