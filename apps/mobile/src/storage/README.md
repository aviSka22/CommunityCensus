The encrypted database and the secure key store (S05, S06; ADR-0024).

- `ports.ts`: what the store needs of a phone. `expo/` is the phone; `node/` is a folder of this computer with real SQLite files, for tests, and `node/phone.ts` a phone that can be killed at any step.
- `member-files.ts`: which file a member collects in, and what happens to one that will not open. `whole-file.ts`: a database and what stands beside it, as one.
- `migrations/`: the structure and the runner. `database.ts`: one connection, one writer.
- `device-index.ts`: what the phone knows without opening a member's file. `device-prefs/`: the choices of the phone, in a plain file.
