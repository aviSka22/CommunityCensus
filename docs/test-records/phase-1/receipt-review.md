# Review of the receipt design

The record that S09's completion conditions ask for before anyone builds on receipts (master plan Part 18, Stage 1, "Before moving on"). What a receipt is and how it is used stand in [sync-protocol](../../architecture/sync-protocol.md), sections 4 to 6, and its signed text in [data/reference/receipt](../../../data/reference/receipt/README.md). They are not repeated here.

- **Read:** the server's receipt, signing and batch code (S08), the phone's checks, sender and store (S09), the wiring of the app, and their tests. First on commit e3c0464, then again with the repairs on e3c62d4. Line numbers are those of e3c62d4.
- **By whom:** an independent reviewing session of the build (PA-49; package 09-R), on 2026-12-22. It wrote none of the code of S08 or S09. It is not a person, and it belongs to the same build: that is why section 11 has a line for the technical lead. Tests that it asked for were written by the session that builds S09.
- **Limits:** everything ran on one Linux machine with synthetic data. Section 10 says what was not looked at.

**Result.** The design holds. No way was found to mark a household as sent without a true receipt, and none by which a receipt or its check loses a saved record. Of the first round's eight findings, F1 (severity 2) and F5 are repaired and F7 is written; the other five, and six new ones of the second round, are of severity 3. Section 9 lists them all.

How the verdicts are meant:

- **Right, tried**: the code does what the document says, and a fault planted there by the review made a test fail.
- **Right, read**: the code does what the document says and a test covers it; no fault was planted there.

Server tests are named by file in `server/tests/sync/` and by what `pytest -k` takes. Phone tests are named by file in `apps/mobile/` and by the words of the test. `run <name>` is a case of `tools/fault-injection/run`, against the real server.

## 1. The four conditions of Part 8

| Condition | Where | Test | Verdict |
| --- | --- | --- | --- |
| The server hashed the exact bytes and got the phone's hash | `batch.py:162-168` hashes what it decoded, before anything else. The phone sends the stored bytes and the stored hash (`record-store/sending.ts:90-100`) | `test_batch -k damaged_or_is_too_large`, `test_batch -k 19_nothing` | Right, tried |
| The submission and its ledger entry were written in one transaction, and the commit was confirmed on durable storage | `batch.py:255-316` writes both, with the register and the receipt, in the one transaction of `core/db/engine.py:32-35`. Live refuses a database that answers before it has stored (`core/db/checks.py:11, 37`) | `test_failures -k rolls_back_that_record_alone`, `test_failures -k lost_database` | Right, read. See F13 |
| Only then does the receipt go out | The receipt is signed and logged inside the transaction, so that it exists exactly when the record does. The answer is given back only after COMMIT has returned (`batch.py:190-209`) | `test_failures -k no_receipt_leaves`: everything is written and signed, only COMMIT fails, and no receipt leaves | Right, read |
| The phone checks ID, hash and signature, stores the receipt and marks the record in one local transaction | Checks: `receipt-check.ts:71-83`. Storing: `record-store/sending.ts:113-151`, one exclusive transaction, on a file that flushes every commit (`storage/database.ts:38-43`) | `sending.test.ts` "goes with the state or not at all, whichever step is the last"; `run kill-during-receipt-write` | Right, tried |

## 2. The signed text and its fields

The server builds the text in `receipts.py:30-51`, the phone in `receipt-check.ts:41-52`. Both are held to the same committed vectors: the server's signer makes the files again byte for byte (`tools/keys/test_receipt_vectors.py -k made_again`), and the phone judges each vector as the file says (`receipt-check.test.ts`, "the receipts of data/reference/receipt").

| Part | What was looked at | Test | Verdict |
| --- | --- | --- | --- |
| The text as a whole | Eight lines, a line feed between them, none at the end, UTF-8. No field can hold a line feed on the server: each is a UUID, a number, a hash, a time or a key ID, so no two receipts share a text | `test_receipts -k always_was` | Right, tried |
| First line | Names the kind and the version. S17's other signed texts must begin with another line | `test_receipts -k always_was` | Right, read |
| `record_id` | From the request, as a UUID; lower case on both sides | `test_receipts -k nothing_else`; `run receipt-wrong-id` | Right, tried on the phone |
| `rev` | Of the copy that is stored. For a repeat it is the first copy's, not the one just sent | `test_batch -k first_copy_stands` | Right, tried |
| `payload_hash` | As `rev` | `test_batch -k first_copy_stands`; `run receipt-wrong-hash` | Right, tried |
| `ledger_no` | Taken under the lock of the one head row (`ledger/service.py:46-60`) | `test_many_at_once -k without_a_gap` | Right, tried |
| `ledger_epoch` | From the same head row | `test_batch -k good_record`, stored in epoch 3 | Right, tried |
| `server_time` | The database's clock at the ledger entry, the same as `received_at`. Signed and answered in one form with six decimals; the phone puts it into the text as it came and never reads it as a time. A time without a zone is refused | `test_receipts -k without_a_zone`; `test_batch -k good_record` | Right, tried |
| `key_id` | Inside the signed text, so a receipt cannot be moved under another key's name | `test_receipts -k nothing_else`; `sender.test.ts` "an unknown key under the name of a known one" | Right, tried |
| `signature` | Ed25519, base64 with padding. The phone takes only the exact spelling and checks by the letter of RFC 8032 (`receipt-check.ts:54-65`) | `receipt-check.test.ts` "take no signature that is not written as one"; `run receipt-bad-signature` | Right, tried. That the strict rule is chosen is read only: a looser one fails no test, and without the key it gives an attacker nothing |
| Held, and why | **Outside the signature on purpose.** It changes only the word the member sees. A forged or missing mark cannot make a record sent or unsent: with any of the three answers the same checks decide (`sender.ts:99-114`) | `sender.test.ts` "the answer for one household" | Right, tried |

