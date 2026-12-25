# Offline storage and synchronisation: the specification

The one place where the record state machine, the phone-to-server protocol and every failure case are defined. Source: master plan Part 8, Part 10 ("Life of a record") and Part 11 ("Interface rules"). Where this file is more detailed than the plan, the detail is an engineering default recorded in [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md). The code, the tests and this file must match move for move; change them together.

Conventions for code are in `.claude/rules/offline-sync.md`. Tables are in [data-model.md](data-model.md). Sign-in, the upload credential and keys are in [security.md](security.md).

## 1. Principles (master plan, confirmed)

1. A saved record is never deleted, overwritten, converted or discarded by the app. Its bytes are written once.
2. A record is "sent" only on a verified, signed receipt. A successful network reply proves nothing, and neither does any unsigned statement from the server.
3. Sending the same record twice is harmless.
4. The server stores every authentic submission, even one it cannot read or does not like, and flags it. It never throws data away for failing a rule.
5. Offline is the normal mode. Nothing in collection waits for the network, a live sign-in or the server.
6. Records travel one way, phone to server. A phone never downloads other people's records and two phones never edit the same record, so there is nothing to merge.

## 2. What is stored on the phone

One encrypted database file, with its own key, per member per phone ([security.md](security.md), section 5). A file that would not open is kept beside the fresh one (section 9; PA-47).

| Thing | Changes? | Notes |
| --- | --- | --- |
| Draft | Yes, until Save | Answers written as they are given. One draft per unfinished form. |
| Revision | Never | Created at Save: final bytes, SHA-256 hash, record ID, revision number, form version, saved-at time. |
| Receipt | Never | Stored beside the revision it proves, once verified. |
| Sync bookkeeping | Yes | State, attempt count, next attempt time, last answer code, flags. Never the bytes. |
| Phone status | Yes | Secured marker, ledger epoch, last contact, reference-data versions, app, schema and byte-format versions; the file's ID and its report counter (PA-33). |
| Phone events | Yes | What the server must hear about, each with an ID made on the phone; kept 8 days after the server acknowledges it (PA-33). |

