# ADR-0021: Record bytes, hashing, identifiers and the household reference

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 8 ("Saving", "Identity", the paper tally) and Part 10; settles part of OQ-09
- **Related:** ADR-0011; ADR-0020; ADR-0022; ADR-0035; ADR-0036; [sync-protocol.md](../architecture/sync-protocol.md), section 2; [data-model.md](../architecture/data-model.md), sections 1 and 8; S06

## Decision

- At Save the record is written once as UTF-8 JSON: sorted keys, no extra white space, text in Unicode NFC, whole numbers only (coordinates as whole microdegrees). The bytes carry a format version.
- A question that was not asked is absent. A question asked and not answered is present and empty.
- The hash is SHA-256 over exactly those bytes, written as lower-case hex.
- Nobody ever re-serialises. The phone stores and sends the bytes. The server stores and hashes the bytes it received.
- Household and person IDs are random UUIDs, version 4, made on the phone from the system's secure random source when the draft is created.
- The household reference is the phone's device code, issued by the server at first sign-in, plus a per-phone counter, for example `K7F-0042`.
- Supplied codes (LGD, KGIS) are attributes, never keys. The identifier of every other thing is in data-model.md section 1.

## Reason

- JSON that a person can read keeps every submission usable for years with no application code (ADR-0035).
- Bytes that are written once and never made again cannot drift between the phone, the server and a rebuild. Whole numbers avoid two renderings of one decimal.
- A device code plus a counter is unique with no network, and a gap in the counter shows on the paper tally.

## Rejected

- CBOR and Protocol Buffers. Both are smaller, but neither can be read without tools or a schema file, and a household is only about 5 to 10 KB.
- Re-serialising on the server into its own canonical form. Two serialisers would have to agree for the whole census.
- UUID version 7. It is built from the clock, and a phone's clock is not trusted.
- A random reference code with a check character (one audit's suggestion). It shows no gap when a record is missing, and it is unique only by chance.
- Decimal coordinates. Two libraries can print the same number differently and change the hash.

## What follows from it

- The byte-format version and the phone's schema version are constants of a build. An over-the-air update may not change either (ADR-0029).
- Changed 2026-12-22 (PA-46): there are no over-the-air updates; both versions change only in a new store build; see [ADR-0051](0051-app-changes-go-through-the-stores.md).
- The server keeps a projector, with tests, for every byte-format version ever released.
- "Not asked" and "not answered" stay distinct from the phone through to the export.