## 3. The keys

| Point | Where | Test | Verdict |
| --- | --- | --- | --- |
| Key ID: the first 16 hexadecimal characters of the SHA-256 of the raw public half | `core/receipt_key.py:37-39`; the build works it out again and stops at another name (`config/receipt-keys.ts:19-30`) | `tools/keys/test_receipt_vectors.py -k named_by_its_public_half`; `receipt-keys.test.ts` "stops the build at" | Right, tried |
| The private half on the server | Read from one setting, never shown, logged or answered; an error says only that its form is wrong | `test_receipts -k does_not_show_its_key`, `test_receipts -k wrong_form` | Right, read |
| Making a pair | A new file, readable by its owner alone; an existing file is never written over (`sync/keypair.py:17-23`) | `test_receipts -k new_pair`, `test_receipts -k never_written_over` | Right, read |
| Published test keys on live | The server refuses to start (`core/config/settings.py:207-211`) | `server/tests/core/test_configuration.py -k anyone_can_sign_with` | Right, tried |
| Published test keys in the real app | The build stops (`config/receipt-keys.ts:48-51`), since 5c7416a | `receipt-keys.test.ts` "stops the build of the real app at a key whose private half anyone can read" | Right, tried. See F5 and F11 |
| Which keys an app believes | Those of the build alone; the real app takes none from outside. Without a key nothing is ever marked sent, which is the safe side; S29 is to refuse to release such a build | `receipt-keys.test.ts` "is never told to the real app"; `receipt-check.test.ts` "take no receipt where the app was built without a key" | Right, tried |
| The spare | Any key the app carries is as good as another, by its ID. No order, no date, no end | `run receipt-spare-key`; `sender.test.ts` "is not one that is signed with the spare" | Right, read. See F11 |
| A change of key on the server | A receipt that was given stays as it was, under its old key | `test_batch -k new_signing_key` | Right, read |
| Custody by people | Two key holders, the spare's private half offline ([security.md](../../architecture/security.md), section 7) | None: it is people's work | Not looked at. No real key exists yet |

## 4. What the server does with one record

S08, "Each item, in its own transaction".

| Step | Where | Test | Verdict |
| --- | --- | --- | --- |
| Too large, or another hash: `try_later`, nothing stored, the wrong hash audited | `batch.py:162-168` | `test_batch -k damaged_or_is_too_large` | Right, tried |
| Erased: the receipt again, nothing stored | `batch.py:191-193`. Until S39 the list is a stand-in that knows of none | `test_batch -k erased_record` | Right, read |
| Already there: the first copy stands and its logged receipt comes back; an alert for another phone, a lower revision or other content | `batch.py:211-243` | `test_batch -k very_same_receipts`, `test_batch -k first_copy_stands` | Right, tried. See F12 |
| Whether and why it is held is told only to the member who sent it (PA-55) | `batch.py:227, 241-242` | `test_batch -k nobody_else_is_told` | Right, tried |
| Bytes that name another member or phone: `try_later(sign_in)`, nothing stored; a former ID is the member | `batch.py:199-208, 245-253` | `test_batch -k somebody_else`, `test_batch -k former_id` | Right, tried |
| Stored: ledger entry, submission, register, receipt, in that order | `batch.py:255-316` | `test_batch -k good_record` | Right, read |
| What cannot be read is stored, signed for and held; it never costs the receipt | `batch.py:319-341`, a savepoint around the register | `test_batch -k cannot_be_read_is_stored`, `test_failures -k projector_itself` | Right, tried |
| Two requests at once: one stores, the other finds it | `batch.py:171-175` | `test_failures -k meet_at_the_insert`, `test_many_at_once -k ten_requests` | Right, tried |
| A lock that does not come free, a lost database: `busy`, and what was committed stays | `batch.py:133-142` | `test_failures -k slow_ledger`, `test_failures -k lost_database` | Right, read |
| Why a record is held at arrival: the phone first, then the member, then the credential | `holds.py:14-26`, `resolver.py:40-66` | `test_who_sends -k why_it_is_held` | Right, tried |
| One answer for each record, in order; one bad record costs the others nothing | `batch.py:119-149` | `test_batch -k 19_nothing`; `run one-bad-item-in-20` | Right, tried |

