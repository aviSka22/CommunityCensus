# Planning handoff notes

Older handoff notes from planning sessions, newest first. Moved here unchanged from PROGRESS.md.

## Handoff note moved from PROGRESS on 2026-12-23, at the join of S13

**2026-12-22. Planning session that made the final sign-off review before building. No stage. Mode at the end: planning, signed off; waiting for the owner's instruction to begin Stage 1.**

- Started from `claude/project-thread-aszziu` at 4bec04a; worked and pushed only there. Planning documents only. No application code, scaffold, dependency or build file exists.
- Git audit: three remote branches; the history is one line with no merges; `main` (3aa0192) and `claude/intelligent-babbage-8i8ocj` (fb45874, pull request 1) are both contained in the build branch; no commit exists anywhere that it lacks.
- Completed: ten independent reviews (architecture, database, security, older users, testing, deployment, unattended running, and every stage file read one by one); PA-48 to PA-52 with decision records [0053](../decisions/0053-the-build-runs-unattended.md) and [0054](../decisions/0054-one-plain-server-per-environment-and-the-handover-package.md); the session routine in ROADMAP; this ledger's fixed parts; 54 stage files, the architecture documents and the rules corrected; two independent checks of the result, and their findings fixed; [PLANNING-SIGNOFF](../PLANNING-SIGNOFF.md) written.
- Tests run: `check_stages.py` 70 of 70, 0 problems. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated with no row ID changed. Counts are in PLANNING-SIGNOFF. Nothing is built, so nothing is measured.
- After the sign-off, the same day: the owner asked that a helper added by a sanchalaka join only after a leader above approves. Written in as PA-53 with [ADR-0055](../decisions/0055-a-leader-approves-a-helper-before-they-join.md); S05, S22, S24, S26, S28, S41, S50 and S52 changed; three [A] criteria appended (S24 two, S26 one). This reverses PA-37's "no approval" for a sanchalaka's own additions only.
- Stopping point: nothing is half-written. The commit and its push are confirmed in the report to the owner, not here.
- New questions: none. New inputs: IN-G1-15, IN-G1-16, IN-G2-12. New rows: FV-S57-12, FV-S70-16, FV-S70-17.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to begin Stage 1 is quoted above, start S01; if not, say so and stop.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that any figure is measured; that any Kannada text has been checked by a native reader; that CI minutes are unlimited.

## Handoff note moved from PROGRESS on 2026-12-22, at the final planning sign-off

**2026-12-22. Planning session that applied the owner's final decisions after a final architecture review. No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Started from `claude/project-thread-aszziu` at 60016b1, as the owner asked; worked and pushed only there. Planning documents only.
- Completed: PA-44 to PA-47 with decision records [0049](../decisions/0049-one-administrator-manages-access-below-them.md), [0050](../decisions/0050-the-owner-lock-and-owner-changes-on-the-server.md), [0051](../decisions/0051-app-changes-go-through-the-stores.md) and [0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md); ADR-0042 and ADR-0029 marked partly replaced; dated changed lines in 13 older records; about 50 stage files, eight architecture documents, four rules files, OPEN-QUESTIONS, ROADMAP (three titles), TRACEABILITY and FIELD-VERIFICATION.
- In short: one leader stops, changes and restores anyone below them in their own area, alone, with a reason and an audit entry; no request, second leader, objection, panel or suspension (PA-44). Only owners can be locked, by another owner; ending or replacing an owner is an operator command (PA-45). Every change to the phone app goes through the stores; no over-the-air updates (PA-46). A file that cannot be opened is set aside and collection carries on (PA-47).
- Not changed, on purpose: the two-person approvals for data actions; the second owner's confirmation of a desk export right; the desktop application's own updater (S59); adding people (PA-37).
- Tests run: `check_stages.py` 70 of 70, 0 problems, criteria 1060 [A], 149 [F], 133 [X]. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated: G1 93, G2 101, G3 20, G4 55 rows, pilot 13; rows FV-S29-04, FV-S29-05 and FV-S53-01 retired, no other row ID changed. An independent review of the result was made before the push; its twelve findings (none a blocker) were fixed or answered in the same commit. No code exists; nothing is measured.
- Stopping point: done and pushed. Nothing is half-written.
- New questions: none. Closed: OQ-27, OQ-28. No new rows in FIELD-VERIFICATION.
- Still the owner's: the instruction to start, OQ-22, D15, the gate sign-offs, the lawyer's view (OQ-37) and the database host (D14, by G1).
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to start building is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that any figure is measured; that any Kannada text has been checked by a native reader.

## Handoff note moved from PROGRESS on 2026-12-22, when the owner's final decisions were applied

