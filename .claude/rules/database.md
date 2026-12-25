---
paths:
  - "server/migrations/**/*"
  - "server/app/core/db/**/*"
  - "server/app/modules/ledger/**/*"
  - "server/app/core/register/**/*"
  - "server/app/core/areas/**/*"
  - "server/app/core/place_files/**/*"
  - "tools/load-places/**/*"
  - "data/reference/places/**/*"
  - "docs/data-dictionary.md"
  - "docs/architecture/data-model.md"
---

# Database

The design is `docs/architecture/data-model.md`. Source: master plan Part 10.

## Never altered

- `submission` and `ledger_entry` are added to, never changed. The history tables and `audit_event` are also append-only.
- The append-only rule is enforced in the database, by privileges and triggers, with tests that try to break it using the application login.
- The one exception is the erasure function: one database function, callable only with the ID of an approved erasure request. No other code blanks stored bytes.

## The ledger

- The next number and the previous entry's hash are taken while holding a lock on the single `ledger_head` row. Never use a sequence for ledger numbers. A transaction that may write an audit entry takes the audit lock before the ledger lock (PA-35; `docs/architecture/data-model.md` section 3).
- **Lock order**, for every transaction: request row, household rows in ID order, audit lock, ledger head. An applier reads the rows it changes under the household lock (PA-51).
- Each entry stores its own hash. A restore that moves the head back raises the ledger epoch.

## The register

- Household and person rows change only when the projector applies a ledger event. Every change adds a version row. Only `server/app/modules/sync/projector/write.py` writes these four tables; a test searches the code for any other writer (S08).
- **The change feed** (PA-43, ADR-0045): every event that changes the register names the household as its ledger subject and writes its version rows with that event's ledger number. The desktop's exports read "state as of ledger number H" from version rows and find changes from the ledger alone, so a register change outside an event is a defect. Derived columns filled outside an event (`name_key`, `out_of_area`, `form_seconds`) are never exported.
- The register must always be rebuildable from submissions and ledger. Do not store in it anything that cannot be derived from them or from logged workflow events.
- Household and person IDs come from the phone and never change. Supplied codes (LGD, KGIS) are attributes, never keys.
- Every household row carries village, hobli, taluk and district IDs. "Inside my area" is a filter in the query, never applied afterwards.
- One shared "counted" filter defines what is in the counts. Never write a second definition.
- Names are stored as typed after NFC normalisation, plus the name key (S37), which is derived from the comparison key; the comparison key itself is computed when needed and not stored on `household` or `person`. Mobile numbers are stored in full.

## Logins

- The application login cannot delete rows, empty tables or change structure. A separate release login runs migrations. Neither is a superuser, and CI runs migrations as a non-superuser.
- From S58 a reading login, `census_reader`, serves the desktop: SELECT only, no submission bytes, a statement timeout (ADR-0048). The desk process writes through `census_desk`, on the desk tables and by the grants listed in S58; two later grants are on shared tables: INSERT on `job` (S61) and SELECT on four columns of `audit_event` (S69). Large indexes on live tables are built `CONCURRENTLY`, one per migration; the release login may drop only an invalid index left by its own failed concurrent build (S63).

## Changing structure

- Forward only; additive: new tables, columns, indexes and summaries. Hand-written Alembic migrations whose downgrade raises an error.
- A committed revision file is never edited, renamed or deleted; a mistake is fixed by a new revision. There is exactly one head. CI checks both (PA-51).
- A migration that has waited 3 seconds for a table gives up (`server/migrations/upgrade.py`), because every phone that sends would wait behind it. Run it again when the table is free, the nightly copy for instance. A revision that has to wait longer, as one that builds an index `CONCURRENTLY`, sets its own `lock_timeout`.
- **A revision that locks more than one table** locks them in the order in which a sign-in does: `member` first, then `device`, then `session` (S19). A new foreign key to `member` locks it as well, so such a revision begins with `LOCK TABLE member IN SHARE ROW EXCLUSIVE MODE;`. In another order the two wait for each other, and PostgreSQL ends the revision or somebody's sign-in.
- Existing tables are not reshaped. If reshaping seems unavoidable, follow rule 5 of ROADMAP's "How work proceeds": take the simplest additive option that keeps every record and record it in OPEN-QUESTIONS.
- Every migration updates `docs/data-dictionary.md` in the same commit. CI fails if it does not.
- A release that touches tables is first run against last night's backup on a restore target, and a restore point is marked before it runs live. Real data is never restored to a test server.
- Reference data (areas, sub-communities, form versions, questions, options) is versioned and retired, never removed.

## Jobs and settings

- Background jobs use the `job` and `job_schedule` tables, read with `FOR UPDATE SKIP LOCKED`. No queue library, no broker.
- Adjustable numbers (limits, thresholds, expiries) live in the `config` table, not in code. Key names are lower case with underscores; a dotted prefix groups a family of keys (`worker.`, `files.`, `checkin.`, `alert.`, `ops.renewal.`). Keys already named in the stage files keep their names; no key is renamed.

## Size

- Plan for 4 to 7 lakh households, 18 to 30 lakh people, 10,000 members and tens of millions of audit rows on one database server, with no splitting of tables.

## Conventions added during implementation

- **Commands** (S02), from `server/`: `python -m migrations bootstrap` once for each database with its admin account, then `python -m migrations`, which refuses every login but `census_release`. In development `tools/dev/db-prepare` does both.
- **A new revision** (S02): SQL in `migrations/versions/NNNN_name.py`; every right beyond SELECT and INSERT for `census_app` is granted in it, because the default gives only those two; its table goes into `docs/data-dictionary.md`; `python -m migrations.frozen --add` writes its line in `versions.lock`. A table that only gains rows also gets the trigger `refuse_change()`.
- **Error codes of our own triggers** (S02): `CC001` append-only, `CC002` ledger head, `CC003` erasure not available, `CC004` a state that never goes back (S10).
- **A table of which only some columns change** (S10, S14) has the trigger `keep_fixed_columns('<column>', ...)` with those columns, and the same ones in its grant. The trigger holds for the release login too. So a revision that adds a column to such a table names it in the trigger, or nobody can fill it.
- **Writing** (S02): a block `with transaction(engine) as db:`, or the request's own session, which the gate commits. Slow work first, `append` last. Its caller never touches `ledger_head`. The trigger allows a new epoch only together with the next number, so `begin_epoch` of the ledger service raises it with the first entry of the new epoch; only `ops/sync/raise-epoch` calls it (S17).
- **A job** (S02): a function that takes a `JobRun`, one line in `app/worker/jobs/__init__.py`, and for a repeated one a row in `job_schedule`. It must be safe to run twice. It fails with `JobError("a_code")`.
- **An adjustable number** (S02): one line in `app/core/settings/keys.py` and a seed row in a new revision. Read it with `config.integer("key")`; it is at most 60 seconds old.
- **The places** (S14) come from the files in `data/reference/places/` alone (its README has the formats and the steps of a change), and only `app/core/areas/loader.py` writes them. In order: `tools/load-places/stamp`, `check`, commit, then `load <list>` for each server (`entry places load <list>` in the image). `load-base` gives a new database the state, the districts and the taluks. A place is retired, never deleted, and one that moves is a new place. An ID in `area-ids.csv` never changes. A load is refused when it holds a change of which phones would never hear, or when a row of the loaded list is missing from the files.
