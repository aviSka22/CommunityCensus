# Resume the final planning revalidation

**Read this whole file before doing anything.** It is the exact state of an unfinished planning task and the exact steps to finish it. It was written on 2026-12-20 when the session doing the work hit its model's usage limit. The work is planning documents only: no application code, scaffolds, dependencies or build files, ever, in this task.

> **Stopping point, 2026-12-20 10:30 UTC, third session (Opus model). Stopped on the owner's instruction, not by a limit. Nothing half-written; everything is pushed.**
>
> - **Step 1: done.** All 57 stage files exist; `tools/check_stages.py` reports 57 of 57 and 0 problems.
> - **Step 2: done** (second session).
> - **Step 3: done.** `docs/FIELD-VERIFICATION.md` generated (120 [F], 72 [X] rows). The generator now files a row under the gate it names.
> - **Step 4: done.** `docs/TRACEABILITY.md` rebuilt, sections 1 to 8; section 9 waits for step 5. Section 1 and 8 come from `tools/build_codes.py`.
> - **OQ-28 recorded:** the missing-database-key conflict is an owner decision in OPEN-QUESTIONS (Part A row 5, Part C), cited by S06, S09, S16, S17, S52, S57.
> - **Fix tracker:** every finding, the decisions taken for the fixes, and what is fixed (with the commit) are in **[FIX-TRACKER](../2026-12-20-second-audit/FIX-TRACKER.md)**. A session that continues this work needs only this block and that file. Avin said on 2026-12-20 to go on with the fixes.
> - **Step 5: audit run, fixes NOT started.** Five independent reviewers reported 0 severity 1, 22 severity 2, 56 severity 3 and 17 severity 4 findings. Reports: `docs/audits/2026-12-20-second-audit/` (AUD-A, AUD-B1, AUD-B2, AUD-C, AUD-D), with the stage writers' points in `writer-points.md`. **Next action:** fix the findings, starting with the severity 2 ones: the gate definitions (G1 cannot open as filed: AUD-A-01, AUD-D-01 to 03, AUD-B1-03, AUD-C-03); missing roadmap dependencies (AUD-B1-05, AUD-B2-01 to 05, AUD-B2-10, AUD-C-06), each a new plan-amendments row; S13's consent bytes against S06 (AUD-B1-01); S29's release checks (AUD-B1-02); OQ-28 confined to one function in S06 (AUD-B1-04, AUD-C-05, AUD-B2-20); the epoch raise (AUD-C-01); corrections to place and people (AUD-C-02, AUD-B2-09: an owner question); screenshot blocking against the screenshot matrix (AUD-C-04); S33's core-form criterion and bulk switch-off rule (AUD-B2-06, 07); S51's full-size criteria (AUD-B2-08). Then record the audit in TRACEABILITY section 9, run the checker, then steps 6 and 7.
> - **Steps 6 and 7:** not started.
>
> *Earlier stopping points, kept for history:*
>
> **Superseded stopping point, 2026-12-20, third session (Opus model, on the owner's instruction).** Steps 1, 3 and 4 are done and pushed: all 57 stage files exist and the checker reports 0 problems; `docs/FIELD-VERIFICATION.md` is generated (the generator now places a row under the gate it names); `docs/TRACEABILITY.md` is rebuilt, sections 1 to 8, by `tools/build_codes.py` and by hand. The missing-database-key conflict is recorded as OQ-28 (owner decision), cited by S06, S09, S16, S17, S52 and S57. **Next: step 5** (the second independent audit; then section 9 of TRACEABILITY), then steps 6 and 7. The third session's own notes of points raised by the stage writers are carried into step 5's fixes and the final report.
>
> *Earlier stopping point, kept for history:*
>
> **Stopping point, 2026-12-20 05:40 UTC, second session.** The second session restarted step 1 and stopped when the Fable model's usage limit was reached (it resets at 16:00 UTC). Everything saved is complete, committed and pushed; nothing half-written is on disk.
>
> - **Step 1:** 32 of 57 stage files exist and pass the checker apart from links to files not yet written. **25 still to write:** S05, S08, S09, S15, S16, S17, S25, S26, S27, S28, S36, S39, S40, S41, S42, S43, S47, S48, S49, S51, S52, S54, S55, S56, S57. Give each the same writer instruction as in section 5 (writer-brief.md, then stage-corrections.md). The file names are in ROADMAP. Writers of later files must read the files now present that they depend on.
> - **Step 2: done.** Records 0032 to 0038 written; 0002, 0003, 0005 to 0011, 0013 to 0016 and the decisions README updated. The writer of step 2 reported six points it left alone; they are listed under "Points for the lead" below, for steps 5 and 7.
> - **Steps 3 to 7:** not started.
> - The repository is the fact: run `python3 docs/audits/2026-12-19-revalidation/tools/check_stages.py`; every `MISSING` line is a stage file still to write.
>
> **Points for the lead, found while writing step 2 (not yet decided; nothing changed):**
> 1. A missing database key: `docs/architecture/sync-protocol.md` section 9 says the app stops collection and reports; `security.md` section 5 and ADR-0024 say it sets the file aside and opens a fresh file so collection continues. One must be corrected through a new row in plan-amendments or a note in OPEN-QUESTIONS, and the owner told.
> 2. ADR-0012 still uses earlier stage numbers (S35, S36 should now read S47, S48). Not on step 2's list.
> 3. ADR-0001 still gives a stage-file limit of about 120 lines and omits plan-amendments, architecture and FIELD-VERIFICATION from its list of homes.
> 4. The master plan's Part 6 "number field with stepper" is not in `design-system.md` section 4, and no amendment records dropping it.
> 5. Two choices in ADR-0036 (an indexed comparison-key column rather than full-text search; map shapes pre-projected per district from the light files) have no home in `data-model.md` sections 6 and 7.
> 6. The decisions README's introduction still names OQ-09 as open and defines only two status words.

## 1. What the owner asked for

A final, independent revalidation of the whole planning set before any code is written: audit everything against the master plan, fix every gap, restructure where needed, make the stage plans detailed enough for an AI agent to build stage after stage without the owner supervising, record every change to the plan with its reason, then audit the result a second time independently, and report. The owner's full list of what the final report must contain is in section 7 below.

## 2. Where things stand

Branch: `claude/intelligent-babbage-8i8ocj`. Pull request #1 on `aviSka22/CommunityCensus`. All work so far is pushed.

| Part | State |
| --- | --- |
| Six independent audits | **Done.** Reports in this folder. |
| `docs/plan-amendments.md` (PA-01 to PA-22) | **Done.** |
| `docs/architecture/` (9 documents) | **Done.** |
| `docs/ROADMAP.md` (57 stages, status words, gates G1 G2 G3) | **Done.** It links to all 57 stage files, most of which do not exist yet. |
| `docs/stages/README.md` (the template) | **Done.** |
| `docs/OPEN-QUESTIONS.md`, `CLAUDE.md`, all 11 rules files | **Done.** |
| `docs/PROGRESS.md` | Says the revalidation is in progress. **Rewrite at the end** (step 6). |
| `docs/master-plan.md` | Text unchanged except a pointer to the amendments. Never edit it further. |
| Kannada place names | Done for this task (four rows marked `check`, house style written). |
| Stage files | **7 of 57 written:** S01, S10, S18, S19, S22, S29, S44. They pass `tools/check_stages.py` apart from links to files not yet written. **50 still to write.** |
| Decision records | **0017 to 0031 written. 0032 to 0038 still to write**, and small updates to older records and the README (step 2). |
| `docs/FIELD-VERIFICATION.md` | **Not created.** Generated by a script once all 57 stage files exist (step 3). |
| `docs/TRACEABILITY.md` | **Out of date** (describes the earlier 42 stages). Rebuild (step 4). |
| Second independent audit | **Not done** (step 5). |
| Final report to the owner | **Not done** (step 7). |

## 3. The material in this folder

| File | Use |
| --- | --- |
| `writer-brief.md` | The full brief every stage-file writer must follow. Give it to each writer. |
| `stage-corrections.md` | The lead's decisions for each of the 57 new stages: scope, sources, which audit findings to apply. |
| `SYN-`, `SEC-`, `UX-`, `REL-`, `TRA-`, `TRB-report.md` | The six audits. Their stage numbers are the earlier numbering. |
| `earlier-stages/` | The 42 earlier stage files, source material for the new ones. Earlier numbering. |
| `tools/check_stages.py` | Checks every stage file against the template and the roadmap. Run from the repository root. |
| `tools/gen_field_verification.py` | Builds `docs/FIELD-VERIFICATION.md` from the stage files' [F] and [X] criteria. |

The map from earlier to present stage numbers is in `docs/plan-amendments.md`, PA-18.

## 4. Rules for finishing

- Use the Fable model for this task and for every subagent you start (`model: fable`).
- Work on branch `claude/intelligent-babbage-8i8ocj`. **Commit and push after every few files**, so nothing is lost if a usage limit stops the session again. A commit message may say "work in progress".
- Writers write one file at a time and save each as soon as it is ready.
- Do not rewrite the 7 stage files that exist unless the checker or the second audit finds a fault in them.
- Do not change the decisions in `docs/plan-amendments.md`, `docs/architecture/` or `docs/ROADMAP.md` while writing stages. If a writer finds one wrong, it reports it; the lead decides, and a change becomes a new amendment row, never a silent edit.
- No real personal data, secrets or keys. Never edit `data/boundaries/`.
- Never write that anything is implemented, tested, deployed or uploaded.

## 5. The steps

### Step 1. Write the 50 missing stage files

Give each writer this instruction: read `docs/audits/2026-12-19-revalidation/writer-brief.md` in full first, then `stage-corrections.md`, then write the assigned files. The writers' groups, as they were planned, with only the files still to write:

| Group | Files to write | Notes |
| --- | --- | --- |
| 1 | S02, S03, S04, S05 | S01 exists. Foundations: be exact about tables, the route registry, the ledger rule, the backup manifest, tokens and OTP, the design tokens. |
| 2 | S06, S07, S08, S09, S16, S17 | Offline sync. Between them they implement every section of `docs/architecture/sync-protocol.md`. End S17 with a table mapping each row of the master plan's Part 8 failure table to the stage and test that covers it. |
| 3 | S11, S12, S13, S14, S15 | S10 exists. Collection. Every line of master plan Part 7 must land in one of S10 to S15 (corrections after sync are S38; the Forms area is S56). |
| 4 | S20, S21, S50 | S18 and S19 exist. S21 carries the whole Stage 2 acceptance list (master plan line 1493), each item classed and traced. |
| 5 | S23, S24, S25, S26, S27, S28 | S22 exists. People and access. Every row of master plan Part 4's matrix and member's-life table must land in one of S22 to S28 or a later stage. |
| 6 | S30, S31, S32, S53, S54, S57 | S29 exists. Release and gates. S31 carries the Stage 3 acceptance list, S57 the Stage 6 list and an evidence table with one row per requirement code (67). S32 is a field stage. |
| 7 | S33, S37, S38, S39, S40, S56 | Approvals, duplicates, held records and corrections, erasure, quality, the Forms area. |
| 8 | S34, S35, S36, S41, S42, S43, S55 | Overview, map, alerts and push, status card, rebuild, announcements. S43 carries the Stage 4 acceptance list. |
| 9 | S45, S46, S47, S48, S49, S51, S52 | S44 exists. Operations and hardening. Between them and S50, S53, S54, the Stage 5 list is covered. |

File names are in `docs/ROADMAP.md`. After each group, run `python3 docs/audits/2026-12-19-revalidation/tools/check_stages.py` and fix every problem except links to files not yet written. When all 57 exist, the checker must report 0 problems.

### Step 2. Finish the decision records

In `docs/decisions/`, each at most 40 lines, with the same headings as 0017 to 0031 (title; Status, Source, Related lines; Decision; Reason; Rejected; What follows from it). Status: "Owner requirement (final revalidation brief, 2026-12-19)" where the plan amendment's kind is "Owner requirement", otherwise "Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review". State the decision in a few bullets and link the architecture section that holds the detail. Take reasons and rejected alternatives from the audit reports; where an audit differs from the amendments or architecture documents, the latter win and the audit's suggestion is the rejected alternative.

- `0032-phone-app-structure-navigation-state-and-language-mechanics.md`: Expo Router; three kinds of state; i18next with the app's own formatters; the screen map (system-overview sections 2 and 3).
- `0033-design-system-values-and-component-inventory.md`: design-system.md; placeholder palette until the committee's logo; default theme Light; no side-by-side comparison.
- `0034-one-inbox-model-and-push-per-platform.md`: PA-03, PA-10; system-overview section 6.
- `0035-portable-export.md`: PA-09; data-export.md; custody runs versus release.
- `0036-areas-fixed-ids-aliases-place-search-and-map-drawing.md`: data-model sections 6 and 7; fixed area IDs; alias rows; search on the comparison key with an indexed column rather than full-text search; map drawn with vector paths pre-projected per district from the supplied light files, which are never edited.
- `0037-collection-flow-clarifications.md`: PA-11, PA-12; draft discard; the head as member 1; who is answering; the declined tally; a mistaken record is withdrawn, never deleted.
- `0038-roadmap-of-57-stages.md`: PA-18 and the reorderings PA-03 to PA-07; why not 35 to 40.

Then, minimally and without changing what they decided:

- `0002`: status becomes "Engineering default adopted in the final revalidation, 2026-12-19 (was an assumption; OQ-10 closed)"; add to the layout `docs/architecture/`, `docs/contracts/`, `docs/audits/`, `data/reference/permissions/`, `data/reference/places/`, `data/reference/forms/`, `ops/runbooks/`, `ops/export/`, `ops/env/`, `tools/boundaries/`, `tools/i18n/`, `tools/fault-injection/`, `tools/load-places/`.
- `0003`: point to 0028 for versions; push refined by 0034 (PA-10); the server packaged as one container image (0030).
- `0005` to `0011`, `0013` to `0016`: add the related new record numbers to the Related line; correct any sentence the amendments made wrong (for example 0013 on the boundary files, 0015 on push reaching iPhones, 0010 on the count of two-person actions, 0007 on the erasure function, 0009 on a second member on the same phone), marking each correction "Changed 2026-12-19:" with the amendment or record that did it. Convert any earlier stage numbers to present ones.
- `README.md`: index rows for 0017 to 0038; the status of 0002; one line saying the detailed designs live in `docs/architecture/` and the records say why. Correct the "Architecture at a glance" paragraph only if a statement in it is now wrong.

### Step 3. Generate the field-verification register

When all 57 stage files pass the checker: `python3 docs/audits/2026-12-19-revalidation/tools/gen_field_verification.py`. It writes `docs/FIELD-VERIFICATION.md`: every [F] and [X] criterion as a row with an empty result, the people's inputs per gate, and a sign-off line per gate. Read the output once; fix any row whose text came out garbled by fixing the stage file and running it again.

### Step 4. Rebuild `docs/TRACEABILITY.md`

Replace the whole file. It must hold, in this order:

1. The 67 requirement codes of master plan Part 3: code, short text, the stage(s) that deliver it, and the [A] criteria that prove it. Built by script from the stage files' "Requirement codes delivered here" lines and checked against Part 3: every code at least once.
2. Every other first-release obligation in master plan Parts 1 to 21, by part, mapped to a stage, a rules file, an architecture document or a later outline item.
3. Every item of master plan Part 18 (Implements, Tests, Failure scenarios, Accepted when, Before moving on) for each of the plan's six stages and the pilot, mapped to the stage and criterion that carries it.
4. Every row of the master plan's Part 8 failure table and every test of Part 16, mapped to its stage.
5. Each plan amendment PA-01 to PA-22 mapped to the stages it affects.
6. What is not in the first release (RP1 to RP8 and the "later" lists) mapped to the outline items.
7. Inputs people supply, mapped to the gate that needs each.
8. The decision and question IDs used in stage files, against `docs/OPEN-QUESTIONS.md`.
9. The record of the second audit (step 5) and its results.

Keep it readable: tables, one line per row.

### Step 5. The second, independent audit

Run at least three independent read-only reviewers (more if useful), each given only the documents and the owner's criteria in section 7, not the lead's conclusions. Between them they must verify every point of section 7's second list. Typical split: (a) coverage and traceability of the master plan and the amendments; (b) the stage files as an implementation guide: could a fresh agent build each one unaided, and is every dependency, table, route and screen provided by an earlier stage; (c) cross-cutting integration: sync, security, release and operations, languages and UX, read as one system, looking for gaps only visible across stages. Fix what they find, in the right home. Record the audit and its results in TRACEABILITY section 9. Run the checker again: 0 problems.

### Step 6. Update the ledger and the pull request

- `docs/PROGRESS.md`: rewrite for the final state: mode planning; all 57 stages PLANNED; none started; nothing deployed or run on a phone; the owner's instruction to start not yet given; what this revalidation completed; the precise next action (the owner's review, then S01); what the next session reads first. Move the current handoff note to `docs/progress-archive/planning-handoffs.md` first. Keep it under about 120 lines.
- Check the size limits (`wc -l`): `CLAUDE.md` at most 100; rules files about 150; stage files at most 300; decision files about 40.
- Commit, push, and update the description of pull request #1 to describe the whole revalidation.