**2026-12-21. Planning session that planned the desktop application, then revised it at the owner's request of 18:44 (Opus model). No stage. Mode at the end: planning, finished; waiting for the owner's review and his instruction to start building.**

- Started from `claude/project-thread-aszziu` at e655593, as the owner asked; worked and pushed only there.
- Completed: PA-40 to PA-43; decision records 0044 to 0048 (0012 replaced; dated changed lines in 0002, 0004, 0018, 0038); four architecture documents (`desktop-*.md`); 13 stage files S58 to S70 in Phases 7 to 10 with gate G4; OPEN-QUESTIONS (OQ-36 settled as a desk-only viewer role, OQ-37 input, OQ-38 default); TRACEABILITY sections 5 to 8 and 11; ROADMAP; FIELD-VERIFICATION regenerated; planning tools updated for 70 stages and G4; the review in `docs/audits/2026-12-21-desktop-review/`.
- Second pass (owner, 18:44): no new question on the phone form; desktop work moved out of the phone stages, which now change only for the notice's desk purposes (S10, S13), the frozen lists' content (S06, S10), the change-feed test and six reserved paths (S48) and the standby question (S03); no desktop work runs while nobody uses it; simpler flows. Seven independent Opus reviews in all.
- Tests run: `check_stages.py` 70 of 70, 0 problems, criteria 1049 [A], 149 [F], 136 [X]. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION: G1 95, G2 102, G3 20, G4 55 rows, pilot 13; existing rows unchanged. No code exists; nothing is measured.
- Stopping point: done and pushed. Nothing is half-written.
- Not done, and why: nothing measured (S48, S63, S70 do that); the lawyer's view (OQ-37).
- Still the owner's, untouched: OQ-28, the panel names, paid over-the-air updates (OQ-27) and the database host (D14).
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger, then the review's README. If the owner's instruction to build is quoted here, start S01; if not, wait.
- Do not assume: that any figure in the desktop design is measured; that the lawyer has seen the desk purposes; that a readable standby exists.

## Handoff note moved from PROGRESS on 2026-12-21, when the desktop application was planned

**2026-12-21. Planning session that applied the owner's decisions after the pre-build review. No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Completed: seven amendments, PA-33 to PA-39, with decision records [0040](../decisions/0040-household-first-sync-and-check-in-reports.md) to [0043](../decisions/0043-the-lock-guards-saved-families-not-collecting.md) and dated "Changed" lines in records 0008, 0010, 0020, 0023, 0027, 0032, 0033, 0037 and 0039. Applied to 36 stage files, seven architecture documents, six rules files, OPEN-QUESTIONS (OQ-29 resolved with option A; OQ-35 new, a default; twelve new defaults for the owner to look at), TRACEABILITY (section 5 rows; sections 1 and 8 unchanged) and FIELD-VERIFICATION. ROADMAP is unchanged: no stage was added, removed, reordered or given a new dependency, and every stage stays PLANNED.
- In short: a household is sent before any check-in (PA-33); sessions never interrupt collection (PA-34); less server work and no capacity claim without a test (PA-35); no passcode to collect (PA-36); any member adds a helper from Home (PA-37); two people to take access away, an access panel for objections, an emergency suspension (PA-38); a faster household visit, and a sent household is finished (PA-39).
- Dropped at the owner's instruction to keep it simple: limits and extra checks on helpers, and every verification step he did not ask for. Dropped by this session after a conflict was found: the review's rule never to bind again a phone marked lost (one leader can mark a phone lost, and a forced reinstall destroys unsent records).
- Tests run: `check_stages.py`: 57 of 57, 0 problems, criteria 873 [A], 124 [F], 105 [X]. `build_codes.py` and `--ids`: exit 0, equal to TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated: 229 rows and 29 inputs; new rows FV-S21-11, FV-S30-07 to FV-S30-10, FV-S51-17 to FV-S51-24; FV-S19-01, FV-S21-06, FV-S41-02 and FV-S45-03 reworded. No dependency points forward. No code exists, so no code tests. Nothing in this amendment is proven by a test: the sync order was checked only on a toy model of the rules.
- Stopping point: done and pushed. Nothing is half-written.
- Not done, and why: the pre-pilot load check needs the hosted test environment with a standby (S30, four rows under G1). The timed trial with ten older volunteers is a row under G1 (S21). `sync-protocol.md` is 239 lines, over the 200-line guide it already exceeded.
- New questions: OQ-35 (a default). Still open: OQ-28. Resolved: OQ-29.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to start building is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that the owner has answered OQ-28; that the panel's members are named; that any Kannada text has been checked by a native reader; that any figure in PA-33 to PA-39 has been measured.

