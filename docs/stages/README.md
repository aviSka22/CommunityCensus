# Stage files

One file per stage. A session reads only the stage it is working on, after `CLAUDE.md`, [ROADMAP](../ROADMAP.md) and [PROGRESS](../PROGRESS.md).

- **Naming.** `SNN-short-name.md`, where `NN` is the stage number in the roadmap, for example `S07-send-signed-receipt-acceptance.md`. Numbers are never reused. A stage that is split keeps its number for the first half and the new half takes the next free number, with the roadmap deciding the order.
- **Later work.** Items after the first release (`A..`, `C..`, `X..`) live in [after-first-release-outline.md](after-first-release-outline.md) until they are planned properly. Each then gets its own file from the template below.
- **Size.** Aim for under about 120 lines. If Progress notes grow, move finished session logs to `docs/progress-archive/` and leave one line pointing there.
- **What does not go here.** The order of stages (roadmap), current position (ledger), definitions of status words (roadmap), the text of open questions (OPEN-QUESTIONS), standing conventions (rules files).

## Who may change what

| Section | Changed when |
| --- | --- |
| Status | The status really changes, with the evidence the roadmap requires. Change ROADMAP and PROGRESS in the same commit. |
| Goal to Master plan sections | Only with the user's agreement, because these are the approved plan for the stage. Record why in Progress notes. |
| Progress notes | Every session that works on the stage. |

## Template

```markdown
# SNN. Title

Phase N: phase title (master plan Stage N). Template and rules for this file: [README](README.md).

## Status
One status word from the roadmap, and what it is waiting for.

## Goal and why it is needed
**Goal.** What exists and works when the stage is done.
**Why.** The reason, citing the master plan.
Requirement codes delivered here: ...

## In scope
## Out of scope

## Dependencies
Earlier stages (links). Needed from outside the session (people, accounts, files, devices).

## Areas and files touched
## Data model and API changes
## Deliverables
## Tests required
## Failure scenarios to handle

## Acceptance criteria
Measurable: each can be answered pass or fail, with a number where possible.

## Exit conditions
What must be complete before moving on.

## Blocking open decisions
Table of IDs from OPEN-QUESTIONS with the effect on this stage:
blocks start / gates exit / follows plan recommendation / assumption / decide here / propose and confirm / unresolved.

## Master plan sections implemented

## Progress notes
- [ ] task checklist (one line per in-scope item)
Session log (newest first): date, what was done, tests run with actual results, what remains, exact stopping point.
```

## Recording results

When a criterion is checked, write the result under Progress notes as: the criterion, pass or fail, the measured value, how it was measured (command, device, person), and the date. A criterion with no recorded result is not met, whatever any other document says.
