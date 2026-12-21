# S13. Drafts, crash safety, consent and resume

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Step 1 is the consent notice from the form definition, with its two answers, and every saved household carries its consent record. A family that does not agree leaves nothing on the phone but one added to a count for its village. Every answer of an unfinished form is on storage the moment it is given, so a crash, a call or a dead battery loses at most the answer being typed. A draft reopens where it stopped, can be resumed from a list, is highlighted after 7 days, is never removed by the app, and can be discarded only by its own collector after a confirmation.

**Why.** CO5: a draft is saved at every step and reopens after a crash or restart. Part 7: "Every answer is written to the phone's storage as it is given." Part 9 requires the notice read aloud and a consent record with each household. PA-11 and PA-12 settle discard and the decline step.

Requirement codes delivered here: CO5; CO3 (the consent step, which completes the five steps with S12 and S14).

## Scope

**In scope.**
- The Consent notice screen, drawn from the form version's notice text and version, Kannada first, with the two answers: agrees to be counted; agrees to be contacted about schemes.
- The consent record in the saved bytes, in byte format 1's shape fixed by S06: time and notice version in the `consent` block; the two answers and the adult who answered as answers under their codes; the collector as `member_id`. A guard that refuses Save without it. The respondent, an adult (S12), is recorded as consenting for each member under 18 as their parent or guardian (master plan Part 9, "Children"); whether an adult who is not a child's parent or guardian may do so is for the lawyer (D3).
- The decline path: Family declined: confirm the village, with the remembered village and Change; only a village ID and a count are stored (PA-12, OQ-11).
- The draft write rule: one exclusive transaction per answer; typed text written when the field is left and after a 1-second pause in typing (engineering default).
- Resume: a draft reopens at its step and question, on its own form version.
- The Resume draft screen, and the rule when Add household is tapped with a draft open: offer Resume or Start new.
- The 7-day rule: a draft unchanged for 7 days is highlighted. The app never removes a draft by itself.
- Discard: the collector may discard their own unfinished draft after a confirmation that names the family; it is then erased. Never offered for a saved record (PA-11, OQ-21).
- Storage full during a form: a failed write leaves the draft intact and says so.
- The crash and kill proofs at every step.

**Out of scope.**
- The household, member and review screens: S12 (TESTED before this stage starts). The place picker used by Change on the decline screen: S14; until then S07's fixed list.
- Sending the declined count at check-in and storing it on the server: S17. It is shown on no screen.
- Drafts in My entries: S18. The change draft of a saved record: S16. Returning to the same step after the app lock, and the sign-out count of drafts: S19.
- Practice forms, which touch neither drafts nor the count: S20. The free-space check before a form opens: S07 (TESTED before this stage starts).
- The lawyer's view on one adult answering and on children's details (D3): an input before G1.

## Dependencies and inputs

**Earlier stages.**
- [S12](S12-household-member-entry-review.md): the collection flow (`open`, `answer`, the step frame), "Who is answering", Review and Save, `lastPlace()`, the six screens this stage's drafts reopen.

Reached through it, not direct dependencies: S04 (dialog, warning button, banner, list row), S06 (the record store, the `draft` table, the one serialised writer, the migration runner, storage as an interface), S07 (Save, the fixed consent screen this stage replaces, the fixed place list), S09 (tier 1 harness, self-check screen), S10 (the notice text and version, `count_question` and `contact_question`), S11 (`usableVersion`).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Notice wording reviewed by the lawyer (D3); kept short, the aim about 60 Kannada words, the wording still the lawyer's (PA-39); it names every purpose, including analysis, statistics and exports to the organisation's authorised officials on secured computers (PA-43, OQ-37) | Notice version 1, placeholder text from S10, of 60 Kannada words or fewer |
| A native reader for the notice and the new screens (OQ-16) | Session-written Kannada, marked awaiting review |
| A physical phone for the power-loss check | Forced stops on the CI emulator; the [F] row waits |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 1, 2, 3, 8 and 9. [data-model.md](../architecture/data-model.md) section 8.
- [security.md](../architecture/security.md) section 5. [screen-map.md](../architecture/screen-map.md): Collection.
- [design-system.md](../architecture/design-system.md) sections 4, 5, 7 and 10. [system-overview.md](../architecture/system-overview.md) section 3 (the notice shows Kannada first).
- `docs/plan-amendments.md`: PA-11, PA-12, PA-22. `docs/OPEN-QUESTIONS.md`: OQ-11, OQ-21.
- `.claude/rules/forms-collection.md`, `offline-sync.md`, `privacy-and-data.md`, `ui-i18n.md`.
- Master plan Part 7 (step 1; the decline rule; drafts), Part 8 (failure cases) and Part 9 (notice; consent record).