## Handoff note moved from PROGRESS on 2026-12-21, when the pre-build review's changes were applied

**2026-12-21. Planning session that applied the owner's changes (Opus model). No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Completed: the owner's four decisions recorded as PA-29 to PA-32, with [ADR-0039](../decisions/0039-lean-server-load.md) and dated "Changed" lines in ADR-0034, and applied to the stage files, six architecture documents, OPEN-QUESTIONS (OQ-31 resolved; two new defaults for the owner to look at), ROADMAP (X01 and X02 dropped; S28 no longer depends on S17), the after-first-release outline, `build_codes.py`, TRACEABILITY and FIELD-VERIFICATION. An independent read-only review found 27 points (none of severity 1); all are fixed or answered in PA-29. After it, the area total of records waiting on phones was kept, because the owner did not ask to drop it, and a daily check of sync volume replaces the dropped phones rule (S45). Criteria were rewritten in place; S45's dropped [F] at position 21 became an [A], so no cited number moved.
- Tests run: `check_stages.py`: 57 of 57, 0 problems, criteria 813 [A], 123 [F], 93 [X]. `build_codes.py` and `--ids`: exit 0, equal to TRACEABILITY sections 1 and 8. 952 citations and 1,440 links resolve. No dependency points forward. FIELD-VERIFICATION regenerated: FV-S45-05 removed, FV-S51-07 and FV-S55-02 reworded. `restore_model.py`: 0 of 60,000 random histories trim a record the server lacks. No code exists, so no code tests.
- Stopping point: done and pushed. Nothing is half-written.
- New questions: none. OQ-31 resolved (PA-30). Row removed: FV-S45-05. New amendments: PA-29, PA-30, PA-31, PA-32.
- Load review (assessment only, nothing decided or changed). After PA-32 the owner asked what else loads the server without need; the owner will take these to a later session:
  1. A background sync run checks in even when nothing waits to be sent; Android may wake the app every 15 minutes (S16 activity 10; S17 activity 9).
  2. Every save starts a run that repeats the check-in, even a minute after the last (sync-protocol section 6; S16; S17).
  3. Every check-in stores its whole answer in `idempotency_key`, which is never deleted (S02; S17), so a row per contact remains despite PA-32. The largest item.
  4. `GET /v1/me/assignments` is fetched at every check-in, though roles rarely change (S24 activity 10).
  5. Every phone sends a daily `timing` and `session_health` event, kept forever (S30; S45).
  6. OTP delivery statuses are fetched from the SMS provider every few minutes (S45 activity 4); the fall-back measure needs no fetch.
  7. The overview figures are worked out every 5 minutes (S34, `overview_refresh_seconds`).
  8. After a push to many members, every phone fetches the inbox at once; no random wait is planned (S26; S41).
  Reviewed and kept: the check-in at app open, nightly reconciliation and backups, duplicate scoring, quality checks, map and team figures, the record-read audit, announcements, member photos.
- Remaining: the load review above, when the owner starts it; the owner's instruction to start building; then S01.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner asks for the load review, start from the list above and record any change as a plan amendment. If the owner's instruction to start building is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that the owner has answered OQ-28 or OQ-29; that any Kannada text has been checked by a native reader.

## Handoff note moved from PROGRESS on 2026-12-21, when the owner's changes were applied

**2026-12-21. Fourth planning revalidation session (Opus model), continued after a usage limit. No stage. Mode at the end: planning, finished; waiting for the owner.**

- Completed: the second audit's fixes (106 of 109 fixed; 3 wait for OQ-28 and OQ-29); the third independent audit (four reviewers, 63 findings, one of severity 1) and every fix; a check of those fixes (15 points, two of severity 1) and every fix; a model of the restore rules, kept with the audit; TRACEABILITY sections 9 and 10; this ledger. Commits are listed in the two audits' trackers.
- Tests run: `check_stages.py`: 57 of 57, 0 problems, criteria 812 [A], 124 [F], 93 [X]. `build_codes.py` and `--ids`: exit 0, equal to TRACEABILITY sections 1 and 8. 950 citations and 1,436 links resolve. No dependency points forward. FIELD-VERIFICATION regenerates unchanged. `restore_model.py`: 0 of 60,000 random histories trim a record the server lacks. No code exists, so no code tests.
- Stopping point: the revalidation is done and pushed. Nothing is half-written.
- New questions: none; OQ-28 and OQ-29 still wait for the owner. New rows: FV-S31-10, FV-S49-04, IN-G1-13, IN-G1-14, IN-G2-11. New amendment: PA-28; PA-23 and PA-25 corrected.
- Remaining: the owner's review and the instruction to start; then S01.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger; if the owner's instruction is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that the owner has answered OQ-28 or OQ-29; that any Kannada text has been checked by a native reader.

