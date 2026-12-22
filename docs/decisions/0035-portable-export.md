# ADR-0035: The portable export

- **Status:** Owner requirement (final revalidation brief, 2026-12-19). Who may release a full export is an engineering default, open to the owner's review (OQ-23).
- **Source:** PA-09, PA-17; master plan Part 9 (nobody downloads anything; a named extract covers one district at most) and Part 10; OQ-23
- **Related:** ADR-0006; ADR-0009; ADR-0012; ADR-0021; ADR-0027; ADR-0030; [data-export.md](../architecture/data-export.md); [release-and-operations.md](../architecture/release-and-operations.md), section 7; S47; S48; S49; C01

## Decision

- A portable export exists: the whole register in open formats, readable with no PostgreSQL and no application code.
- It is one script run by the technical team (`ops/export/`). It is not a screen and not a route, and it cannot be reached from the app. The plan's rule stands: nobody downloads anything themselves.
- The package is a folder of UTF-8 files in CSV and JSON, with a schema, code lists in Kannada and English, a data dictionary and a manifest holding row counts, a SHA-256 for every file and the ledger head. Data files carry codes, not labels, and stable IDs as keys. The file list is in data-export.md, section 3.
- Custody runs: the export is written into the encrypted monthly offline copy and, at closure, into the final archive. These follow backup custody, so no approval is needed, because nothing leaves custody.
- Release: giving a full export to anyone, or putting it anywhere outside backup custody, is a two-person action of its own kind. An owner asks with a stated purpose, a second owner confirms, and every owner is alerted.
- Every run, of either kind, is audited and appears in the owners' daily digest.
- It is separate from the named data request route (S47), which serves one district for a stated purpose.

## Reason

- The brief: the organisation must not be locked into one application, database or vendor.
- The plan describes no complete export. Its named extract covers one district at most.
- The nightly off-site copy is already independent of the hosting provider, but it needs PostgreSQL to read. The export needs nothing.
- A script keeps the whole register out of the app's reach. A screen or a route would be a way for all of it to leave through one account.

## Rejected

- An export or download screen, or an export route, in the app. It breaks the plan's rule in Part 9.
- Relying on the nightly logical dump alone. It can be read only with PostgreSQL.
- Approval for every run, custody runs included. The monthly copy would wait on two people although nothing leaves custody.
- Release on one person's word, or by the technical team alone. The whole register is the largest thing that can leave.
- Leaving the release rule open until the owner answers (the audit raised it as an owner decision). A default of two owners is written down, and no release is switched on until he confirms.

## What follows from it

- Until the owner confirms who may authorise a release (OQ-23), no release exists. Only custody runs do.
- Release of a full export is the ninth kind in the approvals mechanism (PA-17, ADR-0027).
- Changed 2026-12-22 (PA-44): it is now one of eight kinds, all about data; its rule is unchanged; see [ADR-0049](0049-one-administrator-manages-access-below-them.md).
- `ops/export/verify` loads a package into an empty SQLite database with no application code. It must reproduce the household and person counts by district and the ledger head hash. It runs in CI on the synthetic set, in the monthly restore drill and on the 30 lakh synthetic people of S48.
- The export of a restored backup must equal the export of the live system at the same ledger number.
- Erased households appear as empty numbered rows. "Not asked" and "not answered" stay distinct (ADR-0021).
- The closure tools (C01) use the same script. The analytics application reads the live database through the reports contract, not the export.
