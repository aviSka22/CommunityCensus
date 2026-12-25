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

The phone checks in this order (`services/sync/receipt-check.ts`), stops at the first that fails, and keeps its code in `sync_attempt.last_answer`: every field is there and has its form (`receipt_unreadable`), the record (`receipt_record_id`), the hash of a kept revision (`receipt_payload_hash`), the number of that revision (`receipt_rev`), a key of the build (`receipt_key_id`), the signature over the signed text (`receipt_signature`), the epoch (`receipt_ledger_epoch`). Only this check makes a `VerifiedReceipt`, and only a `VerifiedReceipt` takes a record out of Saved. The last check goes by the epoch and the floors that verified instructions have brought (`record-store/known-ledger.ts`).

## On the server

- Each item of a batch is handled in its own transaction. One bad item never fails the rest.
- The submission, its ledger entry and its signed receipt are written in one transaction. Sign inside, answer after COMMIT: the receipt leaves the server only when the commit has returned.
- The projector runs inside a savepoint. Its failure never costs the submission or the receipt; the household is held as `unreadable`.
- A projector for every byte-format and form version ever released is kept and tested until the census closes.
- The secured marker is published only from the backup manifest, after the stored copy is read back and verified, and it is signed.

## Compatibility

- Every released app version and form version uploads for the whole census. A minimum version may stop new collection, never upload.

## Tests

- Every row of the master plan's failure table (Part 8) and of the specification's section 13 has a named test. A change to this code runs the whole fault suite.
- The state machine has a unit test for every allowed move and every refused move.

## Conventions added during implementation

**The engine on the phone (S16, from the sender of S09)** is in `apps/mobile/src/services/sync/` and takes the store, the transport, the keys, the clock and chance as parameters. The app's one engine is put together in `src/services/sending/`; what it reads and writes of the records is `record-store/sending.ts`.

