# Receipts

What the server signs to say that it holds a record, and what a phone checks before it calls the record sent ([ADR-0022](../../../docs/decisions/0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md); [sync-protocol](../../../docs/architecture/sync-protocol.md), sections 4 and 5).

- `vectors.json`: receipts as they stand in an answer, right and wrong ones.
- `test-public-keys.json`: the public halves of keys whose private halves are published. The server does not start on live with one of them. A fixed key for tests is added to `tools/keys/published.py`, never here by hand.

## The signed text, version 1

UTF-8. Eight lines with a line feed (U+000A) between them and none at the end:

| Line | Form |
| --- | --- |
| `census-receipt-v1` | As it stands here |
| `record_id` | The household's ID, in lower case with hyphens |
| `rev` | The revision, in decimal |
| `payload_hash` | SHA-256 of the record's bytes, 64 lower-case hexadecimal characters |
| `ledger_no` | In decimal |
| `ledger_epoch` | In decimal |
| `server_time` | UTC, `YYYY-MM-DDTHH:MM:SS.ffffffZ`, always with six decimals |
| `key_id` | The key that signed: the first 16 lower-case hexadecimal characters of the SHA-256 of its raw 32-byte public half |

The signature is Ed25519 (RFC 8032) over those bytes, in standard base64 with its padding. The signature of one text by one key is always the same.

This text never changes, because phones keep receipts and check them for the whole census. Another kind of text gets another first line; a later version of this one would too.

## A receipt in an answer

The seven fields of the text and `signature`. `rev`, `ledger_no` and `ledger_epoch` are numbers, the others texts, each written exactly as in the signed text.

- Take `server_time` as it came. A time that is read and written again loses decimals in most languages, and the signature fails.
- That a household is held stands beside the receipt and not in the signed text: it changes only the word that the member sees, never whether a record is sent.

## The vectors

`trusted_keys` are the keys that the app would carry, the current one and the spare: the keys of TEST 1 and TEST 2 of RFC 8032, section 7.1. `phone_holds` is the one record on the phone, with the hash of each revision it kept. For each vector:

| Field | Meaning |
| --- | --- |
| `receipt` | As it stands in an answer |
| `signed_text` | What the phone puts together from that receipt's own fields |
| `fails` | `null` for a good receipt; otherwise the first field at which the phone must stop, when it checks in this order: `record_id`, `payload_hash`, `rev`, `key_id`, `signature` |

The epoch is not judged here: which one a phone accepts depends on what the phone has heard (sync-protocol, section 5).

Both files are written by `tools/keys/receipt-vectors` with the server's own signer (`server/app/modules/sync/receipts.py`), and a test compares them byte for byte.
