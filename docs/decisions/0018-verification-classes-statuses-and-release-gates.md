# ADR-0018: Verification classes, statuses and release gates

- **Status:** Owner requirement (final revalidation brief, 2026-12-19)
- **Source:** PA-01; master plan Part 16 and Part 18 ("A stage that has not passed does not hand over to the next")
- **Related:** PA-23; ADR-0016; ADR-0019; ADR-0038; [test-strategy.md](../architecture/test-strategy.md); [ROADMAP.md](../ROADMAP.md); `docs/FIELD-VERIFICATION.md`; S01
- **Changed 2026-12-21 (PA-40):** a fourth gate, G4, opens the desktop application to live data; its rows are those of S58 to S70.

## Decision

- Every acceptance criterion carries one class. [A] automated: a command in the session or CI, the CI phone emulator included. [F] field: a person, a physical phone, real members or an outside firm. [X] external: a real account, credential or hosted service, proven now against a stand-in.
- Two status words separate what a session and CI can prove (TESTED, after which the next stage may start) from what people, real phones and real accounts prove (ACCEPTED). Their exact evidence is defined only in [ROADMAP.md](../ROADMAP.md).
- ACCEPTED is reached at three release gates: G1 the pilot, G2 the Android opening, G3 the complete first release. Changed 2026-12-20 (PA-23): ACCEPTED needs a recorded *passing* result for every [F] and [X] row, and a gate opens when every row under it has passed, so a stage whose iPhone row sits under G3 is ACCEPTED at G3.
- CI is the phone lab. A development session has no phone, no emulator and no Xcode, so everything shaped like a phone runs in CI: an Android emulator, and an iPhone simulator on a macOS runner.
- Every [F] and [X] criterion is a row in `docs/FIELD-VERIFICATION.md`, under the gate that needs it.
- The status words and the gates are defined only in [ROADMAP.md](../ROADMAP.md). Who can run what, the test levels and the terms with a fixed meaning are in [test-strategy.md](../architecture/test-strategy.md), sections 1, 2 and 4.

## Reason

- The owner wants the stages worked in order without his supervision, and no false claims.
- 26 of the 42 earlier stages had a check only a person could do. Under the plan's hand-over rule each would have stopped the work.
- Two separate words stop TESTED from being read as "checked on real phones".

## Rejected

- The plan's rule as written. Work would stop at the first timing on the reference phone.
- A separate class for checks an agent scripts on an emulator (one audit's suggestion). The emulator runs in CI, so those checks are [A].
- A field checklist for every phase (one audit's suggestion). Real members are reached at three points only, so three gates are enough.
- Leaving a stage IMPLEMENTED until a person reports (the earlier assumption, OQ-20). No later stage could then become READY.

## What follows from it

- No one is let in before the gate that covers them is signed. Changed 2026-12-21 (PA-23): later work of TESTED stages reaches people already let in before the next gate, through the release gate in Part 19's order, because that gate's rows measure it. Engineering does not wait at a gate.
- If CI cannot run an emulator, the affected criteria become [F] and this record is updated. Nothing is skipped silently.
- A failed [F] or [X] check opens a fix rated by severity. Severity 1 and 2 fixes come before any new stage.
- Test builds carry a self-check screen, so a person who is not a developer can clear a phase's field rows in minutes.
- No document may say that TESTED means verified on real phones, deployed or released.
