# S50. In-app help and training material

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A member finds short help on six topics inside the app, in Kannada and English, with no network. The three rules every member must hear are shown in the app. Trainers have the written material the plan lists: six video scripts, a one-page picture guide, session outlines and practice-family cards. The administrators' guide exists as a complete outline with its first chapters. Everything in Kannada is marked awaiting review.

**Why.** 5,000 to 10,000 people are trained, most of them by their own taluk leader in 90 minutes (Part 19, Training). If one member in ten needs help at first sign-in, 10,000 members mean a thousand calls (Part 19, Support). The administrators' guide in Kannada is one of the documents handed over with the system (Part 20).

Requirement codes delivered here: none; supports the training of Part 19 and the hand-over documents of Part 20.

## Scope

**In scope.**

- The Help screen and the Help topic view: six topics as text and stills, about 1 MB in all, with no video inside the app.
- The three rules (sync every evening, keep the paper tally, never share your sign-in): at the top of Help, and after Finish practice.
- The row in Help that opens Practice, and the Help row in Settings.
- The help "?" on each form step (S12's step header) opens the matching topic, with no audio (PA-39).
- The stills: made from the screenshot matrix with synthetic families, in both languages, under a size budget checked in CI.
- Training documents in `docs/training/`: six video scripts, the one-page picture guide, session outlines for the three levels of trainee, practice-family cards, the trial protocol.
- The administrators' guide in `docs/guides/`: every chapter of the outline, and English drafts of the chapters whose features exist.

**Out of scope.**

- Recording the videos, printing, running sessions, and writing the guide and material in final Kannada: people's work, entered as [F] rows for gate G2.
- Practice mode itself: S20. Privacy notice and about: S25. The first usability trial: S21; the second: S54.
- The support process (who staffs each line, how a call is passed on): S46.
- Store listing wording: S54. The administrators' guide chapters on announcements and the Forms area: S55, S56.
- A wording editor for the data team: X04. Video or audio inside the app: never in this release; voice announcements are dropped altogether (PA-31).

## Dependencies and inputs

**Earlier stages.**

- [S20](S20-practice-mode.md): the Practice screen, its Finish state where the three rules are added, the practice flow and banner used for stills and shot lists.
- [S21](S21-upgrade-speed-phase2-acceptance.md): the download-size job, the screenshot matrix at three window sizes, the findings of the first usability trial, the protocol format in `docs/test-records/`.
- [S28](S28-team-tab-organisations-viewing-switch.md): the Team screens that the leaders' session outline and the administrators' guide describe.
- [S39](S39-withdrawals-erasure-family-requests.md): the families' requests (topic 5); through it S38's correction request (topic 4) and S33's approvals.

Reached through those (TESTED before this stage starts; not extra dependencies): S04 (card, list row, screenshot harness), S05 and S24 to S27 (sign-in, invitation, onboarding, lost phone, ask to leave), S12 to S15 (the collection flow), S18 (the Settings row registry, Home, Sync details, My entries), S19 (reminders, sign-out wording, the screenshot rule).


**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| A native Kannada writer and reader (OQ-16) | Kannada written in the session, marked awaiting review in `tools/i18n` and at the top of each document |
| Trainers named by the committee, and one group of real members | The trial protocol and the session outlines, ready to run |
| Someone to record the six videos; a printer | Scripts with shot lists; print-ready files |
| The app's name and logo (D17) | Placeholders; one command makes the stills again |
| The final form (D4) | Stills and scripts made from form version 1 |
| The committee's support people and how to reach them | Help says to ask the taluk or hobli leader first; no number is bundled |
| A place to sync named in each taluk, such as a taluk meeting or a sangha office with Wi-Fi (Part 8, "a sync point"; committee; FIELD-VERIFICATION IN-G1-11 and IN-G2-10) | A blank line in the picture guide and the sanchalaka outline, filled in for each taluk by its trainer |

## Read first

- [screen-map.md](../architecture/screen-map.md): Settings (Help, Practice). [design-system.md](../architecture/design-system.md): sections 2 to 5, 8, 10.
- [system-overview.md](../architecture/system-overview.md): sections 2 and 3 (language rules, the glossary, the review sheet).
- [security.md](../architecture/security.md): section 5 (Help and practice are exempt from screenshot blocking) and section 6 (PE8).
- [release-and-operations.md](../architecture/release-and-operations.md): sections 2 (size limit) and 11 (what is handed over).
- Master plan Parts 12 and 19, read whole. `.claude/rules/ui-i18n.md`, `mobile-app.md`, `privacy-and-data.md`, `planning-docs.md`.

## Implementation activities

1. **Help content model.** `apps/mobile/src/services/help/topics.ts`: six topics, each an ID, a title key and ordered steps; a step is a text key and an optional still ID. The file holds keys only; the words are in the two language files under `help.*`.
2. **Write the six topics**, Kannada first, in everyday spoken words and the glossary's terms, then English. Content is the table under UI and UX. Each topic is at most 8 steps; each step is one or two short sentences.
3. **Stills.** `tools/help-stills/` picks named images from the screenshot matrix (Light theme, Normal size, each language), crops and shrinks them to 360 wide and at most 40 KB each, and writes them to `apps/mobile/assets/help/<language>/` with `stills.json`: still ID, source screen, language, fixture. At most 12 stills per language (engineering default). `check-size` fails CI when the folder is over 1,048,576 bytes or holds a video file.
4. **Help screens.** `screens/settings/help/`: Help (the three rules, six topic rows, a Practice row, a "Who to ask" line) and Help topic (numbered steps, each still with a spoken description). Add the Help row to the Settings registry. Everything is bundled; the screens make no request.
5. **The three rules card.** One composition of the card and list-row components with three fixed keys, shown at the top of Help and in the Finish state of the Practice screen.
6. **Video scripts.** `docs/training/videos/01-install-sign-in.md` to `06-lost-phone.md`, one per Help topic. Each has: purpose; a shot list (screen, action, practice or real mode); narration in Kannada with English beside it, for 2 to 3 minutes; a closing line with the rule it teaches. Collection is always shot in practice mode with a practice-family card.
7. **Picture guide.** `docs/training/picture-guide/`: one A4 page per language, at most 8 panels, each a still and a caption, the three rules along the bottom, as one HTML file that prints to a page. Beside "sync every evening" it names the taluk's place to sync, a taluk meeting or a sangha office with Wi-Fi (Part 8, "a sync point"), as a line the trainer fills in for each taluk.
8. **Session outlines and cards.** `docs/training/sessions.md`: master trainers (one day, hands on), admins and taluk leaders (half a day, on their own phones), sanchalakas (90 minutes: install, sign in, enrol two practice families, sync, what to do if the phone is lost), each with minutes per block, what the trainer shows, what each trainee does, and a tick list ending in the three rules. The sanchalaka outline names, beside "sync every evening", the taluk's place to sync (a taluk meeting or a sangha office with Wi-Fi; Part 8, "a sync point"), filled in by the trainer for the taluk. `docs/training/practice-cards/`: 20 make-believe families from the synthetic generator, print-ready.
9. **Administrators' guide.** `docs/guides/administrators-guide.md`: one chapter for each of the 13 jobs in Part 12's table "Where each job is done", then "What needs the technical team", the guard rails, and the three support lines. Each chapter says who does the job, where it is in the app (the screen map's path), the steps, and what can be undone. Chapters whose stage is TESTED are written in English; the others carry their heading, their owning stage and "to be written".
10. **Trial protocol.** `docs/training/trial-protocol.md`: one sanchalaka session with one group, led from the outline by a taluk leader or trainer, with an observer's sheet (participant number, steps done, where help was needed, minutes).
11. **Checks.** `tools/training/check` reads the documents and fails on a missing section, a missing language, a picture guide or sanchalaka outline without the place-to-sync line, a narration out of range, a card with a number not of the synthetic form, or a guide chapter missing from the 13.
12. **Wording, flows and documents.** Keys in both files; Maestro and screenshot flows; the documents under Documentation updates.

## Files and modules

- `apps/mobile/src/services/help/`, `screens/settings/help/`, the rules card in `screens/practice/` and `screens/settings/help/`.
- `apps/mobile/assets/help/en/`, `kn/`, `stills.json`; `apps/mobile/src/i18n/en.json`, `kn.json`.
- `tools/help-stills/`, `tools/training/`; Maestro flows `help-offline`, `help-to-practice`.
- `docs/training/` (videos, picture-guide, sessions, practice-cards, trial-protocol, a README index), `docs/guides/administrators-guide.md`.

## Database changes

None. No server table and no phone table changes; the phone schema version is unchanged.

## API changes

None. Help is bundled and makes no request.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Help | Profile row on Home, then the Help row | None needed: bundled | Not applicable | Works | Not applicable |
| + Help topic | A topic row in Help | Shape of a still until it draws | Not applicable | Works | A still that cannot draw shows its description in its place |
| Practice, Finish state (S20) | Finish practice | As S20 | As S20 | Works | As S20 |

Success states do not apply: these screens only inform.

| # | Topic | Must say |
| --- | --- | --- |
| 1 | Install and sign in | Your leader shares the invitation link. Install from the store, choose the language, enter your own number, type the code, set a PIN only if your phone has no screen lock (PA-36). "This number is not invited": ask your leader. A helper added by a sanchalaka can sign in after a leader approves; the person who added you sees when (PA-53). |
| 2 | Enrol a family | Add household; say where you are meeting the family; read the notice aloud; confirm the place (a hamlet that is missing: choose its main village); household; how many people; one card per person (PA-52), checking the answers already filled in; review; Save; give the family the reference; Add next household (PA-39). |
| 3 | Unsent records and sync | Home shows how many families are not yet sent; Sync now; the four words Draft, On this phone, Sent, Needs attention ("Sent, with your leader" needs nothing from you, PA-34); reminders after 24 and 48 hours; removing the app or clearing its data destroys unsent families. |
| 4 | Mistakes and corrections | Before a family is sent: Change. After: ask for a correction from the record. A family entered by mistake: the correction kind for a record that should not exist. An unfinished form can be discarded. After sending, a family is finished (OQ-29, option A, PA-39): a person found later is entered as a new entry; a wrong village: ask the leader, who withdraws the record so the household can be entered again. |
| 5 | The notice and consent | Read the notice in Kannada first; the two answers; if the family says no, nothing about it is kept; who is answering; a family can later ask to correct or erase its details: tell your leader. |
| 6 | A lost phone | Tell your leader at once; the leader marks the phone lost; unsent families on it are lost; visit them again from the paper tally; sign in on the new phone with a code. |

- **Step help.** The "?" on each form step opens one topic at its step (engineering default): the meeting-place and consent screens open topic 5; Place, Household questions, Members list and Review open topic 2 at the matching step. Back returns to the form step unchanged. Text and stills only.
- **Help** has no search, because there are six rows. The Practice row opens the Practice screen of S20; topics 2 and 5 end with the same row.
- **Who to ask:** "Ask your taluk or hobli leader first." No name and no number is shown.
- **Stills** sit on a card with a border, scale with the screen width, and are the same Light-theme pictures in both themes. Every step makes sense without its still.
- Wording keys under `help.*` and `rules.*`. The three rules use one set of keys everywhere.

## Security and privacy

- Enforce: stills, cards and shot lists use synthetic families only. `stills.json` names the fixture of every still, and CI fails on a still that is not listed. No picture from a member's phone goes into any material.
- Videos of collection are shot in practice mode, so the practice banner is in every such shot and no real record screen needs recording.
- No phone number of any person appears in Help or in the documents, and never an owner's or super admin's (PE8).
- Help and Help topic are not screenshot-protected (security.md section 5). The record screens stay protected.
- Help says plainly that removing the app destroys unsent families, and that a code, a PIN or a sign-in is never shared.
- Training documents hold no secret, no server address and no stand-in code. Trial notes carry participant numbers, never names, photographs or recordings.
- Never log: anything from Help beyond the screen name.

## Tests

- **Unit (Jest).** Every topic has a title and 2 to 8 steps; every key exists in both files; every still ID resolves to a file in both languages and has a description key; the rules card uses the three fixed keys.
- **Component.** Help and Help topic: states that apply, spoken names in reading order, targets, the description shown when a still fails.
- **Screenshot matrix.** Help, the six topics, the Practice Finish state: 2 languages, 2 themes, 3 sizes and 200 percent, at the three window sizes of S21.
- **Maestro, emulator and iPhone simulator.** `help-offline` (aeroplane mode from a cold start: Help and each topic in both languages, then the same with network on and a request counter); `help-to-practice`; a language switch with a topic open.
- **Budget.** `check-size` on the help folder; an asset scan for video file types; S21's download-size job.
- **Documents.** `tools/training/check` on the scripts, the picture guide, the outlines, the cards and the guide; a scan of Help keys and documents for runs of ten digits.
- **Tier 2.** The secure window flag is absent on Help and Help topic and present on Record view straight after.
- Fixtures: `practice-family-5` (S20), `entries-mixed` (S18) for the stills of Home, Sync details and My entries.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A still is missing or cannot draw | Its description shows in its place; the steps still read in order |
| A pictured screen changes later | The stills are made again by one command; the rule is in `.claude/rules/ui-i18n.md` |
| A Kannada sentence is wrong or unclear | The words are keys, so the fix is one line in the language file; it goes out with the next store build (PA-46) |
| A member opens Help on the first day with no network | Everything is bundled; nothing is fetched |
| A trainer has no screen or no power | The picture guide and the session outline need neither |
| Text at the largest size pushes a still off the screen | The topic scrolls; nothing is clipped or cut with dots |
| A feature that Help describes is deferred or not yet built | Its sentences are taken out with it and listed in Progress notes |
| The form changes at the freeze (D4) | Stills, cards and shot lists are made again from the new version |

## Acceptance criteria

- [A] The six topics exist in both languages, each with a title and 2 to 8 steps, with 0 keys missing from either file and 0 raw keys on screen.
- [A] In aeroplane mode from a cold start, Help and all 6 topics open in both languages and every still draws (12 of 12 topic views).
- [A] With the network on, opening Help and all 6 topics makes 0 requests.
- [A] The help folder is 1,048,576 bytes or less, the app bundle holds 0 video files, and the download size stays 40 MB or less for each ARM target.
- [A] Every still is in `stills.json` with its source screen, language and a synthetic fixture, and has a description in both languages; 0 stills are unlisted.
- [A] The three rules show at the top of Help and in the Finish state of Practice, from the same three keys, each with an icon and words, in both languages.
- [A] The Practice row in Help opens the Practice screen, and Start practice shows the banner (`help-to-practice`).
- [A] With a topic open, a language change redraws it in the other language with that language's stills.
- [A] When a still is made to fail, its description shows and the steps stay in order.
- [A] On S29's stand-in production-variant build on the CI emulator (PA-49), the secure flag is absent on Help and Help topic and present on Record view straight after.
- [A] A scan of the Help keys and the training documents finds 0 runs of ten digits, apart from the synthetic-form numbers on the practice cards.
- [A] Screen checklist for Help, Help topic and the Practice Finish state: the states that apply; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped in the screenshot matrix; every control and still named for screen readers; every target at least 48 by 48; works offline as the screen map says.
- [A] The six video scripts pass the check: purpose, shot list, narration in both languages, an English narration of 250 to 400 words, a closing rule, and the awaiting-review mark (6 of 6).
- [A] The picture guide has at most 8 panels in each language, each a listed still with a caption, and the three rules with the place-to-sync line beside "sync every evening".
- [A] The session outlines cover the 3 levels of Part 19; the sanchalaka outline adds up to 90 minutes, has its 5 blocks and the place-to-sync line beside "sync every evening"; there are 20 practice cards, every number on them of the synthetic form.
- [A] The administrators' guide has a chapter for each of the 13 jobs of Part 12, plus the technical-team list, the guard rails and the support lines; every chapter names who and where; every chapter not yet written names its owning stage.
- [F] The training is tried on one group of at least 10 real members in one 90-minute session, led by a taluk leader or trainer and not by the developer; at least 9 in 10 enrol two practice families and open Help unaided; every problem is listed with a severity.
- [F] A native reader has checked every Help key, the six narrations, the picture guide and the session outlines; `tools/i18n` shows 0 Help keys awaiting review.
- [F] The six videos are recorded from the scripts, each 2 to 3 minutes long, with the practice banner in every collection shot and no real family on screen.
- [F] The picture guide prints on one A4 page in each language, and a trainer confirms every caption can be read at arm's length.
- [F] The administrators' guide chapters present at this stage exist in Kannada, written by a native writer from the English.
- [F] By ear, TalkBack reads a Help topic's steps and still descriptions in order, in Kannada.
- [F] On the reference phone, Help and a topic with stills each open in under 1 second (engineering default).
- [A] On each of the 6 form screens that carry it, the help "?" opens the topic and step named under UI and UX with the network off, and Back returns to the same form step with every answer kept; no audio file exists in the help folder (PA-39).

## Completion conditions

- Every sentence of Help describes something the build contains.
- The three rules are worded once, in the language files; the documents repeat those words and the check compares them.
- Every Kannada key and document is marked awaiting review. No still, card or script was made from a real record.

## Documentation updates

- `docs/architecture/screen-map.md`: confirm the Help row; add the Help topic row; note the rules in the Practice Finish state.
- `.claude/rules/ui-i18n.md`: help words are keys; stills are made again when a pictured screen changes; the three rules have one set of keys.
- `docs/training/README.md`: an index of the material, what is awaiting review, and what people still have to produce.
- `docs/FIELD-VERIFICATION.md`: the seven [F] rows. OpenAPI snapshot and data dictionary: no change.

## Handoff

- S52 scans the new screens and assets with everything else.
- S54 takes "trainers ready" and the trial's result into the go-live checklist, and uses Help in the second usability round.
- S55 and S56 each add their chapter to the administrators' guide (announcements; the Forms area). S57 checks Help with VoiceOver.
- People receive: scripts to record, files to print, outlines to teach from, the trial protocol, and English chapters to put into Kannada.
- Stand-ins left: Kannada awaiting review, placeholder name and logo in the stills, videos not recorded, the guide not yet in Kannada (all gate G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-16 | Input with stand-in: all Kannada here is awaiting a native reader, needed before G2 |
| D17 | Input with stand-in: placeholder name and logo in stills and documents; owner decision before gate G2 |
| D4 | Default adopted: stills, cards and scripts follow form version 1 and are made again after the freeze |
| OQ-21 | Default adopted: topic 4 says an unfinished form can be discarded |
| OQ-25 | Default adopted: topic 4 names the correction kind for a record that should not exist |
| OQ-29 | Answered with option A (PA-39): topic 4 says a sent family is finished and a person found later is a new entry |
| OQ-26 | Default adopted: topic 2 repeats the helper text for a missing hamlet |

## Master plan sections implemented

- Part 19, Training: the material (six Kannada videos of two to three minutes, a one-page picture guide, help inside the app), its six topics, the three rules, the three levels of session. Support: the first line is the member's own leader.
- Part 18, Stage 5: Implements "Training material in Kannada ... help inside the app"; Accepted when "The training has been tried on one group of real members".
- Part 20: the administrators' guide in Kannada, among the documents handed over. Part 12: the jobs the guide covers.
- Part 8: what training must say (sync every evening, the paper tally, removing the app destroys unsent records); "a sync point": the taluk's named place to sync in the picture guide and the sanchalaka outline.
- Part 5: Settings, help. Part 6: Kannada first, in everyday words, not machine translated.

## Progress notes

- [ ] 1 Help content model
- [ ] 2 The six topics written
- [ ] 3 Stills and the size budget
- [ ] 4 Help screens
- [ ] 5 The three rules card
- [ ] 6 Video scripts
- [ ] 7 Picture guide
- [ ] 8 Session outlines and cards
- [ ] 9 Administrators' guide
- [ ] 10 Trial protocol
- [ ] 11 Checks
- [ ] 12 Wording, flows and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): topic 1 says a helper waits for a leader's approval.
- 2026-12-22: sign-off review (PA-52): training topic 2 says one card per person.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): a Help wording fix goes out with the next store build.
- 2026-12-21, planning session, no code: updated for PA-34, PA-36, PA-39 (owner's decisions of 2026-12-21): help "?" on each form step; new flow in topic 2; OQ-29 option A. One criterion appended.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: no audio in the app in this release; voice announcements dropped altogether (PA-31).
