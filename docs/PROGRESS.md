# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-23, by the session that received the owner's instruction to build and began Stage 1.

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Implementation, begun 2026-12-22.** Planning finished the same day: the owner approved the plan over 2026-12-21 and 2026-12-22 (PA-29 to PA-53; [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md)). |
| The owner's instruction to start building | **Given on 2026-12-22:** "I am the owner. I authorise implementation. Begin Stage 1. Record this authorisation where the plan says it must be recorded, then build stage by stage exactly as the plan describes. Do not push to main. From now on, when I say "proceed", continue from the next action in the progress record." |
| The owner's standing authorisation | **Given on 2026-12-22,** in the same message: "You do not need my permission between stages or phases. When a stage has passed its acceptance criteria and its checks, record it in the progress record, commit, push to claude/project-thread-aszziu, and start the next stage at once. Do the same at the end of each phase." "Stop and wait for me only for these: Anything that spends money or needs a paid account, a credential, a secret or a sign-in that only I can give. A release to real users, a store submission, or a production deployment. A change that would delete data or rewrite Git history, or any push to main. A change to an approved business decision in the plan." "For anything else that needs me or the committee, add it to the "Waiting for the owner" list with the stage that needs it, and carry on with all work that does not depend on it." "Never mark a stage complete with failing checks, never weaken a test to make it pass, and never report something as done or tested that was not. If a stage cannot pass, record exactly why and what you tried, then continue with the next stage that does not depend on it." |
| The owner's word on speed | **Given on 2026-12-22,** later the same day: "without asking, you can use multiple sub-agents. And I suggest you to use multiple sub-agents for your tasks." "After finishing stages phase by phase or stage by stage, keep on working yourself." With it came a written directive: work in parallel, verify independently, record progress, stop only for a genuine outside blocker (PA-54). |
| Build branch | `claude/project-thread-aszziu`. All work is done there. On 2026-12-22 the owner wrote "Move main up", and `main`, the default branch, was fast-forwarded to the sign-off commit 8757cf0; nothing was overwritten, and pull request 1 closed as merged. On 2026-12-22 he also wrote "Do not push to main", so `main` stays where it is (OPEN-QUESTIONS Part A, row 5). A session opened on `main` switches to the build branch first. |
| Current phase and stage | Phase 1, [S09](stages/S09-sender-fault-harness-phase1.md), IN PROGRESS: only its tag is missing. Phase 2: [S10](stages/S10-versioned-form-definitions.md), [S11](stages/S11-form-engine-conditions-checks.md) and [S12](stages/S12-household-member-entry-review.md) are IMPLEMENTED and wait for the phone jobs of CI. [S13](stages/S13-drafts-consent-resume.md) is joined and IN PROGRESS: its flows on a phone are being written. S14 is next. The desktop stages come after S57 and reach live data only at G4. |
| Stages | 70 of 70 written to the template: 57 for the first release (Phases 1 to 6) and 13 for the desktop application (Phases 7 to 10, S58 to S70). The stage checker reports 0 problems. The planning sign-off is recorded in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md). |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | IN PROGRESS: S09, S13. IMPLEMENTED: S01, S03, S04, S10, S11, S12. TESTED: S02, S05, S06, S07, S08. |
| Application code in the repository | The phone app's shell (`apps/mobile`) and the server's skeleton (`server`), from S01. The database, the ledger, the audit trail, the route gate and the worker, from S02. The container image, the deploy, copy and restore commands, from S03. The design system, both languages, the gallery and the screenshot harness, from S04. The four sign-in routes, sessions, the SMS providers and the member-entry script; on the phone the network client, the sign-in service, the start-up gates and the four entry screens, from S05. The encrypted store of each member, the record store and the first gate, from S06. The form with the questions about the household, Save, and a Home that counts, from S07. The route that takes records from a phone, the signed receipts, and the register and its history built from the stored bytes, from S08. The sender, the checks of a receipt, Sync now on Home, and a harness that makes everything fail on purpose, from S09. Form definitions with versions on the server and on the phone, from S10. The engine that turns a definition into pages, with its checks, from S11. The five steps of a household drawn from the definition, a card for each person, Review and Saved, from S12; S07's fixed form is gone. The consent notice with its record, the page of a family that says No, and the unfinished households with Resume and Discard, from S13. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What planning has produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; the second and third independent audits of the revised set, and a check of the third audit's fixes | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 57 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-39 are the owner's decisions of 2026-12-21; PA-40 to PA-43 plan the desktop application from his message of the same evening; PA-44 to PA-47 are his final decisions of 2026-12-22; PA-48 to PA-52 come from the final sign-off review of the same day; PA-53 is his decision after it (a leader approves a sanchalaka's helper); PA-54 is his word on working in parallel; PA-55 closes a gap that the review of S08 found; PA-56 says which long lists of S12 draw only what is in sight; PA-57 says how a family that said No is noted when its form is left | [plan-amendments](plan-amendments.md) |
| Thirteen architecture documents (four for the desktop); decision records 0017 to 0055 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 70 stages in roadmap order; four release gates (G4: the desktop application on live data) | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 285 checks that need people, phones or real accounts, and 38 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39, as changed by PA-44 to PA-47 |

