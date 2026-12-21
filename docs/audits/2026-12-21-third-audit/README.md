# Third independent audit (after the second audit's fixes)

**Done.** Four read-only reviewers, each given only [reviewer-brief.md](reviewer-brief.md), the documents and the owner's five criteria: every finding of the second audit verified in the documents (R1), the governing documents as one set (R2), the 57 stages as an executable sequence (R3), and fidelity to the master plan with the whole system's integrity (R4). Started on 2026-12-20; interrupted by a usage limit; resumed on 2026-12-21 on the same repository state (head `118075f`).

All four reports are in, kept as written: [AUD3-R1](AUD3-R1.md) (13 findings), [AUD3-R2](AUD3-R2.md) (15), [AUD3-R3](AUD3-R3.md) (20) and [AUD3-R4](AUD3-R4.md) (15, one of severity 1). Severity 1 / 2 / 3 / 4: R1 0 / 0 / 6 / 7; R2 0 / 2 / 12 / 1; R3 0 / 4 / 14 / 2; R4 1 / 6 / 6 / 2; in all 1 / 12 / 38 / 12. The one severity 1 (AUD3-R4-01) was a hole in a rule this revalidation had written (PA-25), in planning text only: nothing is built, so no record was ever at risk.

## How each finding was fixed

Each finding was checked against the documents before it was fixed. Commits: `d7694b3` (the four reports), `d4eaa0d` (restores and erasure), `a94a768` (gates), `f6789d6` (owner decisions, defaults, records and rules), `63c6a6f` (stage fixes). Several reviewers found the same thing; such findings share one fix.

