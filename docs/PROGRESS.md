# Progress ledger

The first place to look for the current state. It is short on purpose: it holds the current position and the newest handoff note only. Older notes are in [progress-archive/](progress-archive/README.md). Status words are defined in [ROADMAP](ROADMAP.md).

Last updated: 2026-12-21, by the planning session that applied the owner's changes PA-29 to PA-32.

## Where the project is

| Question | Answer |
| --- | --- |
| Mode | **Planning, finished.** On 2026-12-21 the owner wrote "I think the plan is finalized", asked for four changes (now PA-29 to PA-32) and asked for the plan to be pushed. Not implementation. |
| The owner's instruction to start building | **Not yet given.** Asking for the plan to be pushed is not that instruction. Nothing is built before it is quoted here. |
| Current phase and stage | None started. The first is Phase 1, [S01](stages/S01-repo-toolchain-ci.md), once the owner approves and gives the instruction. |
| Stages | 57 of 57 written to the template, all PLANNED. The stage checker reports 0 problems. |
| Stages IN PROGRESS, IMPLEMENTED, TESTED or ACCEPTED | None. |
| Application code in the repository | None. No scaffold, no build files, no dependencies. |
| Deployed, uploaded to a store, or run on a real phone | Nothing. |
| Data in the repository | The Karnataka boundary files as supplied ([PROVENANCE](../data/boundaries/PROVENANCE.md)). Kannada names of districts and taluks, not yet checked by a native reader ([README](../data/reference/places/README.md)). |

## What the revalidation produced

| Part | Where |
| --- | --- |
| Six audits of the first plans; then the second and third independent audits of the revised set, and a check of the third audit's fixes. Every finding is fixed or waits for an owner decision | [audits/](audits/2026-12-21-third-audit/README.md); TRACEABILITY sections 9 and 10 |
| 32 recorded changes to the master plan, each with its reason; the plan's own text unchanged. PA-29 to PA-32 are the owner's decisions of 2026-12-21: a member's activity judged from the households the server holds, with no time a phone was seen; nothing about reading announcements sent back; announcements in text only; less server work with no loss of data safety | [plan-amendments](plan-amendments.md) |
| Nine architecture documents; decision records 0017 to 0039 | [architecture/](architecture/system-overview.md), [decisions/](decisions/README.md) |
| 57 stages in roadmap order; three release gates | [ROADMAP](ROADMAP.md), [stages/](stages/README.md) |
| 216 checks that need people, phones or real accounts, and 29 inputs, each under the gate that needs it | [FIELD-VERIFICATION](FIELD-VERIFICATION.md) |
| Every requirement traced to the stages and criteria that deliver it | [TRACEABILITY](TRACEABILITY.md) |

## What waits for the owner

| Decision | Needed before | Until then | Where |
| --- | --- | --- | --- |
| Approve the roadmap and plan amendments, and give one instruction to start | Any implementation | Nothing is built | OPEN-QUESTIONS Part A, row 1 |
| OQ-28: what the app does when a member's database file cannot be opened | S06 is TESTED | S06 builds what every answer shares, then is BLOCKED, unless the owner takes the placeholder route | OPEN-QUESTIONS Part F |
| OQ-29: whether a synced household's village and list of people can be corrected | S38 starts; at the latest G2 | S38 is BLOCKED, unless the owner lets it build what every option keeps | OPEN-QUESTIONS Part F |
| OQ-22: the permanent application ID | The first store upload (G1) | A placeholder ID | OPEN-QUESTIONS Part A |
| D15: the closing date and how long named data is kept | A provisional date at G2; the decision at G3 | No closure job | OPEN-QUESTIONS Part A |
| The defaults made on the owner's behalf, to look at | No date | Work follows them | OPEN-QUESTIONS Part A, second table |
| The gate sign-offs G1, G2 and G3 | Each gate | Engineering continues; no one new is let in | ROADMAP, "Release gates" |

## Precise next action

The owner reviews the result (pull request #1 and the final report) and either asks for changes or gives the instruction to start building, which is then quoted here. After that, take S01 as its stage file says, and the stages after it in roadmap order. Do not write application code before the instruction.

## What the next session reads first

CLAUDE.md, then ROADMAP, then this ledger, then the stage to work on (CLAUDE.md, "Before starting work").

## Newest handoff note

**2026-12-21. Planning session that applied the owner's changes (Opus model). No stage. Mode at the end: planning, finished; waiting for the owner's instruction to start building.**

- Completed: the owner's four decisions recorded as PA-29 to PA-32, with [ADR-0039](decisions/0039-lean-server-load.md) and dated "Changed" lines in ADR-0034, and applied to the stage files, six architecture documents, OPEN-QUESTIONS (OQ-31 resolved; two new defaults for the owner to look at), ROADMAP (X01 and X02 dropped; S28 no longer depends on S17), the after-first-release outline, `build_codes.py`, TRACEABILITY and FIELD-VERIFICATION. An independent read-only review found 27 points (none of severity 1); all are fixed or answered in PA-29. After it, the area total of records waiting on phones was kept, because the owner did not ask to drop it, and a daily check of sync volume replaces the dropped phones rule (S45). Criteria were rewritten in place; S45's dropped [F] at position 21 became an [A], so no cited number moved.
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
