# Record byte format

What a phone writes down at Save, sends, and never changes; and what the server stores and hashes as it came ([ADR-0056](../../../docs/decisions/0056-record-byte-format-version-1.md)).

- `format-1.schema.json`: what the bytes of format 1 hold. A JSON Schema of draft 2020-12.
- `vectors/format-1.json`: 40 contents with the exact bytes and the SHA-256 hash. The names in them come from `tools/synthetic/`.

## Writing format 1

1. **Text answers** are tidied, and nothing else is changed in them: half a surrogate pair becomes U+FFFD; Unicode NFC; every run of spaces becomes one U+0020; a space at either end goes. Spaces are U+0000 to U+0020, U+007F to U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF. The joiners U+200C and U+200D are not spaces and stay. A text with nothing left is `null`.
2. **Lists of codes** (several choices, the flags) are sorted by code point. `persons` keeps its order.
3. **JSON**, in UTF-8 with no byte-order mark. The keys of each object are sorted by code point. No white space outside a text. In a text only `"`, `\` and the control characters below U+0020 are escaped, and rule 1 leaves none of those. Numbers are whole, with no point and no exponent.
4. The hash is SHA-256 over those bytes, in lower-case hex.

## Reading it

- Take the bytes as they are. Nobody writes them again to compare them.
- `null` is asked and not answered. An absent key is not asked. `not_said` is an option like any other.
- Do not refuse a text for its form: a phone composes with the Unicode version that its system has.
- The server stores and receipts any bytes. When it holds the record as unreadable is in the [data dictionary](../../../docs/data-dictionary.md#how-a-record-becomes-rows).

The vectors are written by `tools/synthetic/format1-vectors`, with a writer in Python that was made from this page (`tools/synthetic/format1.py`). The phone's writer is `apps/mobile/src/services/record-store/serialise.ts`. A test on each side compares the two. The server's reader is `server/app/modules/sync/format1.py`.
