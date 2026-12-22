# S55. Announcements

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Owners, super admins, admins, taluk leaders and hobli leaders compose short text announcements, in Kannada, English or both, and send them downward inside their own area to an area, one role or one member, exactly as Part 14's table allows. Admins and above may mark one Important. The server works out the recipients from area and role at the moment of sending and stores one row each on S26's inbox tables; S41's push rings the bell with a fixed title. The sender sees what they sent, to whom and how many people it was addressed to; nothing about reading travels back (PA-30). Members mute alerts for ordinary announcements; Important and security alerts cannot be muted in the app. Each sender has 3 announcements a day, 1 of them Important. A leader can start one from the taluk card.

**Why.** Leaders must send instructions down the chain inside the app, and a missed push must lose nothing because the inbox is the delivery (Part 14; AN1 to AN4). The inbox and its system notices, built in S26, and push, built in S41, form one model (PA-03, [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md)); this stage adds composing, audiences, Important, the number each announcement was addressed to (no read counts: PA-30) and muting to it, with no second inbox (TRB-08). A sender limit keeps members from learning to ignore alerts (Part 14; [security.md](../architecture/security.md) section 10). Part 18, Stage 6, is accepted when "an announcement to one taluk reaches only that taluk's members, and with push off it still appears at the next open."

Requirement codes delivered here: AN1, AN2 (composed announcements in the inbox), AN3, AN4.

## Scope

**In scope.**
- `send_announcement` on S26's tables, through S26's writer and S41's push fan-out; recipients fixed at sending.
- Audiences of Part 14, downward only, inside the sender's area; the audiences route that tells the phone what it may offer, with recipient counts.
- Kinds Ordinary and Important; Important for admins and above only (`announcement.send_important`, TRB-22); optional end date.
- Text rules: title and body per language, one language at least; a title with a run of six or more digits refused (SEC-13).
- The daily limit: 3 announcements per sender per Indian day, at most 1 Important.
- The Sent list for the sender: each announcement with its audience and the number it was addressed to; no read or acknowledged figure (PA-30).
- Muting: one preference per member for ordinary announcement alerts, filling S41's `is_muted`; set on the phone offline and sent later.
- Screens: Compose, Sent, the compose and sent entries on Inbox, the sender line on the notice screen, the muting switch in Alert preferences, "Send an announcement" on the taluk card behind `can.announce`.
- The announcements chapter of the administrators' guide (promised to S50), with the senders' rule as a placeholder.

**Out of scope.**
- Voice announcements and lists of which member read what: dropped by the owner (PA-31, PA-30). There is no audio column and no read report.
- Replies, chat, groups, messages to families, checking in the background: never (Part 14).
- System notice kinds and their wording: their own stages (S26 list). Push delivery itself: [S41](S41-owner-alerts-digest-push-freeze.md).
- iPhone verification of these screens, VoiceOver and the complete release: S57.

## Dependencies and inputs

**Earlier stages.**
- [S36](S36-map-screen-assignment.md): the taluk card bottom sheet (`TalukCard.tsx`) and its button rules; offline buttons that say they need network; the map's `can` flags read through S35's card route.
- [S41](S41-owner-alerts-digest-push-freeze.md): the `push.fanout` job enqueued per announcement, `push-titles.yaml` and its loader, the Android channels, the `is_muted(member, kind)` stub, the security class that is never muted, the push stand-in and fake token source, the canary push sink.
- [S50](S50-in-app-help-training.md): `docs/guides/administrators-guide.md`, where this stage writes its chapter on announcements.
- [S49](S49-portable-export-data-dictionary.md): the export map `ops/export/map.yaml` and its `check-map`, which fails CI while a new table is neither mapped nor left out with a reason; this stage's new tables get their entries.


