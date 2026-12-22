# Planning sign-off

The record of the final planning review, made on 2026-12-22 at the owner's request, before any building. It is the hand-over from planning to implementation. It states facts that can be checked in the repository. Where something was not verified, it says so.

**Implementation has not started.** No application code, scaffold, dependency or build file exists. Stage 1 begins only on the owner's instruction, quoted in [PROGRESS](PROGRESS.md).

## 1. Identity and baseline

| | |
| --- | --- |
| Project | CommunityCensus: the Arya Idiga community census application (phone app, server, later a read-only desktop application) |
| Repository and build branch | `aviSka22/CommunityCensus`, branch `claude/project-thread-aszziu` |
| Planning baseline | Commit `253f44a` on that branch. Everything in the plan is in that commit; the commit after it only writes this line. |
| Master plan | `docs/master-plan.md`, as first committed in 3aa0192 (2026-12-19). Its text is unchanged since; dbb4b03 added only a two-line pointer to the amendments. |
| Amendments | 53 rows, PA-01 to PA-53, in [plan-amendments](plan-amendments.md). An amendment wins where it differs from the plan. PA-53 was added after the sign-off (section 10). |
| Decision records | 55, in [decisions/](decisions/README.md) |
| Stages | 70, in 10 phases, with gates G1 to G4, all PLANNED ([ROADMAP](ROADMAP.md)) |
| Readiness | **Category B: ready, with external dependencies listed in section 6.** What is needed from the owner before Stage 1 is in section 5. |

## 2. Git audit (2026-12-22)

| Check | Result |
| --- | --- |
| Remote branches | Three: `main` (3aa0192), `claude/intelligent-babbage-8i8ocj` (fb45874), `claude/project-thread-aszziu` (the build branch) |
| Pull requests | One: number 1, open, from `claude/intelligent-babbage-8i8ocj` into `main` |
| Shape of the history | One straight line. No merge commits, no diverging work. |
| `main` | Fully contained in the build branch (it is its first commit). It holds only the master plan and the final draft. |
| `claude/intelligent-babbage-8i8ocj` | Fully contained in the build branch (it is an earlier point on the same line). |
| Commits on any branch that the build branch lacks | 0 |
| Work from the owner's two accounts | Both accounts' sessions committed on this one line, in turn. Every commit's author reads "Claude", so the accounts cannot be told apart by author; they are told apart by the handoff notes in [progress-archive/](progress-archive/README.md). Nothing was found outside the line. One session of 2026-12-22 was stopped by the owner before it committed; it left nothing in the repository. |
| Left as they are, on the owner's earlier instruction | `main` and pull request 1. Nothing was merged, force-pushed or deleted. |

At the audit `main`, the repository's default branch, held no plan. **After the sign-off, on 2026-12-22,** the owner wrote "Move main up": `main` was fast-forwarded to the sign-off commit 8757cf0, nothing was overwritten, and GitHub closed pull request 1 as merged. The table above is the state before that. See section 5, item 1.

## 3. What was reviewed

Ten independent reviews were made on 2026-12-22, each read-only and each from one point of view: architecture and sync; database, migrations and backup; security and privacy; older, Kannada-only users; testing; deployment, operations and handover; running the build with nobody watching; and three that read every stage file one by one (S01 to S23, S24 to S47, S48 to S70). After the fixes two further independent checks were made (section 9).

| Subject | Status after the review |
| --- | --- |
| Architecture | Sound and right-sized: one API, one worker, one PostgreSQL, a hand-written sync engine. No reviewer found a reason to redesign. |
| Requirements coverage | Every requirement code has a stage and a criterion ([TRACEABILITY](TRACEABILITY.md) section 1; the code table is generated and matches). |
| The 70 stages | Each read whole. Several had a point that could not pass in an unattended build or with one person (among them S08, S09, S14, S19, S21, S29 with S31, S30, S43, S46, S51, S62, S70); all are corrected (PA-49, PA-51). After the corrections the two closing checks found no stage that uses something only a later stage builds. |
| Dependencies | The stage files' lists equal the roadmap's (checked by `check_stages.py`). |
| Testing strategy | Whole journeys, failure injection and exact counts are specified. Added: the whole suite green before TESTED; a guard against skipped or removed tests; a results line per criterion; a flaky-test rule; an open-defects list (PA-48). |
| Security | Access is closed by default, permission tests are generated for every route, the audit trail is append-only. Closed: OTP limit rules, a lost phone signing in again, one's own number change, spreadsheet formulas in a CSV (PA-51). |
| Database and recovery | Ledger, receipts, restore and rebuild are specified and tested. Closed: rows lost in a restore, grants after a restore, the backup floor, frozen migrations, lock order (PA-51). |
| Deployment | A live target is now defined: one plain Linux server per environment, set up by script and proven in S03 and again in S70 (PA-50). The provider is still open (D14, by G1). |
| Backup and recovery | Nightly copy read back, weekly and monthly restores, a full-rebuild procedure. Stated loss target: 5 minutes (managed database), up to a day for a rebuild from the off-site copy. |
| Session continuity | One build branch, one routine, a ledger with fixed parts ([ROADMAP](ROADMAP.md), "How work proceeds"; [PROGRESS](PROGRESS.md)). See section 4. |

