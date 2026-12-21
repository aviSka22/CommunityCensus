# ADR-0046: Desktop exports by ledger window, pulled in chunks, checked before the watermark moves

- **Status:** Owner requirement (PA-41), 2026-12-21; the mechanism is an engineering default
- **Source:** The owner's message of 2026-12-21; master plan Part 22, Downloads
- **Related:** ADR-0035; ADR-0045; ADR-0047; [desktop-exports.md](../architecture/desktop-exports.md); S48; S64; S65; S66; S70

## Decision

- An export is a series (scope, filters, field groups, holder, computer). Each run covers the ledger window (W, H]: W is the last verified watermark, H the ledger head when the run is made. A full run has W = 0.
- Content is "as of H", read from the version rows, so it is repeatable without a long transaction. Incremental rows carry `new`, `changed`, `entered`, `left` or `erased`.
- The server cuts a run into chunks of 2,000 households, computed on request in the desk process, hashed when first served. No worker job, no file kept on the server.
- The desktop pulls chunks, resumes after any failure, applies them by ID to its encrypted local dataset, and sends a check value (counts per district and hashes over IDs and versions). Only an equal value marks the run verified and moves the watermark.
- An epoch change after a restore makes the next run full. Erasure is applied to every chunk served after it and to every local dataset.
- Files are made on the computer from a verified dataset: Excel (password-protected by default, split at Excel's row limit), CSV in an encrypted ZIP, with a purpose and a server-recorded watermark.

## Reason

- Ledger numbers commit in order with no gaps (ADR-0025), so contiguous windows cannot skip or repeat a record, even while records keep arriving.
- Pulling on request keeps exports off the one worker and leaves no named files on the server.

## Rejected

- Offset or record-number pages: they shift as records arrive and cannot carry corrections or erasures.
- A database snapshot held open for the whole export: it holds back clean-up on the primary for hours.
- Background jobs writing files to the file store: worker time and named files at rest, for no gain on a desktop that downloads anyway.
- Time-based windows (`received_at`): clocks and commit order differ; ledger numbers do not.
