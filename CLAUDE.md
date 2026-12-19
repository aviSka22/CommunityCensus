# CommunityCensus

An offline-first census application for the Arya Idiga community in Karnataka. Invited members record households on Android and iPhone, with or without network; the phone keeps each record safe and the server proves it holds it. Stack: React Native with Expo and TypeScript, FastAPI, PostgreSQL with PostGIS, encrypted SQLite on the phone. A separate analytics application comes later and is not part of the first release.

This file is an index. It holds no status, history, dates or stage detail. Hard limit: 100 lines.

## Governing documents

| Document | Holds | The only place for |
| --- | --- | --- |
| `docs/master-plan.md` | The approved master plan | What is being built. It wins over everything else. Never edit it. |
| `docs/ROADMAP.md` | One line per stage | The order of work, each stage's status, what the status words mean |
| `docs/PROGRESS.md` | The ledger | Current position, work in progress, blockers, the newest handoff note |
| `docs/stages/SNN-*.md` | One file per stage | Scope, tests, acceptance criteria and progress notes of that stage |
| `docs/OPEN-QUESTIONS.md` | Decisions and questions | Anything undecided, with the stages it affects |
| `docs/decisions/` | One file per decision | Architecture decisions and their reasons |
| `docs/TRACEABILITY.md` | Requirement to stage map | Proof that every requirement has a stage |
| `.claude/rules/` | Conventions by area | How code and documents are written |

`docs/final-draft-plan.md` is an earlier draft kept for history. Where it differs, the master plan wins.

## Before starting work (compulsory, in this order)

1. Read this file.
2. Read `docs/ROADMAP.md`.
3. Read `docs/PROGRESS.md`.
4. Read the stage file for the stage you will work on, and no other stage file unless it is a dependency.
5. Check that stage's dependencies, acceptance criteria, outstanding tasks and blocking decisions.
6. Inspect the actual repository (files, tests, git log) before assuming anything is implemented. A document that says "planned" or "started" is never proof that code exists. If documents and repository disagree, the repository is the fact: correct the documents first.

Do not start a stage that is not READY. Do not start any implementation until the user says so.

## At the end of every session (compulsory)

1. Record exactly what was completed, in the stage file's Progress notes.
2. Record what remains.
3. Update the stage's status, using only the status words defined in `docs/ROADMAP.md` and the evidence each requires.
4. Update `docs/ROADMAP.md` and `docs/PROGRESS.md` to match, in the same commit.
5. Record the tests performed and their actual results (numbers, device, command), not what was expected.
6. Document blockers, open questions and dependencies in `docs/OPEN-QUESTIONS.md` and link them from the stage file.
7. Write a concise handoff note in `docs/PROGRESS.md` saying precisely where the next session must resume. Move the previous note to `docs/progress-archive/` first.

If a session ends part-way through a stage, preserve the exact stopping point (file and step), the completed tasks, the remaining tasks and anything learned that the next session needs.

## Rules that must never be broken

1. **Never lose a saved record.** No code deletes, overwrites, converts or discards an unsent record or the stored bytes of any record.
2. **Nothing is deleted.** Submissions, ledger, history and audit only ever gain rows. A record leaves the counts only through the two-person paths in the plan.
3. **The server decides access.** Every route passes the one permission check by role and area and has an entry in the permission matrix.
4. **No real personal data, secrets or keys in the repository.** Tests and examples use synthetic data only. See `.claude/rules/privacy-and-data.md`.
5. **Stay inside the master plan.** Add no feature and no technology it does not contain. No microservices, message broker, second database, live sockets or ready-made sync framework. No reports, filters, charts, downloads or population maps in the app.
6. **Do not change the plan's decisions.** If one looks wrong, write it in `docs/OPEN-QUESTIONS.md`, tell the user, and follow the plan as written.
7. **Do not download substitutes** for the Karnataka boundary files or the official place lists. The user supplies them. Never edit the files in `data/boundaries/`.
8. **Never claim more than the evidence shows.** Nothing is IMPLEMENTED or TESTED without the evidence the roadmap requires.
9. **Label what you write**: confirmed requirement, approved decision, assumption, or unresolved. Use plain language.

When goals conflict, the plan's order decides: never lose a saved record; keep collection simple for the person holding the phone; least access; every action traceable to a person; fewest moving parts.

## Rules files

Each file in `.claude/rules/` loads only when a file matching its `paths:` list is opened, except the first, which always loads. Limit: about 150 lines each.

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

The paths assume the layout in `docs/decisions/0002-repository-layout.md`. If the layout changes, change the `paths:` lists in the same commit.

## Keeping these files small

At the end of every stage:

- Update the ledger and the roadmap.
- Put each new convention in the rules file for its area, not here.
- Put each new architecture decision in `docs/decisions/`, each new question in `docs/OPEN-QUESTIONS.md`.
- Check the limits: this file 100 lines; each rules file about 150; a stage file about 120; `docs/PROGRESS.md` about 120. If any file is over its limit, move content to its proper home before finishing. Run `wc -l` to check.
- Never copy the same fact into two files. Link to its one home.
