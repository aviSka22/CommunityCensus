# Receipts and the signed parts of a check-in

What the server signs, and what a phone checks before it believes it ([ADR-0022](../../../docs/decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md); [sync-protocol](../../../docs/architecture/sync-protocol.md), sections 4, 5 and 10). There are four texts: the receipt of a record, and in the answer to a check-in the secured marker, the resend instruction and the held list.

- `vectors.json`: receipts as they stand in an answer, right and wrong ones.
- `checkin-vectors.json`: the same for the three signed parts of a check-in's answer.
- `test-public-keys.json`: the public halves of keys whose private halves are published. The server does not start on live with one of them. A fixed key for tests is added to `tools/keys/published.py`, never here by hand.

## What all four texts share

UTF-8, with a line feed (U+000A) between the lines and none at the end. The first line says what kind of text it is, so a signature for one kind is never good for another. The last line is `key_id`, the key that signed: the first 16 lower-case hexadecimal characters of the SHA-256 of its raw 32-byte public half. Numbers stand in decimal, IDs in lower case with hyphens, times in UTC as `YYYY-MM-DDTHH:MM:SS.ffffffZ`, always with six decimals.

The signature is Ed25519 (RFC 8032) over those bytes, in standard base64 with its padding. The signature of one text by one key is always the same.

None of these texts ever changes, because released phones check them for the whole census. A later version of one, or another kind, gets another first line.

In an answer the fields of a text stand beside `signature`, written exactly as in the text; only revisions, epochs, floors and ledger numbers are JSON numbers. Take a time as it came: one that is read and written again loses decimals in most languages, and the signature fails.

## The receipt

Eight lines:

| Line | Form |
| --- | --- |
| `census-receipt-v1` | As it stands here |
| `record_id` | The household's ID, in lower case with hyphens |
| `rev` | The revision, in decimal |
| `payload_hash` | SHA-256 of the record's bytes, 64 lower-case hexadecimal characters |
| `ledger_no` | In decimal |
| `ledger_epoch` | In decimal |
| `server_time` | When the server stored the record |
| `key_id` | As above |

That a household is held stands beside the receipt and not in the signed text: it changes only the word that the member sees, never whether a record is sent.

## The secured marker

The ledger of an epoch is, up to a number, in an off-site copy that was read back. Six lines:

| Line | Form |
| --- | --- |
| `census-secured-v1` | As it stands here |
| `secured_up_to` | The highest ledger number inside that copy |
| `ledger_epoch` | In decimal |
| `source` | `offsite`, or `standin` in development and test, where no such copy exists |
| `published_at` | When the server published it |
| `key_id` | As above |

## The resend instruction

A restore began this epoch, and up to the floor every earlier receipt is still true. What a phone holds above it goes again. Five lines:

| Line | Form |
| --- | --- |
| `census-resend-v1` | As it stands here |
| `ledger_epoch` | The epoch that began |
| `floor` | The last ledger number that the restore left, or a lower one (sync-protocol, section 5); 0 when no earlier receipt is true for certain |
| `issued_at` | When the epoch was raised |
| `key_id` | As above |

## The held list

Which of the records that a phone named as due to trim the server holds with these very bytes. Three lines and one for each record:

| Line | Form |
| --- | --- |
| `census-held-v1` | As it stands here |
| `server_time` | The `server_time` of the answer in which the list stands |
| one line for each record | `record_id`, one space (U+0020), `payload_hash`; in the order of the IDs as texts |
| `key_id` | As above |

In the answer the records are a list, `records`, of `record_id` and `payload_hash`. The phone puts the lines together in the order in which they came. A list of none is signed too: a due record that a good list leaves out is not held, and goes again. A list counts for the answer that brought it and is never kept for the next.

## The vectors

`trusted_keys` are the keys that the app would carry, the current one and the spare: the keys of TEST 1 and TEST 2 of RFC 8032, section 7.1.

In `vectors.json`, `phone_holds` is the one record on the phone, with the hash of each revision it kept. For each vector:

| Field | Meaning |
| --- | --- |
| `receipt` | As it stands in an answer |
| `signed_text` | What the phone puts together from that receipt's own fields |
| `fails` | `null` for a good receipt; otherwise the first field at which the phone must stop, when it checks in this order: `record_id`, `payload_hash`, `rev`, `key_id`, `signature` |

The epoch is not judged there: which one a phone accepts depends on what the phone has heard (sync-protocol, section 5).

`checkin-vectors.json` has the same for `secured`, `resend` and `held`, each with `phone_holds` as the phone stands when the answer comes. A vector has `answer`, the part as it stands in an answer, `signed_text` and `fails`, for a phone that checks in this order:

| Part | The phone checks | It is what only this check refuses |
| --- | --- | --- |
| `secured` | `key_id`, `signature`, `ledger_epoch`, `secured_up_to`, `source` | Another epoch than the phone's; a lower number than it has; a stand-in, unless the build accepts one (`accepts_standin`) |
| `resend` | `key_id`, `signature`, `ledger_epoch` | Any epoch but the one after the phone's |
| `held` | `key_id`, `signature`, `server_time` | Another time than that of the answer (`phone_holds.server_time`) |

A vector of `held` also has `confirms`: the records of `phone_holds.due` that this list lets the phone trim.

All three files are written by `tools/keys/receipt-vectors` with the server's own signer (`server/app/modules/sync/receipts.py`), and a test compares them byte for byte.