## Handoff note moved from PROGRESS on 2026-12-21

**2026-12-20, 10:30 UTC. Third planning revalidation session (Opus model). No stage. Mode at the end: planning, unfinished. Stopped on the owner's instruction.**

- Completed: the last 25 stage files (57 of 57); `docs/FIELD-VERIFICATION.md` generated; `docs/TRACEABILITY.md` rebuilt (sections 1 to 8); the missing-database-key conflict recorded as OQ-28 for the owner; the second independent audit run by five reviewers, its reports kept in `docs/audits/2026-12-20-second-audit/`.
- Tests run: `check_stages.py`: 57 of 57 present, 0 problems, criteria 817 [A], 120 [F], 72 [X]. `build_codes.py`: 67 of 67 requirement codes have a delivering stage. No code exists, so no code tests.
- Stopping point: step 5 of RESUME.md, after the audit and before any fix. No file is half-written; everything is pushed.
- Remaining: fix the audit findings, record them in TRACEABILITY section 9, then steps 6 and 7 of RESUME.md.
- First action for the next session: read the stopping point at the top of RESUME.md, then [FIX-TRACKER](../audits/2026-12-20-second-audit/FIX-TRACKER.md), which lists every finding and its status.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that any audit finding is fixed; that any Kannada text has been checked by a native reader.

Note added when archived: the one link in this note was made relative to this folder; nothing else changed.

## Handoff note moved from PROGRESS on 2026-12-20

**2026-12-20. Planning revalidation session. No stage. Mode at the end: planning, unfinished.**

- Completed: everything in the "Done" column above. All are documents and can be checked in the repository.
- Tests run: the stage checker on the 7 written stage files: they have every template section, their linked dependencies equal the roadmap's, and every criterion is classed; the only problems reported are links to stage files not yet written. No code exists, so no code tests were run.
- Remaining: the "Still to do" column, in the order of RESUME.md.
- Stopping point: stage writers stopped by the model's usage limit; files they had saved are complete and committed; nothing half-written is on disk.
- First action for the next session: read RESUME.md in full, then its step 1.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that TRACEABILITY is current; that any Kannada text has been checked by a native reader.

**2026-12-20, 05:40 UTC. Second planning revalidation session. No stage. Mode at the end: planning, unfinished.**

- Completed: 25 more stage files (32 of 57 now exist); decision records 0032 to 0038; updates to records 0002, 0003, 0005 to 0011, 0013 to 0016 and the decisions README.
- Tests run: the stage checker on the 32 files: every template section present, dependencies equal the roadmap's, every criterion classed (506 [A], 79 [F], 42 [X]); the only problems are links to the 25 files not yet written. No code exists, so no code tests.
- Stopping point: the Fable model's usage limit stopped all writers at 05:34 UTC. Every saved file is complete and pushed; nothing half-written on disk.
- Remaining: the 25 stage files, then steps 3 to 7 of RESUME.md.
- First action for the next session: read the stopping point at the top of RESUME.md.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that TRACEABILITY is current; that any Kannada text has been checked by a native reader.

## Handoff note of the first planning session

**2026-12-19. Planning session. No stage. Mode at the end: planning.**

- Completed: the planning documents listed above. Every stage file has all template sections. The audit in [TRACEABILITY](../TRACEABILITY.md) records what was checked.
- Tests run: document checks only (requirement coverage, dependency order, status agreement, file sizes). Results are in the audit record. The boundary files were checked by script: 240 taluks, 31 districts, every taluk inside its district, all taluk shapes valid, the Kolar district shape and the state outline not valid. No code exists, so no code tests were run.
- Remaining: the user's review; answers to open questions; then S01.
- Stopping point: planning complete; nothing half-done. The documents are committed on a branch and offered in a pull request for the user's review. Until the user approves, treat them as proposed.
- Blockers and questions: see the table above; 17 plan decisions (D1 to D17) and 20 planning questions (OQ-01 to OQ-20) are open.
- First action for the next session: read this file, then follow "Precise next action". Do not write application code before the user's instruction.
- Things a new session must not assume: that any stage has started; that the repository layout in ADR-0002 is confirmed; that the boundary files' terms of use are settled; that the Kannada place names have been checked by a native reader; that any Kannada text is final.

Note added when archived: the stage numbers in this note are the earlier numbering. The map to the present numbers is in `docs/plan-amendments.md` (PA-18).
