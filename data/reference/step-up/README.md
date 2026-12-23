# Step-up proofs

What a phone sends with a risky request to show that its member has just unlocked it, and what the server compares it with ([security.md](../../../docs/architecture/security.md), section 3; [ADR-0023](../../../docs/decisions/0023-sessions-upload-credential-and-step-up-proof.md)).

- `vectors.json`: requests, each with the one proof that fits it. The server and the phone are tested with the same file.

## The text under a proof

UTF-8. Four lines with a line feed (U+000A) between them and none at the end:

| Line | Form |
| --- | --- |
| The nonce | As it stood in the answer to the challenge: standard base64 with its padding |
| The method | In capital letters |
| The path | As it is sent, from `/v1/` on, without the address of the server and without a query |
| The body | SHA-256 of its bytes as they are sent, 64 lower-case hexadecimal characters. Without a body, of zero bytes. When the body is compressed on its way, of the bytes before that |

The proof is HMAC-SHA-256 (RFC 2104) over those bytes, in standard base64 with its padding. Its key is the secret of the phone: 32 raw bytes, not their base64.

Hash the text that is sent, never an object that is made into text a second time: other spaces or another order of the keys give another proof.

## The vectors

| Field | Meaning |
| --- | --- |
| `phone_holds` | The secret that this phone registered, in base64. It belongs to nobody: it is the SHA-256 of a name |
| `nonce`, `method`, `path`, `body` | The request. An empty `body` means none |
| `text` | The four lines |
| `proof` | What the phone sends |

Every request differs from the first in one thing, and so every proof is another one.

The file is written by `tools/keys/step-up-vectors` with the server's own functions (`server/app/core/stepup/proof.py`), and a test compares it byte for byte.