### Step 7. Report to the owner

See section 7.

## 6. Checks before you call it finished

- `tools/check_stages.py` reports 57 of 57 present and 0 problems.
- Every relative link in `docs/`, `CLAUDE.md` and `.claude/rules/` resolves, except inside `docs/audits/2026-12-19-revalidation/earlier-stages/`, whose files are kept exactly as they were and still point to their old locations.
- `docs/ROADMAP.md`, `docs/PROGRESS.md` and every stage file agree on statuses: all PLANNED.
- No dependency points forward. No stage depends on S32.
- Every one of the 67 codes appears in TRACEABILITY with a stage.
- `git status` is clean and the branch is pushed.

## 7. What the owner asked to be verified, and reported

**Verify, in the second audit:** every master-plan requirement maps to one or more stages; every stage maps back to approved requirements; every stage has adequate acceptance criteria; every critical feature has a testing strategy; dependencies are correctly ordered; no contradictory decisions remain; no important requirement is missing; no critical stage is unnecessarily blocked; no production-readiness responsibility is missing; cross-platform, English and Kannada, offline-first and sync, data export and portability, security and authentication, UI/UX and design system, and deployment and release requirements are all covered; the documentation is complete, readable, consistent and usable as an implementation guide; and there are no hidden gaps that only appear when the whole application is considered as one integrated system.

**The final report must contain:** (1) overall audit result; (2) documents reviewed; (3) important omissions discovered; (4) architectural decisions changed and why; (5) UX and information architecture improvements; (6) offline-first and synchronisation improvements; (7) security and authentication improvements; (8) cross-platform and localisation improvements; (9) testing and quality improvements; (10) deployment-readiness improvements; (11) changes made to the stage plans; (12) remaining genuine blockers, if any; (13) final traceability and consistency audit results; (14) whether the roadmap is now detailed enough to proceed without continuous supervision. It must clearly separate: verified and documented; planned but not implemented; dependent on external credentials or services; still requiring a genuine product decision. It must not claim anything is implemented, tested, deployed or production-ready because a planning document exists. Then stop and wait for the owner.
