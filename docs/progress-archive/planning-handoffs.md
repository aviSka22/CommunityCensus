# Planning handoff notes

Older handoff notes from planning sessions, newest first. Moved here unchanged from PROGRESS.md.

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
