# ADR-0056: Record byte format, version 1

- **Status:** Engineering default, 2026-12-22 (S06). **Stable:** format 1 is never changed. A different way of writing is format 2, beside it.
- **Source:** Master plan Part 8 ("Saving") and Part 10; extends [ADR-0021](0021-record-bytes-hashing-identifiers-and-household-reference.md)
- **Related:** ADR-0014; ADR-0035; [sync-protocol.md](../architecture/sync-protocol.md), section 2; S06; S07; S08; S10

## Decision

- The exact rules are in [`data/reference/record-format/README.md`](../../data/reference/record-format/README.md), the schema and 40 vectors beside it. A reader or a writer can be made from those three alone.
- What the stage file left open is settled so:
  - **Spaces** are named one by one, control characters included, because each language's own "space" means another set, and PostgreSQL cannot hold U+0000 in a text. The joiners that Kannada needs stay.
  - A text answer with nothing in it but spaces is `null`: asked and not answered.
  - Half a surrogate pair, which UTF-8 cannot hold, becomes U+FFFD. Nothing else that was typed is ever refused.
  - No code stands twice in a list of codes.
- The phone's writer refuses content that is not format 1 and says only where. That is a fault in the app, never something a member typed; Save then fails and the draft stays.
- A server keeps what it receives, also when it does not fit the schema (sync-protocol, section 1).
- The question codes of the core form are in `data/reference/forms/core-codes-v1.json`. The format does not know them: a question added later needs no new format.

## Reason

- Bytes are never converted, so a doubt left open here would stay in the register for good.
- The vectors were made by a second writer, in another language and from the description, so the two check each other.

## Rejected

- RFC 8785 (canonical JSON). It adds rules for fractions, which the format does not have, and sorts by UTF-16 unit; for our keys the result is the same.
- Leaving the tidying of text to the server. The hash must cover what the family's record says.
- Compatibility composition (NFKC). It changes what was typed.
- Checking option codes at Save against the code file. A phone with an older file could then not save.

## What follows from it

- S07 builds the content; S08 writes the server's reader from the same three files. Every format ever released keeps its reader.
- Unicode grows. Two phones may compose a character of a later version differently, so no reader refuses a text for its form.
