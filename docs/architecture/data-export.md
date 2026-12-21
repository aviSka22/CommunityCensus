# Portable export

How the whole register can be taken out in open formats, so the organisation is never locked into this application, this database or one hosting provider. Added by PA-09 at the owner's instruction. Built in S49. Decision: ADR-0035.

## 1. What already keeps the data portable

- Every submission is kept exactly as the phone sent it, as readable JSON, for good.
- The nightly off-site copy is a provider-independent logical dump ([release-and-operations.md](release-and-operations.md), section 7).
- The register can be rebuilt from submissions and the ledger.
- A data dictionary is kept up to date with every migration.

The export adds a package that needs no PostgreSQL and no application code to read.

## 2. What it is, and is not

- It is one script run by the technical team (`ops/export/`). It is not a screen, not a route, and not reachable from the app. The master plan's rule stands: nobody downloads anything themselves. Only asking two owners to release a copy is a route and a screen (S49), and it stays switched off until OQ-23 is answered.
- It is different from the named data request route (S47), which serves one district for a stated purpose. The export is the organisation's own complete copy.

## 3. The package

A folder of UTF-8 files. Codes, not labels, in the data files; labels in the code lists. Stable IDs as keys.

| File | Holds |
| --- | --- |
| `households.csv`, `persons.csv` | The current register rows, one per household or person, with status |
| `added_answers.csv` | Answers to questions the data team added: household or person ID, question code, value |
| `household_versions.csv`, `person_versions.csv` | Every earlier version |
| `submissions.jsonl` | Each submission as received: the original bytes and their hash |
| `ledger.csv` | Every ledger entry with its hashes |
| `areas.csv`, `area_aliases.csv` | Every area with codes, both names and its parent |
| `sub_communities.csv`, `form_versions.csv`, `questions.csv`, `options.csv`, `consent_notices.csv` | The code lists and form history, in Kannada and English |
| `members.csv`, `assignments.csv`, `organisations.csv` | IDs, roles and areas. Mobile numbers only in a full export. |
| `workflow/` | Duplicate links, corrections, withdrawals, verification results: IDs and coded outcomes |
| `schema.json` | Every file's columns, types, keys and foreign keys |
| `data-dictionary.md` | The meaning of every column and code |
| `manifest.json` | Row counts, a SHA-256 for every file, the ledger head number and hash, the schema version, the time, who ran it and the approval ID |

Erased households appear as empty numbered rows, exactly as in the register. "Not asked" and "not answered" stay distinct.

## 4. Where it goes and who may release it

- **Custody runs.** The export is written into the encrypted monthly offline copy and, at closure, into the final archive. These follow backup custody: encrypted, in India, key held by two people. No approval is needed, because nothing leaves custody.
- **Release.** Giving a full export to anyone, or putting it anywhere outside backup custody, is a two-person action of its own kind: asked for by an owner, confirmed by a second owner, with a stated purpose (PA-17). Every owner is alerted.
- Every run, of either kind, is audited and appears in the owners' daily digest.
- Until the owner confirms who may authorise a release (OQ-23), no release exists; only custody runs do.

## 5. Proof that it works

- `ops/export/verify` loads a package into an empty SQLite database using no application code, and must reproduce the household and person counts by district and the ledger head hash.
- Verify runs in CI on the synthetic set, in the monthly restore drill, and on the 30 lakh synthetic people of S48.
- The export of a restored backup must equal the export of the live system at the same ledger number.

## 6. What it is for later

The closure tools (C01) use the same script for the final archive. The desktop application's exports ([desktop-exports.md](desktop-exports.md)) use the same file conventions but read the live database through the reports contract, not the export.
