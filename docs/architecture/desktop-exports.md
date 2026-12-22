# Desktop exports: full and incremental, at the scale of 30 lakh people

How authorised people download census records to their computer, week after week, without missing or repeating a record, with proof that what they hold is complete. Owner requirement of 2026-12-21 (PA-41); mechanism ADR-0046. Built in S64 (server), S65 (download and local dataset) and S66 (saving files). Proven at scale in S48 and S70. Who may export what: [desktop-access-control.md](desktop-access-control.md).

## 1. The mechanism in one paragraph

An export is defined by a **series**: a scope (areas), filters, field groups and a holder. Each **run** of a series covers the ledger window (W, H]: W is the last ledger number the holder's computer verified, H is the ledger head when the run is created. A full run has W = 0. The run's content is every in-scope household and its people **as of H**, or, for an incremental run, every in-scope household whose state changed in the window. The server cuts the run into numbered **chunks**; the desktop pulls them, resumes after any interruption, checks each chunk's hash, applies them to its local dataset, then sends the dataset's check value; only when the server agrees does the series' watermark move to H. Windows are contiguous, so nothing is skipped; rows are keyed by household and person ID, so nothing is counted twice.

Why not record ranges or offsets (owner's question): offsets shift as records arrive; record numbers alone cannot carry corrections, status changes or erasures. "The first 10,000 received" is still available, as receipt order (section 3), but the series and its watermark are the mechanism.

## 2. What a run carries

Files in the run follow the portable export's conventions (data-export.md section 3): UTF-8 CSV, codes not labels, stable IDs as keys, "not asked" and "not answered" kept apart, erased households as empty numbered rows.

| File | Rows | Columns (by field group, desktop-access-control section 3) |
| --- | --- | --- |
| `households` | One per in-scope household | Always: `household_id`, `version`, `change` (incremental only: `new`, `changed`, `entered`, `left`, `erased`), `status`, area IDs to village, `received_ledger_no`, `as_of_ledger_no`. Profile group: sub-community, ration card, income band, land band, house ownership and type, contact consent, met at home, collection day, form version, added answers. Named group: `reference`, `head_name`. Contact group: `mobile`, only where contact consent is yes. |
| `persons` | One per person of those households | Always: `person_id`, `household_id`, `position`, `version`. Profile: relation, gender, age band, marital status, education, studying and class, work, lives where. Named: `name`, birth date or stated age. Contact: own mobile, only where the household's contact consent is yes. |
| `manifest.json` | One | Series, run, window (epoch and numbers), filters, field groups, each file's columns, chunk list with row counts (each chunk's SHA-256 is added once it has first been served), the expected dataset check value and its basis (`full` or `derived`), schema version, time, holder |
| Code lists | As the portable export | Labels in Kannada and English, analysis groups |

Never exported from the desktop: coordinates and their accuracy, `name_key`, device IDs, collector identities below admin level, flags, free-text notes, submission bytes (desktop-access-control section 3).

Analysis groups (engineering default, PA-42, ADR-0045): the desktop's own file, `data/reference/reports/analysis-groups.json`, gives code-list options a group (for example education: none, primary, secondary, higher secondary, graduate and above) and may join districts into regions. "Educated" means any education group except none. Groups are applied only when counting or writing a file, so the file can be refined at any time without changing data or the phone app; every answer and every run names the groups version it used.

## 3. Building a run on the server (S64)

