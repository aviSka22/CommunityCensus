# ADR-0001: The repository is the project memory

- **Status:** Approved decision (the user's instruction for this planning work)
- **Source:** User instruction for the planning session; not in the master plan
- **Related:** CLAUDE.md; docs/progress-archive/README.md

## Decision

- Everything a new session needs is written in the repository: `CLAUDE.md` (index), `.claude/rules/` (conventions, scoped by path), `docs/ROADMAP.md` (order and status), `docs/PROGRESS.md` (ledger and newest handoff), `docs/stages/` (one file per stage), `docs/decisions/` (this folder), `docs/OPEN-QUESTIONS.md`, `docs/TRACEABILITY.md`.
- Each kind of information has one home. Other files link to it.
- Size limits: `CLAUDE.md` 100 lines; each rules file about 150; a stage file about 120; PROGRESS about 120.

## Reason

- A `CLAUDE.md` that grows without limit is loaded into every session and makes each one slower and less reliable.
- Future sessions may use a different model, tool or developer and will not have earlier conversations.

## What follows from it

- At the end of every stage, content over a limit is moved out before the session ends.
- Chat history is never the only place a decision, convention or open question is recorded.