| Finding | Sev | Fix | Commit |
| --- | --- | --- | --- |
| AUD3-R4-01 | 1 | The check-in sends every resend instruction newer than the phone's epoch, oldest first; the phone's epoch starts at 1 and rises only through them; an older-epoch receipt needs an instruction for every later epoch. Tests `two-restores-offline` and `floor-is-head`, an S17 [A] criterion, sync-protocol sections 3 to 5, 10 and 13, ADR-0022, PA-25 and the offline-sync rule. Planning text only; nothing is built | d4eaa0d |
| AUD3-R4-02 | 2 | `raise-epoch` takes the floor from the restored head, never typed; S44's reopen says so | d4eaa0d |
| AUD3-R4-03 | 2 | `reapply_erasure_list` applies `household.erased` again to a listed household a restore brought back; erased families are left out of the list to visit; a status marker of an older epoch is read down to the floors; S39 and S44 tests and criteria check status and counts | d4eaa0d |
| AUD3-R2-01, AUD3-R3-03, AUD3-R4-04 | 2 | ROADMAP, PA-23 and ADR-0018: a gate lets new people in by invitation; work of TESTED stages reaches people already let in through S29's release gate in Part 19's order; only letting in people no signed gate has opened is the owner's exception. S39's pilot-family note, FV-S54-03, FV-S55-02 (on live, an open area) and FV-S56-01 (on hosted test) follow | a94a768 |
| AUD3-R4-05 | 2 | New S31 [F] row under G1: iPhones join the pilot only after S21's device protocol, reinstall and autofill pass on a real iPhone; otherwise the pilot is Android only. PA-23 and Part A defaults | a94a768, f6789d6 |
| AUD3-R1-03, AUD3-R2-04, AUD3-R4-06 | 2 | The generator honours "before Gn", so the lawyer's view on erasure sits under G1; IN-G1-02 lists the plan's whole review; S39's input row says [F] | a94a768 |
| AUD3-R2-05, AUD3-R3-04 | 2 | S21 C28: Accessibility Inspector on the simulator; VoiceOver by ear stays S57's | a94a768 |
| AUD3-R2-02, AUD3-R1-08, AUD3-R3-16 | 2 | Part A and Part F: reaching S38 without an answer makes S38 and the 18 stages after it BLOCKED, unless the owner lets S38 build what every option keeps; IN-G2-11; S38 Status. No answer chosen | f6789d6 |
| AUD3-R3-01 | 2 | S40: no route returns the full record for a verification task | 63c6a6f |
| AUD3-R3-02 | 2 | S49's full-size export run is [X], like S48's | 63c6a6f |
| AUD3-R4-07 | 2 | Only a member aged 18 or over can be "Who is answering"; the respondent is recorded as consenting for each child as parent or guardian; the lawyer is asked about an adult who is not a child's parent or guardian (D3). S12 [A] appended; S13 tightened | 63c6a6f |
| AUD3-R1-01, AUD3-R2-14, AUD3-R4-15(d) | 3 | Part F: S06 waiting on OQ-28 is BLOCKED; the placeholder route says what a later answer B reopens; IN-G1-14; tracker B1-04 Pending. PROGRESS lists OQ-28 | f6789d6; PROGRESS |
| AUD3-R1-02, AUD3-R3-07, AUD3-R2-13 | 3 | S20 (both), S21 C16 and S50 name a production-variant build | a94a768 |
| AUD3-R1-04, AUD3-R1-05, AUD3-R4-11, AUD3-R2-11 | 3 | PA-22, ADR-0011 and ADR-0024 drop OQ-28 option B's words and carry the practice-file exception; ADR-0032, mobile-app and server-api rules carry PA-26 | f6789d6 |
| AUD3-R1-07, AUD3-R2-08, AUD3-R4-12, AUD3-R4-15(e) | 3 | Part A defaults: OQ-31, OQ-33, the write-once lock before the pilot, the device set at G1, the 20 [X] full-size checks, iPhones in the pilot, Stage 6's form change on test | f6789d6 |
| AUD3-R2-03 | 3 | Part F: under every option a record with an unsent place or people change stays on the phone unless a flag-clearing rule is added | f6789d6 |
| AUD3-R2-06 | 3 | S29 and S53 rows pass if the paid update tier is not taken (OQ-27); the build service account is IN-G1-13 and in Part D | a94a768 |
| AUD3-R2-07, AUD3-R4-09 | 3 | release-and-operations section 7, the ops rule and S44 agree: the lock comes with S44; before it, the verified nightly copy and S31's restore | f6789d6 |
| AUD3-R2-09 | 3 | ROADMAP: Android opening the state alone is a plan-amendments row that moves the iPhone rows to a later iPhone release; S57 cites it | a94a768 |
| AUD3-R2-10 | 3 | system-overview: a push registration is ended, its row kept | f6789d6 |
| AUD3-R2-12 | 3 | ADR-0002 lists `e2e/` and four other folders and names the right heading; tests-ci loads for `apps/mobile/e2e/`; S29 uses `core/ops` | f6789d6 |
| AUD3-R3-05, AUD3-R3-10, AUD3-R3-11 | 3 | S06: where each byte key comes from at Save, `null` for unanswered; the device index count is a cache with one writer; an [A] for the counter crash test | 63c6a6f |
| AUD3-R3-06 | 3 | S22 looks up the repeat key before the step-up proof | 63c6a6f |
| AUD3-R3-08 | 3 | sync-protocol section 3 and S16 name the two things that rest on the unsigned check-in answer | 63c6a6f |
| AUD3-R3-09 | 3 | S17's `store_events` are named by S06's kinds | d4eaa0d |
| AUD3-R3-12 | 3 | S30 counts the G1 inputs from Part D | a94a768 |
| AUD3-R3-13 | 3 | S31's code check exempts what S31 delivers alone (EN7) | 63c6a6f |
| AUD3-R3-14 | 3 | S10: an unknown version writes `sync.unreadable`, on which S30 alerts | 63c6a6f |
| AUD3-R3-15 | 3 | S04 and S09 cite Part 18, Stage 1 by name, not by line | 63c6a6f |
| AUD3-R3-17 | 3 | S46 points to Profile's "Your leaders"; S50's backward hand-off is gone | 63c6a6f |
| AUD3-R3-18 | 3 | S44 and S49 use S03's start-by-hand pattern | d4eaa0d |
| AUD3-R4-08 | 3 | Every switch-off, including ending a last role, goes through S27's cap; test and [A] appended | 63c6a6f |
| AUD3-R4-10 | 3 | Part F, OQ-29: the phone-call risk of options B and C, and the lawyer question | f6789d6 |
| AUD3-R4-13 | 3 | Live refuses development and preview variants; S29 test and [A] appended | 63c6a6f |
| AUD3-R1-06 | 4 | data-model section 2 lists `expected_households` and `duplicate_scan_state` | 63c6a6f |
| AUD3-R1-09, AUD3-R4-14, AUD3-R2-15 (counts) | 4 | 37 edges in PA-24, TRACEABILITY and the tracker; ADR-0026's 34 rows; PA-24 states the longer critical path | f6789d6 |
| AUD3-R2-15 (sentence, records, section 10) | 4 | The marker-only sentence; the decisions README and planning-docs rule allow a dated "Changed" line while a record is open to review; TRACEABILITY section 10 | d4eaa0d, f6789d6; section 10 in the commit that closes this audit |
| AUD3-R1-10 | 4 | TRACEABILITY section 10 written | the commit that closes this audit |
| AUD3-R1-11 | 4 | S16's writer-process wording | 63c6a6f |
| AUD3-R1-12 | 4 | S10's live-guard criterion covers unreviewed Kannada labels, with a test row | 63c6a6f |
| AUD3-R1-13 | 4 | D15: a provisional date at G2 in Part A and Part B | f6789d6 |
| AUD3-R3-19 | 4 | S09's epoch check matches section 5 | d4eaa0d |
| AUD3-R3-20 | 4 | S02, S19 and S13 stale texts; PA-24's count | 63c6a6f, f6789d6 |
| AUD3-R4-15(a), (b), (c) | 4 | PA-27 is a Correction; the dated "Changed" line rule; FV-S48, FV-S51 and FV-S49 rows keep the IDs they had | f6789d6, a94a768, 63c6a6f |