- **One run at a time for the whole phone** (`engine.ts`, `one-run.ts`): the households of who is signed in, then their files that were set aside, then the other members', each member on their own token. A trigger during a run starts none. What was saved meanwhile is found before the run ends, and an app opened or a network found meanwhile gets a run of its own if that one was cut short. A run never rejects.
- **Any doubt leaves the household Saved.** Only a 200 with one answer for each household, in order, is looked at; one missing, spare or wrong answer and nothing of the reply counts. Each household is taken once in a run, so no answer of the server can keep it going, and one that stays holds back no other.
- **What counts against a household** is an answer about it alone (`countsAgainstIt`). A busy server, a request without an answer and a refused session count against none. After five in a row (`STUCK_AFTER`) it is `stuck`: it is tried once an hour and never dropped. Households for which the server was busy, or gave no answer in time, go after all others in the next run.
- **Waits are measured by time that only goes forward** (`EngineClock.elapsed`), never by the phone's clock, which anybody can set. Only what outlives the app is written in that clock's time. No trigger, Sync now included, starts a run before the time is over that a busy server asked for.
- **The credential** goes after the session is refused with 401, once renewed, or with 403 `member_switched_off`, `frozen`, `phone_replaced` or `phone_lost`: then alone, until that member signs in again. Another member's households always go on theirs. Nothing waits for a sign-in.
- **A file in which nobody is at work** is opened to send by `openToSend` (`storage/lending.ts`): it opens or gives null, and never settles, renames or sets aside anything. Its member comes first: at a sign-in the request ends and the file is closed before it is opened for them. Two connections are never open on one file, and nothing of it reaches a screen, an event, a log or a read model.
- **A receipt for an earlier revision** marks the record sent for that revision and sets `change_not_sent`. The later revision stays on the phone and is never sent.
- **The check-in** (S17, `checkin.ts`) is the port `afterBatches`: after the households, only when one of its moments has come (`moments.ts`), and with no file lent. One request for who is signed in, on the session. For everybody else with a file here, also while nobody is signed in (PA-63), one a day on their own credential, and at once where the ledger is newer than the one that their file knows (PA-68). A file is open for one piece of work at a time, and none during a request. Where households are Saved again because the server lost them it calls `onLost`, and the run looks once more.
- **Its answer** goes into each file in one transaction (`applyAnswer`), by a list of parts: one file and one line in `PARTS` for each. A part takes only what goes forward, and what is absent was not told: never read it as 0, no or empty. A failed check-in changes nothing and stops no run.
- **What is signed beside a receipt** is a marker, an instruction or a held list. `checkin-check.ts` alone makes the verified kind of each, from the server's own vectors (`data/reference/receipt/`), and only that is evidence for a move. Of what fails nothing is taken and nothing is told; the next check-in brings it again.
- **A marker** (`secured.ts`) makes Secured what stands at or below its number, by the receipt that counts (`current-receipts.ts`: the last of those that the phone still believes), and says when each may go: seven days at least after the answer, or after the marker's own signed time where that is later. One with the source `standin` counts only where `ACCEPT_STANDIN_MARKER` is true, in a test build. **An instruction** (`resend.ts`) comes before it in the same answer and takes back what stood above its floor. Of what was trimmed and is not believed any more it tells the IDs, at every restore anew. `sendAgain` is the one way back to Saved: after an instruction `resend_rev` names the revision that the server had, and the sender takes that one.
- **The trim** (`trim.ts`) is the one step that takes bytes of a saved household away. Each of these is asked again in the transaction that does it: Secured, its time come by the server's signed time (`DUE`), nothing of it on this phone alone (`STANDS_ELSEWHERE`), and named with its hash by the held list of this very answer. It writes a `trim_permit`, without which the database lets no revision go, and takes it back. A household of which something stands here alone never goes, and the database holds that too. The server is asked for it all the same, once a week: what a held list leaves out goes again, with its newest revision. Afterwards `writeAnew` leaves no copy on another page of the file. The thousand walks of `trim-walk-testing.ts` hold the promise, and a new trouble is one more word in its lists.
- **What the phone tells of itself** is counts, versions, markers, codes and record IDs (`checkin-report.ts`), never more of them than the server takes (`MOST`), or it refuses the whole report. What happened once is an event with an ID of its own (`events-out.ts`), told until the server says that it has it.
- **In the background** there is no screen and no layout. `index.ts` loads `services/sending/background.ts` before any page; it opens the files itself through the app's one local store. What it loads may import no screen (`eslint/boundaries.mjs`).
- **A store tells** `saved` after a Save, on which a run starts, and `records` when a count may have changed, on which a screen counts again. A run tells only the second.
- **In tests** the server is `FakeServer` and time is `TestClock`, which moves only when the test says so (`services/sync/testing.ts`). `openSendingApp` (`services/sending/testing.ts`) is the whole app on a test phone; for a page it is `phone.census` (`dev/phone.ts`), and without it a household finds no network. `kills.test.ts` ends the app at each moment, `walk.test.ts` lets anything come in any order, and a new trouble is one more word in its list. `kill.test.ts` kills the sender of S09, which the fault suite drives, in a process of its own.

**The store on the phone (S06)** is in `apps/mobile/src/storage/`; the app's one way to it is `localStore` in `src/services/local-store/`, and a member's records are reached only through `src/services/record-store/`.