1. **Create.** The desktop asks for the next run of a series; "everything new since my last download" is the one-click default (`auto`). A new series defaults to all the holder's areas with the profile group only (the least data; named and contact fields are a deliberate choice), and asking again for an open series returns it. The server takes H = the ledger head of the database it reads (the standby where there is one), W = the series' verified watermark (0 for a full run, or after an epoch change, section 7), and records the run.
2. **Members of the run.** Full run: in-scope households whose receipt ledger number is at or below H, in receipt order. Incremental run: households named as subject by any ledger entry in (W, H], found by the ledger's primary key, kept if in scope as of W or as of H. For each, the change is `new` (received in the window), `changed` (in scope at both ends), `entered` or `left` (in scope at one end only, for example after a correction of place or a status change outside a "counted only" filter) or `erased`. One kind per household, by precedence: `left` whenever it is out of scope as of H (an erased household in a "counted only" series is `left`); else `erased`; else `new`; else `entered`; else `changed`. A `left` household is served as its ID and change only, never its data, because it is outside the holder's scope as of H.
3. **Chunks.** Incremental members are ordered by receipt ledger number, like a full run. A changed household always carries its whole set of people. The members are cut into chunks of 2,000 households in that order (about 10,000 people; engineering default). The chunk list with each chunk's first and last key and row counts is stored with the run. A run of the whole state is about 300 chunks.
4. **Serving a chunk.** Each chunk is computed when asked: the version of each household and person with the highest ledger number at or below H, filtered to the run's field groups, with every erasure recorded up to that moment applied. Chunks are streamed compressed. The server stores each chunk's SHA-256, taken over the uncompressed content, the first time it is served. Erased rows keep their IDs, district, receipt ledger number and version, so an erasure never changes the dataset check value.
5. **Same bytes every time.** Because the content is "as of H" from history that is never changed, a chunk served twice is byte-identical, except after an erasure in between. Then the server raises the chunk's erasure generation, and the desktop accepts the new bytes in place of the old.

