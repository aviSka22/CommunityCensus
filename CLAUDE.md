# CommunityCensus

An offline-first census application for the Arya Idiga community in Karnataka. Invited members record households on Android and iPhone, with or without network; the phone keeps each record safe and the server proves it holds it. Stack: React Native with Expo and TypeScript, FastAPI, PostgreSQL with PostGIS, encrypted SQLite on the phone. A separate, read-only Electron desktop application for a few authorised people comes after the first release (Phases 7 to 10) and is not part of it.

This file is an index. It holds no status, history, dates or stage detail. Hard limit: 100 lines.

## Governing documents

| Document | The only place for |
| --- | --- |
| `docs/master-plan.md` | What is being built. Its text is never rewritten. |
| `docs/plan-amendments.md` | Every change to the master plan, with the reason. It wins where it differs. |
| `docs/ROADMAP.md` | The order of stages, each stage's status, the status words, the release gates |
| `docs/PROGRESS.md` | The build branch, current position, next action, open defects, what waits for the owner, the newest handoff note |
| `docs/PLANNING-SIGNOFF.md` | The record of the final planning sign-off, and everything that needs the owner in person |
| `docs/stages/SNN-*.md` | One stage: activities, tables, routes, screens, tests, criteria, progress notes |
| `docs/architecture/` | Designs shared by several stages. Start at `system-overview.md`. |
| `docs/decisions/` | Why each decision was made and what was rejected |
| `docs/OPEN-QUESTIONS.md` | Anything undecided; the few decisions that need the owner |
| `docs/FIELD-VERIFICATION.md` | Checks that need people, real phones or real accounts, and the gate checklists |
| `docs/go-live-checklist.md` | Master plan Part 19's go-live checklist (from S54), pointing into FIELD-VERIFICATION for its evidence |
| `docs/release-checklist.md` | The checklist each release follows (from S29); its content is `docs/architecture/test-strategy.md` section 6 |
| `docs/TRACEABILITY.md` | Proof that every requirement has a stage |
| `docs/data-dictionary.md` | Tables and columns as built |
| `docs/progress-archive/` | Older handoff notes and session logs |
| `.claude/rules/` | Conventions for writing code and documents, by area |

This is the one table of homes. A decision record states its decision in a few lines and links the architecture section that holds the detail; a rules file gives the working rule and links its source.

`docs/final-draft-plan.md` is an earlier draft kept for history.

## Before starting work (compulsory, in this order)

1. Read this file.
2. Read `docs/ROADMAP.md`. Its "How work proceeds" is the session routine: the build branch, what "Proceed" means, when to commit and push, and what to do when something cannot pass.
3. Read `docs/PROGRESS.md`.
4. Read the stage file you will work on and the documents under its "Read first". No other stage file unless it is a dependency.
5. Check that stage's dependencies, inputs and stand-ins, acceptance criteria, outstanding activities and open decisions.
6. Inspect the actual repository (files, tests, git log) before assuming anything is implemented. A document that says "planned" or "started" is never proof that code exists. If documents and repository disagree, the repository is the fact: correct the documents first.

Implementation starts only when the owner's instruction to begin Stage 1 is quoted in `docs/PROGRESS.md`; until then "Proceed" starts nothing. After that, take stages in roadmap order, each when it is READY, without asking between stages. The build is unattended (PA-48): do not wait for the owner. Fix what tests find, follow the documented default, and record anything that truly needs him in PROGRESS under "Waiting for the owner", as ROADMAP's rule 5 says.

## At the end of every session (compulsory)

1. Record exactly what was completed, in the stage file's Progress notes.
2. Record what remains.
3. Update the stage's status, using only the status words in `docs/ROADMAP.md` and the evidence each requires.
4. Update `docs/ROADMAP.md` and `docs/PROGRESS.md` to match, in the same commit.
5. Record the tests performed and their actual results (numbers, command and CI run, device), not what was expected.
6. Enter every [F] and [X] criterion in `docs/FIELD-VERIFICATION.md`. Record new questions in `docs/OPEN-QUESTIONS.md`.
7. Write a concise handoff note in `docs/PROGRESS.md` saying precisely where the next session must resume. Move the previous note to `docs/progress-archive/` first.

