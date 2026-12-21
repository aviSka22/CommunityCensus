# Third audit: the brief every reviewer was given

Four independent, read-only reviewers, run after the second audit's fixes (2026-12-20 and 2026-12-21). Each received the common part below and one area. Their reports are kept beside this file; what was fixed is in [README](README.md).

## Common part

You are an independent, read-only reviewer of the CommunityCensus planning set at /home/user/CommunityCensus. It is planning documents only: there is no application code. Do NOT modify, create or delete any file in the repository, and run no git command that changes state (git log, git show and git diff are fine). You may write scratch scripts in a temporary folder outside the repository only.

## Background
- The owner's approved plan is docs/master-plan.md. Changes to it are rows in docs/plan-amendments.md (the amendment wins where they differ). The governing documents and their homes are listed in CLAUDE.md. Stage files are docs/stages/S01 to S57; their order, statuses, dependencies and the release gates are in docs/ROADMAP.md.
- A second independent audit (docs/audits/2026-12-20-second-audit/: AUD-A, AUD-B1, AUD-B2, AUD-C, AUD-D, writer-points.md) found 95 findings plus 14 writer points (109 in all). They have since been fixed, and FIX-TRACKER.md in that folder claims a status for each. Two decisions are deliberately left to the owner and must not be decided anywhere: OQ-28 (a member's database file that cannot be opened) and OQ-29 (correcting a synced household's village or list of people); their options are written in docs/OPEN-QUESTIONS.md, Part F.
- Do not trust the tracker, a commit message or any document's claim about itself. Verify against the documents as they are now.

## The owner's criteria for this audit
1. All 109 findings have been addressed, or are explicitly awaiting the owner's decision.
2. No new inconsistencies or dependencies have been introduced.
3. All stages, gates, acceptance criteria and dependencies are consistent.
4. The implementation sequence and the early-release objective remain intact.
5. All changes are properly documented and committed.
Do not consider the audit complete merely because findings are marked fixed. Validate the plan as one consistent, executable system. The approved master plan's requirements must not have been compromised or unintentionally changed.

## How to report
Severity: 1 a saved record could be lost, a security hole, or a stage cannot be built; 2 a fresh agent would build the wrong thing or get stuck; 3 costs time but does not mislead; 4 editorial. Mark each finding Fact or Opinion. Your final message is your report, in Markdown, under about 1,500 words:
- **Scope reviewed** (what you read in full, what you sampled, what scripts you ran and their results).
- **Findings**: a table with columns ID (use your prefix, numbered), Severity, Fact/Opinion, Where (file and section or line), Finding, Fix and its home. Only real problems; no praise.
- **Could not check.**
- **Verdict** against the criteria you were given.

Known and not a finding: `docs/PROGRESS.md`, `docs/audits/2026-12-19-revalidation/RESUME.md` and the pull request description are rewritten after this audit (AUD-D-06 is open for that reason).

## Your area (prefix AUD3-R1): every one of the 109 findings, verified in the documents
For each row of docs/audits/2026-12-20-second-audit/FIX-TRACKER.md (95 audit findings and W-01 to W-14): read the original finding in full in its report (AUD-*.md or writer-points.md), then check the current documents yourself. Decide: **Resolved** (the problem described no longer exists, in every place the finding named), **Partly** (some places still show it), **Not resolved**, or **Owner** (it is honestly left to OQ-28 or OQ-29, and the decision, its options and consequences are written in OPEN-QUESTIONS Part F without any document deciding it). Confirm each commit named in the tracker exists (`git show --stat <hash>`). A finding whose fix created a new contradiction is Partly.
Report a compact table of all 109 rows: ID, your verdict, one line of evidence. Then list as findings (with severity) every row that is Partly or Not resolved, and any tracker status that claims more than the documents show.

