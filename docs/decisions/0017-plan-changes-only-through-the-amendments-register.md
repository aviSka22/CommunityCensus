# ADR-0017: The plan changes only through the amendments register

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** The owner's final revalidation brief of 2026-12-19, as recorded under "Authority" in [plan-amendments.md](../plan-amendments.md); `CLAUDE.md`, rule 6
- **Related:** ADR-0001; ADR-0018; ADR-0019; ADR-0038; `.claude/rules/planning-docs.md`

## Decision

- The text of `docs/master-plan.md` is never rewritten. It carries one note at its top that points to the register.
- Every change to the plan is one row in [plan-amendments.md](../plan-amendments.md): what the plan said, what replaces it, why, and its kind (owner requirement, correction, clarification or reordering).
- Where a row and the plan's text differ, the row wins. Everything the plan says that is not listed there stands.
- An amendment the owner rejects is struck in the register with the date and reason. It is not removed.
- Designs that add detail without changing the plan live in `docs/architecture/`. Their reasons live in this folder.

## Reason

- The brief asked that no approved decision be overwritten silently, and that each change record why it was made and what replaced it.
- One list lets the owner review every change in one sitting. A rewritten plan would hide what moved.
- Stage files and decision records cite the plan by Part. A fixed text keeps those citations true.

## Rejected

- Editing the plan in place, with or without change marks. The brief allows the plan to be updated; the register does that and keeps the approved wording beside each change.
- Recording changes only in stage files or decision records. A reader of the plan would not find them.
- Leaving the plan's contradictions for each stage to settle. Two stages would settle them differently.

## What follows from it

- A session never adds a row on its own. If the plan looks wrong, it records the question in `docs/OPEN-QUESTIONS.md`, tells the owner, and follows the documents as written.
- Stage numbers written before 2026-12-19 are converted with the map in the register (PA-18, ADR-0038).
- A decision record is never edited to mean something else. A new record replaces it.
