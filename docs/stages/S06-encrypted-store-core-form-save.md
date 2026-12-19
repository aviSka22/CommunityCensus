# S06. Encrypted store, the fixed core form and Save

Phase 1: First record end to end (master plan Stage 1). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** With no network, a signed-in member fills the core form as fixed screens and taps Save. The household is written to an encrypted database on the phone as final bytes with a SHA-256 hash, in one flushed transaction.

**Why.** "Never lose a saved record" is the first priority (Part 1). The phone database can silently stay unencrypted if the build lacks SQLCipher, so the app must check at every start (Part 8).

Requirement codes delivered here: SY1, SY2, SY3.

## In scope

- Encrypted SQLite (SQLCipher) through Expo's SQLite library.
- The start-up check: ask the database for its cipher version and refuse to open collection without one.
- A random key made on the phone at first sign-in, held in the secure key store, not tied to a fingerprint.
- App data kept out of the phone's cloud backup.
- The record store service: unique IDs for household and persons at Save; the record turned once into final bytes; hash computed; bytes and hash written in one transaction, flushed before the tick appears; bytes never changed again.
- The draft core form of Part 7 as fixed screens: consent, place (a short fixed list), household, members, review, saved.
- A simple list of saved records with their state.

## Out of scope

- The form engine, conditions and full checks (S08 to S10). Real place lists (S11). Location (S12). Sending (S07).
- App lock (S15).

## Dependencies

Earlier stages:

- [S04](S04-design-system-gallery.md): Design system, both languages and the component gallery
- [S05](S05-welcome-otp-sign-in.md): Welcome, language and OTP sign-in

Needed from outside the session:

- The draft core form (Part 7 is used as the draft).

## Areas and files touched

- `apps/mobile/src/storage/**`, `apps/mobile/src/services/record-store/**`, `apps/mobile/src/screens/collection/**`.
- `.claude/rules/offline-sync.md`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Phone tables: `record` (id, bytes, hash, state, form version, times), `draft`, `meta`.
- The byte format of a saved record is fixed here and documented (OQ-09). It must be stable for the whole census.

## Deliverables

- The storage layer with the cipher check, the record store, the fixed form screens.
- A written description of the record byte format in `docs/decisions/`.

## Tests required

- Unit tests: hashing is stable; the same answers always give the same bytes.
- Device test: kill the app during Save 20 times; each time the record is either fully saved or still a draft.
- A build without SQLCipher: the app refuses to open collection and says why.
- Examine the database file from outside the app: it cannot be read without the key.

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- App killed during Save: transaction completed or not, never half.
- Storage full: the write fails cleanly, the draft is intact and the member is told.
- Fingerprint added or removed on the phone: saved records remain readable.

## Acceptance criteria

- With aeroplane mode on, 20 households are saved on a real phone and all 20 are present with correct hashes after the phone is restarted.
- The app refuses to collect on a build made without encryption, with a plain message.
- The database file copied off a test phone cannot be opened without the key.
- 20 kills during Save produce zero half-written records.
- Save completes in under 1 second on the reference phone, or the measured time is recorded as a known gap for S16.

## Exit conditions

- The record byte format ADR is written and reviewed.
- The rule "stored record bytes are never converted or rewritten" is in `.claude/rules/offline-sync.md`.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-09 | decide here | Record byte format (canonical serialisation). |
| D4 | not blocking | The form is a draft until the committee freezes it; fixed screens are replaced in S10. |

## Master plan sections implemented

- Part 8 (on the phone: storage, encryption check, the key, saving, phone backups).
- Part 7 (five steps; core questions). Part 3, SY1 to SY3. Part 18, Stage 1.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Encrypted SQLite (SQLCipher) through Expo's SQLite library
- [ ] The start-up check: ask the database for its cipher version and refuse to open collection without one
- [ ] A random key made on the phone at first sign-in, held in the secure key store, not tied to a fingerprint
- [ ] App data kept out of the phone's cloud backup
- [ ] The record store service
- [ ] The draft core form of Part 7 as fixed screens
- [ ] A simple list of saved records with their state
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
