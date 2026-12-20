# ADR-0011: Encrypted SQLite with a start-up check; the key is not tied to a fingerprint

- **Status:** Approved decision
- **Source:** Master plan Part 8; gap 32
- **Related:** ADR-0005; ADR-0021; ADR-0023; ADR-0024; S06; S07; S21 (stage numbers converted 2026-12-19, PA-18)

## Decision

- Records are stored in an encrypted SQLite database (SQLCipher through Expo's SQLite library).
- At every start the app asks the database for its cipher version and refuses to open collection without one.
- The key is random, made on the phone at first sign-in, held in the secure key store, and not tied to biometrics. The app lock (PIN or fingerprint) is separate.
- Changed 2026-12-19 (PA-22, ADR-0024): there is one database file and one key for each member on a phone, not one for the phone. Nothing ever deletes or recreates a database; one that cannot be read is set aside and kept.
- On Save the record is turned once into final bytes with a SHA-256 hash, written in one flushed transaction, and never changed again. App data is kept out of the phone's cloud backup.

## Reason

- If a build lacks SQLCipher, setting the key silently does nothing and data sits unencrypted.
- Values tied to biometrics become unreadable when a fingerprint is added or removed, which would destroy unsent records.

## What follows from it

- Wrong PINs never wipe data.
- Stored record bytes are never converted; the database file is copied before any structure change.
- A reinstalled app starts empty; a lost phone loses its unsent records. No design removes that risk.
