---
paths:
  - "docs/**/*.md"
  - "CLAUDE.md"
  - ".claude/rules/**/*.md"
---

# Planning documents

How the project's written memory is kept. The reasons are in `docs/decisions/0001-repository-is-project-memory.md` and `0017`.

## One home for each kind of information

| Information | Home |
| --- | --- |
| What is being built | `docs/master-plan.md` (text never rewritten) |
| Changes to the plan, with reasons | `docs/plan-amendments.md` |
| Order of stages, status of each, status words, release gates | `docs/ROADMAP.md` |
| Current position, newest handoff note | `docs/PROGRESS.md` |
| One stage: activities, tables, routes, screens, tests, criteria, results | Its file in `docs/stages/` |
| A design shared by several stages | `docs/architecture/` |
| Why a decision was made and what was rejected | `docs/decisions/` |
| Undecided things; decisions that need the owner | `docs/OPEN-QUESTIONS.md` |
| Checks that need people, phones or real accounts; gate checklists | `docs/FIELD-VERIFICATION.md` |
| Requirement to stage map | `docs/TRACEABILITY.md` |
| Tables and columns as built | `docs/data-dictionary.md` |
| Conventions for writing code or documents | `.claude/rules/` |
| Older handoff notes and session logs | `docs/progress-archive/` |

Link to the home. Do not copy from it.

## Changing the plan

- The master plan's text is never edited. A change is a new row in `docs/plan-amendments.md`: what the plan said, what replaces it, why, and its kind.
- Never change a decision silently. If a decision looks wrong, record it in OPEN-QUESTIONS, tell the owner, and carry on as written.
- An architecture document changes together with the code and tests it describes, in the same commit. A change of decision also gets a decision record; an old record is marked "Replaced by", never rewritten to mean something else.

## Status changes

- Use only the status words in `docs/ROADMAP.md`, with the evidence each requires.
- Change the stage file, the roadmap line and the ledger in the same commit. If they ever disagree, the repository's actual state decides and all three are corrected.
- In a stage file a session may add detail, tighten a criterion or correct an error, and says so in Progress notes. Removing scope, weakening or deleting a criterion, or moving a criterion from [A] to [F] needs the owner's agreement.

## The handoff note

Written in `docs/PROGRESS.md` at the end of every session, in this shape and under about 25 lines:

- Date, stage, status at the end of the session.
- Completed this session (facts that can be checked in the repository).
- Tests run and actual results.
- Remaining activities, in order.
- Exact stopping point: file, function or step.
- New open questions (IDs) and new rows in FIELD-VERIFICATION.
- First action for the next session, and which file to read first.

Before writing a new note, move the old one to `docs/progress-archive/` unchanged.

## Size limits

- `CLAUDE.md`: 100 lines, hard.
- Each rules file: about 150 lines.
- A stage file: about 200 lines, never over 300. `docs/PROGRESS.md`: about 120 lines. A decision file: about 40 lines. An architecture document: about 200 lines.
- Over the limit: move content to its proper home before the session ends.

## Writing

- Plain language. Short sentences.
- Label statements as confirmed requirement, approved decision, engineering default, assumption or unresolved.
- Cite the master plan by part number when a statement comes from it.
- Acceptance criteria start with [A], [F] or [X] and are answerable pass or fail, with a number where possible.
- No dates, hours or prices in `CLAUDE.md`, the rules files or the roadmap.
- Never write that something is implemented, tested, deployed, uploaded or accepted without the recorded evidence.