- **The writer** is `database.write(…)` of `database.ts`: one keyed connection, one queue, `BEGIN EXCLUSIVE` by itself. The library's own exclusive transactions open a second connection, which has no key.
- **Every opening asks for a connection of its own**, or the library hands out one of a file that has since been renamed. A file that did not open is renamed before it is closed, because closing folds the log into it (`whole-file.ts`).
- **Errors** are `StorageError(code)` with SQLite's number and nothing of its words. Only 11 and 26 set a file aside (`isUnreadable`).
- **The folder** is listed through `withIndex(files)` once the index is open. On Android a folder that could not be read looks empty, and then every file looks lost.
- **A change of structure** is a new step in `migrations/`, added to `steps.ts` with `STRUCTURE_VERSION`. It adds tables and columns only (step 7 alone put another guard in the place of the one that let no revision go), and "Phone database" in the data dictionary changes with it (tested). `putBack` (`whole-file.ts`) removes the half-changed file and gives its copy the name again, and the next start finishes what a stop left of that: it and the trim step are the only places where code may take bytes away.
- **A move of a record** is a line of `MOVES` in `record-store/moves.ts`, which `tools/checks/move-table` compares with sync-protocol section 3. `applyMove(transaction, recordId, to, evidence)` is the only writer of `record.state` (S16). It reads the state, asks for the kind of evidence that the line names, and that it is about this very household; else it throws `MoveRefused` and the transaction goes back. Signed evidence is a branded type that only the check of its signature makes. `move(…)` is for the three moves that write no state.
- **A change of a saved household** (S16, `change.ts`) is a draft with `base_rev` above 0. It is refused with `not_saved`, `sending` or `already_open`. While it is open its household is not sent, so nothing may leave one open unseen. Save writes the next revision through the one Save, and `discardChangeDraft` removes that draft alone.
- **After a commit that changes how many records wait**, call `noteWaiting()`; the device index only repeats the count.
- **A draft goes in three ways** (S13): inside Save, by a decline, and by a discard. The member asks for each. A form in which nothing at all was given is no family, and goes when it is left. So does a change that says only what its household says already (`eraseEmptyChange`, S18), and at the next start where the app was ended over it: it would hold the household back for nothing. `record-store/draft-erase.ts` makes sure, in the same transaction, that this draft may go. Only `draft-rows.ts` takes one away, and the lint rule refuses the statement in every other file: `eraseDraft` for Save, whose record holds the same words, and `eraseEveryWord` for every other way out, also a new one. A new function of the store needs its line in `draft-keeping.test.ts`, which does each of them on a phone with drafts.
- **What a household is compared by** (S15) is written in the transaction that writes the draft or the record (`keyDraft`, `keyRecord`), and goes with a draft that is erased (`eraseKey`): a new way to write or to erase one does the same. `record-store/household-keys.ts` alone writes `household_key`.
- **What is erased leaves no word in any file.** Every connection overwrites with zeros (`unlock`), and whoever erases empties the log beside the file after the commit (`emptyLog`); the next opening of the store does it when the app was ended in between. Where other drafts are open that is not enough: SQLite moves a row that grows to another page, and its words stay on the old one until the table is empty. So `eraseEveryWord` takes all drafts out and puts the others back as they stood, and `draft-pages.test.ts` searches the file.
- **`eslint/kept-records.mjs`** refuses in every file `DELETE`, `UPDATE` of `revision` and `receipt`, replacing inserts and every `DROP`. A statement that one file alone may make, such as the state in `moves.ts` or the trim in `trim.ts`, is a row of its list `ONE_FILE_EACH` with that file and why it may. The database refuses the first three by triggers too.
- **In tests** a phone is `PhoneFolder` (`storage/node/phone.ts`): a real folder with real SQLite files, on which `fault` stops the app, fails or fills the storage at any step, and `reinstall()` keeps the keys. `openStoreOn` and `syntheticHouseholds` are in `record-store/testing.ts`. A child process runs the app's own TypeScript with `node --import ./src/storage/node/typescript.mjs <file>`.

**The sync route on the server (S08)** is in `server/app/modules/sync/`. Every record comes in through `batch.py`.

