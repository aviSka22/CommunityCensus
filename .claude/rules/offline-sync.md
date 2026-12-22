---
paths:
  - "apps/mobile/src/storage/**/*"
  - "apps/mobile/src/services/record-store/**/*"
  - "apps/mobile/src/services/sync/**/*"
  - "server/app/modules/sync/**/*"
  - "server/app/modules/ledger/**/*"
  - "server/app/worker/**/*"
  - "tools/fault-injection/**/*"
  - "docs/architecture/sync-protocol.md"
---

# Offline storage and sync

The most important code in the project. The specification is `docs/architecture/sync-protocol.md`; the store on the phone is `docs/architecture/security.md` section 5. Read both before touching this code. The code, the tests and the specification must match move for move: change them together.

## Never

- Never delete, overwrite, convert or re-encode the stored bytes of a record, in any app version. Bytes are written once at Save.
- Never remove record bytes anywhere except the one trim step, after a signed secured marker, 7 days of server time, and the server's signed confirmation, in the same check-in, that it holds that revision.
- Never delete, overwrite or recreate a phone database, a key, a draft or the upload credential (the one exception is the practice file of S20, which holds only make-believe families and is never sent; PA-26): not at sign-out, not at a PIN reset, not when another member signs in, not when a key is missing. An unreadable database is kept, byte for byte. It is set aside, collection carries on at once in a fresh file, and the kept file is tried again at every start; the same for a missing key and a damaged file (PA-47).
- Never mark a record sent on a network reply alone, or act on any unsigned statement from the server.
- Never refuse a record for its content. The server stores every authentic submission and flags it.
- Never make collection wait for the network, a live sign-in or the server.
- Never weaken one of the receipt checks to make a test pass.

## On the phone

- One encrypted database file and key per member. At every start the app asks for the cipher version and refuses to open collection without one.
- All writes go through one serialised writer, in exclusive transactions, with full synchronous writes. Save is flushed to storage before the tick appears.
- "Sending" is never written to disk. On disk a record without a verified receipt is Saved.
- Every revision is kept until the record is trimmed.
- A busy answer never counts against a record, and each record is tried at most once per run (PA-51).
- A change to the database's structure goes through the migration runner: copy, migrate, verify every record hash, restore on failure. Changes are additive only.
- App data stays out of the phone's cloud backup and device transfer. No export of records to files or other apps.
- The record store and the sync engine import nothing from React Native. They take storage, network and the clock as interfaces, so they run headless in tests.

## What counts as sent

All of: the receipt's record ID is the record's own; its hash equals the stored hash of a retained revision; its signature verifies against a key the app carries; its epoch is the phone's, or older with a verified resend instruction for every later epoch and a ledger number at or below each one's floor (sync-protocol section 5). The phone's epoch rises only through those instructions, applied oldest first. Otherwise the record stays Saved and goes again.

## On the server

- Each item of a batch is handled in its own transaction. One bad item never fails the rest.
- The submission and its ledger entry are written in one transaction; the receipt is issued only after the commit is confirmed.
- The projector runs inside a savepoint. Its failure never costs the submission or the receipt; the household is held as `unreadable`.
- A projector for every byte-format and form version ever released is kept and tested until the census closes.
- The secured marker is published only from the backup manifest, after the stored copy is read back and verified, and it is signed.

## Compatibility

- Every released app version and form version uploads for the whole census. A minimum version may stop new collection, never upload.

## Tests

- Every row of the master plan's failure table (Part 8) and of the specification's section 13 has a named test. A change to this code runs the whole fault suite.
- The state machine has a unit test for every allowed move and every refused move.

## Conventions added during implementation

None yet.