If a session ends part-way through a stage, preserve the exact stopping point (file and step), the completed activities, the remaining ones and anything learned that the next session needs.

## Rules that must never be broken

1. **Never lose a saved record.** No code deletes, overwrites or converts an unsent record or the stored bytes of any record. The only two paths that remove bytes are the trim step on the phone after a signed secured marker, and the one audited erasure function on the server.
2. **Nothing is deleted.** Submissions, ledger, history and audit only ever gain rows. A record leaves the counts only through the two-person paths in the plan.
3. **The server decides access.** Every route is declared in the route registry and passes the one permission check by role and area.
4. **No real personal data, secrets or keys in the repository.** Tests and examples use synthetic data only. See `.claude/rules/privacy-and-data.md`.
5. **Stay inside the plan.** Add no feature and no technology that the master plan and its amendments do not contain. Add no approval, confirmation, check or server request that the stage file does not name, and do not rework code outside the stage. No microservices, orchestrator, message broker, second database, live sockets or ready-made sync framework. No reports, filters, charts, downloads or population maps in the phone app; they belong to the desktop application (Phases 7 to 10).
6. **Never change a decision silently.** If one looks wrong, write it in `docs/OPEN-QUESTIONS.md`, tell the owner, and follow the documents as written. A change takes effect only as a row in `docs/plan-amendments.md`.
7. **Do not download substitutes** for the Karnataka boundary files or the official place lists. The owner supplies them. Never edit the files in `data/boundaries/`.
8. **Never claim more than the evidence shows.** TESTED means verified by a session and CI. It never means verified on real phones, deployed or released. Nothing is deployed, uploaded to a store or accepted until a person records that it was.
9. **Label what you write**: confirmed requirement, approved decision, engineering default, assumption, or unresolved. Use plain language.
10. **Never bend a check to pass it.** No test is weakened, skipped, deleted or given a looser limit or a longer timeout to get a pass, and a session never rewords a criterion it fails. Record the honest result (`.claude/rules/tests-ci.md`).

When goals conflict, the plan's order decides: never lose a saved record; keep collection simple for the person holding the phone; least access; every action traceable to a person; fewest moving parts.

## Rules files

Each file in `.claude/rules/` loads only when a file matching its `paths:` list is opened, except the first, which always loads. Size limits: `.claude/rules/planning-docs.md`.

| File | Applies to |
| --- | --- |
| `privacy-and-data.md` | Everything (always loaded) |
| `planning-docs.md` | `docs/`, this file, the rules files |
| `server-api.md` | `server/` |
| `database.md` | Migrations, database code, the ledger |
| `access-audit.md` | Permissions, approvals, audit, people |
| `mobile-app.md` | `apps/mobile/` |
| `offline-sync.md` | Phone storage, record store, sync on both sides |
| `forms-collection.md` | Form definitions, form engine, collection screens |
| `ui-i18n.md` | Design system, screens, language files |
| `tests-ci.md` | Tests, CI, developer tools |
| `ops.md` | `ops/` |

The paths follow `docs/decisions/0002-repository-layout.md`. If the layout changes, change the `paths:` lists in the same commit.

## Keeping these files small

At the end of every stage:

- Update the ledger and the roadmap.
- Put each new convention in the rules file for its area, not here. Put a design shared by several stages in `docs/architecture/`, each new decision in `docs/decisions/`, each new question in `docs/OPEN-QUESTIONS.md`.
- Check the size limits in `.claude/rules/planning-docs.md` with `wc -l`; this file's own limit is 100 lines. If a file is over its limit, move content to its proper home before finishing.
- Never copy the same fact into two files. Link to its one home.