**Identity.** The phone creates a random UUID (version 4, from the system's secure random source) for each household and person when the draft is created. The household ID is the key for everything after and is the idempotency key for sending. Each Save adds a revision number (1, 2, ...).

**Household reference.** A short code the family and the paper tally can carry: the phone's device code (issued by the server at first sign-in) plus a per-phone counter. It is unique offline, and a gap in the counter is visible on the tally.

**Bytes.** At Save the record is serialised once as UTF-8 JSON with sorted keys, no extra white space, text in Unicode NFC, and whole numbers only (coordinates as whole microdegrees). A question that was not asked is absent; one asked and not answered is present and empty. The bytes carry a format version, record and person IDs, revision number, form version, member, device, app version, the phone's clock time, the consent record, place IDs, answers by question code, the location reading or the reason for none, and soft-check flags. The hash is SHA-256 over exactly those bytes, written as lower-case hex. Nobody ever re-serialises: the phone stores and sends the bytes, and the server stores and hashes the bytes it received.

**All revisions are kept** until the record is trimmed. Nothing removes record bytes except the trim step in section 10.

## 3. The state machine

The plan's seven states, per household record on the phone. The member sees four words (master plan Part 5).

| State | Member sees | Meaning |
| --- | --- | --- |
| Draft | Draft | Form started, not saved |
| Saved | On this phone | One or more revisions saved; no verified receipt yet |
| Sending | On this phone | In a request right now. In memory only: on disk the record is Saved. |
| Received | Sent | A verified receipt is stored; the server holds an identical copy of one revision |
| Held | Sent, with "with your leader" | As Received, and the server has the record on the held list, outside the counts |
| Secured | Sent | A signed marker shows the record is inside a verified off-site backup |
| Trimmed | Sent | Details removed 7 days after Secured; head's name, village, reference and receipt remain |

A record whose receipt answer was `held`, with no later `released` status, reads "Sent" with the line "with your leader" in every state, Secured and Trimmed included. "Needs attention" is kept for what the collector must do (PA-34, replacing PA-26's rule).

Because Sending is never written to disk, a crash, a kill or a dead battery needs no repair: at the next start every record without a receipt is Saved.

Three flags sit beside the state and change only what the member is told:

| Flag | Set when | Member sees |
| --- | --- | --- |
| `stuck` | Five attempts in a row failed for this record alone | Needs attention, with the reason. Still retried hourly. Never dropped. |
| `change_not_sent` | The server already held an earlier revision when a later one was sent (section 8) | Needs attention: "Your change was not sent. Ask for a correction." |
| `server_status` | The check-in reports a later status: released, returned, duplicate, withdrawn, corrected, erased | The matching label and reason |

**Allowed moves.** Every other move is refused by the engine, and a test proves each refusal.

| From | To | Trigger | Written in one local transaction |
| --- | --- | --- | --- |
| (none) | Draft | Add household | Draft row with new IDs |
| Draft | Saved | Save, after the hard checks pass | Revision 1: bytes, hash, reference; draft closed; flushed to storage before the tick shows |
| Saved | Saved | Change, while not Sending | A new draft opens from the saved answers; Save writes revision `n+1`. Earlier revisions stay. |
| Saved | Sending | A sync run picks the record | Nothing (in memory) |
| Sending | Saved | No reply, a partial reply, a server error, `try_later`, an expired sign-in, or a receipt that fails a check | Attempt count, next attempt time, answer code |
| Sending | Received | A receipt that passes the checks in section 5 | Receipt, state, ledger number and epoch |
| Sending | Held | The same, with the receipt marked held. Where its first answer was lost and a check-in has brought a later `released` since, it is Received at once | Receipt, state, hold reason |
| Held | Received | Check-in lists the record as released | State. A change of the member's word only: nothing about bytes, sending or trimming depends on it, because Received and Held are secured and trimmed alike. |
| Received or Held | Secured | A signed secured marker of the phone's epoch covers the receipt's ledger number, and the receipt is of that epoch or passes the floor rule of section 5 | State; trim time = server time + 7 days, by the answer or by the marker's own signed time, whichever is later |
| Secured | Trimmed | Server time, as last heard at a check-in, has passed the trim time, and the same check-in's signed `held` list names the record at its received revision | Details removed; summary and receipt kept |
| Received, Held or Secured | Saved | A signed resend instruction (new epoch, floor M) and the receipt is above M; or, for a Secured record at its trim time, a signed `held` list that leaves it out | State; the old receipt is kept as history. The phone applies instructions oldest first, one epoch at a time, and keeps the epoch and floor of each. |

Never allowed: any delete of a saved record; any change to stored bytes; a change while Sending or later; Saved straight to Secured or Trimmed; any move out of Trimmed; any move that touches bytes, sending or trimming on an unsigned statement from the server. Two things rest on the unsigned check-in answer, and only these: Held to Received, which changes only the member's word; and the server time that ends a Secured record's 7 days, which can only time a trim that a signed marker and a signed `held` list both allow.

## 4. The protocol

Version 1 (`/v1`) stays alive for the whole census. Bodies are JSON over TLS, compressed. The machine-readable contract is the OpenAPI file committed in S01; this section is its meaning.

**`POST /v1/sync/batch`** sends up to 20 records, oldest first, one request at a time per phone.

- Each item: `record_id`, `rev`, `payload_hash`, `payload` (the bytes, base64). The latest unsent revision of each record is the one sent.
- The server handles each item on its own, in its own database transaction:
  1. Hash the received bytes. If the result differs from `payload_hash`, answer `try_later(hash_mismatch)`. Nothing is stored.
  2. If the erasure list holds this ID, answer `received` with the existing receipt and store nothing new. If no submission exists, because a restore went back past it, write a marker-only submission (the phone's hash, `erased` true, and the kept values read from the bytes, such as the reference and area IDs, but no answers) with its ledger entry, and answer with its receipt, so nothing personal is stored again and the phone stops sending (engineering default, PA-25; S39).
  3. Look up `record_id`. If a submission exists, answer `already_held` with the existing receipt (one exception: section 5). Whether the first copy was held, and why, is told only to the member who sent it (PA-55). Raise an alert only if the phone differs from the first one, `rev` is lower than the one held, or it is the same with another content. An exact repeat is no news.
  4. Otherwise write the submission (bytes, hash, phone, member, form version, received time) and its ledger entry, then run the projector (section 7) inside a savepoint, and commit. Only after the commit is confirmed, issue the receipt.
  5. Answer `received`, or `held(reason)` if a hold rule applies.
- Response: one answer per item, in order. One bad item never fails the rest. When the fault is the server's own, the item is answered `busy` and goes again. The server keeps a request waiting 20 seconds at most in all, whether for a lock, a connection or a thread, so the answer comes before the phone gives up; the time in which the body comes does not count. A body that is not whole after 60 seconds is given up, with 503 `try_later` (S08, engineering defaults).

| Answer | Meaning for the phone |
| --- | --- |
| `received` + receipt | Check the receipt, then Received |
| `held(reason)` + receipt | Check the receipt, then Held |
| `already_held` + receipt | Check the receipt against every retained revision (section 8) |
| `try_later(hash_mismatch, busy, too_large or sign_in)` | Stay Saved; go again after the wait. `busy` never counts against the record (section 6; PA-51). `sign_in` (the bytes name another member) counts against that record; no queue waits for a sign-in (PA-34). |

**Receipt.** `record_id`, `rev`, `payload_hash`, `ledger_no`, `ledger_epoch`, `server_time`, `key_id`, and an Ed25519 signature over those fields joined in a fixed order. Receipts never expire and old keys stay trusted.

**Sending never waits for a session** (PA-34, [ADR-0041](../decisions/0041-sessions-that-never-interrupt-collection.md)). The phone renews its access token before it sends, by elapsed time, one renewal at a time; a refusal, one renewal and one retry stay as the fallback. When the session has expired, or the member is switched off or is a locked owner, the phone sends on the upload credential, and the server stores, receipts and holds (section 7).

**`POST /v1/sync/checkin`** follows the batches and never comes before them (PA-33, [ADR-0040](../decisions/0040-household-first-sync-and-check-in-reports.md)). It runs only: when the app is opened or returns after 5 minutes away; on Sync now; when a receipt carries a ledger epoch newer than the phone's (the phone checks in, retries that batch once, and counts a second such answer as a failed receipt); when a push arrives; and once a day from the background task when nothing is waiting. At these moments it asks for the member who is signed in, on their session. For every other member with a file on the phone, and for all of them while nobody is signed in (PA-63), one request a day on their own upload credential is enough; it goes at once where the phone has heard of a newer ledger than that member's file knows, from a receipt or from the check-in of somebody else (PA-68). A member's kept files ride in the same request, so every file gets its resend instructions and markers.

- The phone reports: app version and build, platform and system version, phone model, database schema version, form version in use, counts of records in each state and with each flag, the highest ledger number it holds a receipt for, declined tallies by village, free space, the file's ID, its file number (`file_no`, 1 for a member's first file on that phone) and its report counter, each kept file's number and unsent count (section 9; PA-47; S17), and its unacknowledged events.
- **Events.** What the server must hear about travels as an event with an ID made on the phone: a database file with no key or that cannot be opened, failed receipts, records trimmed above a floor (at every restore anew: the server says which of them it still holds). The failed-receipt count and the trimmed-above-floor list move into an event when a report is built and are reset in the same local transaction. The server inserts each event ID once and acknowledges it; the phone sends an event until it is acknowledged, keeps it 8 days after that, and sends it again on a verified resend instruction.
- **The report.** The server keeps only the latest report of each member file, keyed by file ID and file number (PA-47), replaced in one statement only when the incoming counter is higher, so a late or repeated request never overwrites a newer report. It answers every request, and the answer carries the stored counter. Nothing in a report is shown as anyone's activity, and records waiting appear only as area totals (PA-29, PA-32; ADR-0039).
- **The answer** has no stored copy and no repeat key; it is worked out afresh each time, each part only as changes since the markers the phone sends: server time; the signed secured marker (`secured_up_to`, epoch); every signed resend instruction newer than the phone's epoch, oldest first; a signed `held` list of the records the phone says are due to trim that the server holds at that revision, at most `checkin.trim_cap` of them (engineering default 500); later statuses of the phone's own records; the minimum build for new collection, the latest build and the store links (S29; PA-46); versions of forms and reference lists; the inbox marker, so the phone fetches the inbox only when something is new (PA-32); the member's roles and a hash of them, so the roles route is called only when the hash changes; the acknowledged event IDs. The phone applies only the parts that move forward: a higher marker, a newer status, the next epoch.
- **A record that is due to be trimmed** is named by its whole receipt (S17, engineering default). If the server does not have it and the receipt is its own, of the current epoch, it lost entries that nobody has told it of (section 10). Nothing but its own signature proves that: a phone's word stops no marker.
- **On the upload credential alone** the answer holds the server time, the epoch, the secured marker, the resend instructions, the `held` list, the report counter and the acknowledged events, and nothing is released (S17, engineering default): the credential reads nothing.
- **After a sign-in** the phone lists, at its next check-in, its households held after an expired session, by ID and hash; the server releases them (section 7; engineering default, OQ-35).
- The `markers_paused` flag (section 10) writes its audit entry only when it changes. Reconciliation reads the latest reports and the events since its last run.

**Reference data** (forms, place lists, sub-communities) is fetched only when its version differs from the phone's, and then only the changes, in pages.

**The places** (`GET /v1/reference/places`, S14). The phone names its list and the version that it has (`since`), both the same on every page, and gives `next_after` of one page as `after` for the next.

- Rows come in the order of the version that changed them and then of their IDs, places and other names together. For each page the server looks at the list's version first and at the rows after that. So a load between two pages, or in the middle of one, loses nothing: what it changes moves behind every point that a phone has reached. At worst a row comes twice.
- The phone puts the pages aside. When `has_more` is false it applies all of them in one transaction and takes the `version` of that last page. Of two rows with one ID the later counts, and a place may come before the one that it lies in.
- 400 `bad_marker` is a version, or a point in the pages, that this server never had: after a restore, or when the app carries a newer list. 409 `list_mismatch` is another list, also when it was loaded in the middle of the page. In both cases the phone drops what it put aside and keeps its list, which is whole. It never begins again from 0.
- A phone that is up to date gets two empty lists, and costs one look at the ends of two indexes.

**Every other write** the app makes (invitations, approvals, correction requests and so on) carries its own unique key, so a repeat is harmless. These are online actions; only household records are queued offline.

## 5. The checks before a record is marked sent

All must hold: the receipt's `record_id` is the record's own; the receipt's hash equals the stored hash of one of the record's retained revisions; the signature verifies against a key the app carries; the epoch is the phone's, or it is older, the phone holds a verified resend instruction for every later epoch up to its own, and the receipt's ledger number is at or below the floor of each. Entries at or below a floor survive a restore unchanged, so their receipts stay true. The phone's epoch rises only through those instructions, one epoch at a time, so a phone offline across two restores cannot skip the first one's floor (PA-25). If any fails, the record stays Saved, the failure is counted and reported at the next check-in, and it is sent again later.

**The floor of a raise** is chosen so that whatever a phone still believes is in the ledger (S17). It is the lowest of three: the last entry that the restore left; the floor of each epoch that the restore removed, because that epoch gave the numbers above its floor to records which the copy never had, even where other records stand under those numbers in the copy; and 0, when the server had lost entries that nobody told it of and went on (the markers are paused, section 10, or the operator gives the reason `loss_found_late`), or when the recorded copy was made of the running database itself, as its row there shows, so that nothing was restored from it. In these last cases nobody knows which numbers the server gave twice. So every phone sends again all that it still holds in full, and names the households that it has trimmed; the next reconciliation says which of these the server lacks. A floor below the end of the ledger strands no record: the stored receipt of an entry above it would fail this check for ever, so for such an entry, and only while the ledger holds it with those bytes, `already_held` brings a receipt of the same number, bytes and time that is signed for the current epoch. It is worked out for the answer, and the stored one stays as it is (engineering default).

## 6. Triggers, retries and load

- Triggers of a run: app opened; a record saved; network returned; Sync now; a push; the background task. Background work is promised to no one; nothing depends on it.
- One sync run at a time: batches first, with no request before them except a due token renewal, until nothing is waiting or an attempt fails; then the check-in, if one of its moments in section 4 has come (PA-33).
- The background task is registered once, at one fixed interval (engineering default 60 minutes; the phone decides when it really runs). Its handler sends when records wait, checks in once a day when nothing waits, and otherwise makes no request.
- After a failed attempt the waits are 30 seconds, 2 minutes, 10 minutes, then hourly while the app is open, each with a random offset of up to a fifth of its length. Sync now or a change of network retries at once.
- A record is tried at most once in a run. A busy answer is a failed request, not a failure of the record, and the next try waits at least the server's `retry_after_seconds`. A certificate-date error is a failed request too, never a pin failure: the app says to check the phone's date (PA-51).
- A request times out after 30 seconds. On a timeout the next batch is half the size, down to one record; it grows back after a success.
- A record with a change form open is left out of the run.

## 7. On the server: storing, projecting, holding

**The ledger** gets its next number and the previous entry's hash while holding a lock on one head row, never from a sequence, so no reader can see entry `n+1` before `n`. Each entry stores its own hash. **Lock order** (PA-35): a transaction that may write an audit entry takes the audit lock before the ledger lock, the audit checkpoint included, so a sync item and a checkpoint never wait on each other. The whole order is: request row, household rows in ID order, audit lock, ledger head (PA-51).

**The projector** turns stored bytes into register rows. It is one pure function per byte-format version, used both at arrival and by the register rebuild. If it fails, the submission, its ledger entry and its receipt still stand; the household is held with reason `unreadable` and the technical team is alerted.

**Hold rules** in the first release. A held record is stored, receipted and safe, and is outside the counts until it is released (master plan Part 10).

| Reason | When |
| --- | --- |
| `member_inactive` | The collecting member was switched off, or was a locked owner, when the record arrived (PA-34, PA-45) |
| `not_bound_phone` | The phone is no longer that member's bound phone (a new phone, or reported lost) |
| `no_live_sign_in` | The record arrived on the phone's upload credential alone, for example after the session expired |
| `unreadable` | The projector could not read the bytes, or the form version they name is not on the server (goes to the technical team, not the leader) |
| `after_close` | Reserved for the closure tools |

**Release.** A `no_live_sign_in` household is released when the same member signs in again on the same phone, never one marked lost or replaced, and that phone lists it by ID and hash (engineering default, OQ-35). Restoring a member, whatever the reason, releases together that member's households held `member_inactive` or `no_live_sign_in` and received since the stop, by the one job `held.release_member` (PA-44; S38). Until S38 is built, they stay held until a leader releases them. Households held `not_bound_phone` (checked first), households a leader has returned, and households sent while an owner's account was locked always wait for a leader.

Quality flags (soft checks, location, speed, an entry outside the collector's area) never hold a record. They mark it for review and it counts. This settles OQ-18 as an engineering default.

## 8. Changing, discarding and correcting

| The member wants to | Record is | What happens |
| --- | --- | --- |
| Change an answer | Draft | Edits the draft |
| Change an answer | Saved | A new draft opens from the saved answers; Save writes the next revision. Until then the household is not sent. The member can give the change up, after a question that names the family; one in which nothing was changed goes when it is left, or at the next start of the app (S18) |
| Change an answer | Sending | The Change button waits for the attempt to end. If a receipt came, the next row applies. |
| Change an answer | Received or later | Not possible on the phone. The member raises a correction request (online). |
| Abandon an unfinished form | Draft | Discard, after a confirmation that names the family. The draft is erased, because a family that stops part-way has not agreed to be recorded. Never offered for a saved record. (Engineering default; see OQ-21.) |
| Remove a saved record entered by mistake | Saved or later | Not possible. It is sent like any other. The member raises a correction request of the kind "this record should not exist"; a leader takes it to the two-person withdrawal path. |
| Family declines at the consent step, or changes that answer to no later | Draft, never saved | The member confirms the village. The draft is erased with everything in it and the declined tally for the village goes up by one, both or neither. Nothing else about the family is stored. The tally travels in the check-in as a number. |

**An edit after a lost receipt.** The server commits revision 1 but the reply is lost, so the phone still shows Saved. The member changes an answer and revision 2 is sent. The server answers `already_held` with the receipt for revision 1. That receipt's hash matches a retained revision, so the record becomes Received at revision 1 and gets the flag `change_not_sent`. Revision 2 stays on the phone, and the member is offered a correction request filled in from the difference. The edit is never lost and nothing is sent for ever. A record with `change_not_sent` is never trimmed, even after the correction is raised: its later revision stays on the phone, because only a signed statement may release record bytes (engineering default). This keeps the plan's rule that nobody edits a record from a phone after the server holds it. If revision 2 changed the village or the list of people, no correction carries it, because a sent household is finished (PA-39): a person found later is entered as a new entry, and a household sent with the wrong village goes through the withdrawal route and is entered again.

## 9. The ten cases the owner asked about

| # | Case | What happens |
| --- | --- | --- |
| 1 | Records created offline | Each Save writes a revision and shows the tick and reference at once. Home shows the count waiting. |
| 2 | Records edited offline | Before a receipt: a new revision. After: a correction request, raised when online. |
| 3 | Records deleted offline | There is no deletion of saved records. A draft can be discarded. A mistake is withdrawn later by two people. |
| 4 | Connectivity returns | A sync run starts at once: batches, oldest first; then the check-in if one is due (PA-33). |
| 5 | Sync fails halfway | Items already receipted are Received. The rest stay Saved and go again. Each item commits on its own. |
| 6 | App killed during sync | On disk every unsent record is Saved. The next start sends them; a record the server had committed gets the same receipt. |
| 7 | Same data submitted twice | The same receipt comes back and nothing is stored twice. |
| 8 | Two authorised users edit the same record | Cannot happen from phones. On the server, corrections are applied one at a time by the data team, each naming the version it was made against; if the record changed in between, the data team sees both and decides. |
| 9 | Server accepts some, rejects others | Every item has its own answer. Nothing is refused for its content: the answers are received, held, already held, or try later. |
| 10 | Sign-out with unsent records | Sign-out is guarded: the app offers Sync now and says what is waiting and what uninstalling would destroy. The records stay encrypted on the phone and go on that member's upload credential, held until that member signs in there again (PA-34). |

Also defined:

- **Sign-in expires while offline.** Collection carries on, and so does sending, on the upload credential; the households are held until the same member signs in again on that phone (PA-34). Only online screens wait for the OTP sign-in.
- **Member switched off, an owner locked, or a new phone.** The old phone can still upload with its upload credential; the records are held (section 7).
- **A second member signs in on the same phone.** They get their own empty database. The first member's file is untouched and unreadable to them; Home shows only a count of another member's unsent records. Those go when the first member signs in there again, or as held records on the upload credential.
- **App update with records waiting.** Bytes are never converted. Before a change to the phone database's structure the file is copied; after it, every record hash is verified; on failure the copy is restored.
- **A newer database than the app understands.** The app writes nothing and asks for an update.
- **A file that cannot be opened: its key is missing, or it is damaged** (PA-47, [ADR-0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md)). The app sets the file aside, never deleted, overwritten or re-created, opens a fresh file, and collection carries on at once. The member is told that earlier work has been kept and that they can carry on. The event goes in the next check-in, which also carries each kept file's number and unsent count (S17). At every start the app tries the kept file again; if it opens, every record hash is verified and its unsent records are sent by the sender for re-opened files (S16). Only these set a file aside: its key is absent, or the key store still fails after the restart; or SQLite answers "not a database" or "corrupt". Any other error, such as a full phone or a read or write that failed, never does. "Corrupt" during use is noted and acted on at the next start. The side files are renamed first and the main file last, so a kill in between never leaves an old write-ahead log beside the fresh file (PA-51). The steps before a file is set aside are in [security.md](security.md), section 5.
- **Phone full.** Warning before a form opens; a failed write leaves the draft intact and says so.
- **Wrong phone clock.** The server stamps its own time and keeps both. Trim timing uses server time only.

## 10. Letting go of a record

1. The nightly off-site copy is made from an exported database snapshot. The highest ledger number inside that same snapshot is written to a manifest stored with the copy.
2. After the off-site object is read back and its checksum matches, the server publishes the secured marker from the manifest, signed with the receipt key. The copy's own file was read to its end before that, or it is no copy, and the manifest says up to which number every entry and every record in it was found right; with one missing or changed it gives no marker. That the key of its holders opens it no night can prove: the restore check and the monthly drill do, and after a restore check that failed no marker is made, and no phone is told an earlier one, until a check has passed, of the same copy or of a newer one (S17).
3. At its next check-in the phone marks its receipted records up to that number Secured.
4. Seven days of server time later, at a check-in whose signed answer confirms that the server holds that revision, the record is Trimmed. A record the server does not hold is sent again instead (PA-25). One with a change that did not reach the server is never trimmed. The server is asked for it all the same, once a week, and if it does not hold it, the newest revision goes. After a restore check that failed, and until one has passed as in 2, the server signs no such answer, and no phone trims anything: while nobody knows whether a copy can be opened, the ledger may be the only one, and what a phone still has is all that there is besides (PA-67).
5. If the server ever loses recent data, the first ledger write after the restore raises the ledger epoch, with a floor M that is never typed: the head the restore left, read from the restore's own record, or a lower one (section 5). Every resend instruction is also kept outside the database, so the new epoch is one above any ever issued, no epoch is used twice and no floor is forgotten. While the markers are paused, the job that publishes them writes that there too, within 15 minutes and once for each epoch, so that a restore of an earlier copy does not make the server forget that it had lost entries (S17). The erasure list and everything else run after the raise. When a server was opened after a restore without a raise and has given receipts since, the raise refuses. Nothing is restored again then, because that would lose what came since: a copy is made of the server as it is, with the API stopped, and the epoch is raised from that one, with floor 0 (S17). A failover that drops committed entries is a restore; if one ever happens unnoticed, the `held` check stops any trim of a record the server lost, and one missing record with a receipt of the server's own that phones may still believe stops all markers until the epoch is raised: a receipt of the current epoch, of an earlier one whose number no floor since lies below, or of a later one, when a copy from before a raise was restored and nobody raised the epoch again (S17). So does the publisher when the ledger no longer has the last entry of the newest copy, for which it looks every 15 minutes; and as long as the markers stand still, no phone is told an older one either (S17). Phones send again everything they hold in full above M, and report by ID any trimmed record above M. Records at or below M stay as they are: the phone keeps M, accepts an older-epoch receipt at or below it (a reply lost before the restore comes back that way), and a marker of the new epoch secures them. A phone that missed several restores receives every instruction since its epoch and applies them oldest first (PA-25). With each new epoch it also sets the marker of its form versions back to 0, because a restored server counts on from the copy and gives the same numbers to other changes (S10, S17). It keeps the version of its places: that number and those of the rows come from the files in the repository, so a list that is loaded again gives each row the number that it had, and a fetch from 0 would cost every phone the whole list just when all of them send again.
6. Members and phones added after the copy are missing from a restored server. At the next OTP sign-in the phone sends the member and phone IDs it already holds, and the server makes the missing rows with those IDs, so every record saved on that phone still matches and arrives. If the member was entered again and already has another ID, the phone's is kept in `member.former_ids`, and records under it are accepted as that member's (S05, S08; PA-51).

Until the nightly off-site copy runs against real storage, the marker stays at zero and phones trim nothing. A stand-in marker is allowed only in development and test builds, and CI checks that a release build cannot use it.

## 11. Reconciliation

Each night the server checks, per phone and in total, that receipts issued, submissions stored and ledger entries are equal, and that each phone's reported counts and newest receipt fit what the server holds. Any difference goes to the status card and the technical team (master plan Part 8). The totals and the chain of the ledger are read whole; everything else begins behind the last night that found it right, so a difference is told again every night until it is gone. What a restore took is no difference once the epoch was raised (S17).

## 12. Compatibility for the whole census

- Every released app version and form version can upload until the census closes. A minimum app version may stop new collection, never upload.
- The server keeps a projector for every byte-format version and form version ever released, with tests, because the register is rebuilt from stored submissions.
- Each release records its real requests as fixtures; CI replays the fixtures of every released version against the current server.
- The phone database changes by adding tables and columns only. Only a new store build can carry a schema or byte-format change (PA-46).

## 13. Tests that must exist

| Area | Test | Where it runs |
| --- | --- | --- |
| State machine | Every allowed move and every refused move in section 3 | Unit, every change |
| Failure table of master plan Part 8 | One named test per row; the list is kept beside the suite and checked against the table | Fault suite, tier 1 |
| Idempotency | The same batch twice; a batch repeated after a lost reply | Tier 1 |
| Household first | No request before a batch; the check-in only at its five moments; a newer-epoch receipt retried once; a background run with nothing waiting makes no request | Tier 1 |
| Check-in report | A lower counter replaces nothing and is still answered; an event sent 5 times is stored once; the trim cap holds | Tier 1 |
| Sessions | One renewal for many sends; an expired session, a switched-off member and a locked owner send on the credential and are held; release after a sign-in on the same phone only; a restore releases that member's held households together, except `not_bound_phone` | Tier 1 |
| Lock order | Checkpoints and sync items at once: 0 deadlocks | Interface |
| Edit after a lost receipt | Section 8's case ends Received with `change_not_sent`, with both revisions on the phone | Tier 1 |
| Atomic items | One bad item in 20; connection cut after 7 answers | Tier 1 |
| Receipts | Wrong hash, wrong ID, bad signature, unknown key, an older epoch above a floor or with no resend instruction: none marks a record sent. A receipt signed by the spare key is accepted, and so is an older-epoch receipt at or below every later floor. | Unit and tier 1 |
| Restore after a lost reply | Reply lost, then a restore with the floor above that entry: the record becomes Received on the old-epoch receipt and is Secured by the next marker | Tier 1 |
| Two restores while offline | A record above the first floor and below the second is sent again and never Secured on its old receipt; a withheld instruction leaves 0 records secured; the floor is the head the restore left, even with an entry written before the raise, or a lower one where section 5 says so | Tier 1 |
| Restore order and epochs | One copy restored twice raises two different epochs; an erasure made after the copy is applied again only after the raise; a record the server lost with no raise is never trimmed and is sent again; another member's records on a shared phone are sent again | Tier 1 |
| Kill and restart | Killed during Save, during a request and during the write of receipts, 100 times each | Tier 2 |
| Random faults | Random sequences of faults and edits never lose or double a record | Tier 1, property test |
| Secured and resend | Marker from the manifest only; an unsigned or old-epoch marker is ignored; resend returns what the phone still holds | Tier 1 |
| Shared phone | Second member sees none of the first member's records; the first member's unsent records still arrive | Tier 2 |
| Storage | Phone full; clock set back and forward; schema newer than the app; migration failure restores the copy | Tier 2 |
| A file that cannot be opened | Key missing, and file damaged: the kept file's checksum is unchanged, a fresh file opens, no reference repeats; when the kept file opens again its unsent records are sent once | Unit and tier 1 |
| Old versions | Fixtures of every released version replayed against the current server | CI, every change |
| Volume | 2,000 households offline across restarts, then synced at 50 kbit/s with 1 second delay and 5 percent loss | Tier 1, and on a real phone |

Every row that is about the phone has a twin in Jest, on a clock that the test moves (S16): each module beside its code in `apps/mobile/src/services/sync/`, and the app as it is put together, with its files, sign-ins and background task, in `apps/mobile/src/services/sending/`.

Tier 1: the engine and record store run headless against the real server with fault switches: `tools/fault-injection/`, with the named tests in `suite/`, the random walks in `runner/walk.ts` and the list for the failure table in `failure-table.yaml` (S16). Tier 2: an Android emulator in CI, with `tools/phone/sync-flows`, and for the kills during Save `kill-during-save` of `tools/phone/form-flows`. Tier 3: real phones. See [test-strategy.md](test-strategy.md).
