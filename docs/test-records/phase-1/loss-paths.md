# Ways in which a saved record could be lost

The list that S09's completion conditions ask for: every row of the failure table of [master plan](../../master-plan.md) Part 8, and every case of [sync-protocol](../../architecture/sync-protocol.md), section 9. Each has a test that covers it now, a later stage that covers it, or the words "cannot be designed away". What happens in each case stands in those two documents and is not repeated here.

- **By whom and on what:** the reviewing session of [receipt-review.md](receipt-review.md), on commit e3c62d4, 2026-12-22. What it ran, with the numbers, is in section 8 there.
- **Covered now** names tests that exist and that this session or CI ran on that commit. They run on a computer: the app's own code on real SQLite files, and against the real server. **No row has been shown on a phone, an emulator or a simulator.** S09's flows there (activity 9) are open.
- **Later** names a stage and its planned tests. They are plans, not results.
- `run <name>` is a case of `tools/fault-injection/run`. Other names are test files in `apps/mobile/src/` or `server/tests/sync/`, with the words of the test or what `pytest -k` takes.

**Result.** No known way loses a saved record while its phone and its file still exist and open. Three ways lose records that were never sent, and no design prevents them: the app is removed, the phone is lost, or the key of a file never comes back. No row is without a test or a named stage.

## 1. The failure table of Part 8

| # | Case | Covered now | Later |
| --- | --- | --- | --- |
| 1 | The app crashes during a form | `store.test.ts` "keeps every answer as it was given, and is there after the app was killed"; `flow.test.ts` "holds each answer at once, and opens again at its page after the app is gone" | S13 `kill-each-step` |
| 2 | It crashes during Save | `record-store/kill.test.ts` "leaves no half of a record"; `store.test.ts` "leaves the record or the draft, whichever step is the last before" | S07 and S16 `kill-during-save` on an emulator |
| 3 | The network drops or switches during upload | `run network-drop-during-upload` | S09 on an emulator; S16 `drop-every-30s` |
| 4 | The same batch is sent twice | `test_batch -k very_same_receipts`; `run same-batch-twice` | |
| 5 | The server is down | `run server-down`; `run server-error-before-commit` | S16 `server-down-30-minutes`, `retry-schedule`, `return-spread`: until then a failed run is tried again only at the next trigger |
| 6 | The server commits and the reply is lost | `run reply-lost-after-commit`; `sender.test.ts` "is told apart too where the first receipt was lost" | S16 `edit-after-lost-receipt` |
| 7 | The database is restored to an earlier point | Nothing sends again yet. Until S17 no phone removes anything: `initial.test.ts` "the database itself refuses", `moves.test.ts` "never lets a household leave the phone before the server has secured it". Receipts of a new epoch fail, and those records stay Saved | S17 `restore-and-resend`, `joined-after-copy`, `old-epoch-after-resend`, `reply-lost-then-restore`, `two-restores-offline`, `floor-is-head`, `same-copy-twice`, `held-before-trim`, `restore-shared-phone`; S44's drills |
| 8 | The phone restarts or the battery dies | `run kill-during-upload`, `run kill-during-receipt-write`; `sync/kill.test.ts` "marks none as sent that is not, and loses none". Each commit is flushed: `database.test.ts` "refuses a phone that does not flush every commit". A kill of the app is not a loss of power: that is FV-S13-01 | S16's kills on an emulator |
| 9 | The app is updated with records waiting | `runner.test.ts` "puts the copy back when" and "loses nothing wherever the app is killed when a change"; `older-structure.test.ts` "are on structure 2 with every hash verified, byte for byte as they were" | S21, from the kept Phase 1 build |
| 10 | The phone is full | `flow.test.ts` "warns below 50 MB, and says nothing where it cannot tell"; `database.test.ts` "writes nothing when the phone is full at the commit"; `store.test.ts` "a fault during Save"; `sender.test.ts` "leaves every household whole and goes on later" | S13 `storage-full-mid-form`; S16 `storage-full-on-receipt` |
| 11 | The phone's clock is wrong | The server writes its own time beside the phone's: `test_batch -k good_record`. No receipt check reads a clock. The phone's time only orders what is sent | S16 `clock-jump`; S17 `clock-forward-no-trim` |
| 12 | The member signs out | The app has no sign-out yet. A second member's sign-in leaves the first one's file as it is: `member-files.test.ts` "gives a second member an empty file, and leaves the first one as it is" | S19 `sign-out-waiting`; S16 `shared-phone` |
| 13 | The member is switched off with records waiting | `test_who_sends -k why_it_is_held`; `run held-on-credential`; `sender.test.ts` "is the credential alone after" | S27. A locked owner's records wait on the phone until S16 `expired-sends-on-credential` |
| 14 | The app is uninstalled or its data cleared | **Cannot be designed away.** | Safeguards: S19's words at sign-out; S50's training; the paper tally |
| 15 | The phone is lost, stolen or broken before sync | **Cannot be designed away.** | Safeguards: sync every evening and the paper tally (S32, S50); S19's reminders at 24 and 48 hours; named places to sync (IN-G1-11, IN-G2-10); S26 and S27, so that a phone that is found can still send. The leader's view of unsent counts was dropped (PA-29) |

## 2. Section 9 of the protocol

