# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-22, by the planning session that applied the owner's final decisions (PA-44 to PA-47).

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning, finished.** On 2026-12-21 the owner wrote "I think the plan is finalized" and asked for four changes (PA-29 to PA-32). The same day he asked for a pre-build architecture review, decided its open points, and wrote: "make it as simple as possible ... push all your plans, and also make sure all these plans reflects in phases and stages" (PA-33 to PA-39). Not implementation. On 2026-12-22, after a final review, he gave three final decisions (store updates only; no panel; one administrator manages access below them) and accepted the review's answers to the open points (PA-44 to PA-47), saying "after this I'll be start implementing directly". |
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
| 47 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-39 are the owner's decisions of 2026-12-21; PA-40 to PA-43 plan the desktop application from his message of the same evening; PA-44 to PA-47 are his final decisions of 2026-12-22 | [plan-amendments](plan-amendments.md) |
| Thirteen architecture documents (four for the desktop); decision records 0017 to 0052 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 70 stages in roadmap order; four release gates (G4: the desktop application on live data) | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 282 checks that need people, phones or real accounts, and 35 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39, as changed by PA-44 to PA-47 |

## What waits for the owner

| Decision | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Approve the roadmap and plan amendments, and give one instruction to start | Any implementation | Nothing is built | OPEN-QUESTIONS Part A, row 1 |
| The notice's desk purposes and the frozen list content (PA-42, PA-43) | G1, before real families are counted | Placeholder notice and lists | FIELD-VERIFICATION IN-G1-02, IN-G1-03 |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | OPEN-QUESTIONS Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | OPEN-QUESTIONS Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | OPEN-QUESTIONS Part A, second table |
| The gate sign-offs G1, G2, G3 and G4 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |

OQ-29 is answered (option A, PA-39): a household that has been sent is finished, and S38 no longer waits. OQ-28 is answered (option B, PA-47): a file that cannot be opened is set aside and collection carries on, and S06 no longer waits. OQ-27 is closed (PA-46): no over-the-air updates. No panel names are needed (PA-44). The database host (D14) stays open until gate G1, as the owner said.

## Precise next action

The owner reviews the result and either asks for changes or gives the instruction to start building, which is then quoted here. After that, take S01 as its stage file says, and the stages after it in roadmap order. Do not write application code before the instruction.

## What the next session reads first

CLAUDE.md, then ROADMAP, then this ledger, then the stage to work on (CLAUDE.md, "Before starting work").

## Newest handoff note

**2026-12-22. Planning session that applied the owner's final decisions after a final architecture review. No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Started from `claude/project-thread-aszziu` at 60016b1, as the owner asked; worked and pushed only there. Planning documents only.
- Completed: PA-44 to PA-47 with decision records [0049](decisions/0049-one-administrator-manages-access-below-them.md), [0050](decisions/0050-the-owner-lock-and-owner-changes-on-the-server.md), [0051](decisions/0051-app-changes-go-through-the-stores.md) and [0052](decisions/0052-a-file-that-will-not-open-is-set-aside.md); ADR-0042 and ADR-0029 marked partly replaced; dated changed lines in 13 older records; about 50 stage files, eight architecture documents, four rules files, OPEN-QUESTIONS, ROADMAP (three titles), TRACEABILITY and FIELD-VERIFICATION.
- In short: one leader stops, changes and restores anyone below them in their own area, alone, with a reason and an audit entry; no request, second leader, objection, panel or suspension (PA-44). Only owners can be locked, by another owner; ending or replacing an owner is an operator command (PA-45). Every change to the phone app goes through the stores; no over-the-air updates (PA-46). A file that cannot be opened is set aside and collection carries on (PA-47).
- Not changed, on purpose: the two-person approvals for data actions; the second owner's confirmation of a desk export right; the desktop application's own updater (S59); adding people (PA-37).
- Tests run: `check_stages.py` 70 of 70, 0 problems, criteria 1060 [A], 149 [F], 133 [X]. `build_codes.py` and `--ids` equal TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated: G1 93, G2 101, G3 20, G4 55 rows, pilot 13; rows FV-S29-04, FV-S29-05 and FV-S53-01 retired, no other row ID changed. An independent review of the result was made before the push; its twelve findings (none a blocker) were fixed or answered in the same commit. No code exists; nothing is measured.
- Stopping point: done and pushed. Nothing is half-written.
- New questions: none. Closed: OQ-27, OQ-28. No new rows in FIELD-VERIFICATION.
- Still the owner's: the instruction to start, OQ-22, D15, the gate sign-offs, the lawyer's view (OQ-37) and the database host (D14, by G1).
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to start building is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that any figure is measured; that any Kannada text has been checked by a native reader.
