# S15. Home, My entries, sync details, nudges and app lock

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** The member's daily shell: Home with Add household and the "not yet sent" count, My entries with each record's state, the sync details screen, reminders at 24 and 48 hours without sync, and unlocking with a PIN or fingerprint with no network.

**Why.** The member must always see how many records are waiting and the state of each (SY7). After first sign-in the daily dependence on OTP is removed by the offline PIN (EN5).

Requirement codes delivered here: EN5, EN8, SY7, SY9, CO11.

## In scope

- Home: name, role and assigned area (photo arrives in S19), Add household, "3 families not yet sent" or "All sent", own count.
- My entries: list with filters, record view, record states in the member's words (Draft, On this phone, Sent, Needs attention); drafts highlighted after 7 days.
- A collector can change their own record until it has synced (first half of CO11).
- Sync details: waiting count, last sync time, state of each record, Sync now.
- Nudges set on the phone itself: a reminder at 24 hours without sync, a warning at 48.
- App lock: PIN or fingerprint, separate from the database key; five wrong PINs bring a growing wait, ten bring a request for an OTP; wrong PINs never wipe data.
- Guarded sign-out: with records waiting, offer Sync now first and explain what would be lost; waiting records stay encrypted and upload at the next sign-in.
- Tabs: Home, My entries, Announcements (empty until S20 and S40), with a Back button on every screen.
- Screenshots blocked on record screens where the phone allows.

## Out of scope

- Correction requests after sync (S29). Profile photo and onboarding (S19). Team tab (S22).

## Dependencies

Earlier stages:

- [S10](S10-household-member-entry-drafts.md): Household and member entry, drafts and review
- [S13](S13-full-sync-engine.md): The full sync engine
- [S14](S14-secured-trimming-checkins-worker.md): Secured, trimming, check-ins and the worker

## Areas and files touched

- `apps/mobile/src/screens/home/**`, `apps/mobile/src/screens/entries/**`, `apps/mobile/src/services/auth/**` (app lock), `apps/mobile/src/services/reminders/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Phone only: PIN verifier in the secure store, wrong-try counters, reminder schedule. No server change.

## Deliverables

- The screens listed, the app lock and the nudges.

## Tests required

- Unlock offline with PIN and with fingerprint; 5 and 10 wrong PINs behave as written; data intact afterwards.
- Nudges fire at 24 and 48 hours without sync with the network off (clock-controlled device test).
- Editing a Saved record creates a revision; a Sent record offers no edit.
- Sign out with records waiting, sign in again: records are still there and upload.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- Fingerprint changed on the phone: PIN still unlocks; records readable.
- Ten wrong PINs with no network: the app waits for an OTP; nothing is wiped.
- The member signs out with records waiting: they stay on the phone, encrypted.

## Acceptance criteria

- The Home count of waiting records equals the database count after each of: save, sync, edit, restart (4 checks).
- Each of the four record states is shown with an icon and a word in both languages.
- A reminder appears at 24 hours and a warning at 48 hours without sync, with aeroplane mode on throughout.
- After 10 wrong PINs all saved records are still present and readable once the member passes OTP.
- The app opens to Home in under 3 seconds on the reference phone with 500 records stored.

## Exit conditions

- A collector can work a full day offline using only this build (walk-through recorded).

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-01 | assumption | EN8 is completed in S19 (photo) and S22 (role and area from assignments). |

## Master plan sections implemented

- Part 5 (what each role sees; record states; navigation rules; screen list: Home, My entries).
- Part 8 (app lock; failure cases: sign-out). Part 9 (phone storage layer).
- Part 3, EN5, EN8, SY7, SY9, CO11. Part 18, Stage 2.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Home
- [ ] My entries
- [ ] A collector can change their own record until it has synced (first half of CO11)
- [ ] Sync details: waiting count, last sync time, state of each record, Sync now
- [ ] Nudges set on the phone itself: a reminder at 24 hours without sync, a warning at 48
- [ ] App lock
- [ ] Guarded sign-out
- [ ] Tabs: Home, My entries, Announcements (empty until S20 and S40), with a Back button on every screen
- [ ] Screenshots blocked on record screens where the phone allows
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
