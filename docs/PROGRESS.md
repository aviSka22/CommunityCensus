# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-21, by the planning session that planned the desktop application (PA-40 to PA-43).

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning, finished.** On 2026-12-21 the owner wrote "I think the plan is finalized" and asked for four changes (PA-29 to PA-32). The same day he asked for a pre-build architecture review, decided its open points, and wrote: "make it as simple as possible ... push all your plans, and also make sure all these plans reflects in phases and stages" (PA-33 to PA-39). Not implementation. |
| The owner's instruction to start building | **Not yet given.** Asking for the plans to be pushed is not that instruction. Nothing is built before it is quoted here. |
| Current phase and stage | None started. The first is Phase 1, [S01](stages/S01-repo-toolchain-ci.md), once the owner approves and gives the instruction. The desktop stages come after S57 and reach live data only at G4. |
| Stages | 70 of 70 written to the template, all PLANNED: 57 for the first release (Phases 1 to 6) and 13 for the desktop application (Phases 7 to 10, S58 to S70). The stage checker reports 0 problems. |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | None. |
| Application code in the repository | None. No scaffold, no build files, no dependencies. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What planning has produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; the second and third independent audits of the revised set, and a check of the third audit's fixes | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 43 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-39 are the owner's decisions of 2026-12-21; PA-40 to PA-43 plan the desktop application from his message of the same evening | [plan-amendments](plan-amendments.md) |
| Thirteen architecture documents (four for the desktop); decision records 0017 to 0048 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 70 stages in roadmap order; four release gates (G4: the desktop application on live data) | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 275 checks that need people, phones or real accounts, and 35 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39 |

## What waits for the owner

| Decision | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Approve the roadmap and plan amendments, and give one instruction to start | Any implementation | Nothing is built | OPEN-QUESTIONS Part A, row 1 |
| OQ-28: what the app does when a member's database file cannot be opened | S06 is TESTED | S06 builds what every answer shares, then is BLOCKED, unless the owner takes the placeholder route | OPEN-QUESTIONS Part F |
| The five names for the access panel, and two reserves | S33 is used by real members; objections go to the owners until then | The selection criteria are in ADR-0042 | PA-38 |
| OQ-36: a read-only analyst role for the desktop application | S58 (after the first release); not blocking | Desk grants only for owners, super admins, admins and the data team | OPEN-QUESTIONS Part A |
| The notice's desk purposes and the district question and code lists (PA-42, PA-43) | G1, before real families are counted | Placeholder notice and lists | FIELD-VERIFICATION IN-G1-02, IN-G1-03 |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | OPEN-QUESTIONS Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | OPEN-QUESTIONS Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | OPEN-QUESTIONS Part A, second table |
| The gate sign-offs G1, G2, G3 and G4 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |

OQ-29 is answered (option A, PA-39): a household that has been sent is finished, and S38 no longer waits.

## Precise next action

The owner reviews the result and either asks for changes or gives the instruction to start building, which is then quoted here. After that, take S01 as its stage file says, and the stages after it in roadmap order. Do not write application code before the instruction.

## What the next session reads first

CLAUDE.md, then ROADMAP, then this ledger, then the stage to work on (CLAUDE.md, "Before starting work").

## Newest handoff note

**2026-12-21. Planning session that planned the desktop application (Opus model). No stage. Mode at the end: planning, finished; waiting for the owner's review and his instruction to start building.**

- Started from `claude/project-thread-aszziu` at e655593, as the owner asked; worked and pushed only there.
- Completed: PA-40 to PA-43; decision records 0044 to 0048 (0012 replaced; dated changed lines in 0002, 0004, 0018, 0023, 0027, 0038); four architecture documents (`desktop-application.md`, `desktop-data-access.md`, `desktop-exports.md`, `desktop-access-control.md`); 13 stage files S58 to S70 in Phases 7 to 10 with gate G4; first-release foundations in S02, S03, S05, S06, S08, S10, S11, S12, S13, S14, S21, S22, S26, S33, S48, S51; OPEN-QUESTIONS (OQ-36 to OQ-38, Part A rows 6 and 7, defaults, inputs); TRACEABILITY sections 5 to 8 and new 11; ROADMAP; FIELD-VERIFICATION regenerated; the planning tools updated for 70 stages and G4; the review in `docs/audits/2026-12-21-desktop-review/`.
- Revalidated by three independent reviews (the desktop set, the first-release edits, the whole plan); about 60 fixes applied, including two that would have broken the design (no way to give the first desk grant; the desk process able to write census records).
- Tests run: `check_stages.py` 70 of 70, 0 problems, criteria 1006 [A], 143 [F], 132 [X]. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION: G1 95, G2 103, G3 20, G4 44 rows, pilot 13. No code exists; nothing is measured.
- Stopping point: done and pushed. Nothing is half-written.
- Not done, and why: nothing measured (S48, S51, S70 do that); the lawyer's view (OQ-37) and the owner's answers below are needed.
- New questions: OQ-36 (owner), OQ-37 (input), OQ-38 (default). Still open, untouched: OQ-28, the panel names, paid over-the-air updates (OQ-27) and the database host (D14).
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger, then the review's README. If the owner's instruction to build is quoted here, start S01; if not, wait.
- Do not assume: that any figure in the desktop design is measured; that the lawyer has seen the desk purposes; that a readable standby exists.