## 5. What the phone does with each answer

| Answer | Where | Test | Verdict |
| --- | --- | --- | --- |
| The reply counts only as a 200 with exactly one answer for each household, in order | `sender.ts:64-71, 156-160` | `sender.test.ts` "leaves every household saved"; `client.test.ts` "a route where nothing but 200 is an answer" | Right, tried |
| `received` with a true receipt: Received | `sender.ts:99-115` | `sender.test.ts` "%s, with a true receipt" | Right, tried |
| `held` with a true receipt: Held, with the reason where it is a code | the same | the same; `run held-on-credential` | Right, tried |
| `already_held` with a true receipt: by the first answer where it is told, otherwise Received (PA-55) | `sender.ts:111-113` | the same; `run same-batch-twice`; `run reply-lost-after-commit` | Right, tried |
| `try_later`: stays Saved; `busy` is not counted against it | `sender.ts:99-102` | `sender.test.ts` "that proves nothing leaves it saved" | Right, tried |
| An answer that the app does not know, or none: stays Saved, even with a true receipt beside it | the same | the same | Right, read |
| Any of the three with a receipt that fails: stays Saved, is counted, goes again | `sender.ts:104-110` | `sender.test.ts` "marks nothing sent"; `run receipt-` | Right, tried |
| No answer at all, or none within 30 seconds | `sender.ts:146-155`, `network/client.ts` | `sender.test.ts` "is what comes after 30 seconds"; `run network-drop-during-upload` | Right, tried |

## 6. The checks before a household counts as sent

Section 5 of the protocol, in `receipt-check.ts:71-83`. They run in a fixed order and stop at the first that fails (`receipt-check.test.ts` "stop at the first that fails, in the order of the plan").

| Check | Test beside that one | Verdict |
| --- | --- | --- |
| It is a receipt: every field there, of its kind, each number whole | "take for no receipt at all" | Right, tried |
| `record_id` is the household's own | `run receipt-wrong-id` | Right, tried |
| `payload_hash` is that of a revision still on the phone | "take a receipt for any revision that is still on the phone, and for no other" | Right, tried |
| `rev` is the revision with that hash | `sender.test.ts` "marks nothing sent", the wrong revision | Right, tried |
| `key_id` names a key of this build | `run receipt-unknown-key` | Right, read |
| The signature is good for the text of these very fields | `run receipt-bad-signature` | Right, tried |
| `ledger_epoch` is the phone's | "take no true receipt of another epoch than the phone's"; `run receipt-old-epoch` | Right, tried |

- **The epoch.** This stage takes only the phone's own epoch, 1. After a restore on the server every new receipt fails here until S17 brings the signed resend instruction and the floors. Records then stay Saved and nothing is lost. The rest of section 5, an older epoch at or below a floor, is S17's.
- **Only a passed check can store a receipt.** `keep` takes the type `VerifiedReceipt`, which only `checkReceipt` gives, and it looks up record, revision and hash once more inside its transaction (`record-store/sending.ts:113-124`).
- **An edit in between.** A receipt for an earlier revision marks that one sent, keeps the later one and sets `change_not_sent` (`sender.test.ts` "is not taken for sent, and stays on the phone").

## 7. The app's own wiring

The checks are worth nothing if the app gives them the wrong keys, store or sign-in. The first round found that no test ran the app's own parts together. `src/services/sending/wiring.test.ts` does since 7360faa. The first round's six faults were planted again, and one more: all seven are caught. Two others are not: F9 and F10.

## 8. What was run

