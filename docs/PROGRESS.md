# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-19, by the planning session.

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning.** Not implementation, testing or integration. |
| Current phase | None started. The next is Phase 1 (master plan Stage 1). |
| Current stage | None started. The next is [S01](stages/S01-repo-tooling-ci.md). |
| Stages fully completed (TESTED) | None. |
| Stages IMPLEMENTED | None. |
| Stages IN PROGRESS | None. |
| Stages READY | None. S01 becomes READY when the user approves the plans and says to start. |
| Stages planned but not implemented | All 42: S01 to S42. Of these, 37 are PLANNED and 5 are BLOCKED. |
| Stages BLOCKED | S03, S24, S39, S41, S42 (see Blockers). |
| Later work | C01, A01 to A10, X01 to X04: NOT PLANNED (outline only). |
| Application code in the repository | None. No project scaffold, no build files, no dependencies. |
| Data in the repository | The Karnataka boundary files as supplied, in `data/boundaries/` ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of the 31 districts and 240 taluks, written by a session and not yet checked by a native reader, in `data/reference/places/` ([README](../data/reference/places/README.md)). |

## What the latest session completed

A planning session. It read the whole master plan and wrote the project memory: `CLAUDE.md`, eleven rules files in `.claude/rules/`, the roadmap, this ledger, 42 stage files, the outline for later work, sixteen decision files, the open-questions list and the traceability map with its audit. No application code was written.

Later the same day the user supplied the Karnataka boundary files. They were saved unchanged in `data/boundaries/`, checked (counts, codes, shapes) and recorded in PROVENANCE. S27 moved from BLOCKED to PLANNED, because the files were what blocked its start.

The user then told the session to write the Kannada names of all districts and taluks itself. They are in `data/reference/places/`: 271 names, 61 of them marked for a first look. None has been checked by a native reader.

## What remains

Everything in the roadmap. Before any of it: the user's review of the plans.

## Blockers

| Blocker | Blocks | Who can clear it |
| --- | --- | --- |
| The user has not yet approved the plans or said to start S01 | Every stage | The user |
| D1 (team and money) and D16 (the contract): the plan says both are needed before anything is built | Every stage (start gate) | Avi, then the committee |
| D14: no hosting provider or budget chosen | S03 | Avi |
| Boundary files: terms of use, who prepared them, a yes to 240 taluks (OQ-14 b to d). A native reader's check of the Kannada place names (D5). These gate completion, not the start. | S27 exit, S11 exit | The user |
| D2, D3, D6 and the outside inputs for the pilot | S24 | Committee |
| D2, D8, D17 | S39 | Committee, Avi |
| D7: where the data team manages the form | S41 | Avi |
| D2: an Apple developer account in the organisation's name | S42 | Committee |

Assumptions that need the user's yes before the stages that rest on them: OQ-02 (how leaders and owners are told things before announcements exist), OQ-03 (when backups are built), OQ-10 (repository layout). All open items are in [OPEN-QUESTIONS](OPEN-QUESTIONS.md).

## Precise next action

1. The user reviews the pull request holding these planning documents.
2. The user answers, or defers, the open questions, at least: the start gate (D1, D16), OQ-02, OQ-03, OQ-10.
3. Only when the user says "start stage 1": mark S01 READY here and in the roadmap, quoting the instruction, and begin S01.

## What the next session reads first

After this ledger: [stages/S01-repo-tooling-ci.md](stages/S01-repo-tooling-ci.md), if the user has said to start. Otherwise [OPEN-QUESTIONS](OPEN-QUESTIONS.md), to record the user's answers.

## Newest handoff note

**2026-12-19. Planning session. No stage. Mode at the end: planning.**

- Completed: the planning documents listed above. Every stage file has all template sections. The audit in [TRACEABILITY](TRACEABILITY.md) records what was checked.
- Tests run: document checks only (requirement coverage, dependency order, status agreement, file sizes). Results are in the audit record. The boundary files were checked by script: 240 taluks, 31 districts, every taluk inside its district, all taluk shapes valid, the Kolar district shape and the state outline not valid. No code exists, so no code tests were run.
- Remaining: the user's review; answers to open questions; then S01.
- Stopping point: planning complete; nothing half-done. The documents are committed on a branch and offered in a pull request for the user's review. Until the user approves, treat them as proposed.
- Blockers and questions: see the table above; 17 plan decisions (D1 to D17) and 20 planning questions (OQ-01 to OQ-20) are open.
- First action for the next session: read this file, then follow "Precise next action". Do not write application code before the user's instruction.
- Things a new session must not assume: that any stage has started; that the repository layout in ADR-0002 is confirmed; that the boundary files' terms of use are settled; that the Kannada place names have been checked by a native reader; that any Kannada text is final.
