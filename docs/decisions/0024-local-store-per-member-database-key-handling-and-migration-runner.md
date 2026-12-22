# ADR-0024: The local store: a database per member, key handling and the migration runner

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 8 ("On the phone", failure cases) and Part 9 ("Phone storage"); PA-22
- **Related:** ADR-0009; ADR-0011; ADR-0020; ADR-0021; ADR-0023; [security.md](../architecture/security.md), section 5; [data-model.md](../architecture/data-model.md), sections 8 and 9; S06; S21

## Decision

- One SQLCipher database file per member ID on a phone, in persistent app storage. Each has its own key: 32 random bytes in the secure key store, readable after the first unlock since boot, on this device only, and not tied to a fingerprint.
- Nothing ever deletes, overwrites or recreates a database. Changed 2026-12-21 (PA-26): the practice file of S20, which holds only make-believe families and is never sent, is the one exception. Sign-out, a PIN reset and another member's sign-in delete no key, file, draft or credential.
- A second member on the same phone gets their own file and cannot read the first member's. Home shows only a count of another member's unsent records.
- If the key store fails with an error, the app retries and asks the member to restart the phone. It does not go on.
- If the key is definitely absent, the file is set aside under a new name and kept. The member is told, the event is reported at check-in, and a fresh file opens so collection can continue. Set-aside files are tried again at each start. *Open since 2026-12-20: OQ-28, an owner decision, because sync-protocol.md section 9 says the app stops collection instead; see OPEN-QUESTIONS Part F.*
- Changed 2026-12-22 (PA-47): OQ-28 is answered: the bullet above is confirmed, and the same rule now covers a damaged file; see [ADR-0052](0052-a-file-that-will-not-open-is-set-aside.md).
- Changed 2026-12-22 (PA-51): a damaged file means only SQLite's "not a database" or "corrupt"; a full phone or an I/O error never sets a file aside, and the side files are renamed before the main file; see [ADR-0052](0052-a-file-that-will-not-open-is-set-aside.md).
- A first-run marker lives in the database folder, because the iPhone key store survives an uninstall.
- The database, its copies and set-aside files are excluded from Android backup and device transfer and from iCloud backup.
- All writes go through one serialised writer, in exclusive transactions.
- Structure changes are additive and run through one migration runner: check free space, checkpoint, copy the file, migrate, verify every record hash, restore the copy on failure. An app that finds a newer structure than it knows writes nothing and asks for an update.
- No remote wipe, ever. No key escrow on the server.

## Reason

- The plan is silent on a phone used by two members and on a database whose key is lost. Either case could destroy unsent records (PA-22).
- A file whose key is missing today may be readable tomorrow. A deleted file never is.
- A key readable only while the phone is unlocked would stop sending from a locked phone.

## Rejected

- One database per phone, shared or emptied when another member signs in. The second member could read or destroy the first member's unsent records.
- Opening a new database in place of one that cannot be read. That silently destroys saved records.
- Remote wipe on a lost-phone report. A wrong report or a taken-over account would destroy unsent records; the encrypted store and trimming already limit what a lost phone holds.
- Key escrow on the server. A server breach would then open every phone's store.
- Blocking rooted or jailbroken phones. They are detected and reported at check-in, never blocked.

## What follows from it

- The first member's unsent records go when that member signs in there again, or as held records on the upload credential (ADR-0023).
- A reinstalled app still starts empty, and a lost phone still loses its unsent records. No design removes that.

## Platform facts (S06, 2026-12-22)

Read in the source of `expo-sqlite` 58.0.19 and `expo-file-system` 58.0.18, and tried on the library's own SQLCipher code built on Linux. The lines `check-cipher`, `check-writer` and `check-backup` of the toolchain check prove them again inside a real build; that run waits for CI (PROGRESS, "Waiting for the owner").

| Question | Result | What follows |
| --- | --- | --- |
| Does the key reach the connection of the library's exclusive transactions? | No. `withExclusiveTransactionAsync` opens a second connection, which has no key: "file is not a database" (26). | The writer keeps one keyed connection and issues `BEGIN EXCLUSIVE` itself. This is the rule. |
| Does `PRAGMA cipher_version` answer? | `4.17.0 community`, with SQLite 3.53.3 | Asked at every start and on every file |
| Is `synchronous` FULL on the writer? | 2, by default and as set | Set and read back at every opening. `fullfsync` is on too: on an iPhone a plain flush can stop at the drive's own memory. |
| How does an error say what it is? | Only in its words, `Error code <n>: …`, the same on both systems | The adapter reads the number and drops the words, which can name a value. |
| Is an open file handed out again? | Yes, under the same name and options | Every opening asks for a connection of its own; otherwise a renamed file would be written to under its old name. |
| Does closing change a file that did not open? | Yes: the last connection writes the log into the file and removes the log, even with a wrong key | The file has another name while it is closed. SQLite then leaves both alone (`whole-file.ts`). |
| Does opening an empty file change what is beside it? | Yes: SQLite removes the log | A file with no bytes and a log beside it is never opened. |
| Where is the folder, and does it stay out of backups? | `census-db` in the app's document folder. Android: the plugin `with-no-backup` turns backup off and leaves out all nine places that Android 16's own reader of the rules knows, for the cloud and for a transfer; `tools/checks/backup-exclusion` reads both files in the built app. A missing section would take everything. Google's page does not say what a missing `cross-platform-transfer` section (to an iPhone, Android 16 QPR2) does; S29 looks again. iPhone: no Expo library sets the attribute. | A local module of 20 lines, `modules/backup-exclusion`, sets it before the folder holds anything (ADR-0028). |
| "After first unlock, this device only" with the screen locked | The option is passed on each call. On an iPhone it is the system's own class for this; on Android the entry's key asks for no unlocked screen. | Proven on a phone with the first background sending (S16, S21) |

Also settled here (engineering defaults):

- The device index is a small SQLite file with no key, because a plain file cannot promise that a reservation of references is flushed. It holds member IDs, file numbers and counts.
- A file that was used before and now says that it has no structure has lost its content. It is treated as damaged, not as new.
- The fresh file's key is made before the old file is renamed: a key store that cannot keep a key leaves everything as it was.
