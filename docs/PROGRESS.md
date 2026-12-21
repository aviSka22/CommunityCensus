# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-21, by the planning session that applied the owner's decisions PA-33 to PA-39.

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning, finished.** On 2026-12-21 the owner wrote "I think the plan is finalized" and asked for four changes (PA-29 to PA-32). The same day he asked for a pre-build architecture review, decided its open points, and wrote: "make it as simple as possible ... push all your plans, and also make sure all these plans reflects in phases and stages" (PA-33 to PA-39). Not implementation. |
| The owner's instruction to start building | **Not yet given.** Asking for the plans to be pushed is not that instruction. Nothing is built before it is quoted here. |
| Current phase and stage | None started. The first is Phase 1, [S01](stages/S01-repo-toolchain-ci.md), once the owner approves and gives the instruction. |
| Stages | 57 of 57 written to the template, all PLANNED. The stage checker reports 0 problems. |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | None. |
| Application code in the repository | None. No scaffold, no build files, no dependencies. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What planning has produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; the second and third independent audits of the revised set, and a check of the third audit's fixes | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 39 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-32 and PA-33 to PA-39 are the owner's decisions of 2026-12-21 | [plan-amendments](plan-amendments.md) |
| Nine architecture documents; decision records 0017 to 0043 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 57 stages in roadmap order; three release gates | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 229 checks that need people, phones or real accounts, and 29 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |
| The pre-build review itself (three rounds, with the evidence and what was rejected) | The owner's review document, outside the repository; its accepted results are PA-33 to PA-39 |

## What waits for the owner

| Decision | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Approve the roadmap and plan amendments, and give one instruction to start | Any implementation | Nothing is built | OPEN-QUESTIONS Part A, row 1 |
| OQ-28: what the app does when a member's database file cannot be opened | S06 is TESTED | S06 builds what every answer shares, then is BLOCKED, unless the owner takes the placeholder route | OPEN-QUESTIONS Part F |
| The five names for the access panel, and two reserves | S33 is used by real members; objections go to the owners until then | The selection criteria are in ADR-0042 | PA-38 |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | OPEN-QUESTIONS Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | OPEN-QUESTIONS Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | OPEN-QUESTIONS Part A, second table |
| The gate sign-offs G1, G2 and G3 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |

OQ-29 is answered (option A, PA-39): a household that has been sent is finished, and S38 no longer waits.

## Precise next action

The owner reviews the result and either asks for changes or gives the instruction to start building, which is then quoted here. After that, take S01 as its stage file says, and the stages after it in roadmap order. Do not write application code before the instruction.

## What the next session reads first

CLAUDE.md, then ROADMAP, then this ledger, then the stage to work on (CLAUDE.md, "Before starting work").

## Newest handoff note

**2026-12-21. Planning session that applied the owner's decisions after the pre-build review. No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Completed: seven amendments, PA-33 to PA-39, with decision records [0040](decisions/0040-household-first-sync-and-check-in-reports.md) to [0043](decisions/0043-the-lock-guards-saved-families-not-collecting.md) and dated "Changed" lines in records 0008, 0010, 0020, 0023, 0027, 0032, 0033, 0037 and 0039. Applied to 36 stage files, seven architecture documents, six rules files, OPEN-QUESTIONS (OQ-29 resolved with option A; OQ-35 new, a default; twelve new defaults for the owner to look at), TRACEABILITY (section 5 rows; sections 1 and 8 unchanged) and FIELD-VERIFICATION. ROADMAP is unchanged: no stage was added, removed, reordered or given a new dependency, and every stage stays PLANNED.
- In short: a household is sent before any check-in (PA-33); sessions never interrupt collection (PA-34); less server work and no capacity claim without a test (PA-35); no passcode to collect (PA-36); any member adds a helper from Home (PA-37); two people to take access away, an access panel for objections, an emergency suspension (PA-38); a faster household visit, and a sent household is finished (PA-39).
- Dropped at the owner's instruction to keep it simple: limits and extra checks on helpers, and every verification step he did not ask for. Dropped by this session after a conflict was found: the review's rule never to bind again a phone marked lost (one leader can mark a phone lost, and a forced reinstall destroys unsent records).
- Tests run: `check_stages.py`: 57 of 57, 0 problems, criteria 873 [A], 124 [F], 105 [X]. `build_codes.py` and `--ids`: exit 0, equal to TRACEABILITY sections 1 and 8. FIELD-VERIFICATION regenerated: 229 rows and 29 inputs; new rows FV-S21-11, FV-S30-07 to FV-S30-10, FV-S51-17 to FV-S51-24; FV-S19-01, FV-S21-06, FV-S41-02 and FV-S45-03 reworded. No dependency points forward. No code exists, so no code tests. Nothing in this amendment is proven by a test: the sync order was checked only on a toy model of the rules.
- Stopping point: done and pushed. Nothing is half-written.
- Not done, and why: the pre-pilot load check needs the hosted test environment with a standby (S30, four rows under G1). The timed trial with ten older volunteers is a row under G1 (S21). `sync-protocol.md` is 239 lines, over the 200-line guide it already exceeded.
- New questions: OQ-35 (a default). Still open: OQ-28. Resolved: OQ-29.
- First action for the next session: read CLAUDE.md, ROADMAP and this ledger. If the owner's instruction to start building is quoted here, start S01; if not, wait.
- Do not assume: that any stage has started; that anything is deployed or run on a phone; that the owner has answered OQ-28; that the panel's members are named; that any Kannada text has been checked by a native reader; that any figure in PA-33 to PA-39 has been measured.
