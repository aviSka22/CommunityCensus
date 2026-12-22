# ADR-0053: The build runs unattended

- **Status:** Owner requirement (PA-48, PA-49), 2026-12-22; the mechanism is an engineering default
- **Source:** The owner's directive of 2026-12-22 for the final sign-off: one person, a full-time job elsewhere, "Proceed" as the only instruction, no review between Stage 1 and Stage 70
- **Related:** ADR-0001; ADR-0017; ADR-0018; ADR-0019; PA-01; PA-02; [ROADMAP](../ROADMAP.md), "How work proceeds"; [PROGRESS](../PROGRESS.md); `.claude/rules/tests-ci.md`; [stages/README](../stages/README.md)

## Decision

- **One build branch,** named in PROGRESS. Every session works there, pulls first, and pushes each finished activity. Nothing is force-pushed and no history is rewritten. A session that may not push there continues on its own branch from the newest commit and names it in PROGRESS as the build branch, so the work stays one line.
- **The start.** Building begins only when the owner plainly says to begin Stage 1. The session that receives it quotes it in PROGRESS, with the date, as its first commit. Before that, "Proceed" starts nothing. After it, "Proceed" means: continue from the ledger's next action. No session asks again.
- **The routine.** ROADMAP holds one numbered list for the start and the end of a session. The repository is the fact, not the previous note. The existing tests run before new work. A red run is repaired first.
- **TESTED** also needs every CI workflow, the nightly ones included, green on the stage's last commit, with the commit and run recorded.
- **Never stall, never pretend.**
  - While no real data exists, a severity 1 or 2 problem found by a test is fixed at once and not asked about.
  - A criterion about saved records, access, privacy or sync correctness is never passed over. The session keeps fixing.
  - A timing or size limit missed on the CI stand-in although the code is correct, after three measured attempts, is recorded with its value. The stage may become TESTED with that item open under its gate.
  - A criterion that needs something outside the code (CI capacity, an account, a person) is recorded the same way. A records or sync criterion that only lacks CI capacity keeps its stage IMPLEMENTED until it has run, while work goes on.
  - A missing decision gets the simplest option that keeps every record, written in OPEN-QUESTIONS as a default and in the ledger's waiting list.
  - A stage whose work needs people never holds up the next stage.
- **No cheating.** No test is weakened, skipped or deleted to get a pass. A session never rewords a criterion it fails. CI fails when skip markers appear or the number of tests falls without a written reason.
- **The ledger** has fixed parts: now, next action, open defects, waiting for the owner, completed stages.

## Reason

- Nobody will answer a question for months. A rule that says "stop and ask" is a rule that stops the build.
- A session that cannot pass an honest criterion is tempted to bend it. A written way to record the miss removes the temptation.
- Sessions end without warning. Work that is committed and pushed after each activity loses little.

## Rejected

- Stopping at every missed number. The first slow CI machine would halt everything.
- Letting a session move or reword criteria freely. That is how a plan drifts with nobody watching.
- A second tracking document. The ledger and the roadmap are enough.

## What follows from it

- The owner sees, in one list in PROGRESS, everything that waits for him. The gates still decide what reaches real people.
- Before Stage 1 the owner makes the build branch the repository's default branch, or lets `main` be moved up to it, because scheduled CI runs only from the default branch.
