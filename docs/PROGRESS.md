# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-22, by the planning session that made the final sign-off review (PA-48 to PA-52) and then wrote in the owner's decision on helpers (PA-53).

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning, finished.** On 2026-12-21 the owner wrote "I think the plan is finalized" and asked for four changes (PA-29 to PA-32). The same day he asked for a pre-build architecture review, decided its open points, and wrote: "make it as simple as possible ... push all your plans, and also make sure all these plans reflects in phases and stages" (PA-33 to PA-39). Not implementation. On 2026-12-22, after a final review, he gave three final decisions (store updates only; no panel; one administrator manages access below them) and accepted the review's answers to the open points (PA-44 to PA-47), saying "after this I'll be start implementing directly". |
| The owner's instruction to start building | **Not yet given.** Only a message from the owner that plainly says to begin Stage 1 is the instruction. The session that receives it quotes it here, with the date, as its first commit. Until then "Proceed" starts nothing. Once it is quoted, "Proceed" means: continue from "Next action" below, and no session asks again (PA-48). |
| Build branch | `claude/project-thread-aszziu`. All work is done there. On 2026-12-22 the owner wrote "Move main up", and `main`, the default branch, was fast-forwarded to the sign-off commit 8757cf0; nothing was overwritten, and pull request 1 closed as merged. Sessions do not push to `main` after that unless the owner says so (OPEN-QUESTIONS Part A, row 5). A session opened on `main` switches to the build branch first. |
| Current phase and stage | None started. The first is Phase 1, [S01](stages/S01-repo-toolchain-ci.md), once the owner gives the instruction. The desktop stages come after S57 and reach live data only at G4. |
| Stages | 70 of 70 written to the template, all PLANNED: 57 for the first release (Phases 1 to 6) and 13 for the desktop application (Phases 7 to 10, S58 to S70). The stage checker reports 0 problems. The planning sign-off is recorded in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md). |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | None. |
| Application code in the repository | None. No scaffold, no build files, no dependencies. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What planning has produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; the second and third independent audits of the revised set, and a check of the third audit's fixes | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 53 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-39 are the owner's decisions of 2026-12-21; PA-40 to PA-43 plan the desktop application from his message of the same evening; PA-44 to PA-47 are his final decisions of 2026-12-22; PA-48 to PA-52 come from the final sign-off review of the same day; PA-53 is his decision after it (a leader approves a sanchalaka's helper) | [plan-amendments](plan-amendments.md) |
| Thirteen architecture documents (four for the desktop); decision records 0017 to 0055 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 70 stages in roadmap order; four release gates (G4: the desktop application on live data) | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 285 checks that need people, phones or real accounts, and 38 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39, as changed by PA-44 to PA-47 |

## Now

| | |
| --- | --- |
| Stage and activity | None. Planning is signed off; building has not started. |
| Last green commit and CI run | None yet (no code, no CI). |

## Next action

Wait for the owner's instruction to begin Stage 1. When it is quoted above: take [S01](stages/S01-repo-toolchain-ci.md), activity 1, by ROADMAP's "How work proceeds".

## Open defects

Never archived. One line each: ID, severity, stage found, what, the test that fails, fixed in (commit).

None. No code exists.

## Waiting for the owner

Never archived. Everything a session could not finish alone goes here, and work goes on (ROADMAP rule 5). The full list of what needs the owner or the committee in person, with the stage that first needs each, is in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md), section 6.

| What | Needed before | Until then | Where |
| --- | --- | --- | --- |
| The instruction to begin Stage 1 | Any implementation | Nothing is built | OPEN-QUESTIONS Part A, row 1 |
| Whether `main` keeps moving up to the build branch at each stage close (or the build branch becomes the default branch); a CI spending limit | Stage 1 | `main` stays at the sign-off commit, so nightly CI is recorded as waiting; the free allowance | Part A, rows 5 and 6 |
| The notice's desk purposes and the frozen list content (PA-42, PA-43) | G1, before real families are counted | Placeholder notice and lists | FIELD-VERIFICATION IN-G1-02, IN-G1-03 |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | Part A, second table |
| The gate sign-offs G1, G2, G3 and G4 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |
| Who is the technical person after handover; whether closure tools and yearly upkeep are planned | Handover | Listed in the handover page as a known limit | Part A, row 7 |

Answered and closed: OQ-27 (no over-the-air updates, PA-46), OQ-28 (a file that cannot be opened is set aside, PA-47), OQ-29 (a sent household is finished, PA-39). No panel names are needed (PA-44). The database host (D14) stays open until gate G1.

## Completed stages

One line each when a stage becomes TESTED: stage, date, last commit, CI run, items left open under a gate.

None.

## What the next session reads first

CLAUDE.md, then ROADMAP (its "How work proceeds" is the session routine), then this ledger, then the stage to work on.

## Newest handoff note

**2026-12-22. Planning session that made the final sign-off review before building. No stage. Mode at the end: planning, signed off; waiting for the owner's instruction to begin Stage 1.**

- Started from `claude/project-thread-aszziu` at 4bec04a; worked and pushed only there. Planning documents only. No application code, scaffold, dependency or build file exists.
- Git audit: three remote branches; the history is one line with no merges; `main` (3aa0192) and `claude/intelligent-babbage-8i8ocj` (fb45874, pull request 1) are both contained in the build branch; no commit exists anywhere that it lacks.
- Completed: ten independent reviews (architecture, database, security, older users, testing, deployment, unattended running, and every stage file read one by one); PA-48 to PA-52 with decision records [0053](decisions/0053-the-build-runs-unattended.md) and [0054](decisions/0054-one-plain-server-per-environment-and-the-handover-package.md); the session routine in ROADMAP; this ledger's fixed parts; 54 stage files, the architecture documents and the rules corrected; two independent checks of the result, and their findings fixed; [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md) written.
- Tests run: `check_stages.py` 70 of 70, 0 problems. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated with no row ID changed. Counts are in PLANNING-SIGNOFF. Nothing is built, so nothing is measured.
- After the sign-off, the same day: the owner asked that a helper added by a sanchalaka join only after a leader above approves. Written in as PA-53 with [ADR-0055](decisions/0055-a-leader-approves-a-helper-before-they-join.md); S05, S22, S24, S26, S28, S41, S50 and S52 changed; three [A] criteria appended (S24 two, S26 one). This reverses PA-37's "no approval" for a sanchalaka's own additions only.
- Stopping point: nothing is half-written. The commit and its push are confirmed in the report to the owner, not here.
- New questions: none. New inputs: IN-G1-15, IN-G1-16, IN-G2-12. New rows: FV-S57-12, FV-S70-16, FV-S70-17.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to begin Stage 1 is quoted above, start S01; if not, say so and stop.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that any figure is measured; that any Kannada text has been checked by a native reader; that CI minutes are unlimited.
