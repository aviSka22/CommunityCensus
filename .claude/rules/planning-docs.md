---
paths:
  - "docs/**/*.md"
  - "CLAUDE.md"
  - ".claude/rules/**/*.md"
---

# Planning documents

How the project's written memory is kept. The reasons are in `docs/decisions/0001-repository-is-project-memory.md`.

## One home for each kind of information

| Information | Home |
| --- | --- |
| What is being built | `docs/master-plan.md` (never edited) |
| Order of stages, status of each, meaning of status words | `docs/ROADMAP.md` |
| Current position, newest handoff note, blockers now | `docs/PROGRESS.md` |
| A stage's scope, criteria, results, session log | Its file in `docs/stages/` |
| Undecided things | `docs/OPEN-QUESTIONS.md` |
| Decisions and reasons | `docs/decisions/` |
| Requirement to stage map | `docs/TRACEABILITY.md` |
| Conventions for writing code or documents | `.claude/rules/` |
| Older handoff notes | `docs/progress-archive/` |

Link to the home. Do not copy from it.

## Status changes

- Use only the status words in `docs/ROADMAP.md`, with the evidence each requires.
- Change the stage file, the roadmap line and the ledger in the same commit. If they ever disagree, the repository's actual state decides and all three are corrected.
- A stage file's scope, acceptance criteria and exit conditions change only with the user's agreement.

## The handoff note

Written in `docs/PROGRESS.md` at the end of every session, in this shape and under about 25 lines:

- Date, stage, status at the end of the session.
- Completed this session (facts that can be checked in the repository).
- Tests run and actual results.
- Remaining tasks, in order.
- Exact stopping point: file, function or step.
- Blockers and new open questions (IDs).
- First action for the next session, and which file to read first.

Before writing a new note, move the old one to `docs/progress-archive/` unchanged.

## Size limits

- `CLAUDE.md`: 100 lines, hard.
- Each rules file: about 150 lines.
- A stage file: about 120 lines. `docs/PROGRESS.md`: about 120 lines. A decision file: about 40 lines.
- Over the limit: move content to its proper home before the session ends.

## Writing

- Plain language. Short sentences.
- Label statements as confirmed requirement, approved decision, assumption or unresolved.
- Cite the master plan by part number or heading when a statement comes from it.
- Acceptance criteria must be answerable pass or fail, with a number where possible.
- No dates, hours or prices in `CLAUDE.md`, the rules files or the roadmap.