- **The order of an item**, in its own transaction. First the slow work, with no lock: size, hash, erasure list, already here, parse, whose bytes they are, is their form version loaded. Then, from `append` on, while every other record of the census waits: ledger entry, submission, savepoint with the register, receipt, COMMIT. Nothing slow, and no call to anything but the database, comes after `append`.
- **One moment**: the ledger entry's `at` is also the submission's `received_at`, the receipt's `server_time` and the version rows' `at`. A repeat gets the stored receipt, never a new one, but for the one case after two restores in sync-protocol section 5 (`epoch_again`).
- **What goes wrong costs one item.** An `ApiError` ends the request; any other fault answers `busy` for that item and stores nothing of it. A fault of the projector makes the record `unreadable`, never `busy`.
- **Waiting.** One lock is waited for `sync_lock_wait_ms`. A whole request is kept waiting for `_LONGEST_WAIT_SECONDS`, whatever it waits for, and what is still locked then is `busy`: the answer must come before the phone gives up. The gate counts from when the request came, without the time in which its body came (`request.state.waiting_since`).
- **Who sends** is an `Uploader` (`resolver.py`): the live session, else the holder of the credential. `holds.py` is the only place that holds a record for its sender's state. A record is stored only under the member and the phone that its bytes name, and these are asked even when the bytes are otherwise unreadable (`named_in`): the sender of a submission is never changed.
- **Hook points**: `before_commit` of `BatchHandler`, and `_reply` in `routes.py`, the one place where answers become the reply (fault switches, S09); `erased_receipt` in `erasure_hook.py` (S39).
- **In tests**, `sync_world` (`server/tests/sync/conftest.py`) is a server with five signed-in phones; `sender.answers(*sender.records(20))` sends new households. After each test its log and audit trail are searched for what the phones hold and what the families said.

**The check-in on the server (S17)** is `server/app/modules/sync/checkin/`: what a phone says is `report.py`, and the answer is put together from `parts/`.

- **A new matter** is one file in `parts/` and one line in `PARTS`: the fields that it adds, and `settle`, which does the work and answers. The order is that of the work. What writes comes first, because the head of the ledger is read once, after it.
- **On the credential** only the parts with `on_credential` run. A phone without a session may hear what to keep and what to send again, and reads nothing else. In a part that such a phone does not get every field is None by default: a phone reads "not told", never a 0 or a false.
- **Nothing in a report is proof.** What changes the state of the server rests on the caller (whose file, whose households) or on a signature of its own (`signer.gave`). An event that cannot be read is not acknowledged and keeps nothing else back.
- **What a check-in costs** is counted in `test_what_a_check_in_costs_the_database`: seven statements when nothing is new, four on the credential, two more for what is due. A part that adds one says so there.
- **A later event of a household** (S26, S37 to S39) is a type `household.<word>` in `ledger/events.py` and a call of `status_events.register`, which says what the phone shows and where the reason stands. The phone is told the newest one for each household. A test fails for a type without its status.
- **A release** is `release(...)` in `release.py`: source row, ledger entry and new version in the caller's transaction, the last thing in it. Its hash is taken over the source row, by a text that never changes (PA-51).
- **In tests** `sender.check_in(...)` reports and gives the answer, `world.lose_after(number)` takes the last entries away as a bad failover does, and `world.raise_epoch(floor=number)` leaves what a restore leaves.

**Markers, restores and the nightly comparison (S17)** are `markers.py`, `restore_checks.py`, `pause.py`, `resend.py` and `reconcile.py` in `server/app/modules/sync/`.