| What | On | Result |
| --- | --- | --- |
| Faults planted in the phone's code, each against its tests | e3c0464 | 74 planted, 62 caught, 12 missed; one of the 12 changes nothing |
| Random runs with random faults, then with two members on one phone | e3c0464 | 400 and 200 runs: 0 households lost, 0 marked sent without a true receipt |
| The app killed at each step of the change to structure 2, then started and sent | e3c0464 | 6 of 6 kept and sent everything |
| Ten of the 12 missed faults again, and the looser signature rule | e3c62d4 | 10 caught, the looser rule not (section 2) |
| Thirteen new faults around the repairs and the wiring | e3c62d4 | 5 caught, 8 not (F9 to F11) |
| Faults planted in the server's receipt and batch code | e3c62d4 | 21 planted, 21 caught. Without a fault the 153 tests of the run pass: `test_receipts`, `test_batch`, `test_failures`, `test_who_sends`, `test_faults`, `test_configuration` and `tools/keys` |
| `tools/fault-injection/run` against the container stack | e3c62d4 | 31 of 31 cases, 0 skipped, 352 seconds, `KILL_SEED=767313`: 100 kills during upload (34 before the request was with the server, 29 while it worked, 37 while receipts were checked and written), 100 kills over the 169 statements after the reply |
| Jest on `src/services`, `src/storage`, `src/network`, `config` and `src/navigation/sending.test.tsx`, once, on a machine busy with other work | e3c62d4 | 532 of 545 passed. The 13 failures are the whole of `sending.test.tsx`: its first test ran over Jest's 5 seconds and the others failed after it (F14) |
| `sending.test.tsx` again by itself, nothing changed | e3c62d4 | 13 of 13 in 39 seconds |
| Three probes of Home's count for a file that was set aside | e3c62d4 | One family too few, one too many, and none at all: the rest of F1, in [loss-paths.md](loss-paths.md), section 4 |
| CI run 51168090911, read on GitHub | e3c62d4 | Nine of nine jobs green, `sync-faults` and `fixture-replay` among them |

## 9. Findings

Severity by [tests-ci](../../../.claude/rules/tests-ci.md). "S16" means that the point stands in S09's stage file under "For later stages". What each means for a record is in [loss-paths.md](loss-paths.md), section 4.

| ID | Finding | Severity | State on 2026-12-22 |
| --- | --- | --- | --- |
| F1 | Home said "All sent" while families waited in a file that was set aside | 2 | Repaired in e3c62d4 (DEF-12). Those families count as they were last counted, which can be too few or too many: S16 |
| F2 | A trigger that comes while an old request is dying starts nothing afterwards | 3 | Open, S16 |
| F3 | Reading the credential and keeping a token have no time limit. Assumption: no phone has been seen to do this | 3 | Open, S16 |
| F4 | Twenty households that are never taken hold back the later ones | 3 | Open, S16 |
| F5 | A production build took a published test key | 3 | Repaired in 5c7416a |
| F6 | The check of the production bundle does not look for the self-check route, which does not exist yet | 3 | Open, S09 activity 11 |
| F7 | The list of loss paths was missing | 3 | [loss-paths.md](loss-paths.md) |
| F8 | Twenty of the largest households are about 7 MB, and the server takes 6 | 3 | Open, S16 |
| F9 | No test notices when the app's client cannot renew a token (`services/auth/index.ts:31`). Every member would be asked to sign in again after each access token's life. The code is right | 3 | Open, new |
| F10 | No test notices when the app's triggers do not follow the store: `wiring.test.ts` signs in before `sending.start()`, and the app starts sending first. The code is right | 3 | Open, new |
| F11 | Small gaps, the code being right in each: that `app.config.ts` passes on the published keys and the production keys; that the app takes the spare from its build and not only the first key; two cases of counting several set-aside files | 3 | Open, new |
| F12 | Sync-protocol section 4, step 3, asks for an alert when `rev` "is not higher than the one held". That includes an exact repeat, which is ordinary. S08 and the code raise none for it, rightly. The sentence should leave the exact repeat out | 3 | Open, new, a wording |
| F13 | Live refuses `synchronous_commit` off but does not look at `fsync`, without which no commit is durable. Assumption: a hosted database does not let it be turned off | 3 | Open, new |
| F14 | On a busy machine the first test of `navigation/sending.test.tsx` took 27 seconds, over Jest's limit of 5, and all 12 after it failed too. A red run of this file then says nothing about sending. Why the later ones fail with the first was not looked into | 3 | Open, new |

**After this review,** by the session that joined the stage: F9, F10 and F11 have their tests since baa52c0, eight faults planted for them are caught; F14's file loads the pages before its first test since eb374ea; F12's sentence is changed; F13 is OQ-39 and line 17 of the provider checklist; F8 stands in S16's activity 8.

## 10. Not looked at

- Any phone, emulator or simulator: Ed25519, base64 and the secure store as they run in the app on a device. The self-check screen (activity 11) is to run the vectors there.
- A live or hosted server, and the custody of the real keys. No real key exists yet.
- TLS and pinning (S26), the marker, resend, floors and trimming (S17), the list of the erased (S39): not built.
- The libraries that sign, verify and hash, beyond what RFC 8032's published keys and our vectors show.
- A production bundle built by this review.

## 11. Signature

Master plan Part 18 and FV-S09-06 ([FIELD-VERIFICATION](../../FIELD-VERIFICATION.md)): the technical lead (D6) reads this record and signs it before gate G1. No session may fill in this line. It is empty until a person does.

| Technical lead (name) | Date | Commit read | Signature |
| --- | --- | --- | --- |
|  |  |  |  |