## Now

| | |
| --- | --- |
| Stage and activity | S09: the phone run on a120032 is green with every job; the tag on that commit (12) was refused by GitHub and waits for the owner. S10, S11 and S12 are joined (da2277a). Their gate passed on 3bc3322: the app's tests, 42 of 42 on the container stack, 36 of 36 fault cases. Their first phone run (51365677345 on a24d9e7) was green on the newest Android, with the form's own job, and red on the oldest (DEF-18); GitHub had no Mac for the iPhone. Open: S10 A10; S11 A12, A13 and A17; S12 A1 and A13. S13 is joined (ae8f0bd) with its whole gate; its six flows on a phone (activity 12) come as the next push, and A1, A6, A9 and A14 wait for them. In worktrees (PA-54): S14 stands joined on a trial branch, S15 is built and being tested on top of it, S16 to S18 are in work on both sides, S19 on the server. |
| Last green commit and CI run | a120032, every job of both workflows: `ci.yml` run 51310585197, nine jobs; `phone.yml` run 51310585192: the iPhone (its job could start only on the third try, because GitHub had no Mac free), both Androids and the build without a cipher. 1,037 of 1,037 pages and no address sent twice, 20 households from end to end on each system, 100 kills during Save and 100 during an upload, the restored copy. 56edfd8 was the first such commit. Since then `ci.yml` is green on ae8f0bd (51390640523), and no run of `phone.yml` is green with all its jobs yet: on e29548e (51381225818) both jobs of the newest Android and the build without a cipher are green, the oldest failed at its last flow (DEF-19), and the iPhone's form job, on a Mac for the first time, at the village, where the flow hit Next (S12 A1). |

## Next action

Read both iPhone jobs and the look at the pages that DEF-20 left out. Then the two pushes that S04's A21 asks for, S13's flows on a phone, and the join of S14. [S09](stages/S09-sender-fault-harness-phase1.md): the tag `phase-1` on a120032 as soon as the owner has answered, then A3, A4, A15 and A16. Open in CI, and first when a run allows it: S01 (A22), S03 (A14) and S04 (A21).

## Open defects

Never archived. One line each: ID, severity, stage found, what, the test that fails, fixed in (commit).

Open:

- DEF-13, severity 3, S08, found by reading while planning Phase 3, not yet shown by a test: why a record is held (`not_bound_phone`, `member_inactive`) is read once for a request, not for each of its up to 20 records (`server/app/modules/sync/batch.py`, `_store`). Where a second phone of the member signs in while a batch is being stored, the rest of that batch counts instead of waiting for a leader. No record is lost. To be repaired in S26, the first stage that replaces a phone, with a test on two connections.
- DEF-14, severity 3, S09, the harness and not the app: in one CI run (51183926263) the API of the test stack did not answer within a minute after `docker compose stop` and `start`, so `server-down` and the seven tests after it failed. Not seen again: 60 restarts on the build machine and 480 on GitHub's (run 51189281823) all came back, and the whole suite passed 36 times out of 36 there (run 51192286863). The harness now writes down where the server stands when it happens (857e4c5). No limit was changed and nothing is tried twice.
- DEF-20, severity 3, S04, the harness and not the app: the pictures for the session's look did not show everything. Ten pages of an error or of an empty list were drawn as if all were well, because the look draws every page as `ready`; three long pages ran on after the finger was lifted, so rows in their middle are in no picture; and one page's last row was hidden without a word of it. Found by a session that looked at 273 pictures of 84 pages (run 51381225818) and found nothing wrong in the app's own pages. Being repaired.

Fixed:

