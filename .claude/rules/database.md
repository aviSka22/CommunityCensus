---
paths:
  - "server/migrations/**/*"
  - "server/app/core/db/**/*"
  - "server/app/modules/ledger/**/*"
  - "docs/data-dictionary.md"
---

# Database

Source: master plan Part 10 and the database layer of Part 9.

## Never altered

- `submission` (each record exactly as the phone sent it) and `ledger_entry` (one numbered entry per event, each carrying the hash of the one before) are added to, never changed.
- History and audit tables are also append-only.
- The append-only rule is enforced in the database, not only in code.
- The one exception is erasure at a family's request, which follows the design recorded by S30 and nothing else.

## The register

- Household and person rows change only by applying a ledger event. Every change adds a version; the old version goes to history.
- The register must always be rebuildable from submissions and ledger. Do not store in the register anything that cannot be derived from them or from logged workflow events.
- Household and person IDs come from the phone and never change.
- Every household row carries village, hobli, taluk and district IDs, so "inside my area" is a simple indexed filter.
- Each profile answer (sub-community, ration card type, gender, education, work and so on) is its own coded column. Answers to added questions are stored by question code in a searchable form.
- Names are kept as typed, plus a name key. Mobile numbers are stored in full.

## Logins

- The application login cannot delete rows, empty tables or change structure.
- A separate release login runs migrations. Application code never uses it.

## Changing structure

- Forward only. No down migrations that drop data.
- Additive: new tables, columns, indexes and summaries. Existing tables are not reshaped. If a reshaping seems unavoidable, stop and raise an open question.
- A release that touches tables is first run against last night's backup restored on the test server, and a restore point is marked before it runs live.
- Reference data (areas, sub-communities, form versions, questions, options) is versioned and retired, never removed.

## Size

- Plan for 4 to 7 lakh households, 18 to 30 lakh people, 10,000 members and tens of millions of audit rows on one database server, with no splitting of tables.

## Conventions added during implementation

None yet.
