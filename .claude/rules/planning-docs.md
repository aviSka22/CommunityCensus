---
paths:
  - "docs/**/*.md"
  - "CLAUDE.md"
  - ".claude/rules/**/*.md"
---

# Planning documents

How the project's written memory is kept. The reasons are in `docs/decisions/0001-repository-is-project-memory.md` and `0017`.

## One home for each kind of information

The one table of homes is in `CLAUDE.md` ("Governing documents"). Link to the home; do not copy from it. A decision record states its decision in a few lines and links the architecture section with the detail; a rules file gives the working rule and links its source; status words live only in `docs/ROADMAP.md`.

## Changing the plan

- The master plan's text is never edited. A change is a new row in `docs/plan-amendments.md`: what the plan said, what replaces it, why, and its kind.
- Never change a decision silently. If a decision looks wrong, record it in OPEN-QUESTIONS, tell the owner, and carry on as written.
- An architecture document changes together with the code and tests it describes, in the same commit. A change of decision also gets a decision record; an old record is marked "Replaced by", never rewritten to mean something else. The one exception, while a record is open to the owner's review, is a dated "Changed" line citing its plan-amendments row (decisions README).

## Status changes

- Use only the status words in `docs/ROADMAP.md`, with the evidence each requires.
- Change the stage file, the roadmap line and the ledger in the same commit. If they ever disagree, the repository's actual state decides and all three are corrected.
- In a stage file a session may add detail, tighten a criterion or correct an error, and says so in Progress notes. Removing scope, weakening or deleting a criterion, or moving a criterion from [A] to [F] needs the owner's agreement. A criterion that cannot pass is handled by rule 5 of ROADMAP's "How work proceeds", never by rewording it.

## The handoff note

Written in `docs/PROGRESS.md` at the end of every session, in this shape and under about 25 lines. The ledger's fixed parts above the note (Now, Next action, Open defects, Waiting for the owner, Completed stages) are updated after every activity, not only at the end, and are never archived:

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
- A stage file: about 200 lines, never over 300 as planned (result lines and session-log entries added during the build do not count). `docs/PROGRESS.md`: about 170 lines. A decision file: about 40 lines. An architecture document: about 200 lines.
- Over the limit: move content to its proper home before the session ends.

## Writing

- Plain language. Short sentences.
- Label statements as confirmed requirement, approved decision, engineering default, assumption or unresolved.
- Cite the master plan by part number when a statement comes from it.
- Acceptance criteria start with [A], [F] or [X] and are answerable pass or fail, with a number where possible.
- No dates, hours or prices in `CLAUDE.md`, the rules files or the roadmap.
- Never write that something is implemented, tested, deployed, uploaded or accepted without the recorded evidence.