Reached through them (TESTED before this stage starts): S26's `announcement`, `announcement_recipient`, `inbox_seq`, `send_notice` and its writer, the kind registries, `GET /v1/inbox`, `inbox_item`, Inbox, Announcement or notice, the Home unread line and Important slot; S35's `can.announce` on `GET /v1/map/taluks/{area_id}/card`; S28's `GET /v1/members` for the one-member picker; S22's `announcement.send` (owner, super admin: state; admin, taluk leader, hobli leader: area; sanchalaka, data team: none) and `announcement.send_important` (admins and above), the generated action table on the phone; S23's generated tests, special callers and PE8 scan; S19's Alert preferences screen; S14's area names and search; S04's components; S02's audit writer, repeat keys, `config`.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The announcement rule signed by senders (Part 18, Stage 6 dependency; a people's step) | A placeholder rule in the guide chapter, marked "to be agreed by the committee"; [F] row before the whole state opens |
| Real Firebase project and Apple push key (D2) | S41's push stand-in and fake token source |
| Named owners and senders (D6) | Fixture `announce-world` (synthetic) |
| Physical phones for delivery | Emulator and simulator for [A]; [X] and [F] rows |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [system-overview.md](../architecture/system-overview.md) section 6. [security.md](../architecture/security.md) sections 6 (derived row: Important) and 10 (broadcasts per sender). [data-model.md](../architecture/data-model.md) sections 2 and 8. [screen-map.md](../architecture/screen-map.md): Announcements, Settings (Alert preferences), Team (taluk card), "What a notice opens". [design-system.md](../architecture/design-system.md) sections 5, 8 and 10.
- [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md), ADR-0015, ADR-0026. PA-03, PA-10. [S26](S26-phone-binding-sessions-pinning-inbox.md) Database and API changes.
- `.claude/rules/access-audit.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `privacy-and-data.md`, `tests-ci.md`. Master plan Part 14 (all), Part 4 (row "Send an announcement downward"), Part 13 (the card), Part 12.

## Implementation activities

1. **Server migration**: the `announcement` checks and index, `member_alert_preference`, `config` rows, audit catalogue entries (Database changes); grants; data dictionary.
2. **Ranks and audiences** `server/app/modules/announcements/audiences.py`. Rank (engineering default): owner 1, super admin 2, admin and data team 3, taluk leader 4, hobli leader 5, sanchalaka 6; "below" means a larger rank. Allowed audiences per the sender's live assignment:

| Sender's assignment | `area`: everyone below the sender in | `role`: one role, below the sender | `member`: one person below the sender |
| --- | --- | --- | --- |
| Owner, super admin | The state, any district, any taluk | Any role below, state-wide | Anywhere |
| Admin (district, or a taluk with an organisation, D11) | Their district or taluk, or a taluk inside | `taluk_leader`, inside their area | Inside their area |
| Taluk leader | Their taluk, or a hobli inside | None | Inside their taluk |
| Hobli leader | Their hobli (its sanchalakas) | None | A sanchalaka of their hobli |
| Sanchalaka, data team | None | None | None |

   `resolve_recipients(sender_assignment, audience)` is one query: active members (not switched off) holding a live assignment of rank greater than the sender's, in an area inside the audience area (and of the named role for `role`), excluding the sender. A sender with several assignments uses the highest-ranked one whose area contains the audience area.
3. **Text rules** `texts.py`: trim, remove control characters, plain text only; title 1 to 80 and body 1 to 1000 characters per language; each language used needs both; at least one language. The six-digit rule: a title is refused when it holds six or more digits (0 to 9 or ೦ to ೯) with only spaces, dots or hyphens between them. End date optional, 1 to 90 days ahead; `ends_at` is the end of that Indian day.
4. **`send_announcement`** `compose.py`: in one transaction: lock the sender's `member` row; count today's announcements (Indian day) against `announce.per_day` and `announce.important_per_day`; check `announcement.send` (and `announcement.send_important` for Important) through S22's check with the audience area or member as subject; resolve recipients (refuse 0); write the `announcement` row (kind, class `announcement`, `params` with `sender_name`, `sender_role`, `audience_type`, `area_id`, `role`; `audience`; texts; `ends_at`; `source_key` = `compose:<repeat key>`) and recipient rows with `inbox_seq` through S26's writer as one INSERT … SELECT; enqueue S41's `push.fanout`; audit `announcement.sent`. `send_notice` and `send_announcement` are the only callers of the writer.
5. **Push titles**: entries `announcement_ordinary` (channel `general`) and `announcement_important` (a new channel `important`, high priority) in `push-titles.yaml`, fixed titles in both languages; the loader schema gains channel `important`; the sender's text never goes in a push (S41's payload rule).
6. **Muting**: `is_muted(member, kind)` returns true only for kind `ordinary` when the member's `mute_ordinary` is true; false for Important, every system kind and class `security`. The preference routes; a change with an older phone time than the stored one is not applied.
7. **Routes** (API changes): `routes.yaml`, OpenAPI snapshot, generated permission rows, interface tests.
8. **Phone service** `src/services/announcements/`: audiences, send (one repeat key per Compose session, kept until success), Sent list in memory with its fetch time; the mute preference in `phone_status` keys `mute_ordinary`, `mute_changed_at`, `mute_sent`: while `mute_sent` is false, the sync run sends the preference with `PUT /v1/me/alert-preferences` after the check-in and sets it true on success (this stage's own queued send; S26 queues nothing since PA-30); fetched once after sign-in on a new phone.
9. **Inbox and notice screens**: "New announcement" and "Sent" at the top of Inbox when the generated action table gives `announcement.send`; on the notice screen "From {name}, {role}" and "To: {audience}" worded from `params` and S14's names; "Ended" after `ends_at`; web addresses shown as plain text, never tappable.
10. **Compose and Sent** screens (UI and UX).
11. **Alert preferences**: the muting switch and the AN4 sentence.
12. **Taluk card**: "Send an announcement" when `can.announce`, opening Compose with "Everyone in {taluk}" chosen.
13. **Guide chapter, wording, Maestro flows, screenshot matrix, documents.**

## Files and modules

- `server/app/modules/announcements/` (`audiences.py`, `texts.py`, `compose.py`, `preferences.py`, `routes.py`; `push/sender.py` mute call), `server/migrations/versions/`, `server/tests/announcements/` (compose, audiences, limits, sent, mute), `tools/synthetic/` (fixture `announce-world`).
- `data/reference/notices/push-titles.yaml`, `data/reference/audit/actions.yaml`, `data/reference/permissions/routes.yaml`.
- `apps/mobile/src/services/announcements/`, `src/screens/announcements/` (`Compose/`, `Sent/`, Inbox and notice changes), `src/screens/settings/alert-preferences/`, `src/screens/team/map/TalukCard.tsx`, `src/services/push/` (channel `important`), `src/i18n/en.json`, `kn.json`.
- Maestro flows `announce-taluk-push-off`, `announce-important-open`, `announce-mute`, `announce-limit`, `taluk-card-announce`. `docs/guides/administrators-guide.md` (announcements chapter).

## Database changes

**Server.**

| Table | Change | Rules |
| --- | --- | --- |
| `announcement` (S26) | Checks: kind `ordinary` or `important` requires `sender_member_id`, `audience`, `params` and class `announcement`, and `notice_kind` null; kind `system` requires `notice_kind`; for each language, title and body both null or both set; at least one language for composed kinds. Index (`sender_member_id`, `created_at`) where `sender_member_id` is not null | Still append-only |
| `member_alert_preference` (new) | `member_id` uuid, primary key, references `member`; `mute_ordinary` boolean, not null, default false; `changed_at` timestamp (the phone's time); `received_at` timestamp | One row per member; absent means not muted |

The number an announcement was addressed to is the count of its `announcement_recipient` rows (primary key starts with `announcement_id`); no counter columns, and no read state on the server (PA-30). `config`: `announce.per_day` 3, `announce.important_per_day` 1, `announce.title_max` 80, `announce.body_max` 1000, `announce.end_days_max` 90, `announce.sent_page` 20. Audit catalogue: `announcement.sent` (no `owner_alert`, no `digest`), `alerts.mute_changed`.

**Phone.** No table change and no phone schema version change: composed items are `inbox_item` rows with their sender in `params`; the preference uses three new `phone_status` keys.

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/announcements/audiences` | `role`, `announcement.send` | `area_id` (optional; default the sender's highest area) | `area_id`; `choices[]`: `type` (`area`, `role`), `role` or null, `recipients`; `member_allowed`; `can_important`; `left_today`, `important_left_today`, `resets_at` | 403 `not_allowed`; 422 `area_outside` | A read; no audit |
| `POST /v1/announcements` | `role`, `announcement.send`; `announcement.send_important` for Important | `kind`; `audience` (`type`, `area_id`, `role`, `member_id`); `title_kn`, `body_kn`, `title_en`, `body_en`; `ends_on` (date, optional) | `announcement_id`, `recipients`, `created_at`, `left_today`, `important_left_today` | 403 `not_allowed`, `important_not_allowed`; 422 `bad_audience`, `audience_outside_area`, `audience_not_below`, `no_recipients`, `language_incomplete`, `text_missing`, `title_too_long`, `body_too_long`, `title_has_number`, `bad_end_date`; 429 `daily_limit`, `important_daily_limit` with `resets_at` | `Idempotency-Key` (S02 rule); audit `announcement.sent`: ID, kind, audience type, area ID, role, recipient count; never text or names |
| `GET /v1/announcements/sent` | `role`, `announcement.send`; own rows only | `cursor`, `limit` 1 to 50 | `items[]`: `announcement_id`, `kind`, the four texts, `audience` (type, `area_id`, `role`, member's display name), `created_at`, `ends_at`, `addressed` (the number of recipient rows); `next_cursor` | 403; 422 `bad_cursor` | A read; no audit |
| `GET /v1/me/alert-preferences` | `member`, `own_data.use` | none | `mute_ordinary`, `changed_at` | 401, 403 session codes | A read |
| `PUT /v1/me/alert-preferences` | `member`, `own_data.use` | `mute_ordinary`, `changed_at` | `mute_ordinary`, `changed_at`, `applied` | 401, 403; 422 `invalid_request` | `Idempotency-Key`; audit `alerts.mute_changed` (member ID, value) |

All five refuse the upload credential and the five special callers as S23's oracle says, and are in `routes.yaml` and the OpenAPI snapshot. The sent list filters by sender inside the query. No answer holds a mobile number (PE8 scan).

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Compose (L and above) | Inbox "New announcement"; taluk card | Shape of the choices | No choices: "There is no one below you in your area yet." | N: says so; typed text stays on screen (memory only) | The server's sentence; limits: "You have sent 3 announcements today. You can send again after midnight." |
| Sent (L and above) | Inbox "Sent" | Shape of rows | "You have not sent any announcements." | L: the last list fetched, with its time; after a restart "This list needs network" | "Could not fetch the list." with Try again |
| Inbox, Announcement or notice (changed) | As S26 | As S26 | As S26 | W | As S26 |
| Alert preferences (changed) | Profile row | Not applicable | Not applicable | W: the change waits and says "Will be sent when online" | Not applicable |
| + Taluk card (changed) | As S36 | As S36 | As S36 | L: the button says it needs network | As S36 |

- **Compose**, one screen and a check sheet. "To": the chosen audience in words with its count ("Everyone in Mandya taluk, 1,240 people"), "Change" opening the choices (areas from S14 in scope; "Taluk leaders in Mandya district"; one role for owners and super admins; "One person" opening the member picker over S28's list, showing only people below the sender). "Write in Kannada, English or both. Each language you use needs a title and a message." Two sections, Kannada first, each with a title field and a message field with a character count. The Important switch only when `can_important` and one is left: "Stays at the top of Home until each person opens it, or until the end date." An optional end date. The check sheet repeats To, Important, the first title, "You can send {n} more today, {m} Important", and Send. Success: a tick, "Sent to {n} people.", then Sent.
- **Sent**: newest first; title, audience words, date, and "Sent to 1,240 people". No read, opened or acknowledged figure and no list of names: nothing about reading travels back (PA-30).
- **Notice screen**: "From {name}, {role}" and "To: {audience}"; the app's language first with the switch of S26; "Ended" after the end date.
- **Alert preferences**: switch "Alerts for ordinary announcements"; "Important announcements and security alerts cannot be muted in the app. Your phone's own settings can still silence them. Everything still arrives in Announcements."
- Keys: `announce.compose.*`, `announce.audience.*`, `announce.check.*`, `announce.sent.*`, `announce.limits.*`, `announce.errors.<code>`, `announce.from`, `announce.to`, `alertPrefs.mute.*`, `talukCard.announce`, `push.channel.important`. No new `notices.*` kind: composed items show their own text.

## Security and privacy

- The server decides every audience, kind and limit; the phone only hides what the audiences route rules out. Upward, sideways and outside-area sends are refused by the query, not by the screen.
- A push holds only the fixed title and the announcement ID; announcement text, sender and audience never go to Firebase or Apple (ADR-0015).
- Never log or audit announcement text or member names; `announcement.sent` holds IDs and counts. A title with a run of six or more digits is refused so a mobile number cannot sit in a title shown on lock screens and lists (SEC-13).
- No route returns who read what, or how many read anything: the server holds no read state (PA-30).
- Muting never reaches class `security`, kind `important` or system kinds.

## Tests

Fixture `announce-world`: a synthetic state of 2 districts, 3 taluks (A, B in district 1; C in district 2), 2 hoblis each; per area one member of each role, 20 sanchalakas per taluk, 3 owners, 2 super admins, 2 data team; one registered phone each on the push stand-in.

| What | How | Expected |
| --- | --- | --- |
| Audience table | pytest, generated over every role, audience type and area (inside, sideways, outside, upward) | Each allowed case's recipient set equals an independent SQL oracle; each refused case gives its code and writes 0 rows |
| One taluk only | Interface and Maestro `announce-taluk-push-off` | A send to taluk A: recipients only in A, 0 in B and C; with alerts refused on the emulator the item appears at the next open |
| Important by lower leaders | Interface and Maestro | Taluk leader and hobli leader: `important_not_allowed`, no switch on screen (2 of 2); sanchalaka and data team: `not_allowed`, no Compose entry |
| Limits | Interface, fake clock | 4th send: `daily_limit`; 2nd Important: `important_daily_limit`; 5 sends at once: exactly 3 stored; at 00:00 Indian time the count resets |
| Text rules | Unit | "Call 9876543210", "98765 43210", Kannada digits ೯೮೭೬೫೪: refused; five digits allowed; one language half filled: `language_incomplete` |
| Fixed at sending | Interface | A member moved after sending keeps the item; a member added after gets none |
| Sent list | Interface | Each item's `addressed` equals its recipient rows; the answer has no field about reading; no route accepts read or acknowledged marks |
| Mute | Unit over every registered kind; stand-in | Muted member: 0 pushes for Ordinary, 1 for Important, 1 for a security notice; all 3 in the inbox; an older `changed_at` is not applied |
| Mute offline | Jest and Maestro `announce-mute` | Changed in aeroplane mode, restart, network: sent once; server value equals the phone's |
| Payload | Canary | A canary name in title and body: 0 hits in any push payload or `push_send` row |
| Large send | Local production-like stack | 30,000 synthetic recipients written in one transaction; time recorded; fan-out completes on the stand-in |
| Routes | Interface; S23 generated tests | Good, bad, repeat (one row for a repeated key); special callers; upload credential refused; PE8 finds 0 numbers |
| Taluk card | Maestro `taluk-card-announce` | Button for owner, admin and taluk leader of that taluk; Compose opens with the taluk chosen |
| Screens | Component tests, screenshot matrix | The design-system section 10 checklist |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A push never arrives or alerts are refused | The inbox catches up when the app next opens and the check-in shows something new |
| A member moves area after sending | The audience was fixed at sending; nothing changes |
| The sender taps Send twice or loses network mid-send | The repeat key gives one announcement; the screen shows the first answer |
| The sender lost their role before sending | 403; nothing sent; the screen says so |
| The audience is empty | `no_recipients`; nothing stored or counted against the limit |
| A title holds a phone number | Refused with a plain sentence |
| Only English was written and the app is in Kannada | English shows, with S26's language switch hidden |
| A member opens an item while offline | The unread mark clears on the phone; nothing is sent (PA-30) |
| A push provider is down | S41's retries; the inbox item stands |

## Acceptance criteria

- [A] An announcement to one taluk of the 3-taluk fixture reaches only that taluk's members (0 rows in the other 2), and with alerts refused on the emulator it appears at the next open.
- [A] Every allowed cell of the audience table gives exactly the oracle's recipients, and every upward, sideways or outside-area attempt is refused with 0 rows written (generated suite: 0 mismatches).
- [A] Taluk leaders and hobli leaders cannot send Important (2 of 2 refused) and sanchalakas and the data team cannot send at all (2 of 2 refused, no Compose entry).
- [A] The 4th announcement of an Indian day and the 2nd Important are refused with a plain message; 5 simultaneous sends store exactly 3.
- [A] A title with six or more digits is refused in all 3 test forms; five digits are accepted.
- [A] Nothing about reading travels back: 0 routes accept read or acknowledged marks, and the Sent list shows each announcement's audience and the number it was addressed to, equal to its recipient rows, with 0 fields for reading (PA-30).
- [A] With ordinary alerts muted, an Ordinary item sends 0 pushes while Important and a security notice each send 1, and all 3 appear in the inbox.
- [A] A mute changed offline reaches the server once after a restart and network.
- [A] No push payload or `push_send` row holds announcement text or a canary name (0 hits).
- [A] The five routes pass good, bad and repeat tests, are in the registry, `routes.yaml` and the OpenAPI snapshot, and refuse the upload credential and the special callers as S23's oracle says.
- [A] "Send an announcement" shows on the taluk card only when `can.announce` is true, and opens Compose with that taluk chosen.
- [A] Screen checklist for Compose, Sent, the changed Inbox and notice screen, Alert preferences and the taluk card: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says; screen map updated.
- [X] Through the real Firebase project, an Ordinary and an Important announcement reach a real Android phone with ordinary alerts muted: only the Important one alerts, both are in the inbox. Stand-in: the push stand-in. Gate G3 (iPhone in S57).
- [F] On live, in an area opened at G2, a taluk leader sends to their taluk from a physical phone; it reaches only that taluk's members; a phone with alerts refused shows it at the next open; an Important item stays on Home until it is opened.
- [F] The senders' announcement rule is agreed by the committee and recorded before the whole state opens.

## Completion conditions

- No code writes `announcement` or `announcement_recipient` rows except `send_notice` and `send_announcement` (CI search).
- Part 14's sender table is mapped row by row to tests in Progress notes, and the 30,000-recipient time is recorded there.
- The guide chapter exists in English, Kannada marked awaiting review.

## Documentation updates

- `docs/data-dictionary.md`: the `announcement` checks, `member_alert_preference`, `config` rows. OpenAPI snapshot: five routes. `routes.yaml`; `actions.yaml` audit entries; `push-titles.yaml`.
- [data-model.md](../architecture/data-model.md) section 2: the new table (`member_alert_preference`). An export map entry for each new table (S49's `check-map`): mapped, or left out with a coded reason.
- [screen-map.md](../architecture/screen-map.md): Compose and Sent confirmed; Alert preferences muting; the taluk card button. `.claude/rules/access-audit.md`: `send_announcement` as the only composer. `.claude/rules/mobile-app.md`: the mute preference and its sending.
- `docs/guides/administrators-guide.md`: the announcements chapter. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S57** puts this stage in the complete Android release, checks the screens with TalkBack and VoiceOver, verifies iPhone delivery, and records the Part 18 Stage 6 line "an announcement to one taluk…" in its evidence table.
- Voice (X01) and per-member read lists (X02) are dropped, not left for later (PA-31, PA-30).
- Stand-ins left: the push stand-in (G2, G3); Kannada awaiting review (OQ-16); the senders' rule (committee, before the state opens).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D2 | Input with stand-in: the Firebase project and Apple push key; S41's push stand-in until G3 |
| D6 | Input with stand-in: named owners and senders; fixture `announce-world` |
| D11 | Default adopted: admins send inside their districts, or their taluk when assigned on one |
| OQ-16 | Input with stand-in: Kannada wording of the screens and fixed push titles, awaiting a native reader |
| OQ-30 | Default adopted: a push shows a fixed title per kind in the member's language (S41's `push-titles.yaml`), never the sender's own title |
| OQ-31 | Resolved by the owner (PA-30): no counts and no lists; an Important announcement stays on each member's Home until opened, and a leader follows up an important instruction through the chain |

## Master plan sections implemented

- Part 14: who can send to whom; kinds; the parts of an announcement; how one travels, step 1 and step 4 as PA-30 changes it (2 and 3 reuse S41 and S26; step 5's counts are dropped); the limit on broadcasts; voice and read lists dropped (PA-31, PA-30).
- Part 3: AN1, AN2, AN3, AN4. Part 4: row "Send an announcement downward". Part 5: compose and sent (without counts: PA-30). Part 13: an announcement from the taluk card. Part 12: "Send announcements" by administrators alone.
- Part 18, Stage 6: announcements with inbox, push, targeting, the important flag and muting (counts dropped: PA-30); the tests "push switched off"; the acceptance line on one taluk.

## Progress notes

- [ ] 1 Server migration
- [ ] 2 Ranks and audiences
- [ ] 3 Text rules
- [ ] 4 send_announcement
- [ ] 5 Push titles and the important channel
- [ ] 6 Muting
- [ ] 7 Routes
- [ ] 8 Phone service
- [ ] 9 Inbox and notice screens
- [ ] 10 Compose and Sent
- [ ] 11 Alert preferences
- [ ] 12 Taluk card button
- [ ] 13 Guide chapter, wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-45 (owner's decisions of 2026-12-22): only owners can be locked, so no recipient is.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: no read or acknowledged counts, no marks, Sent shows the number addressed; voice and read lists dropped; OQ-31 resolved (PA-30, PA-31). Criterion 6 rewritten in place.
