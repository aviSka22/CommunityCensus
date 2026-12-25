# S18. Home, My entries, sync details and the settings shell

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**IN PROGRESS.** Begun 2026-12-25. Open: three of its flows on an emulator, `entries-states`, `settings-switch` and `update-required`, which are being written, and the first run of `home-count` (activity 10), and with them the criteria that wait for a phone: A1, A10, A16. 16 of 19 [A] criteria pass; each result is under Progress notes.

## Goal and why it is needed

**Goal.** The member's daily shell works: the tab bar; Home with the profile row, Add household, the waiting count and a needs-attention line; My entries with every record in the member's four words; Sync details with Sync now; the Update available or required screen; and Settings with Language, and Theme and text size. One read-only server route lists a member's own entries after a reinstall or on a new phone.

**Why.** The member must always see how many records are waiting, when the last sync was, and the state of each record (SY7, Part 3). Home is where every household starts (Part 5). Language, theme and text size must be changeable in the app before the older members' trial in S21 (LA1, LA2; audit UX-05).

Requirement codes delivered here: SY7; LA1 and LA2 (the in-app controls; the mechanics are S04's); EN8 in part (the name; photo, role and area arrive in S25 and S28). Supports CO11 (Change before a record is sent; the correction request is S38).

## Scope

**In scope.**

- Tab shell: Home, My entries, Announcements (an empty state only until S26). The Team tab is added by S24.
- Home: profile row (initials and name), the one way into Settings; Add household; the waiting line ("3 families not yet sent" or "All sent") with the last sync time, opening Sync details; own count with a thank-you line (PA-39); needs-attention line; an empty named slot for the second button, "Add a helper" ("Add people" for leaders), which S24 fills (PA-37); a count-only line for another member's unsent records on this phone; a "sign in again to send" banner; empty named slots for the reminder banner (S19), the important announcement and the unread count (S26).
- Sync details: waiting count, last sync time, each waiting record with its state, why sending is paused, next try time, Sync now.
- My entries: one list with four fixed state chips and their counts; drafts with S13's 7-day highlight; Record view; Held or returned record; Change on a record that is On this phone; the summary view of a trimmed record; an online section of own entries that are not on this phone.
- `GET /v1/me/entries`, the member's own entries from the server.
- Settings shell (a list built from a row registry), Language, Theme and text size; `PUT /v1/me/language`.
- Update available or required: the screen, the start-up gate, the notice that a newer version is in the store (driven only by the check-in's latest build, PA-46), the Home notice with its date, and the guard on Add household after a grace period (PA-34).

**Out of scope.**

- App lock, Set PIN, sign-out, the alerts explain-and-ask and its state row, reminders and their Home banner, screenshot blocking: S19.
- The Practice row: S20. The Help row: S50. Profile, photo, privacy notice and about: S25. Role and area on Home: S25, S28. Ask to leave: S27.
- Inbox, unread count, important announcement: S26. Composing and muting: S55.
- Correction request, returned reasons, the pre-filled request for `change_not_sent`: S38. Blanking an erased stub: S39.
- An online read of a named record (matrix row "Own, if switched on"): S28.
- The latest-build and store-link fields in the check-in answer, and the direct link for APKs: S29.

## Dependencies and inputs

**Earlier stages.**

- [S13](S13-drafts-consent-resume.md): drafts in the record store, the Resume draft screen, the 7-day highlight rule, draft discard, the Resume-or-Start-new rule on Add household.
- [S16](S16-full-sync-engine.md): the sync engine: run-status events, Sync now, per-record state, the flags `stuck` and `change_not_sent`, `sync_attempt` rows, the `sign_in` pause, the Saved-to-Saved change move.
- [S17](S17-checkins-secured-trim-reconciliation.md): check-in results in `phone_status` (last contact, server time, minimum app version), `server_status` of own records, the Secured and Trimmed states and what a trimmed stub keeps.

Reached through those stages (each TESTED before this stage starts; not extra dependencies): S01 (OpenAPI snapshot, emulator jobs), S02 (route registry, repeat-key helper, audit), S04 (components, theme and text-scale provider, screenshot harness), S05 (session, member name, language store, root navigator and gates, sign-in flow), S06 (record store, per-member database, count of other members' unsent records, the newer-structure refusal), S07 (the minimal Home this stage replaces), S08 (`household` rows).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Kannada wording by a native writer (OQ-16) | Written in the session, marked awaiting review in `tools/i18n` |
| Permanent store links (OQ-22, S29) | A placeholder link read from build configuration |
| The check-in's latest build (S29) | A fixture sets `latest_build`, `latest_version` and `store_url` in `phone_status`; with none there, no available notice shows |
| The reference phone, for timings | Emulator trend as a warning; the [F] rows wait for a person |
| Logo and app name (D17) | S04's placeholders |

## Read first

- [screen-map.md](../architecture/screen-map.md): start-up gates, Tabs, Home, My entries, Settings, "What a notice opens".
- [design-system.md](../architecture/design-system.md): sections 2, 5, 6, 8, 10.
- [sync-protocol.md](../architecture/sync-protocol.md): sections 3, 6, 8, 9, 12.
- [system-overview.md](../architecture/system-overview.md): sections 2, 3, 5. [security.md](../architecture/security.md): sections 2, 5, 6. [data-model.md](../architecture/data-model.md): sections 5, 8.
- [release-and-operations.md](../architecture/release-and-operations.md): section 5.
- `.claude/rules/mobile-app.md`, `ui-i18n.md`, `offline-sync.md`, `server-api.md`, `privacy-and-data.md`.

## Implementation activities

1. **Read models.** In `services/entries/`, pure query functions over the record store: waiting count, counts per member word, needs-attention count, own count, a paged list, last sync time. Add `memberWord(state, flags)`, the one mapping of design-system section 6. Its flags include `held`: the receipt answer was held and no later `released` status has come. Such a record shows Sent with the extra line "with your leader", because the collector has nothing to do; Needs attention is only for what the collector must do (PA-34, replacing the PA-26 wording). Screens re-read on the change events of the record store and the sync engine.
2. **Tab shell.** The tabs route group with Home, My entries and Announcements (empty state). Labels follow design-system sections 2 and 8. Add the "update notice" gate to S05's gate skeleton.
3. **Home.** Replace S07's minimal Home. Build each part listed under Scope, with the three named slots empty.
4. **Sync details.** Waiting records with state, attempt count, next try time and last answer in words; pause reasons (no network, sign in again, server busy, check the phone's date); Sync now, disabled while a run is in flight.
5. **My entries list.** Newest first, drawing only the rows on screen. Chips: Draft, On this phone, Sent, Needs attention, each an icon, a word and a count. Tapping a chip narrows the list to it; tapping it again shows all.
6. **Record view, and Held or returned record.** Read-only review rows from the stored revision. Change opens the record store's change draft (S16) and is disabled with "Sending now" while the record is in a request. A trimmed record shows the kept summary and the fixed line that its full details are stored safely. A held record shows Sent, "with your leader", and nothing to do (PA-34). A record with another flag shows the reason and what to do. Opening a record from My entries asks for an unlock, which S19 adds (PA-36); until then it opens directly.
7. **Own entries from the server.** Build `GET /v1/me/entries` with its registry entry, snapshot and tests. In My entries, show rows that are not in the phone database under their own heading, with the fetch time.
8. **Settings shell, Language, Theme and text size.** Rows come from a registry so later stages add a row without touching the layout; a row is never shown before its screen exists. Changes apply at once, with no restart. Build `PUT /v1/me/language`; an offline change is sent at the next contact.
9. **Update status.** A service that reads from `phone_status` the minimum app version (S17) and the latest build, latest version and store link (filled by S29). It has no other input: the app is changed only by the store (PA-46, [ADR-0051](../decisions/0051-app-changes-go-through-the-stores.md)). Build the screen in its two modes, the gate, the Home notice and the Add household guard. When the minimum rises above the build, the notice gives the date on which Add household will stop, and the guard waits until then: 14 days from when the phone first heard the higher minimum, kept in `phone_status` (engineering default). The check-in carries no date for it. A minimum marked `min_collect_now` (a build that damages data) has no grace period (PA-34, PA-51).
10. **Wording, checks and documents.** Keys in both language files; screenshot and Maestro flows; the self-check screen of S09 gains "seed 500 records" and timings for Home, My entries and Record view; the documents under Documentation updates.

## Files and modules

- `apps/mobile/src/screens/home/`, `screens/entries/`, `screens/settings/` (shell, language, theme-text-size), `screens/announcements/` (placeholder), and the tab and gate route files created in S05.
- `apps/mobile/src/services/entries/` (read models, `memberWord`), `services/update-status/`, `services/own-entries/` (the online list, in memory only).
- `apps/mobile/src/i18n/en.json`, `kn.json`.
- `server/app/modules/sync/` (own-entries route, beside S17's own-record status query), the module that owns `member` (language route), `server/tests/`.
- Maestro and screenshot flows beside those of S04; fixtures in `tools/synthetic/`.

## Database changes

**Server.** No new table or column. `GET /v1/me/entries` reads S02's `household` columns as the projector of S08 fills them: ID, `reference`, village ID, collector, the phone's saved-at time (`collected_at`), status, through S02's index on (`collected_by`, `collected_at`). `PUT /v1/me/language` writes S05's `member.language` (`kn` or `en`, default `kn`), under S02's UPDATE grant on `member`.

**Phone.** No table changes; the phone schema version is unchanged. Language, theme, text size and a "language not yet sent" flag live in the device preferences store of S04 and S05, outside the member's database, because they are needed before unlock.

## API changes

| Route | Class | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/me/entries` | `member`, own data only | `cursor` (optional), `limit` (1 to 100, default 50) | `items[]`: `record_id`, `reference`, `village_id`, `collected_on` (date, Indian time), `status` (`active`, `held`, `duplicate`, `withdrawn`, `erased`); `next_cursor`; `total`; `server_time`. Newest first. | 401 with S05's session codes; 422 `bad_cursor`, `bad_limit` | A read: no key. No audit entry, because no named content is returned. |
| `PUT /v1/me/language` | `member` | `language`: `kn` or `en` | `language` | 401 session codes; 422 `bad_language` | `Idempotency-Key` header (S02 helper); a repeat returns the first answer. Audit `member.language_changed`. |

The collector limit is inside the query. The answer never holds a name, a number or an answer. S05's OTP verify sets the language at sign-in; `PUT /v1/me/language` is the one route that changes it afterwards. Both routes are declared in the route registry; S23 maps them to the derived row "a route serving only the caller's own data".

## UI and UX

All screens use the screen scaffold and components of S04. Offline: every screen here works fully offline (W), except the own-entries section (N) and the server half of a language change.

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Home | Tab | Shape of the rows | "No families yet" with Add household | Quiet strip; everything works | "Could not read this phone's records. Nothing is lost." with Try again |
| Sync details | Home waiting line; sync reminder | Shape | "All sent" with the last sync time | Strip; Sync now says it will go when network returns | Last failure in words; records stay on this phone |
| My entries list | Tab | Shape of rows | "Families you add appear here" with Add household | Local list works; own-entries section says it needs network | As Home |
| Record view | List | Shape | Not applicable | Works; a trimmed record shows its summary | "Could not open this record. It is still stored." |
| Held or returned record | List; Home needs-attention line | Shape | Not applicable | Works | As Record view |
| Settings, Language, Theme and text size | Profile row on Home | None needed | Not applicable | Works | "Could not save the choice" with Try again |
| Update available or required | Start-up gate; Home notice | None | Not shown when up to date | Works; the store button needs network and says so | Store could not open: shows the link text |

- **Success** states: "All sent" with a tick on Home and Sync details; the saved tick itself is on the Saved screen (S12).
- **Home never shows a family's name.** It shows the member's own name and counts.
- **Needs attention** on Home reads "2 families need attention" and opens My entries narrowed to that chip. A held household is not counted there: it reads "Sent, with your leader" (PA-34).
- **Own count** reads as thanks, for example "Thank you. You have added 42 families." (engineering default wording key `home.thanks`). During the build the session writes everyday Kannada from the glossary and marks it awaiting review; a native reader corrects it before the gate (PA-52).
- **Update required** (the build is below the minimum for new collection): first a dated notice, "Please update by {date}", with Add household still working; after the grace period, or at once for a build that damages data, Add household is disabled with the reason (PA-34); Sync now, My entries and resuming an existing draft keep working; the screen has Update now and Continue. It is also where S06's "newer database than this app" refusal lands. **Update available** (a newer version is in the store) opens the store with one button and can be dismissed once per version; it never blocks anything.
- **Language**: two choice rows. **Theme**: Light, Dark, Same as phone; default Light. **Text size**: Normal, Large, Extra large, with a sample sentence in Kannada.
- Wording keys added under `home.*`, `syncDetails.*`, `entries.*`, `record.*`, `settings.*`, `update.*`, `tabs.*`. The four state words and the three answer words come from S04's glossary and are not redefined.
- For `server_status` the app ships a label key for each of the six values with placeholder wording; S38 and S39 own the final wording and what the member is asked to do.

## Security and privacy

- Enforce: `GET /v1/me/entries` returns only the caller's rows, by a filter inside the query; it is refused to the upload credential, to anonymous callers and to switched-off members.
- The own-entries list and its total are kept in memory with the fetch time and are never written to disk.
- Another member's unsent records appear as a count only. No screen reads another member's file.
- Log: route, member ID, status and time. Audit: language changes.
- Never log or report: names, numbers, answers, references together with names, or the text of any record. Error reports from these screens carry screen name and error code only.
- Never store: anything about other people's records; the online list.
- No search, filter over data, chart or download is added. The four chips are the four record states (screen map, "Not in the app").

## Tests

- **Unit (Jest).** `memberWord` for each of the seven engine states and each flag; counts; chip counts sum to the total; update-status decisions (below, at and above the minimum; latest build above, equal and absent; dismissed version); preferences persist across restarts; last sync time shown in Indian time.
- **Component (React Native Testing Library).** Five states of each screen; spoken names; every pressable at least 48 by 48; the list mounts only visible rows with fixture `entries-2000`.
- **Screenshot matrix.** Home, Sync details, My entries, Record view (On this phone, Sent, trimmed), Held record, Settings, Language, Theme and text size, Update (both modes), Announcements placeholder: 2 languages, 2 themes, 3 sizes and 200 percent.
- **Maestro, emulator.** `home-count`: save 3 offline, restart, change one, then sync; the Home count is compared with the database at each of the 4 points. `entries-states`: fixture `entries-mixed` (2 drafts, one 8 days old; 3 saved; 4 received; 1 held; 1 secured after a held answer with no release; 1 stuck; 1 change-not-sent; 2 trimmed) shows the right chip counts and views. `settings-switch`: language, theme and size change mid-form and the draft keeps every answer. `update-required`: minimum version raised by the server fixture.
- **Tier 1 property test.** After random saves, edits, faults and syncs from S16's generator, the waiting count equals the records without a verified receipt.
- **Interface (pytest, real PostgreSQL).** Own entries: good input; 120 rows paged by 50 with no gap or repeat; member A never receives member B's rows (result sets compared); no field outside the allowed list; bad cursor; anonymous; upload credential; switched-off member. Language: good, bad code, repeat with the same key, audit row present.
- Fixtures: `entries-mixed`, `entries-2000`, `two-members-one-phone`, all from the synthetic generator with fixed seeds.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| The database cannot be read on Home | Error state: says nothing is lost, offers Try again; Add household stays available if the store opens |
| The member opens a record that is in a request | Change is disabled with "Sending now"; it returns when the attempt ends |
| Sign-in expired while offline | Collection and My entries carry on; Home and Sync details say "Sign in again to send" with a button to S05's sign-in |
| Network drops while own entries load | The local list is untouched; the section says it needs network |
| Reinstall or new phone | My entries starts empty; the own-entries section and the own count come from the server when online |
| The minimum version rises while a form is open | The form finishes and saves; new households are blocked afterwards; upload is never blocked |
| A newer version is in the store while a form is open | Nothing interrupts the form; the notice shows on Home afterwards |
| Language changed offline | Applied at once on the phone; sent to the server at the next contact |
| Phone clock wrong | Last sync shows the server time heard at the last check-in |
| A second member signs in on the phone | Home shows their own counts, and one line with the count of the other member's unsent records |

## Acceptance criteria

- [A] The Home waiting count equals the database count of records without a verified receipt after each of save, restart, change and sync (4 of 4 checks in `home-count`).
- [A] The tier 1 property test finds no case, in 1,000 random sequences, where the waiting count differs from the store.
- [A] `memberWord` returns the word of design-system section 6 for all 7 states and 4 flags (`stuck`, `change_not_sent`, `server_status`, `held`); each word is shown with its icon in both languages.
- [A] With fixture `entries-mixed`, the four chips show 2, 3, 8 and 2, the held record and the secured record that was held counting under Sent with the line "with your leader" (PA-34); narrowing by each chip lists exactly those records; the 8-day-old draft is highlighted.
- [A] Sync details shows the waiting count, the last sync time and one row per waiting record; Sync now starts one run, and a second tap during the run starts none.
- [A] A record On this phone offers Change and saving writes revision 2 with revision 1 kept; a Sent record offers no Change; a record in a request shows Change disabled.
- [A] A trimmed record opens offline and shows head's name, village, reference and the stored-safely line; no other answer is shown.
- [A] A held record shows Sent with "with your leader" and asks nothing of the collector; records flagged `stuck` and `change_not_sent` each show a reason and what to do, in both languages (PA-34).
- [A] `GET /v1/me/entries` passes its interface tests: 120 rows in 3 pages with no gap or repeat; 0 rows of another member in any answer; no item field outside the five listed; refused for the anonymous, upload-credential and switched-off callers.
- [A] After a reinstall on the emulator, My entries lists the member's earlier households from the server (reference, village, date, status), and nothing is written to the phone database by that list.
- [A] `PUT /v1/me/language` passes good, bad and repeat tests and writes one audit entry per change.
- [A] Language, theme and text size each change at once with no restart, persist across a restart, and a form open during the change keeps every answer.
- [A] With the minimum version above the build: on day 0 and day 13 (clock moved) the notice shows its date and Add household works; on day 14, and at once for a minimum marked as damaging data, Add household is disabled with its reason; in every case Sync now still uploads 3 waiting records and an existing draft can be resumed and saved (PA-34).
- [A] A second member on the same phone sees only a count of the first member's unsent records (fixture `two-members-one-phone`).
- [A] My entries with 2,000 records mounts no more than 30 rows at a time.
- [A] Screen checklist for every screen in the UI table: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [A] Both routes are in the route registry and the OpenAPI snapshot, and the contract check passes.
- [F] On the reference phone with 500 records stored, the release build opens to Home in under 3 seconds (median of 10 cold starts).
- [F] On the reference phone with 500 records stored, the self-check screen times the opening of My entries and of a Record view at under 1 second each (engineering default, matching the plan's limit for Add household).
- [A] Home shows the own count as a thank-you line, and the slot for the second button is present and empty until S24 fills it; Home still shows no family's name (PA-37, PA-39).
- [A] With `latest_build` above the build the available notice shows and its button opens the store link; with it equal or absent nothing shows; a dismissed version is not shown again (4 of 4; PA-46).

## Completion conditions

- The minimal Home of S07 is removed, and no second way to count waiting records exists in the code.
- Every Kannada key added here is marked awaiting review in `tools/i18n`.
- The emulator timing of Home with 500 records is recorded as a trend figure.

## Documentation updates

- `docs/architecture/screen-map.md`: confirm the rows of Home, Sync details, Update available or required, My entries, Language, Theme and text size; add the Announcements placeholder note.
- OpenAPI snapshot and generated types (two routes). `docs/data-dictionary.md`: no change (no new column).
- `.claude/rules/ui-i18n.md`: the member-word mapping function is the only place state words are chosen. `.claude/rules/mobile-app.md`: the Settings row registry and the Home slots.
- `docs/FIELD-VERIFICATION.md`: the two [F] rows.

## Handoff

- S19 receives: the Settings registry (App lock, Alert preferences, Sign out rows), the Home reminder slot, the waiting queries its reminders use, and the list of screens that show a named record (My entries list, Record view, Held or returned record).
- S20 receives: the Settings registry (Practice row) and the read models that must never see a practice row.
- S24 adds the Team tab to the tab shell. S25 completes the profile row and adds Profile and Privacy rows. S26 fills the Announcements tab, the unread count and the important-announcement slot, and may reuse the Update screen for its "update the app" case.
- S23 maps both routes to matrix rows. S29 replaces the placeholder store link and fills the latest-build values from the check-in. S38 adds the correction request to the Record view and the final returned wording.
- Stand-ins left: placeholder store link (S29, gate G1); Kannada awaiting review (gate G1); placeholder wording for `server_status` labels (S38, S39).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-16 | Input with stand-in: Kannada written in the session, awaiting a native reader before G1 |
| OQ-22 | Input with stand-in: placeholder store link until the permanent application ID is chosen (before G1) |
| OQ-27 | Closed by the owner (PA-46): store builds only; the "available" mode reads the check-in's latest build |

## Master plan sections implemented

- Part 5: what a sanchalaka sees on Home; screens Home, sync details, update available or required, My entries list and record view, held or returned record, Settings language and theme and text size; navigation rules; five states; record states in the member's words.
- Part 3: SY7, LA1, LA2, EN8 (name), CO11 (first half). Part 6: text scaling and themes as in-app choices.
- Part 8: sign-in expired; old versions rule. Part 11: long lists; what is kept off the phone; app updates. Part 18, Stage 2: "My entries and sync details".

## Progress notes

- [x] 1 Read models and `memberWord`
- [x] 2 Tab shell and update gate
- [x] 3 Home
- [x] 4 Sync details
- [x] 5 My entries list
- [x] 6 Record view, Held or returned record, Change
- [x] 7 Own entries route and section
- [x] 8 Settings shell, Language, Theme and text size, language route
- [x] 9 Update status service and screen
- [ ] 10 Wording, flows and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results of the whole stage: the two routes of the server (package 18-S), the shell, Settings, Home, Sync details and the update status (18-G, 18-H), and My entries with the page of a household and what only the server has (18-E). A<n> counts the [A] criteria from the top, without the two [F] ones between A17 and A18. The commands run in `apps/mobile` with `npx jest`; EN is `src/services/entries`, OWN is `src/services/own-entries`, SE is `src/screens/entries`, UP is `src/services/update-status`, HO is `src/screens/home`, NAV is `src/navigation`. "In Jest" is the app's own pages, engine, services, store, files and sign-in on a phone and a server that are played. The commit is the one on which GitHub ran the whole suites after joining. Before that, on `5830984`, the commit that was joined: the types of the app and of the fault harness, prettier, eslint, the tests of the configuration, the lint rules, the flows and the texts (174 passed), `types:check`, `tools/i18n/check` (712 texts), test-guard, the harness loads, lint-tools, the OpenAPI snapshot, code-scan (186 rules, 0 findings), and the matrix of the pages of this stage (1,296 passed, with all of Resume draft and Saved). A little before it, on the trees of `081f612` and `01d5a17`: every page test and every service that 18-E can reach, 594, 1,035 and 1,685 passed.

- A1 | open | 4 of 4 in Jest: Home's count and that of Sync details equal the rows without a receipt in the file after three saves without a network, a restart, a change and a sync. The flow `home-count` says the same by its own steps on the whole app (`e2e/sync/on-the-app`). It runs with the flows of the sending on the oldest emulator; its result there is open | `NAV/sending EN/pages e2e/sync` | 9bd3503 | 51723242066 | 2026-12-25
- A2 | pass | 1,000 of 1,000 random sequences of 8 acts (saves, changes, sends, restarts, ends of the app while it saves or sends, on a full phone, with eleven ways in which the server, the network or the phone can fail): the waiting count, the list behind it, the oldest time, the own count and the sum of the chips equal the rows that have no receipt which the server signed for bytes that are there | `EN/waiting` | 9bd3503 | 51723242066 | 2026-12-25
- A3 | pass | All 392 meetings of the 7 states with the flags give the word of section 6; each word drawn with its icon in both languages | `EN/member-word src/screens/entries/StateWord` | 9bd3503 | 51723242066 | 2026-12-25
- A4 | pass | The fixture `entries-mixed` in the store's own files, under the app's own pages: 2, 3, 8 and 2 under the chips, and each chip lists exactly those by name; the held one and the one that was held until it was secured stand under Sent with "With your leader", and no other; the draft of 8 days has its sign and its words, the other draft none. The same on an emulator is open: see below | `NAV/entries EN/read EN/record SE` | 9bd3503 | 51723242066 | 2026-12-25
- A5 | pass | The count, the last sync in Indian time as the server signed it, and one row for each household that waits, by its reference; one press starts one run, and during a run the button takes none | `HO/SyncDetails NAV/sending` | 9bd3503 | 51723242066 | 2026-12-25
- A6 | pass | Change opens Review on what was saved; Save writes revision 2, revision 1 is there byte for byte, and the way leads back to the page. In a request Change is off and says "Sending now"; once the receipt is there the button is gone. The store refuses a change of what is sent, whatever a page offers | `NAV/entries SE/Record EN/record src/services/collection/change src/services/record-store/change` | 9bd3503 | 51723242066 | 2026-12-25
- A7 | pass | Without a network the page has the head's name, the village, the reference, when it was saved and the line that all is stored safely, and none of the answers, also where the bytes are still there | `NAV/entries SE/Record EN/record` | 9bd3503 | 51723242066 | 2026-12-25
- A8 | pass | Held: Sent, "With your leader", and no button but Back. `stuck` and `change_not_sent`: the reason and what to do, in both languages; so has one that the leader returned | `SE/Record EN/member-word` | 9bd3503 | 51723242066 | 2026-12-25
- A9 | pass | 46 passed with the language route and the registry: 120 rows in 3 pages with no gap or repeat; none of another member; exactly the five fields; refused for nobody, the upload credential and a member who is switched off; a bad cursor and a bad limit have codes of their own | `uv run pytest tests/sync/test_own_entries.py tests/people/test_language.py tests/core/test_routes.py` in `server` | 9bd3503 | 51723242066 | 2026-12-25
- A10 | open | In Jest, on a new phone with the played server: the number 46 under its heading, the newest of them with reference, village, date and status, and every table of the phone's database is the same before and after the list. On an emulator, after a real reinstall, it is open | `NAV/entries OWN` | 9bd3503 | 51723242066 | 2026-12-25
- A11 | pass | The server's half is with A9: good, bad and repeated, one audit entry for each change. The app's half: a language chosen in Settings is told once, at once or after the next run that reached the server, with a key of its own, and nothing is asked when it was the language before | `src/services/settings NAV/settings`, and A9's | 9bd3503 | 51723242066 | 2026-12-25
- A12 | pass | Each of the three changes every open page at once, stands there after a restart, and the open form keeps every answer. The flow `settings-switch` on the emulator is open | `NAV/settings src/storage/device-prefs` | 9bd3503 | 51723242066 | 2026-12-25
- A13 | pass | On day 0 and day 13 the notice has its date and Add household works; on day 14, and at once for a minimum that marks damage, Add household is off with its reason, on Home and in the list of drafts, and Saved offers no next one; each time Sync now sends 3 of 3 and an open draft is finished and saved. The flow `update-required` on the emulator is open | `NAV/update UP` | 9bd3503 | 51723242066 | 2026-12-25
- A14 | pass | The second member's Home has one line with the number of the first one's households that wait; none of their references anywhere on Home or Sync details | `NAV/sending src/services/local-store` | 9bd3503 | 51723242066 | 2026-12-25
- A15 | pass | Never more than 30 of 2,000 on a page of 680 points, begun, thrown far down, back and to its end, and all that are in sight are there; the list itself holds this from 110 to 1,100 points and for rows of 56 and 120 | `SE/Entries src/design-system/components/structure/Screen` | 9bd3503 | 51723242066 | 2026-12-25
- A16 | open | 71 page states of this stage in 2 languages, 2 themes and 4 sizes (1,136 cells) with every text there, every control named and at least 48 by 48; in a browser nothing cut and nothing too small, see below. The emulator's pictures are open | `src/screens/screens e2e/screens` | 9bd3503 | 51723242066 | 2026-12-25
- A17 | pass | Both routes stand in the registry with the roles and the audit action of each, and in the snapshot; the types of the app are written from it | `tools/openapi/write-snapshot --check`, `tests/core/test_routes.py`, `npm run types:check` | 9bd3503 | 51723242066 | 2026-12-25
- A18 | pass | "Thank you. You have added 42 families." in both languages, and none for nothing; the place of the second button is there and leaves no trace while it is empty; no family's name on Home | `HO/Home NAV/household` | 9bd3503 | 51723242066 | 2026-12-25
- A19 | pass | 4 of 4: told above the build, not at the same build, not without one, not again once gone past; the button opens the link that the server gave, before that the one of the build | `NAV/update UP/decide` | 9bd3503 | 51723242066 | 2026-12-25

What the session saw, in a browser like S04's and not on a phone: 71 page states in ten combinations, 710 pictures (320 by 568 at Normal and at 200 percent in Kannada Light and English Dark; 360 Kannada Dark Large; 411 by 914 Extra large, English Light, and Kannada Dark at 200 percent; and to the end of each page at 360 and 320 points). Those whose words or rows have changed since were looked at again on 320 points. The five points are in this order: right screen; nothing overlapping or hidden; every glyph drawn; main button visible; wording as this stage says.

| Screen | Normal | 200 percent |
| --- | --- | --- |
| Home (38 wait, one, none, a refusal, sending, all sent, needs attention, of others, sign in again, the phone's date, a newer version, needed by a day, too old, loading, unread, offline) | pass, pass, pass, pass, pass | the same. On a small phone what asks something of the member (a new sign-in, the phone's date) fills the page, and the counts are below |
| Sync details (six that wait, the first, kept, all sent, sending, busy, failed, sign in again, the phone's date, loading, unread, offline) | pass, pass, pass, pass, pass | the same |
| Update (available, needed by a day, the day has come, newer records, the store did not open, offline) | pass, pass, pass, pass, pass | the same |
| My entries (one of each kind, narrowed, what only the server has, not asked, unread, loading, offline, nothing yet, too old) | pass, pass, pass, pass, pass | the same. A number that has no room beside its word stands under it |
| The page of a household (on this phone, on its way, sent, trimmed, with the leader, not taken, a change not sent, being changed, the question before a change is given up, not here, unread, loading, offline) | pass, pass, pass, pass, pass | the same. In English Heggadadevanakote goes on on the next line on phones under 396 points, as S14 has noted |
| Announcements (also offline) | pass, pass, pass, pass, pass | the same. On 320 points "My entries" and its Kannada word stand on two lines of the tab bar |
| Settings; Language; Theme and text size (each also offline; the choice was not kept) | pass, pass, pass, pass, pass | the same |
| Resume draft and Saved with an app that is too old | pass, pass, pass, pass, pass | the same |

The look found seven things, each repaired with a test: on Saved the word that the app is too old stood above "Saved on this phone" and pushed it off a small phone; what Home asks of the member stood below the counts, at the edge; "Sending now" in Kannada was broken in two at 200 percent beside its icon; a household on its way still showed how it went the last time; without a network each row named an hour for the next try; Saved, with an app that is too old, had a grey Add next household whose reason was out of sight; and in a chip of My entries 1,204 was cut at 200 percent in Kannada.

110 faults were planted in the shell, Settings, the counts, the pages, My entries, the change of a household and what only the server has, each alone, and all are found. Six were not at first, and each has its test now: what was read for the first member shown to a second one who signs in meanwhile, in two places; an hour of the next try that stood while a run goes on; a member who has left the page of a household and was led into its form; a late page of the server's list shown to the next member; and the thirty rows of a long list, whose tests took the number from the code that they test.

The independent review (wt/review-s18) found seven things, none above severity 3, all repaired with a test before the joining: a slower reading of the list took the place of a newer one; the list named an erased family until its bytes were trimmed; a household that the server had lost was told as refused; a change with nothing changed, over which the app was ended, held its household back; the harness made a form without the own count; the server was asked for its list where nobody sees it; and two texts said more than is known. It goes on after the joining: what it finds since stands on `wt/review-s18` from `16eaebc` on, which merges into the build branch without a conflict, and its own report has the end of it.

A comparison with the base, taken in turns under the same load, found Home drawn again at every answer in the form that lies over it, because it followed the whole state of the form. It follows one word of it now, with a test.

S07's minimal Home, S09's lines on it and S16's stand-ins for both are gone. The households that wait are counted in one place, `WAITS` in `src/storage/member-files.ts`; what a page shows of them comes from `EN`.

Engineering choices made here, each open to change:

The shell and Settings:

- **Tabs.** Back leads from any tab to Home, then out of the app. The second tap of a double tap presses nothing on the page that has come.
- **Places on Home**: the announcement first, then the banner of the reminders, both above everything in every state; the second button under Add household.
- **The update notice** at the start is looked at once in a run of the app, of what the phone has noted. A look that fails lets the member pass.
- **A row of Settings** is a line in a list with its own condition; it is added with its page. The last one opens the self-check and is there in test builds only.
- **A choice** needs no button. One that the phone cannot write counts all the same, says so and offers Try again.
- **The language at the server** is told at once, and else after the next run that ended at the server. It asks for nothing by itself, and one request goes at a time.

Home, Sync details, Update:

- **Home gives no reason** but the two that ask something of the member, a new sign-in and the phone's date. Both stand above the counts until it is done, also while a run goes on. All others stand on Sync details, with Sync now, and are no news during the next run.
- **"Needs attention" on Home** counts what My entries shows under that word: stuck, a change that was left behind, returned by the leader.
- **Sync details names nobody**: a household is there by its reference. What the server answered is told in four groups (no answer, busy, sign in, not taken).
- **What waits in a file that was set aside** is counted everywhere, and Sync details says in one line that it stands in no row. Once those households are sent they leave the file in use, and the number that the server has brings them back into the own count.
- **Everything is read again at the end of a run**, for a run also sends what stands in other files than the one in use.
- **The last sync** is the server's own time, from the newest receipt or a later check-in. The phone's clock is not asked.
- **Without a network** Sync now is off and says that it goes when the network is back, and no hour of a next try is named.
- **The 14 days** are days of the Indian calendar and begin on the day on which the phone first hears of a minimum above its build, by its own clock, or by the newest time of the server where that clock stands behind it (`16eaebc`, from the review after the joining). A minimum that rises again while they run gives no new ones. A clock that is found ahead of the noted day starts them anew.
- **What is said once** at the start: that there is a newer version, that one is needed by a day, and that the day has come. Continue notes it. The date stays on Home until the app is updated.
- **The guard** stops Add household and Start new; Saved then has Done alone, for a button that is off without a reason in sight only confuses. Resume, a change, Save and the sending never ask for it.
- **Records of a newer app** open the Update page with no way past it; S06's fourth message is gone from the encryption gate.
- **A store that does not open** gives its link to read, with places at which the line may end.

My entries, the page of a household, and what only the server has:

- **One page for a household**, `/record/<id>`, is the Record view and also the held or returned record of the screen map. It stands in `app/(app)/(locked)/`, which S19's lock guards. The ID in its address is all that it needs.
- **A form leads back** to where it was begun: Home, My entries or the page of the household. So does one that is closed with Back.
- **Change** waits for a request that the household is in. Whoever has left the page meanwhile is not led into a form, and the change is taken back. One Back from Review leaves a change; where nothing was changed, nothing stays open and the household goes on waiting to be sent.
- **A change is given up** on the page of the household, after a question that names the family (PA-11). It holds the household back as long as it is open, so the page says so, and My entries has it among the drafts.
- **What was said to the notice** can be read and not changed in a change (D9).
- **The answers** are drawn by the version of the form that they were given on, for the day on which they were saved. Where this app cannot draw that version it says so, and offers no Change.
- **An erased family** shows neither a name nor an answer from the moment the phone hears of it, also before its bytes are trimmed.
- **What only the server has** is asked for by a number first: one small question after the first run of the app that reached the server, and once more only where the number may not hold any more. For most members it is 0, and then no list is ever asked for. The list comes in My entries, 100 at a time, is shown 20 at a time, is asked for again after 5 minutes, and stands in memory alone. Its rows open nothing, for the server says no more of them.
- **The chips count what this phone holds.** The rows of the server stand behind the last household of the phone, under their own heading, while no chip or Sent is chosen.
- **The own count** on Home and on Saved is what the phone holds, what waits in a file that was set aside, and what only the server has.
- **The list never erases an empty draft**, as Add household does: the form that was just opened above the list would go. It leaves them out by the same rule.
- **A long list** tells React Native where each of its rows stands. By itself it leaves out what stands above the first row wherever it has not measured one yet, and mounted up to 47 rows after a long throw of the finger.

For later stages:

- **S16**: `status()` does not say until when a busy server is to be left alone, so Sync now can be pressed meanwhile and starts nothing; the page has the reason, and the hour where one is planned. `countStuck()` has no reader in the app any more.
- **S17** (phone): its check-in writes `server_time`, `min_collect_build` and `min_collect_now` as these pages read them, and `released` lets a held household go; both were compared on `15d702c`. The note `sending_on_credential` that outlives a sign-in at a closed gate (repaired there) would keep the banner on Home until then.
- **S19**: `waiting()` and `oldestWaitingAt()` for the reminders; `HOME_SLOTS.banner`, which leads to `/sync-details`; its rows in `SETTINGS_ROWS`. **S20**: its row there. **S24**: `HOME_SLOTS.secondButton`, and a tab in `src/navigation/tabs.tsx`. **S25**: `ProfileRow`. **S26**: `HOME_SLOTS.announcement`, the page Announcements and its unread count, and the words for `member_switched_off`, `frozen`, `phone_replaced` and `phone_lost`, which ask for no sign-in here; `UpdateView` can stand for its "update the app".
- **S29**: writes `latest_build`, `latest_version` and `store_url`, and replaces the placeholder `STORE_URL` in `config/identity.ts`.
- **S19**, too: a change of a saved household that is resumed from the list of drafts, by Add household, opens Review with every answer and asks for no unlock, while the page of the same household does (PA-36). **S38, S39**: the words for what became of a household on the server stand under `record.status.`, and what the member is asked to do under `record.returned_do` and `record.change_not_sent_do`.
- **Native reader (OQ-16)**: 78 new texts are unread, 5 of them on the checks of test builds.

Open, and why:

- **On an emulator**: `home-count` is written, linted and played on the whole app, and runs with the flows of the sending in the job of the oldest Android; its first result there is open (A1). The pictures of the new pages (A16), and a real reinstall (A10), are open too.
- **Three flows of the stage's Tests are not written for an emulator**: `entries-states` (nothing but the server's signatures puts a household into Held, Secured or Trimmed on a phone, and the guard refuses a state without its evidence), `settings-switch`, and `update-required` (it needs a server that raises the minimum, and a clock that is moved). What they were to show is proven in Jest on the whole app (A4, A12, A13).
- **The time of Home with 500 households** on an emulator is not taken yet. `self-check?do=fill-phone` enters them, and `measure-pages` times My entries and the page of a household for FV-S18-02.

Session log (newest first):

- 2026-12-25: built in worktrees by two agents one after the other, joined on S17, and reviewed by an agent that wrote none of it. Gate on 9bd3503.
- 2026-12-22: sign-off review (PA-51, PA-52): grace period starts on the phone; Kannada written in the session.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): the available notice reads only the check-in's latest build; one criterion appended.
- 2026-12-21, planning session, no code: updated for PA-34, PA-36, PA-37, PA-39 (owner's decisions of 2026-12-21): held reads Sent, dated update grace, helper slot, thanks, record unlock. Criteria 4, 8 and 13 rewritten in place; one appended.
