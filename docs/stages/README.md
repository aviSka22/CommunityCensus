# Stage files

One file per stage. A session reads only the stage it is working on, after `CLAUDE.md`, [ROADMAP](../ROADMAP.md) and [PROGRESS](../PROGRESS.md), plus the documents that stage names under "Read first".

- **Naming.** `SNN-short-name.md`, where `NN` is the stage number in the roadmap. Numbers are never reused. If a stage is ever split, the first half keeps the number and the new half takes the next free number; the roadmap decides the order.
- **Later work.** Items after the first release (`M..`, `C..`, `A..`, `X..`) live in [after-first-release-outline.md](after-first-release-outline.md) until they are planned properly.
- **Size.** About 200 lines; never more than 300 as planned. Result lines and session-log entries added during the build do not count towards the limit. Finished session logs move to `docs/progress-archive/` with one line left pointing there.
- **What does not go here.** The order of stages and the status words (roadmap). The current position (ledger). The text of open questions (OPEN-QUESTIONS). Designs shared by several stages (`docs/architecture/`). Standing conventions (rules files). Link to them; do not copy them.

## Who may change what

| Section | Changed when |
| --- | --- |
| Status | The status really changes, with the evidence the roadmap requires. Change ROADMAP and PROGRESS in the same commit. |
| Goal to Handoff | A session may add detail, tighten a criterion or correct an error, and says so in Progress notes. Removing scope, weakening or deleting a criterion, or moving a criterion from [A] to [F] needs the owner's agreement, except where the stage file or ADR-0018 already allows the move. A criterion that cannot pass is never reworded by the session that fails it: it is handled by rule 5 of ROADMAP's "How work proceeds" (PA-48). |
| Progress notes | Every session that works on the stage. |

## Template

Every stage file has these sections, in this order, with these headings.

```markdown
# SNN. Title

Phase N: phase title (master plan Stage N). Template and rules: [README](README.md).

## Status
One status word from the roadmap, and what it is waiting for.

## Goal and why it is needed
**Goal.** What exists and works when the stage is done.
**Why.** The reason, citing the master plan.
Requirement codes delivered here: ... (or "none; supports ...").

## Scope
**In scope.** Bullets.
**Out of scope.** Bullets, each naming the stage that owns the item.

## Dependencies and inputs
**Earlier stages.** Links, each with what this stage uses from it (table, route, component, tool).
**Inputs and stand-ins.** Every outside input (account, credential, device, list, wording, person) with the stand-in used until it arrives. No input may block the stage.

## Read first
The architecture documents (with section), decision records and rules files this stage must follow.

## Implementation activities
Numbered, in the order they are done. Each is one piece of work that is committed and pushed when it is done, with its line ticked in Progress notes (PA-48). An activity that is people's work (a walkthrough, a hosted run, an upload) is done, for a session, when its script, brief or runbook is written and its stand-in has run.

## Files and modules
Paths that will be created or changed.

## Database changes
Server tables and columns, constraints, indexes; phone tables and the phone schema version. "None" if none.

## API changes
Each route: method and path, route class or permission action, request and response fields, error codes, repeat key. "None" if none.

## UI and UX
Screens by their name in the screen map, entry point, the five states, wording keys added. "None" if none.

## Security and privacy
What this stage must enforce, log, never log, and never store.

## Tests
What is tested, how (level and tool), and the expected result. Name the fixtures.

## Failure scenarios
What can go wrong and what the system must do.

## Acceptance criteria
Each line starts with [A], [F] or [X] and can be answered pass or fail, with a number where possible.

## Completion conditions
What must be true before the status is TESTED, beyond the criteria.

## Documentation updates
Which documents this stage must update (data dictionary, OpenAPI snapshot, rules file, screen map, architecture document, runbook).

## Handoff
What the next stages receive: artefacts, routes, tables, stand-ins still in place and who replaces them.

## Open decisions
Table of IDs from OPEN-QUESTIONS with the effect on this stage: default adopted / owner decision before a gate / none.

## Master plan sections implemented

## Progress notes
- [ ] one line per implementation activity
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated
Session log (newest first): date, what was done, tests run with actual results, what remains, exact stopping point.
```

## Rules for writing a stage

- A fresh agent with no conversation history must be able to build the stage from this file and the documents it links.
- Every in-scope item has at least one test and one acceptance criterion.
- Every table, route, component or tool the stage uses is either built in it or named under Dependencies with the stage that provides it.
- Nothing is in scope that the master plan or [plan-amendments](../plan-amendments.md) does not contain.
- A screen stage includes the screen checklist of `.claude/rules/ui-i18n.md` among its [A] criteria.
- A stage that adds a server route adds it to the route registry and the OpenAPI snapshot, with its interface tests.
- A field stage (only S32) lists what people do; its engineering part is the fixes.

## Recording results

When a criterion is checked, write the result under Progress notes as: the criterion, pass or fail, the measured value, how it was measured (command and CI run, device, person), and the date. A criterion with no recorded result is not met, whatever any other document says.