- **A marker** comes from `publish_newest`, and names the last entry of the newest copy or nothing. Whatever does not fit is a `NoMarkerError` with a code, for a person to look at; an older copy never takes its place. While `copies_are_in_doubt`, after a restore check that failed, none is made, no phone is told one, and no held list is signed, so nothing is trimmed (PA-67). On a test server `tools/ops/standin-marker` makes one without a copy.
- **The pause** begins only on a proof that the ledger lost an entry of which no instruction has told the phones (`begin_pause`), and only a new epoch ends it. Until then no marker is made, and no phone is told one. The job of the markers keeps it in the off-site store too (`keep_pause_outside`), because a restore of an earlier copy turns the database back, and the raise reads both.
- **After a restore** `record_restore` writes down where the ledger ends, and `raise_epoch` does the rest: the object in the off-site store first, then everything else in one transaction. It refuses, in a sentence, whatever it cannot prove. Its floor is never above that of an epoch which the restore removed, and it is 0 while the markers are paused, with the reason `loss_found_late`, or when the recorded copy is one of the running database, so that whatever a phone still believes is in the ledger (sync-protocol section 5). A new reason is a word in `REASONS`.
- **The comparison** reads only the totals and the chain whole. A new check begins behind the last run that found it right (`_EARLIER_RUNS`), names the first 1,000 differences and counts them all; only the households that phones can no longer send are named whole. `on_reconciliation_result` is the one place where a result leads to something.
- **In tests** `Copies` (`server/tests/sync/offsite.py`) makes the row, the manifest and the store of a copy, and `SyntheticStore` refuses or keeps something else when it is told to. `whole_copy` and `restored` (`test_raise_epoch.py`) put a whole database back, also a later copy after an earlier one. To record a copy without a restore gives floor 0. With real programs and a real store: `tests/recovery/test_marker_and_resend.py`.

**Failures on purpose (S09, S16).** A server fails when it is told to (`server/app/modules/sync/faults.py`), and `tools/fault-injection/` runs the whole app without its screens against it.

- **The switches** and their route `PUT` and `DELETE /v1/test/faults` exist only where `FAULT_SWITCHES_ENABLED` is true, and live refuses to start with that. They change the answer that a phone gets, never what is stored. They stand in one row of `config`, because every process of a server has to see the same ones, and each request that sends records uses one up. `item_try_later` can name single households and the reason. `server_time_offset_days` alone is for check-ins: their answer tells the time of a later day, so that no test waits seven days for a trim.
- **A new switch** is a name in `Fault`, its effect in `answer_batch`, and a test that the stored receipt is still the true one. A spoiled receipt is signed again, so that exactly one check of the phone can find it.
- **A named test** is a `test` in `tools/fault-injection/suite/`. `TestPhone` is a phone with the app on it: its sign-in, files, store, engine and check-in as the app puts them together (`runner/app.ts`), on a clock that stands still until `pass`. Runs start by themselves from `comesToFront` on. `sync()` is one run as Sync now asks for it, and its check-in follows the households, so a test that counts requests says which ones it counts (`batchesIn`). `faults` breaks its next exchanges with the server, `network` every other one, and `serverFails` sets switches for this phone alone. `mustHold` states what both sides have to hold: it compares phone and server record by record, and no test ends without it. Whatever Save said is kept, in every revision, is looked for each time.
- **A restore** (`suite/restores.test.ts`) is one story on one server, in which each test goes on where the last one ended. `runner/copies.ts` makes the nightly copy, puts the database back to one and begins the epoch with the operator's own commands. Its phones hear, send again and trim as the app does it. A new case goes in before the last test, which looks at every phone and gives the tests of the other files their server back.
- **The walks** (`random-faults-edits`) come from `generator/generate.ts`: a seed gives the steps, and a failure names its seed (`WALK_SEED`). A stage with a new trouble adds its kind to `KINDS` and what it does to `ACTS` (`runner/walk.ts`), and a count of it to `met` in the test: what no walk has met is not proved to be harmless.
- **The failure table** of the plan has its tests in `tools/fault-injection/failure-table.yaml`. A stage that builds a test for a row writes its name there, in the place of the line that names the stage.
- **A kill** is SIGKILL to a process of its own (`killed-run.ts`), and the run prints its `KILL_SEED`. A process that saves or checks blocks itself, because SQLite is synchronous under Node, so whoever kills has nothing else to do at that time.
- **The recorder** (`server/app/core/testing/recorder.py`) keeps only the headers in its list, and no token, credential or code. A new secret field or header goes into its lists in the commit that brings it.
- **A kept set** of requests (`server/tests/fixtures/requests/`) is never changed or made again: it is what the phones of that build go on sending. A stage whose app asks something new adds a set, and a program with the set's name in `tools/fault-injection/runner/` that asks it.
