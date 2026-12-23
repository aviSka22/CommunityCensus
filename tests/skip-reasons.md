# Tests that are off, and tests that went

The test guard (`tools/checks/test-guard`) reads this file. It fails when a test is switched off and has no row here, and when a suite has fewer tests than at the build branch's last green commit and the missing ones have no row here (PA-48).

A row is not a way round a failing test. No test is switched off, weakened or removed to get a pass (`.claude/rules/tests-ci.md`); no test of sync, storage, permissions or security is ever set aside.

- **What:** `skip` for a test that is switched off, `removed` for one that is gone.
- **Test:** the file and the test's name as `path::name`; for a phone flow, the file.
- All five parts must be filled.

| What | Test | Reason | Stage | Date |
| --- | --- | --- | --- | --- |
| removed | `apps/mobile/src/services/record-store/moves.test.ts::makes a draft, saves it and sends it, and refuses every other move so far` | It said which moves the stages so far make. S16 makes them all with `applyMove`, which asks for evidence: the same file now tries every move with every kind of it. | S16 | 2026-12-23 |