## 4. How the unattended build works

- Each session reads CLAUDE.md, ROADMAP and PROGRESS, checks the repository against the ledger, runs the tests, and continues from "Next action".
- After each activity it runs the tests, ticks the activity, updates the ledger, commits and pushes. A session that ends without warning loses at most one activity.
- A stage is TESTED only with every [A] criterion passed and every CI workflow green on its last commit.
- After the start instruction a session never waits for the owner. What it cannot finish alone is written under "Waiting for the owner" in PROGRESS, and work goes on. Checks about saved records, access, privacy and sync are never passed over.
- No test may be weakened, skipped or deleted to pass. CI catches a skipped or removed test; a weakened test or a loosened limit is a rule for sessions, which CI cannot catch.
- Checks that need people, real phones or real accounts stay as rows in [FIELD-VERIFICATION](FIELD-VERIFICATION.md) under their gate. **After Stage 70, 285 such checks and 38 inputs are still open, the pilot among them.** Stage 70 TESTED means built and verified by sessions and CI. It does not mean verified on real phones, deployed or released.

## 5. Needed from the owner before Stage 1

1. **The default branch.** Done once (see section 2): `main` now holds the plan as signed off. Still the owner's to say: whether sessions keep `main` moved up at each stage close, or the build branch becomes the default branch; until he says, sessions do not push to `main`. Before the move `main` held no plan and no instructions. Scheduled and hand-started CI also runs only from the default branch (general knowledge of GitHub, not checked here).
2. **A spending limit for CI minutes.** The repository is private; phone and Mac jobs use minutes quickly. Without a limit the build could stop for lack of minutes, or cost more than expected. The plan trims CI use (S01), but the limit is the owner's to set.
3. **The instruction to begin Stage 1**, in plain words. After that, "Proceed" is enough.

## 6. Everything that needs the owner or the committee in person

Apart from the first row, no engineering stage waits for any of these: each has a stand-in or a default, and work goes on. Each is needed before its gate. S32, the pilot itself, is people's work and starts only when G1 is signed. "Start early" marks the ones with long waits (the reviewer's judgement; no waiting time was verified).