- DEF-19, severity 2, S11, the app: with the keyboard open, a tap on Next did not show what was missing. The page went to the first question with a problem and came straight back, because Android scrolls to the field that has the keyboard whenever a line above it changes the page, and React Native carries out a move of the page before that. So on every Android a member saw nothing happen. Nothing was lost or saved wrongly. Found by `keyboard-flow` on the oldest emulator (run 51381225818). The page now moves two frames later (15274f3), with a test that failed before; the flow now runs on the newest Android too. Seen right on the oldest emulator in run 51396425253.
- DEF-18, severity 3, S09 and S11, the tests and not the app: in run 51365677345 the job of the oldest Android failed. Maestro hung while it installed its own helper, its second start ended before the first step, so nobody was signed in for `enrol-five-small`; and Android 7 gave the flows no picture, because the display was set larger than the emulator's own. Repaired with 77a25ee, 47b5763, ea39ddc and ed429de, with tests: a real display of 640 by 1280 dots, the helper installed with a limit before Maestro starts, and the reason in the log. Why that second start ended is not known. The next run (51381225818 on e29548e) proved it: the smoke flow, the family of five, sending and 69 of 69 pages pass there. Its last red flow, `keyboard-flow`, was a fault of the app: DEF-19. With that repaired the whole job is green (run 51396425253 on fb7245e).
- DEF-17, severity 1, S13, found by its reviewer before that stage was joined: when a family declined while other forms were open, the whole of its draft could stay in the phone's encrypted file. (This line once said that no build ever had it. That was wrong: a build with S07's code keeps the words of any family that says No after typing, in the encrypted file, until SQLite uses the place again. S13 is the stage that clears them. No real family was ever recorded with such a build.) SQLite overwrites what it removes, but not the copy that it leaves behind when a growing form moves to another page. It took long answers and several open forms: 1 of 1,329 erasures in a random walk. The other drafts are now taken out and put back in the same step, which clears every page: 0 of 1,947 (2a11f1c the test, 3198999 the repair, on S13's branch).
- DEF-16, severity 3, S04: at a phone scale of 200 percent the title of a sheet had only the width that Close left beside it, and a long Kannada word broke in two (found by the matrix, page `gallery-sheet`). The two now stand under each other at that size, with a test. Seen right on the emulator in run 51381225818.
- DEF-15, severity 3, S01, the harness and not the app: the iPhone job could say success after a flow had failed, because the lines that explain a failure (`trap explain ERR` in `tools/phone/ios-smoke`) switched off the stop at an error. One run was called green wrongly: e3c62d4 (run 51168090953), where the flow of a second member failed. The runs on which results rest, a13739d and c8a44b5, were read again: no flow failed in them and none was left out. Repaired: the job ends at the first flow that fails, with a test (`tools/phone/test_ios_smoke.py`).
- DEF-01, severity 3 because no real data exists (it would have been 1 with real numbers), found while planning S10 to S21, made in S02: the repeat-key table kept a plain hash of a request, from which a mobile number could be guessed back. `test_what_is_kept_to_know_a_repeat_does_not_give_the_number_away`. Fixed in the commit that adds this line.
- DEF-02 to DEF-08 come from the independent review of S06 and S07, DEF-10 from the work on S12. Each was repaired before S07 was joined, in a commit of its own with a test that failed before it. No real data existed:
  - DEF-02, severity 1 by its words, not reachable until a second structure exists, S06: a stop while a failed structure change was put back left the member's file out of reach. 2c99a78.
  - DEF-03, severity 1 by its words, a window of milliseconds, S07: an earlier member's draft could show on the next member's screen when the member changed while the form opened. a59fd5d.
  - DEF-04, severity 3, S07: the second tap of a double tap on a choice or a Review row answered the question that moved under the finger, consent included. 30d9555.
  - DEF-05, severity 3, S07: an answer changed while Save ran was lost under the tick and jammed the next form. 459418d.
  - DEF-06, severity 3, S07: a family that said No stayed in the draft when the member left by Back. def9d6b.
  - DEF-07, severity 3, S06: an empty folder listing set a healthy file aside; its records were safe. df88eaa.
  - DEF-08, severity 3, S04: VoiceOver announced no problem, trouble or tick on iPhone. 5fb4189; no iPhone has spoken it yet.
  - DEF-10, severity 1 by its words, S07: a sign-in during Save made a record with every answer empty and closed its draft. 3709978.
- DEF-09, severity 2, S01: no release build started on any Android ("has stopped", run 51124413605). Shrinking removed the constructor of the background-work library's database, which that library calls by name; the rule that keeps it is in `app.config.ts` (a7521dc). The smoke flow and the sign-in flows pass on API 24 and on API 37.2 (e3c62d4, run 51168090953).
- DEF-11, severity 3, S04, seen in S07: at 200 percent on 320 by 568 the strip that says there is no network filled the page, and the reference of a saved family could not be seen. The strip scrolls away with the page now (0f49121, e4824e9), and the matrix has a picture of each such page (8dc0e7d). "scrolls away with the page, which it would fill on a small phone".
- DEF-12, severity 2, S09, found by the independent review of the sender: Home said "All sent", or "No families yet", while families waited in a file that had been set aside (PA-47). The families were safe and stay counted now; S16 sends them. "never calls families sent that are in a file that was set aside" in `src/navigation/sending.test.tsx`. Fixed in the commit that adds this line.

## Waiting for the owner

Never archived. Everything a session could not finish alone goes here, and work goes on (ROADMAP rule 5). The full list of what needs the owner or the committee in person, with the stage that first needs each, is in [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md), section 6.

| What | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Scheduled and hand-started CI. GitHub runs both only from the default branch, which is `main`; the owner said not to push to `main`. Needed: make `claude/project-thread-aszziu` the default branch (repository Settings, General, Default branch), or allow `main` to be moved up | S01 A22, S03 A14, then the nightly suites of every stage | The same suites run on pushes to the build branch; the nightly and hand-started runs are recorded as waiting | Part A, row 5; ROADMAP rule 5 |
| The tag `phase-1` on commit a120032. `git push` of a tag is refused with 403 from the build's environment. Needed: the owner creates the tag on GitHub, or says that the session may create it through GitHub's API. The tag starts the jobs that build and keep the Phase 1 test app, and puts it on the repository's public page of releases | S09 A3, A4, A15, A16; every later stage that upgrades from the kept build | Work goes on with S10 | S09 activity 12 |
| The terms of use of the Karnataka boundary files. The owner made the repository public on 2026-12-22, so `data/boundaries/` can now be downloaded by anyone, and nothing supplied with the files says whether they may be passed on (OQ-14). Needed: the terms from KGIS, or the owner's word to keep them public or not. A session removes nothing from the history by itself | Best now; G2 at the latest | The files stay as supplied | OQ-14; `data/boundaries/PROVENANCE.md` |
| The notice's desk purposes and the frozen list content (PA-42, PA-43) | G1, before real families are counted | Placeholder notice and lists | FIELD-VERIFICATION IN-G1-02, IN-G1-03 |
| May production builds be public, now that the repository is | S29's first production tag | They are not put where anyone can download them | Part A, row 8 |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | Part A, second table |
| The gate sign-offs G1, G2, G3 and G4 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |
| Who is the technical person after handover; whether closure tools and yearly upkeep are planned | Handover | Listed in the handover page as a known limit | Part A, row 7 |

Answered and closed: OQ-27 (no over-the-air updates, PA-46), OQ-28 (a file that cannot be opened is set aside, PA-47), OQ-29 (a sent household is finished, PA-39). No panel names are needed (PA-44). Access to the pictures of the phone jobs is not needed any more: the job writes them, small, into its log, and a session reads them there. The database host (D14) stays open until gate G1.

## Completed stages

One line each when a stage becomes TESTED: stage, date, last commit, CI run, items left open under a gate.

- S02, server data foundations: 2026-12-23, 56edfd8, runs 51297229059 (`ci.yml`) and 51297229024 (`phone.yml`). Left open under a gate: nothing.
- S05, welcome, sign-in and sessions: 2026-12-23, 56edfd8, runs 51297229059 (`ci.yml`) and 51297229024 (`phone.yml`). Left open under a gate: FV-S05-01, FV-S05-02, FV-S05-03.
- S06, encrypted store and record bytes: 2026-12-23, 56edfd8, runs 51297229059 (`ci.yml`) and 51297229024 (`phone.yml`). Left open under a gate: FV-S06-01, FV-S06-02, FV-S06-03.
- S07, the core form and Save: 2026-12-23, 56edfd8, runs 51297229059 (`ci.yml`) and 51297229024 (`phone.yml`). Left open under a gate: FV-S07-01, FV-S07-02, FV-S07-03.
- S08, sync route, receipts and projector: 2026-12-23, 56edfd8, runs 51297229059 (`ci.yml`) and 51297229024 (`phone.yml`). Left open under a gate: FV-S08-01.

## What the next session reads first

CLAUDE.md, then ROADMAP (its "How work proceeds" is the session routine), then this ledger, then the stage to work on.

## Newest handoff note

**2026-12-23, during the build, in a session that goes on. Stages S09 to S19. Mode: implementation, unattended (PA-48), several agents in worktrees with one lead who joins (PA-54).**

- Where the work stands is in "Now" above and in each stage's Progress notes. What is pushed is whole: every commit on the build branch passed the gate before its push.
- Not on GitHub: the stages that are prepared in worktrees (S13's flows, S14 to S19). They live on the build machine alone. The owner has been asked whether they may be pushed as a backup, because the repository is public. If the machine is lost before they are joined, they are written again from their stage files.
- First action for the next session: "Next action" above. Look at the last runs of `ci.yml` and `phone.yml` on the head of the build branch first; a job of the iPhone that is "cancelled" after 15 minutes got no Mac from GitHub, and is started again with the run's failed jobs.
- Known to be slow: the screenshot matrix on an emulator (about an hour), and the app's whole test suite beside other work on a small machine, where a test can run over its 5 seconds. Such a test is repeated alone; no limit is raised.
- Do not assume: that a stage is TESTED because its code is on the build branch; that anything is deployed or run on a real phone; that any Kannada text has been read by a native reader; that the tag `phase-1` exists on GitHub.