| # | Case | Covered now | Later |
| --- | --- | --- | --- |
| 1 | Created offline | `store.test.ts` "writes the record and its bytes down, and closes the draft"; `navigation/sending.test.tsx` "says without a network that sending needs it, and goes on collecting" | S07 `core-form-offline-20` on an emulator |
| 2 | Edited offline | No screen changes a saved record yet. The store and the sender keep every revision: `sender.test.ts` "a change saved while the household is on its way" | S16 `revisions-kept`, `change-while-sending`; S38 for corrections |
| 3 | Deleted offline | There is no such thing, and the database refuses it: `initial.test.ts` "the database itself refuses" | S13 for discarding a draft; S39 for withdrawal |
| 4 | The network returns | What waits goes at the next opening, return to the front, Save or Sync now: `triggers.test.ts` "a run is started by" | S16 `sync-now-and-network-change`: the network's return is no trigger yet |
| 5 | Sync fails halfway | `run one-bad-item-in-20`, `run cut-after-7-answers` | |
| 6 | The app is killed during sync | As row 8 above | As row 8 above |
| 7 | The same data twice | As row 4 above; `test_many_at_once -k ten_requests` | |
| 8 | Two people edit the same record | Two phones cannot hold one record. Another phone that sends its ID changes nothing: `test_batch -k first_copy_stands` | S38 |
| 9 | The server takes some and not others | `test_batch -k 19_nothing`; `run one-bad-item-in-20`. Nothing is refused for its content: `test_batch -k cannot_be_read_is_stored` | |
| 10 | Sign-out with unsent records | As row 12 above | As row 12 above |

What the section defines beside the ten:

| Case | Covered now | Later |
| --- | --- | --- |
| The sign-in expires while offline | Collecting goes on. Sending stops and Home asks for a sign-in; the records wait: `navigation/sending.test.tsx` "asks for a new sign-in where the session is over, and then sends by itself" | S16 `expired-sends-on-credential` |
| The member is switched off, an owner is locked, or a new phone is bound | As row 13 above | As row 13 above; S26 |
| A second member signs in on the same phone | `sender.test.ts` "a change of member during a run"; `wiring.test.ts` "gives neither their households nor their session to the one before" | S16 `shared-phone`: the first member's records go at once, without them |
| The app is updated with records waiting | As row 9 above | As row 9 above |
| The database is newer than the app | `member-files.test.ts` "writes nothing to a file of a newer app"; `local-store.test.ts` "leaves a file of a newer app alone" | S16 `newer-schema` |
| A file that cannot be opened | Section 3 | Section 3 |
| The phone is full; the clock is wrong | As rows 10 and 11 above | As rows 10 and 11 above |

## 3. A file that cannot be opened

Approved decision PA-47 ([ADR-0052](../../decisions/0052-a-file-that-will-not-open-is-set-aside.md)): the file is set aside unchanged and collection carries on in a fresh one, the same whether its key is missing or it is damaged.

| Point | Covered now, in `storage/member-files.test.ts` | Later |
| --- | --- | --- |
| The file keeps its bytes, and collection carries on | "is kept with the same bytes, and collection carries on in a fresh one", for each kind of trouble | |
| A kill at any step ends the same | "ends the same, wherever the app is killed" | |
| A full phone, a silent key store or a folder that cannot be read sets nothing aside | "never sets a file aside for"; "asks a silent key store three times, and changes nothing"; "takes no file for a lost one when the folder cannot be read" | |
| It is tried at every start, and opens again when its key returns | "is tried at every start, and does not change while it stays closed"; "opens again when its key returns, and the member stays in the current file" | |
| Home does not call its families sent | `navigation/sending.test.tsx` "never calls families sent that are in a file that was set aside" (DEF-12) | |
| Its records are sent once it opens | Nothing sends them yet. They wait in the file | S16 `kept-file-reopens`, `kept-file-closed` |
| Somebody hears of it | The event is written down on the phone | S17 `kept-file-report`; S27's notice to the leader |
| **The key never returns, or the damage is lasting** | **Cannot be designed away** for records that were never sent. The key store is the only place with the key, and that is what keeps a stolen phone's file closed | Safeguard: the paper tally (S32, S50). Those houses are visited again |

## 4. What the review of the sender found

None of these loses a record. Each keeps one waiting longer than it should, or says a wrong number. The IDs are those of [receipt-review.md](receipt-review.md), section 9; the stage's own list is in [S09](../../stages/S09-sender-fault-harness-phase1.md) under "For later stages".

| ID | What can happen | Why nothing is lost | Closed by |
| --- | --- | --- | --- |
| F2 | A trigger comes while an old request is dying. No run follows, and the record waits for the next trigger | It is Saved | S16 |
| F3 | A key store that never answers would stop sending until the app is opened again. Assumption: not seen on any phone | It is Saved, and collecting goes on | S16 |
| F4 | Twenty households that are never taken hold back all later ones | They are Saved. They would be lost with the phone, so this one matters the longer it lasts | S16 `stuck-after-five` |
| F7 | This list was missing | | This document |
| F8 | Twenty of the largest households do not fit into one request, which is refused whole, each time | They are Saved | S16, by a batch cut by size |
| F1, the rest | Home counts the families of a set-aside file as last counted. The review saw three cases: one family too few after a failed note at Save, one too many after a failed note at sending, and "No families yet" where the phone's index was lost with the key | The files are kept, whatever Home says. A member who believes "No families yet" may remove the app: see row 14 | S16 |
| | A locked owner's records are not sent on the credential, because `frozen` is not among the answers that switch to it | They are Saved | S16 |

## 5. What this list does not show

- Any of it on a real phone. The kills on an emulator are S09's activity 9 and S16's flows; the phone protocol is S21's (FV-S21-04).
- A loss of power, as against a kill of the app (FV-S13-01).
- A loss on the server's side after a receipt: backups, the marker and the restore belong to S03, S17 and S44. Until S17 every record is still on its phone as well.