| What | First needed | Stand-in until then | Start early |
| --- | --- | --- | --- |
| The start instruction | Before S01 | None: nothing starts without it | Now |
| Default branch; CI spending limit | Before S01 | Work goes on; the phone and nightly CI runs are recorded as waiting (ROADMAP rule 5) | Now |
| The registered body, its D-U-N-S number and a website | G1 (S29, S31) | Placeholders | Yes |
| Google Play developer account in the organisation's name | G1 (S31) | CI signing key | Yes |
| Apple developer account in the organisation's name | iPhones in the pilot, otherwise G3 (S57) | Simulator | Yes |
| SMS accounts, sender and OTP template registration | G1 (S05, S24) | A stand-in OTP route on test | Yes |
| The lawyer's written view (notice, one adult answering, children, erasure of one person or a household, retention, hosting contract; desk exports before G4) | G1; G4 | The plan's design | Yes |
| Official hobli, village and ward lists; the final form, the 26 names, the ration card wording | G1 (S14; S10) | Synthetic lists; form version 1 | Yes |
| Hosting account, payment, object storage in a second account (D14) | G1 (S03 runbook) | The local stack | Before G1 |
| Domain, DNS record, the first certificate | G1 (S03) | A test certificate | Before G1 |
| Monitoring account and two phones for alerts | G1 (S30) | A test receiver | Before G1 |
| A contact in the organisation for alerts | G2 (S45) | The owner's own contact | Before G2 |
| The permanent application ID (OQ-22) | G1, the first store upload (S31) | A placeholder ID | Before G1 |
| A native Kannada reader | G1 for the collection flow, G2 for the rest | Session-written Kannada marked awaiting review | Before G1 |
| Named owners (two or three), super admins, data team, key holders; the signed rule | G1 (S03, S22) | Synthetic members | Before G1 |
| A low-cost reference phone and the Android device set | G1 (S21) | The CI emulator | Before G1 |
| Pilot taluks, leaders, trainers, slips, a place to sync; the person who runs the morning check; no field work from 9 to 28 February 2027 (the plan's Part 17) | G1 (S32) | None needed for engineering | Before G1 |
| Firebase project for push | G2 (S41) | A fake push sender | Before G2 |
| Name, logo and colours; boundary files' terms and a yes to 240 taluks | G2 (S54; S35) | Placeholders; the files as supplied | Before G2 |
| An outside security tester (ask for a quote early) | G2 (S52); G4 (S70) | Scripted attacks | Yes |
| A second technical person | G2 (S44) | The one maintainer, with written reasons (PA-49) | Yes |
| Trainers, support people, training videos; places to sync in each taluk | G2 (S50) | Scripts | Before G2 |
| The owner's look at the contact sheets of every screen | G3 (S57); G4 (S70) | Sessions check the screenshots | At the gate |
| Store review (Play, then Apple) | G2 (S54); G3 (S57) | The listing check | At the gate |
| The closing date and retention (D15); the announcement rule signed by the senders | A provisional date at G2; the rest at G3 | No closure job; the rule as written | Before G3 |
| iPhones and an iPad for the device set | G3 (S57) | Simulator | Before G3 |
| Windows code-signing certificate, Apple Developer ID, test computers | G4 (S59) | Unsigned builds | Before G4 |
| Constituency links; named desk users; the desktop's Kannada review and administrators' walkthrough; its outside security test | G4 (S67; S70) | Synthetic | Before G4 |
| The four gate sign-offs | G1, G2, G3, G4 | Engineering continues | At each gate |
| Who the technical person is after handover; whether closure tools and yearly upkeep are to be planned | Handover | Listed as a known limit | Before handover |

## 7. Known limitations (stated so nobody is surprised)

- Nothing is built. Every claim in the plan is a plan. No speed, size or cost figure is measured, and no price was checked against a price list.
- Emulators do not prove real phones. Vendor key stores, background limits, reading in sunlight and speed on a 2 GB phone are field rows. Expect a round of fixes after the first real phones.
- The organisation will still need a technical person, part-time, for: new app releases, library and security updates, new place lists, store rule changes, restore drills. No software removes this. Closing the census (C01) and yearly upkeep (M01) are outlines only, not planned stages.
- Kannada wording is written by sessions and marked awaiting review until a native reader corrects it.
- Profile photos are not in the backup (accepted: members add a photo again).
- The legal view under the data protection law is an input before G1. If the lawyer requires erasure of one person rather than a household, S39 changes.
- The reviews read the documents. Each reviewer read its own area whole and other areas by search; no reviewer could run anything.

## 8. Sign-off

| | |
| --- | --- |
| Planning | Complete: reviewed, corrected, consistent by the checks in section 9 |
| Implementation readiness | Approved for an unattended build, category B, subject to section 5 |
| Git synchronisation | Checked after the push of this record; the result and the final commit are in the report to the owner, since a file cannot record its own push |
| Application implementation | Not started |
| Next | The owner's instruction to begin Stage 1 |

## 9. Checks run on the baseline

- `check_stages.py`: 70 of 70 stage files, 0 problems.
- `build_codes.py` and `build_codes.py --ids`: equal to TRACEABILITY sections 1 and 8.
- FIELD-VERIFICATION regenerated from the stage files: 285 rows and 38 inputs; no existing row ID changed.
- Every relative link resolves, except in the archived earlier stage files under `docs/audits/2026-12-19-revalidation/earlier-stages/`, which are history.
- Two further independent checks were made after the corrections (a new team's walk-through of "Proceed", and a cross-file consistency check); their findings are fixed in the baseline.
- The master plan and the final draft: not edited.

## 10. Changes after the sign-off

The baseline and the reviews above are as of commit `253f44a`. Later changes to the plan are listed here, so the sign-off stays honest about what it covered.

| Date | Change | Checked how |
| --- | --- | --- |
| 2026-12-22 | `main` moved up on the owner's word (section 2) | Read back from GitHub |
| 2026-12-22 | PA-53, the owner's decision: a helper added by a sanchalaka joins only after one leader above approves ([ADR-0055](decisions/0055-a-leader-approves-a-helper-before-they-join.md)). Eight stage files, security.md, the screen map and one rule changed; three [A] criteria appended | `check_stages.py` and the link check rerun; one independent read of the change. The ten reviews of section 3 did not cover it |
