# Tests that are off, and tests that went

The test guard (`tools/checks/test-guard`) reads this file. It fails when a test is switched off and has no row here, and when a suite has fewer tests than at the build branch's last green commit and the missing ones have no row here (PA-48).

A row is not a way round a failing test. No test is switched off, weakened or removed to get a pass (`.claude/rules/tests-ci.md`); no test of sync, storage, permissions or security is ever set aside.

- **What:** `skip` for a test that is switched off, `removed` for one that is gone.
- **Test:** the file and the test's name as `path::name`; for a phone flow, the file.
- All five parts must be filled.

| What | Test | Reason | Stage | Date |
| --- | --- | --- | --- | --- |
| removed | `apps/mobile/src/services/record-store/moves.test.ts::makes a draft, saves it and sends it, and refuses every other move so far` | It said which moves the stages so far make. S16 makes them all with `applyMove`, which asks for evidence: the same file now tries every move with every kind of it. | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/sync/sender.test.ts::does not go on where a single household stayed` | By the engine's rule one that stays holds back no other, and each is tried once in a run (PA-51). In its place: "goes on with the others where some stayed, and tries none of them twice". | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/sync/sender.test.ts::sends nothing more, least of all in the name of the new member` | The households of a member who is no longer signed in go on their own credential (PA-34). In its place: "sends the rest on the credential of the member before, and never in the new name". | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/sync/triggers.test.ts::sends for nobody while the households of somebody else are open` | What starts a run no longer says for whom: the engine asks whose file is open. That a closed file sends nothing stands in `sender.test.ts`, and whose households go on whose token in `services/sending/others.test.ts`. | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/sync/triggers.test.ts::has one too when they are the same member, whose session was over` | A run no longer stops for a sign-in, so it needs no second one after it. In its place: "stays in the one that is under way when they are the same member", and in `services/sending/engine.test.ts` that the new session is asked from the next batch on. | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/reference/on-open.test.ts::for who is signed in when the households of the one before have gone` | The request of the member before ends as soon as another signs in, so nobody waits for it. In its place: "for who is signed in now, though the households of the one before were on their way". | S16 | 2026-12-23 |
| removed | `apps/mobile/src/navigation/sending.test.tsx::asks for a new sign-in where the session is over, and then sends by itself` | Sending does not wait for the sign-in any more (PA-34). In its place: "asks for a new sign-in where the session is over, and sends all the same". | S16 | 2026-12-23 |
| removed | `apps/mobile/src/services/sending/others.test.ts::sends them also where nobody is signed in, and asks for no check-in then` | S17 asks for one check-in for each member with a file on the phone, whoever is signed in. In its place: "sends them also where nobody is signed in, and has a check-in for her then too". | S17 | 2026-12-23 |