## The check of the fixes, and what followed

A fifth read-only reviewer checked these fixes on head `9490c06` ([AUD3-V](AUD3-V.md)): 56 of the 63 findings resolved, 6 partly, 1 deferred by design (section 10, written last). It found 15 new points, two of severity 1 in the restore rules, one of them made by fix `d4eaa0d`. Each was checked against the documents, and all were fixed:

| Finding | Sev | Fix | Commit |
| --- | --- | --- | --- |
| V-01 | 1 | The epoch raise is the first ledger write after a restore, with the API and worker stopped; its floor comes from the restore's own record (`ops/sync/record-restore`, or S44's restore commands); a receipt issued after the restore makes it refuse. S44's reopen, S43's test order and the ops rule follow | b913eb0 |
| V-02 | 1 | Every resend instruction is also kept in the off-site store; the raise puts back any the restore removed and takes one above the highest epoch ever issued | b913eb0 |
| V-03 | 2 | A failover that drops commits is a restore (provider checklist, release-and-operations, S44); S31's runbook part F covers a restore of live before S44; the safety net is the confirmation before trimming (below) | b913eb0, 079c6f9 |
| V-04 | 2 | Every member file in the device index checks in, so another member's records on a shared phone are sent again after a restore | b913eb0 |
| V-05 | 2 | The iPhone pilot row runs S21's protocol with a preview build of the same commit against hosted test, and checks the pilot build's install, reinstall and autofill | b913eb0 |
| V-06 | 3 | S33 keeps the `bulk_cap` refusal for last-role endings past the cap | b913eb0 |
| V-07 | 3 | A household with no adult is not refused: it is recorded with Part 7's flag `head_under_18`, and the lawyer (D3) and the owner (Part A) decide; S13 aligned | b913eb0 |
| V-08 | 3 | Part A row 4 and ROADMAP's Rules: no one new is let in before a gate | b913eb0 |
| V-09 | 3 | PA-28: Stage 6's form-change acceptance runs on hosted test, because a trial question would be asked of real families | b913eb0 |
| V-10 to V-15 | 4 | Set-aside leftovers; S30's count; S31's row count and ROADMAP's G1 row; TRACEABILITY sections 5 and 7; "wait" for the stages behind S38; tracker K2's full list | b913eb0 |

**A model of the restore rules.** To check the restore rules as one system rather than case by case, the reviewer's toy model was kept and changed to the fixed rules ([tools/restore_model.py](tools/restore_model.py)). It runs random histories with restores, phones offline, writes before the raise, and failovers that drop the last commits while the API keeps running, and counts histories in which a phone trims a record the server does not hold. It showed that after `b913eb0` such a trim was still possible in 94 of 60,000 histories: a restore to a copy older than an earlier raise branches the history, so one floor can keep a receipt the restored history lacks, and a failover that drops commits can reuse ledger numbers. `079c6f9` added one rule: a record is trimmed only when the same check-in's signed `held` list confirms the server holds that revision; one it leaves out is sent again, and a missing record of the current epoch pauses all markers. With it the model finds 0 in 60,000 histories. When restores may use any earlier copy, trims are lost only after a restore from a copy that lacked a record already trimmed, which is the plan's own severity 1 case ("every copy newer than the secured marker is unusable": those houses are visited again from the paper tally).

## Verdict

Against the owner's five criteria, on the head that closes this audit:

1. **Every finding is addressed or waits for the owner.** All 109 findings of the second audit are fixed, except three that wait for the owner's answers: AUD-B1-04 (OQ-28), and AUD-B2-09 and AUD-C-02 (OQ-29). AUD-D-06 (PROGRESS) is closed with this revalidation's last commit. All 63 findings of this audit and all 15 points of the check are fixed. No answer to OQ-28 or OQ-29 is chosen anywhere.
2. **No new inconsistency is known.** Each new inconsistency the fixes made, including the two severity 1 points, was found by the check or the model and fixed. The fixes after the check (`b913eb0`, `079c6f9`) were verified by the scripts and the model, not by another independent reviewer.
3. **Stages, gates, criteria and dependencies are consistent.** The stage checker reports 0 problems. The registers regenerate exactly. Every requirement code has a stage. All 950 citations resolve, and all links resolve. No dependency points forward and none reaches S32. Each gate's rows can pass: later work reaches people already let in, the lawyer's view is at G1, and the iPhone pilot row is runnable.
4. **The order of work and the early-release path are intact.** No edge was added or removed in this audit. The longest chains are 23 stages to G1 and 38 to G2. The owner's two decisions are the only waits, at S06 and S38, each with a documented way around it that the owner may choose.
5. **Everything is documented and committed**, with the commit of each fix in the tables above and every change to the plan as a row in plan-amendments (PA-25 corrected, PA-28 added).