## Your area (prefix AUD3-R2): the governing documents as one consistent set
Read in full: CLAUDE.md; docs/ROADMAP.md; docs/OPEN-QUESTIONS.md; docs/plan-amendments.md; docs/FIELD-VERIFICATION.md (structure, every gate's inputs, every row's placement); .claude/rules/*.md; docs/architecture/*.md; docs/decisions/README.md, 0002, 0012, 0018, 0022, 0024, 0029, 0034; docs/stages/README.md; docs/stages/after-first-release-outline.md; docs/TRACEABILITY.md sections 5, 7, 8, 9.
Check, at least:
- The gate rule (ROADMAP "Release gates", PA-23, ADR-0018, test-strategy section 5, FIELD-VERIFICATION's header and placement) says the same thing everywhere, and every row of FIELD-VERIFICATION sits under a gate whose inputs make it achievable (no G1 row needing an iPhone, Apple's service, a Phase 4 or 5 stage, or an input scheduled later). Every [F] and [X] criterion of every stage appears as a row, and no row is missing or extra (write a script).
- Each of PA-23 to PA-27 is reflected in every document it names, and nothing still contradicts it (for example the receipt epoch rule in sync-protocol sections 3, 5, 10, ADR-0022, the offline-sync rule and S17; screen protection; the practice file; onboarding before app lock; the pilot variant; Kannada sources; held records' word).
- OQ-28 and OQ-29 are described the same way in every document that mentions them, and no document decides either. OQ-30 to OQ-34 are cited where they apply.
- Status words are defined only in ROADMAP; the one table of homes is CLAUDE.md's; the rules files' `paths:` lists match ADR-0002's layout; size limits hold (CLAUDE.md 100 lines; rules files about 150; stage files at most 300; decision files about 40).
- Every relative link resolves (write a script; skip docs/audits/2026-12-19-revalidation/earlier-stages/).
- Run `python3 docs/audits/2026-12-19-revalidation/tools/check_stages.py`, `python3 docs/audits/2026-12-19-revalidation/tools/build_codes.py > /dev/null` and `--ids > /dev/null` (read stderr) and report their output.

## Your area (prefix AUD3-R3): the 57 stages as an executable sequence
Read docs/ROADMAP.md, docs/stages/README.md and, in roadmap order, every stage's Status, Dependencies and inputs, Implementation activities, Database changes, API changes, Acceptance criteria and Handoff (read S01 to S32 in full; S33 to S57 in full where a check below leads you, otherwise these sections).
Check, at least:
- Compute the dependency graph from ROADMAP's "Depends on" (write a script). No edge points forward; no stage depends on S32; every stage a file names as used ("Earlier stages", "Reached through", or anywhere in its activities and tables) is an ancestor in the graph or is clearly a later stage named as a hand-off. Report any stage used but not an ancestor.
- A fresh agent can build S01 to S31 in order with nothing missing, so gate G1 (the pilot) is reachable with S01 to S31 TESTED; no stage before the pilot waits on a later stage, on a field result or on an owner decision, except S06's one branch, which waits for OQ-28 as OPEN-QUESTIONS Part F says.
- The interfaces the recent fixes touched agree across stages: S06's `save(draftId, finalAnswers)` with S07, S11, S12, S13; S13's consent record against S06's byte format 1 and S08's projector; S06's reference counter and device index; S09's receipt check with S17's epoch floors; S19's screen protection with S20, S29 and the screenshot matrix; S27's bulk cap with S33's approval; S28's task registry with S37, S38, S40; S37's derive-only backfill with S38 and S40; S48 and S51 criteria now [X] with S53, S54 and FIELD-VERIFICATION; S05 and S41 rows split; S22 using S19's step-up proof.
- Every acceptance criterion is answerable pass or fail, its class honest ([A] runnable by a session or CI; [F] people or physical phones; [X] real accounts or hosted services, with a stand-in that lets the stage reach TESTED). Every in-scope item has a criterion.
- Nothing in a stage file claims that work is built, tested or deployed.

## Your area (prefix AUD3-R4): fidelity to the master plan, and the whole application as one system
Read docs/master-plan.md Parts 1 to 3, 7, 8, 9, 10, 15, 16, 17, 18 and 19 in full, and docs/plan-amendments.md in full. Then read what each recent change touched.
Check, at least:
- Every requirement of those parts still has a home, and no fix weakened one without a plan-amendments row that says so. Scrutinise in particular: PA-23 (gates: the pilot's results at G2; the S44 and S46 rows moved to G2 with their G1 counterparts in S03, S30, S31; the device set's Android phones at G1); S31's runbook part F (a restore target and migration rehearsal by hand before S44); PA-24 (dependencies); PA-25 (receipts at or below a restore's floor: think through restores at several floors, lost replies, trimmed records and erased records, and say whether any saved record can be lost or stranded); PA-26 (screen protection off in development and preview builds: is real family data ever on such a build?); PA-27; S48 and S51 full-size rows moved from [A] to [X]; S33's bulk switch-off rule; S13's consent record and consent for children; S06's split between what both OQ-28 answers share and the waiting branch; the removal of the household and person `comparison_key` columns; OQ-30 to OQ-34; the 60-day notice for a pilot family's request.
- Data integrity (never lose a saved record), security and least access, consent, two-person approvals and the audit trail still hold as one system.
- The early-release objective: the path to the pilot (G1) and to the Android opening (G2) is no longer than before, apart from what the plan itself requires, and every item that moved later or earlier is justified.
- OQ-28 and OQ-29 are presented to the owner fairly: the options, what each means, what stays the same, and when each is needed, with no answer chosen.