## Implementation activities

1. **Phone migration** through the S06 runner: the one draft column and `declined_tally` below.
2. **Draft write rule.** In the record store, S06's `putAnswer` is extended rather than joined by a second write path: one exclusive transaction stores the answer, the position and `updated_at`. The flow calls it on every tap, when a text field is left, and 1 second after the last key. A failed write changes nothing and returns a typed error.
3. **Resume.** S06's `getDraft(id)` gains the position, and the flow restores answers, persons, step and question, and the draft's own form version, whatever version is current.
4. **Consent notice.** Replace S07's fixed screen; S07's "Where are you meeting this family?" screen stays before it, as the first question of the household (PA-39). Read the notice from the draft's form version. No audio: the notice is read aloud by the collector (PA-31, PA-39). The first answer is stamped with the phone's clock time. The second question is asked only after a yes to the first.
5. **Consent record and guard.** In byte format 1's shape (S06), which is never converted: the `consent` block holds `at` (the time of the first answer) and `notice_version`; the two answers are household answers under `consent_count` and `consent_contact`; the adult who answered is the answer `respondent` (the person ID from "Who is answering", S12); the collector is the record's `member_id`. Save is refused with `consent_missing` when `consent_count` is not `yes` or `consent.notice_version` is absent. The respondent is recorded as consenting, as parent or guardian, for every member under 18 of the household (Part 9, "Children"); no per-child mark is stored, and the data dictionary says so. If the lawyer asks for one (D3), it becomes a question in a later form version.
6. **Decline.** The screen Family declined: confirm the village. On Confirm, one transaction adds one to `declined_tally` for the village and deletes the draft row. The same path runs when the first answer is changed to no later in the form.
7. **Resume draft screen and the Add household rule.** With no unfinished draft, Add household opens a new form. With one or more, it opens Resume draft: the drafts, newest first, each with Resume; and Start new.
8. **Seven-day rule.** `isOld(draft, now)`: true when `updated_at` is 7 days old or more. Resume draft shows the highlight; S18 uses the same function.
9. **Discard.** On Resume draft, each first draft has Discard. The dialog names the family (the head's name if typed, otherwise the village and the start time). Confirm deletes the draft row in one transaction with `secure_delete` on. The store refuses to discard a draft whose record has a saved revision.
10. **Storage full.** Map the store's write failure to the error state of the form screens.
11. **Server columns.** Add `household.consent_at` and `household.consent_notice_version` and their projector mapping (S08 maps `consent_count`, `consent_contact`, `respondent` and `member_id` already).
12. **Kill and fault flows, wording, documents.**

## Files and modules

- `apps/mobile/src/services/record-store/`: `draft-write.ts`, `draft-resume.ts`, `draft-discard.ts`, `declined-tally.ts`, `draft-age.ts`, tests. `apps/mobile/src/storage/migrations/`.
- `apps/mobile/src/services/collection/`: `consent.ts` (the block and the guard), changes to `flow.ts`.
- `apps/mobile/src/screens/collection/`: `consent-notice`, `family-declined`, `resume-draft`; S07's fixed consent screen removed.
- `apps/mobile/src/i18n/en.json`, `kn.json`. Maestro flows `kill-each-step`, `decline`, `resume-or-new`, `discard`, `storage-full-mid-form`, `call-interrupt`.
- `server/app/modules/sync/` (projector mapping), `server/migrations/`, `server/tests/sync/`.

## Database changes

**Phone**, in the member's database, through the S06 runner (phone schema version plus one). Additive only.

| Table | Columns | Rules |
| --- | --- | --- |
| `draft` (S06) | Added: `position` text (JSON: step, person, question code), which replaces S06's coarser `step` for resuming; `step` stays and is kept in step. S06's `created_at` is when the draft was started and its `updated_at` is the 7-day clock; no new time columns. | A draft row is deleted only by Save (closed in the Save transaction), by a confirmed discard, or by a confirmed decline |
| `declined_tally` | `village_id` text, primary key; `count` integer, 0 or more; `changed_at` text | The count only rises. No name, number, time of visit or household ID is kept. |

**Server.** No new table. `household.consent_at` (timestamp with zone, the phone's time of the answer) and `household.consent_notice_version` (integer), both nullable and filled by the projector, beside the existing `consent_contact`, `respondent_person_id` and `collected_by`. The data dictionary is updated in the same commit.

## API changes

None. The declined count travels in the check-in built by S17.

## UI and UX

All three screens work fully offline (W).

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Consent notice | Where are you meeting this family? (step 1 of 5) | Shape of the text | Not applicable | Works | "Could not keep this answer. Nothing is lost." with Try again | Moves to step 2 |
| Family declined: confirm the village | A no on the Consent notice | Shape | No remembered village: asks to choose one | Works | "Could not note this. Try again." | Short notice "Noted. Nothing about this family was kept.", then Home |
| Resume draft | Add household with a draft open; a draft in My entries (S18) | Shape of rows | Not shown when there is no draft | Works | "Could not read the drafts. Nothing is lost." with Try again | Opens the form at its step |

- **Consent notice.** The Kannada text always comes first; the English text follows when the app is in English. The notice version is shown in small text. Two questions as Yes and No choice rows, nothing selected in advance. No typing.
- **Family declined.** One sentence: nothing about this family will be kept. The village line with Change. Main button Confirm; Back returns to the notice with nothing changed.
- **Resume draft.** Each row: the head's name if typed, otherwise "No name yet"; the village; when it was last changed; "Step 3 of 5". A row 7 days old or more carries the waiting icon and the words "Started over a week ago". Main button Start new.
- **Discard dialog.** "Discard the unfinished form for {name}? This cannot be undone." A warning button, Discard, and Keep. It is opened from Resume draft (and, from S15, by "the same family" on Possible duplicate), never by leaving a form and never for a saved record.
- **Phone full.** "This phone is full. Your earlier answers are safe. Free some space and try again."
- Wording keys added under `consent.*`, `declined.*`, `drafts.*`. The notice text itself comes from the definition, not from the language files.

## Security and privacy

- A family that declines leaves no name, number, answer or ID on the phone. The draft row is deleted with `secure_delete` on, so its freed pages are overwritten (engineering default).
- The declined count is a village ID and a number. It is shown on no screen and never logged.
- No record can be saved without the consent record. The guard is in the flow and is tested.
- The app never removes a draft by itself: no timer, no clean-up, no sign-out or PIN reset touches one (security.md section 5).
- Discard needs the member's own unlocked session on their own database. A second member on the phone cannot see or discard it.
- Nothing from a draft is logged or reported. A failure reports the screen and an error code.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Draft writes | Jest property test on the record store with the storage interface: random answers with a stop injected between any two transactions, 1,000 sequences | The reopened draft equals every committed answer, in every sequence |
| Kill at each step | Tier 2, Maestro with a forced stop: `family-of-five`, 5 steps, 20 kills each | 100 of 100 reopen with every answer but the one being typed, at the same step |
| Call interruption | Maestro `call-interrupt`: app sent to the background and stopped | The draft reopens at its question |
| Resume on its version | Jest and Maestro | A draft begun on version 1 resumes on version 1 after version 2 has started |
| Consent record | Jest against S06's schema and vectors; tier 1 harness to the real server | The bytes hold `consent.at`, `consent.notice_version`, the answers `consent_count`, `consent_contact` and `respondent`, and `member_id`, and pass S06's schema; the register row holds contact, respondent, collector, time and notice version |
| Consent guard | Jest | Save without a yes, or without a notice version, is refused with `consent_missing` |
| Decline | Maestro `decline`, then the self-check screen's database search | Count for the village plus one; no draft row; 0 hits for the marker name typed before the answer was changed to no |
| Decline atomicity | Jest, stop injected inside the transaction | Either the count rose and the draft is gone, or neither |
| Resume or new | Maestro `resume-or-new` | With 2 drafts, Add household lists both; Start new makes a third; Resume opens the chosen one |
| Seven days | Jest with an injected clock | 6 days 23 hours: not old; 7 days: old. No draft is removed at 7, 30 or 365 days |
| Discard | Jest and Maestro `discard` | The dialog names the family; the row is gone; a draft with a saved revision is refused |
| Storage full | Jest with a failing storage interface; tier 2 `storage-full-mid-form` | The message shows; the draft equals its state before the failed write |
| Screenshot matrix | Emulator | Three screens and the dialog in 2 languages, 2 themes, 3 sizes and 200 percent |

Fixtures: `family-of-five`, `two-drafts-one-old`, `draft-with-revision`, from `tools/synthetic/` with fixed seeds.

## Failure scenarios

| What goes wrong | What the app does |
| --- | --- |
| The app crashes or is killed during a form | The draft reopens with every answer but the one being typed |
| A phone call arrives, or the battery dies | The same: answers are on storage, not in memory |
| The app crashes during Save | The Save transaction completed or did not. The member sees the saved record or the draft, never half of one, and never both. |
| The phone is full | The write fails cleanly, the draft is intact, and the screen says so |
| The family stops part-way | The collector leaves; the draft stays. Later they resume it or discard it. |
| The family changes its mind to no during the form | The decline screen; on Confirm the draft is erased and the count rises |
| The phone's clock is wrong | The 7-day highlight may come early or late. Nothing is removed either way. The server stamps its own time on arrival. |
| A new form version or notice starts while a draft is open | The draft finishes on its own version and notice |
| The member signs out, or another member signs in | Drafts stay in their owner's database, untouched |
| Discard is tapped by mistake | Keep is the safe button; nothing happens without the second tap |

## Acceptance criteria

- [A] Killing the app 20 times at each of the five steps of a five-member household never loses more than the answer being typed: 100 of 100.
- [A] In 1,000 random sequences of answers and injected stops, the reopened draft equals every committed answer.
- [A] A reopened draft returns to the same step and question, on the form version it started with.
- [A] Every saved record's bytes hold the consent record in byte format 1's shape (`consent.at`, `consent.notice_version`, the answers `consent_count`, `consent_contact` and `respondent`, and `member_id`), pass S06's schema, and the register row built from them holds the same values.
- [A] Save without a yes to being counted, or without a notice version, is refused with `consent_missing`.
- [A] After a decline, the count for the remembered village is one higher, no draft row exists, and a search of every text column of the phone database finds 0 hits for the family's marker values.
- [A] With no remembered village, the decline screen requires a village before Confirm.
- [A] A stop injected inside the decline transaction leaves either both changes or neither.
- [A] With a draft open, Add household offers Resume and Start new; with none it opens a new form directly.
- [A] A draft unchanged for 7 days is highlighted; no draft is removed by the app at 7, 30 or 365 days.
- [A] Discard shows a dialog naming the family, erases the draft on the second tap, and is refused for a draft whose record has a saved revision.
- [A] A failed write under full storage shows the message and leaves the draft byte for byte as it was.
- [A] The Consent notice shows the Kannada text first in both app languages, and the notice version it shows equals the one in the saved bytes.
- [A] Screen checklist for Consent notice, Family declined: confirm the village and Resume draft: five states where they apply; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; all work with the network off.
- [F] On a physical phone, power is cut (battery removed or a forced power-off) 5 times during a form; each time the draft reopens with every answer but the one being typed.
- [A] A household with two members under 18 is saved with one consent record given by its adult respondent, and the data dictionary entry for `consent_count` states that the respondent is recorded as consenting, as parent or guardian, for every member under 18 of that household (Part 9, "Children").
- [A] The notice text used in tests has 60 Kannada words or fewer, and the Consent notice screen has no audio or recording control (PA-39, PA-31).

## Completion conditions

- S07's fixed consent screen is removed. No code path deletes a draft except Save, a confirmed discard and a confirmed decline; a code search for draft deletes is recorded in Progress notes.
- The kill suite is in the nightly tier 2 run.
- Every Kannada key added here is marked awaiting review.

## Documentation updates

- `docs/data-dictionary.md`: the phone column and `declined_tally`; the two server columns; under `consent_count`, that the adult respondent is recorded as consenting, as parent or guardian, for every member under 18 of the household.
- [data-model.md](../architecture/data-model.md) section 8: the added `draft` column. [screen-map.md](../architecture/screen-map.md): confirm the three rows.
- `.claude/rules/forms-collection.md` and `offline-sync.md`: the three ways a draft row may be deleted; the write rule (every tap, on leaving a field, 1 second after the last key).
- `docs/FIELD-VERIFICATION.md`: the [F] row; the inputs D3 and OQ-16 under G1. No OpenAPI change.

## Handoff

- **S14** replaces the fixed list behind Change on the decline screen with the place picker.
- **S15** stores the location reading in the draft, and its "same family" choice on Possible duplicate leads to this stage's discard dialog.
- **S16** opens change drafts of saved records; they are never discarded by erasing a record. **S17** sends `declined_tally` at check-in as the totals stand (a count per village that only rises, so a repeat adds nothing twice) and stores it on the server.
- **S18** lists drafts in My entries with `isOld` and opens Resume draft. **S19** counts drafts on the sign-out screen and returns to the same step after unlock. **S20** keeps practice forms out of `draft` and `declined_tally`.
- **S43 and S49** find the consent record in the register and the export.
- Stand-ins left in place: placeholder notice wording (D3 and OQ-16, gate G1); the fixed place list behind Change (S14).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-21 | Default adopted: a member may discard their own unfinished draft after a confirmation (PA-11) |
| OQ-11 | Default adopted: the declined count is kept per village on the phone, sent as a number at check-in, shown on no screen |
| D3 | Input with stand-in: the notice wording and the one-adult rule await the lawyer's view before G1 |
| OQ-37 | Input with stand-in: before G1 the notice's wording must name the desk purposes (analysis, statistics and exports to authorised officials) in the lawyer's words (PA-43); the placeholder names them |
| OQ-16 | Input with stand-in: Kannada notice and wording await a native reader before G1 |

## Master plan sections implemented

- Part 7: step 1 (consent); "If the family does not agree to be counted"; drafts; publishing step 5 (a form already open finishes on its version); "Agrees to be contacted" as a core answer.
- Part 9: notice; consent record. Part 8: failure cases "crashes during a form", "crashes during Save", "the phone is full" (during a form).
- Part 5: Collection screens consent notice and resume draft; "leaving a form never asks a question". Part 3: CO5, CO3. Part 18, Stage 2: "drafts".

## Progress notes

- [ ] 1 Phone migration
- [ ] 2 Draft write rule
- [ ] 3 Resume
- [ ] 4 Consent notice
- [ ] 5 Consent record and guard
- [ ] 6 Decline
- [ ] 7 Resume draft screen and the Add household rule
- [ ] 8 Seven-day rule
- [ ] 9 Discard
- [ ] 10 Storage full
- [ ] 11 Server columns
- [ ] 12 Kill and fault flows, wording, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): OQ-37 added to Open decisions.
- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): short notice, about 60 Kannada words, no audio; meeting place first. One criterion appended.
