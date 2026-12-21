# Planning handoff notes

Older handoff notes from planning sessions, newest first. Moved here unchanged from PROGRESS.md.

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
