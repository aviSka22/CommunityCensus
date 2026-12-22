# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-22, by the session that received the owner's instruction to build and began Stage 1.

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Implementation, begun 2026-12-22.** Planning finished the same day: the owner approved the plan over 2026-12-21 and 2026-12-22 (PA-29 to PA-53; [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md)). |
| The owner's instruction to start building | **Given on 2026-12-22:** "I am the owner. I authorise implementation. Begin Stage 1. Record this authorisation where the plan says it must be recorded, then build stage by stage exactly as the plan describes. Do not push to main. From now on, when I say "proceed", continue from the next action in the progress record." |
| The owner's standing authorisation | **Given on 2026-12-22,** in the same message: "You do not need my permission between stages or phases. When a stage has passed its acceptance criteria and its checks, record it in the progress record, commit, push to claude/project-thread-aszziu, and start the next stage at once. Do the same at the end of each phase." "Stop and wait for me only for these: Anything that spends money or needs a paid account, a credential, a secret or a sign-in that only I can give. A release to real users, a store submission, or a production deployment. A change that would delete data or rewrite Git history, or any push to main. A change to an approved business decision in the plan." "For anything else that needs me or the committee, add it to the "Waiting for the owner" list with the stage that needs it, and carry on with all work that does not depend on it." "Never mark a stage complete with failing checks, never weaken a test to make it pass, and never report something as done or tested that was not. If a stage cannot pass, record exactly why and what you tried, then continue with the next stage that does not depend on it." |
| The owner's word on speed | **Given on 2026-12-22,** later the same day: "without asking, you can use multiple sub-agents. And I suggest you to use multiple sub-agents for your tasks." "After finishing stages phase by phase or stage by stage, keep on working yourself." With it came a written directive: work in parallel, verify independently, record progress, stop only for a genuine outside blocker (PA-54). |
| Build branch | `claude/project-thread-aszziu`. All work is done there. On 2026-12-22 the owner wrote "Move main up", and `main`, the default branch, was fast-forwarded to the sign-off commit 8757cf0; nothing was overwritten, and pull request 1 closed as merged. On 2026-12-22 he also wrote "Do not push to main", so `main` stays where it is (OPEN-QUESTIONS Part A, row 5). A session opened on `main` switches to the build branch first. |
| Current phase and stage | Phase 1, [S07](stages/S07-core-form-save.md), IN PROGRESS; S01 to S06 are IMPLEMENTED and wait only for CI. The desktop stages come after S57 and reach live data only at G4. |
| Stages | 70 of 70 written to the template: 57 for the first release (Phases 1 to 6) and 13 for the desktop application (Phases 7 to 10, S58 to S70). The stage checker reports 0 problems. The planning sign-off is recorded in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md). |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | IN PROGRESS: S07. IMPLEMENTED: S01, S02, S03, S04, S05, S06. |
| Application code in the repository | The phone app's shell (`apps/mobile`) and the server's skeleton (`server`), from S01. The database, the ledger, the audit trail, the route gate and the worker, from S02. The container image, the deploy, copy and restore commands, from S03. The design system, both languages, the gallery and the screenshot harness, from S04. The four sign-in routes, sessions, the SMS providers and the member-entry script; on the phone the network client, the sign-in service, the start-up gates and the four entry screens, from S05. The encrypted store of each member, the record store and the first gate, from S06. No screen of the census itself yet. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What planning has produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; the second and third independent audits of the revised set, and a check of the third audit's fixes | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 54 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-39 are the owner's decisions of 2026-12-21; PA-40 to PA-43 plan the desktop application from his message of the same evening; PA-44 to PA-47 are his final decisions of 2026-12-22; PA-48 to PA-52 come from the final sign-off review of the same day; PA-53 is his decision after it (a leader approves a sanchalaka's helper); PA-54 is his word on working in parallel | [plan-amendments](plan-amendments.md) |
| Thirteen architecture documents (four for the desktop); decision records 0017 to 0055 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 70 stages in roadmap order; four release gates (G4: the desktop application on live data) | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 285 checks that need people, phones or real accounts, and 38 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39, as changed by PA-44 to PA-47 |

## Now

| | |
| --- | --- |
| Stage and activity | S07, activities 11 and 12. At the same time, in worktrees: S08 (three agents), the phone's half of S09, an independent review of S06 and S07, and the work packages of Phase 2. |
| Last green commit and CI run | None. GitHub has started no job yet ("Waiting for the owner"). Session checks last passed on e40d65a. |

## Next action

[S07](stages/S07-core-form-save.md), activity 11: the records and drafts lines of the toolchain check, the timing marks in the run summary, the fixture `phase1-households-20`, and the flows `core-form-offline-20`, `kill-during-save`, `double-tap-save`, `decline` and `place-kept`. If CI starts again: its first run, S01 activities 7 and 17 and the open criteria of S01, S02 (A20), S03 (A1, A14, A16), S04 (A10 to A13, A15, A18 to A22), S05 (A1, A11, A12) and S06 (A8, A9, A14, A16, A18, and the rest of activity 1) come first.

## Open defects

Never archived. One line each: ID, severity, stage found, what, the test that fails, fixed in (commit).

Open: none. Fixed:

- DEF-01, severity 3 because no real data exists (it would have been 1 with real numbers), found while planning S10 to S21, made in S02: the repeat-key table kept a plain hash of a request, from which a mobile number could be guessed back. `test_what_is_kept_to_know_a_repeat_does_not_give_the_number_away`. Fixed in the commit that adds this line.

## Waiting for the owner

Never archived. Everything a session could not finish alone goes here, and work goes on (ROADMAP rule 5). The full list of what needs the owner or the committee in person, with the stage that first needs each, is in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md), section 6.

| What | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Scheduled and hand-started CI. GitHub runs both only from the default branch, which is `main`; the owner said not to push to `main`. Needed: make `claude/project-thread-aszziu` the default branch (repository Settings, General, Default branch), or allow `main` to be moved up | S01 A22, S03 A14, then the nightly suites of every stage | The same suites run on pushes to the build branch; the nightly and hand-started runs are recorded as waiting | Part A, row 5; ROADMAP rule 5 |
| **GitHub starts no CI job at all.** On 2026-12-22 every job of the first two runs was refused in 2 seconds with: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". Needed: GitHub, Settings, Billing and plans: settle the payment or set a spending limit for Actions | S01 A1, S01 A2, S01 A7, S01 A9, S01 A10, S01 A11, S01 A12, S01 A13, S01 A18, S01 A19, S01 A22, S02 A20, S03 A1, S03 A14, S03 A16, S04 A10, S04 A11, S04 A12, S04 A13, S04 A15, S04 A18, S04 A19, S04 A20, S04 A21, S04 A22, S05 A1, S05 A11, S05 A12, S06 A8, S06 A9, S06 A14, S06 A16, S06 A18, and so TESTED for every stage | Every check that needs no CI is run in the session from a clean clone and recorded. Stages go as far as IMPLEMENTED. CI's first run comes first when it is back | Part A, row 6; ROADMAP rule 5 |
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
