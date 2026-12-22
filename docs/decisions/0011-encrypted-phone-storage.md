# ADR-0011: Encrypted SQLite with a start-up check; the key is not tied to a fingerprint

- **Status:** Approved decision
- **Source:** Master plan Part 8; gap 32
- **Related:** ADR-0005; ADR-0021; ADR-0024; S06; S07; S21 (stage numbers converted 2026-12-19, PA-18)

## Decision

- Records are stored in an encrypted SQLite database (SQLCipher through Expo's SQLite library).
- At every start the app asks the database for its cipher version and refuses to open collection without one.
- The key is random, made on the phone at first sign-in, held in the secure key store, and not tied to biometrics. The app lock (PIN or fingerprint) is separate.
- Changed 2026-12-19: PA-22, ADR-0024. There is one database file and one key for each member on a phone, not one for the phone. Nothing ever deletes or recreates a database; one that cannot be read is kept, never deleted. Changed 2026-12-21 (PA-22, PA-26): the practice file of S20, which holds only make-believe families, is the one database emptied and recreated; whether collection continues in a fresh file after an unreadable one is OQ-28, an owner decision (OPEN-QUESTIONS Part F).
- Changed 2026-12-22 (PA-47): OQ-28 is answered: a file that cannot be opened is kept aside and collection carries on in a fresh file; see [ADR-0052](0052-a-file-that-will-not-open-is-set-aside.md).
- On Save the record is turned once into final bytes with a SHA-256 hash, written in one flushed transaction, and never changed again. App data is kept out of the phone's cloud backup.

## Reason

- If a build lacks SQLCipher, setting the key silently does nothing and data sits unencrypted.
- Values tied to biometrics become unreadable when a fingerprint is added or removed, which would destroy unsent records.

## What follows from it

- Wrong PINs never wipe data.
- Stored record bytes are never converted; the database file is copied before any structure change.
- A reinstalled app starts empty; a lost phone loses its unsent records. No design removes that risk.
