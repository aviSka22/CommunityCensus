---
paths:
  - "apps/mobile/src/storage/**/*"
  - "apps/mobile/src/services/record-store/**/*"
  - "apps/mobile/src/services/sync/**/*"
  - "server/app/modules/sync/**/*"
  - "server/app/modules/ledger/**/*"
  - "server/app/worker/**/*"
  - "tools/fault-injection/**/*"
---

# Offline storage and sync

The most important code in the project. Source: master plan Part 8. Read `docs/decisions/0005-verified-signed-receipts.md` and `0011-encrypted-phone-storage.md` first.

## On the phone

- Records live in an encrypted SQLite database. At every start the app asks for the cipher version and refuses to open collection without one.
- The key is random, held in the secure key store, and not tied to a fingerprint. The app lock is separate. Wrong PINs never wipe data.
- On Save the record is turned once into its final bytes, hashed with SHA-256, and written with its hash in one transaction that is flushed before the tick appears.
- Those bytes are never changed, converted or re-encoded, by any code, in any app version.
- The app never deletes, overwrites or discards an unsent record. Drafts are never removed by the app.
- A change before sync makes a new revision; the older bytes stay until the newer revision is Received.
- Before any change to the phone database's structure, the file is copied, and restored if the change fails.
- App data stays out of the phone's cloud backup. No export of records to files or other apps.

## What counts as synced

All four, or the record stays Saved and is sent again:

1. The server hashed the exact bytes and got the phone's hash.
2. The server wrote the submission and its ledger entry in one committed transaction.
3. Only then it issued a signed receipt: record ID, hash, ledger number, server time, signature.
4. The phone checked ID, hash and signature, then stored the receipt and marked the record Received in one local transaction.

A successful network reply alone proves nothing.

## Sending

- Batches of up to 20, oldest first, one request at a time. Each record gets its own answer: receipt, try later, or held. One bad record never fails the rest.
- The same ID again returns the same receipt. The same ID with different bytes: the first copy stands and an alert is raised.
- Retry waits: 30 seconds, 2 minutes, 10 minutes, then hourly while the app is open, each with a random offset. Sync now or a change of network retries at once.
- Background sync is a bonus. The design never depends on it.
- A minimum app version may be required for new collection, never for uploading what a phone holds. Every released app and form version uploads for the whole census.

## Letting go

- A phone trims a record only after the server has published "secured up to ledger number N" covering it (meaning a verified off-site backup holds it) and 7 more days have passed.
- Trimming keeps the head's name, the village, the reference and the receipt.
- If the server asks, phones send again everything after a given ledger number.

## The state machine

- Draft, Saved, Sending, Received, Held, Secured, Trimmed. The written state machine in `docs/decisions/` and the code must match move for move. Change the document and the code together.
- Member-facing words: Draft, On this phone, Sent, Needs attention.

## Tests

- Every failure case in Part 8's table has an automated or scripted test. A change to this code runs the whole sync failure suite.
- No test may pass by weakening one of the four conditions above.

## Conventions added during implementation

None yet.