No long transaction, no snapshot held open, no worker job and no file left on the server: a chunk exists only while it is sent. The file store is not used for desk exports (engineering default; Part 22's "built in the background" was written for a website).

## 4. Pulling, checking and keeping it on the computer (S65)

- **Download manager.** Pulls missing chunks, two at a time, records each verified chunk in the local dataset, and resumes from the first missing chunk after a crash, a shutdown or a lost network. A run stays open 7 days (configuration); after that it is abandoned and the watermark has not moved, so the next run covers its window.
- **Apply.** Rows are upserted by household and person ID; `left` removes the household from the series' dataset; `erased` blanks it there, as on the server.
- **Erasures at every opening.** The local dataset keeps an erasure mark (the last position of the server's erasure list it applied). Each opening needs the key part from the server, and that answer also carries the household IDs erased since the mark in the member's series' areas (the list is read on the primary and filtered by area through the reading login once it has replayed that far); the desktop blanks them in one transaction before anything is shown, then stores the new mark (S65). So an erasure reaches a computer's dataset at its next opening, not only at its next run.
- **Check.** After the last chunk, the desktop computes the dataset check value, reading its rows in any order: the count of households and people per district, and the sum modulo 2^256 of SHA-256 over each (household ID, version) and, separately, each (person ID, version) in the series' dataset. It sends them with the run's completion. The server computes the same as of H: in full for a full run; for an incremental run, derived from the last verified value by subtracting each window member's rows as of W and adding them as of H, so a weekly run reads only the changed households (about 7 times less than the whole state for 1 lakh changes); and in full again at least every 30 days per series, so a fault in choosing members cannot hide (engineering default, S64). Equal values mark the run **verified** and move the watermark to H. Unequal values mark it **failed**; the desktop then fetches a full run. A run with no members (an empty scope, or a week with no change) has 0 chunks and verifies at once.
- **Status shown to the person**: waiting, downloading (chunk n of m), checking, verified (with H, the time and the counts), failed (with the reason and what happens next).

## 5. Why nothing is skipped or repeated

| Risk | Why it cannot happen |
| --- | --- |
| A record committed while a run is created | Its ledger number is above H, or it is at or below H and visible (section 2 of desktop-data-access). It belongs to this run or the next, never neither. |
| A record arriving during the download | It is above H; the next run's window starts at H |
| A correction during the download | The run reads as of H; the correction is above H and arrives in the next run as `changed` |
| A failed or abandoned run | The watermark does not move; the next window still starts at the last verified H |
| A chunk fetched twice | Upsert by ID; the chunk hash and the dataset check catch any difference |
| A household whose place was corrected out of scope | It arrives as `left` and leaves the dataset |
| Two computers of the same holder | Each computer is its own series with its own watermark (engineering default) |
| The grant ends, a viewer's district ends or the computer is revoked during a download | The series is closed in that transaction; the next chunk is refused; the watermark never moves past what was verified |
| An erasure during a download | Chunks served after it carry the empty numbered row; the check value is unchanged |
| A duplicate is marked or a household withdrawn after its export | The next run carries it as `changed` with its new status (or `left` from a "counted only" series) |
| A household corrected from one district to another | `changed` for a holder of both districts; `left` for a holder of the first only; `entered` for a holder of the second only |

## 6. Saving files and moving them (S66)

- Cells whose text begins with `=`, `+`, `-`, `@`, a tab or a carriage return (a name typed on a phone could) are written as text: with a leading apostrophe in CSV and as text cells in Excel, so no spreadsheet runs them as a formula (engineering default; S66).
- The person picks a verified dataset or a single run (for example "what changed this week") and a format: **Excel**, split into sheets of at most 1,000,000 data rows (an Excel sheet holds 1,048,576 rows, Part 22 fact), or **CSV** with a byte-order mark so Excel shows Kannada correctly, or an **encrypted package** for a pen drive.
- Before a file is written, the person states the purpose from the coded list. The computer makes a save ID, builds the file in its own encrypted folder, and the server records the save (who, which series and run, field groups, row counts, the file's SHA-256 and the save ID) before the file is written out. The save ID is the file's watermark: in the file name, in a column of every row, and in the Excel document properties.
- **Default protection**: Excel files are written password-protected (Excel's own AES encryption) and CSV goes inside an AES-256 encrypted ZIP; the password is generated, 16 characters in four groups, and shown once. Excel is laid out for people (headers in the chosen language, labels, an "About this file" sheet) and split into one workbook per district above 3 lakh person rows; CSV keeps the codes (S66). Plain files need a reason in the purpose step. External drives should be encrypted drives (procedure, S66); the app cannot see or control a pen drive.
- **The export register** on the server lists every run and every save. When a household is later erased, the desktop marks every saved file that contained it, by save ID, and asks the holder to delete those files and say so; owners see who has not (S69). This is the follow-through the Act expects for copies the organisation controls ([desktop-access-control.md](desktop-access-control.md) section 6); a lawyer confirms the duty.
- Excel, CSV and PDF are the formats (Part 22). Parquet or a database file are not offered: they add tools without a need the owner named (engineering default).

## 7. Restores, form versions and other edge cases

- **Restore.** A restore raises the epoch (sync-protocol section 10). The next run of every series is full; the desktop replaces that series' dataset and tells the holder why. Rare, so simple.
- **Form versions.** Questions added later appear as added-answer columns; earlier households show "not asked" for them, never blank. Each run's manifest lists its columns; a later run's list only grows, so the local dataset adds a column (empty, read as "not asked", for rows it already holds) and nothing already downloaded is fetched again (S65).
- **Erasure.** Applied to every chunk served after it, to every local dataset at its next opening (section 4) and its next run, and flagged on saved files (section 6).
- **Filters.** A series filters by scope and status only (engineering default, S64); no finer filter is offered on the computer, and a holder who needs less makes a narrower series (S66).
- **Status filters.** A "counted only" series uses `entered` and `left` as households are released, marked duplicate or withdrawn; an "all statuses" series carries the status column instead (the default).
- **Scope changes.** If the holder's grant or area shrinks, the series is closed; a new series starts at W = 0 with the new scope. The old dataset is removed from the computer at the next sign-in (S65).

## 8. Relation to the other ways data leaves

| Route | For | Stays |
| --- | --- | --- |
| Portable export (S49, ADR-0035) | The technical team's custody copy and the closure archive | Unchanged. Desk exports never replace it. |
| Named data request (S47) | One district's named list for a stated purpose, before the desktop exists | Unchanged; after G4 owners may route such requests to a desk grant instead (S69) |
| Weekly totals sheet (S47) | Owners and super admins | Unchanged |
| Desk exports (this file) | Authorised desk users, within their grant | New, from G4 |
