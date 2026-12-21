# AUD3-R3. Third audit: the 57 stages as an executable sequence

Reviewer AUD3-R3, read-only, on head 3ec8f09 (no stage or governing document changed since 118075f). Kept as written; the fixes are recorded in [README](README.md).

**Scope reviewed.** I read these in full: ROADMAP, stages/README, S01 to S31, S33, S43 and S54. For S34 to S42, S44 to S53 and S55 to S57 I read the Status, Dependencies, Database and API sections, and the criteria and activities wherever a check led there. I also read OPEN-QUESTIONS Parts A, C and F; plan-amendments PA-23 to PA-27; the gate structure of FIELD-VERIFICATION; sync-protocol sections 2 to 6; and parts of security and data-model.

Scripts run (scratch copies only):
- **Dependency graph** (deps.py): 57 stages, no forward edges, nothing depends on S32. 104 edges are redundant (also reachable through other edges), which does no harm.
- **Earlier stages named but not depended on** (refs.py): these are only out-of-scope pointers, inputs, and one backward hand-off (S50 to S46, finding 17).
- **Forward references** in the working sections of S01 to S31 (fwd.py): all are hand-offs, except S10's criterion (finding 14).
- **check_stages.py**: 0 problems; A/F/X criteria 808/123/92.
- **gen_field_verification.py**, run in a scratch copy: output identical to the committed file.
- **build_codes.py** and `--ids`: exit 0, 67 codes.
- **Rows per gate in FIELD-VERIFICATION**: G1 holds only S01 to S31. G2 holds S32 to S54. G3 holds the iPhone rows of S04, S05, S06, S29 and S41, plus S55 to S57.

## Findings

| ID | Sev | F/O | Where | Finding | Fix and its home |
|---|---|---|---|---|---|
| AUD3-R3-01 | 2 | Fact | S40 activity 10; S28 API, `GET /v1/records/{id}` | S40 first says S28's full-record route refuses `verification`, then says `?task=verification:<id>` "reads the same task" through it. If built, a verifier gets the full named record. Part 13 allows only the head's name, the village and Call. | S40: delete the closing sentence. S28's refusal stands. |
| AUD3-R3-02 | 2 | Fact | S49 criterion line 190; S48 criteria; S51 row 12 | The S48/S51 reclassification was not carried into S49. S49 still has an [A] criterion: export and verify on `analytics-30l` "on S48's recorded hardware". S48 and S51 now class that same full-size run as [X], with stand-ins. S49 cannot reach TESTED on the standard runner. | S49: make it [X] with S48's `analytics-1l` stand-in wording. |
| AUD3-R3-03 | 2 | Fact | ROADMAP lines 31 and 54; FV-S43-02, -03, -04; FV-S54-03 | Some G2 rows can only pass if later-stage work reaches real members before G2 is signed: the Phase 4 build to pilot leaders; the committee reviewing pilot data in the app on live; a non-pilot member signing in from Play. ROADMAP allows that only as an owner exception recorded in plan-amendments, and none exists. The master plan's Stage 4 "Before moving on" requires the committee review. So G2 cannot open as written. | Add a plan-amendments row for the owner's review that allows the Phase 4 build to reach the pilot group and the committee reviewers before G2, or reword ROADMAP line 54. FV-S54-03 should say who that member is. |
| AUD3-R3-04 | 2 | Opinion | S21 C28 / FV-S21-08 (G1) | Asks for VoiceOver "on the iPhone simulator". As far as I know the simulator has no VoiceOver, only Accessibility Inspector. If so, this G1 row can never pass. | Move the iPhone half to S57's G3 VoiceOver row, or reword it to Accessibility Inspector. |
| AUD3-R3-05 | 3 | Fact | S06 Save; S07; S11 activity 6; S12 activity 9; S13; S15 | The `save(draftId, finalAnswers)` contract is incomplete. S06 reads "persons" from the draft but builds the bytes from finalAnswers, while S11's finalAnswers also normalises member answers and drops hidden ones. No stage says how `consent` (from S12 on) and `location` (S07's `rule_off`, S15) reach Save. S06 writes an asked-but-unanswered question as `null`; S11 and sync-protocol section 2 say "present and empty". | S06: add one table listing each byte key and its source (draft, store, or finalAnswers), and state `null`. |
| AUD3-R3-06 | 3 | Fact | S22 "The check", step 7; S19 API "Repeats"; S24 failure row | S22 checks the step-up proof before the handler runs. S19 says a repeat of a completed action returns the first answer without a proof, and that the challenge is used up inside the action's own transaction. Built literally, a resend after a lost reply to Invite gets `step_up_replayed`. | S22 step 7: the repeat-key lookup comes first, as S19 says. |
| AUD3-R3-07 | 3 | Fact | S20 criterion line 160 and FV-S20-02; S21 C16 | These checks need the screen-protection flag set on real-mode Review. PA-26 and S19 turn protection off in preview and development builds, and S20 and S21 run on preview. They fail as written, or tempt an agent to switch protection on in preview, which would black out the screenshot matrix. | Say "production-variant build", as S19 and FV-S19-03 do. |
| AUD3-R3-08 | 3 | Fact | S16 activity 1 and criterion 1 | S16 says no move can rest on an unsigned server statement, and its criterion says every server-driven move with unsigned evidence is refused. But Held→Received (`status_verified`) and the trim timing (`server_time`) both come from the unsigned check-in answer (sync-protocol section 3; S17 activity 9). The criterion cannot pass as written. | S16: name these exceptions; test the refusal on the other server-driven moves. |
| AUD3-R3-09 | 3 | Fact | S17 `checkin.store_events`; S06 activity 4a; S20 criterion line 157 | S17's fields `set_aside_files` and `key_missing_events` do not match S06's event kinds `key_absent` and `file_unreadable`. Under OQ-28 answer A, a damaged file has no slot to be reported in. The name "set aside" presumes answer B. | Name the field by S06's kinds, so it holds under either answer. |
| AUD3-R3-10 | 3 | Fact | S06 activity 9; S16 activity 9; S18 | No stage says who keeps the device index's per-member count of records without a receipt current at Save, at receipt storage, or when a resend moves a record back to Saved. S16 updates it only after sending another member's records. S18 shows this count to a second member. | S06: state who updates the count and when. |
| AUD3-R3-11 | 3 | Fact | S06 Tests "Reference counter"; criteria | The rule that the household reference never repeats is part of what both OQ-28 answers share. Its crash-after-reservation test has no acceptance criterion; criterion 203 covers only a clean run. | Add an [A] criterion. |
| AUD3-R3-12 | 3 | Fact | S30 criterion line 200 | Says "the 11 inputs for G1". FIELD-VERIFICATION has 12, because 33ca454 added IN-G1-12. This is a new inconsistency from the fixes. | Change S30 to say 12. |
| AUD3-R3-13 | 3 | Fact | S31 criterion line 186 | Requires each Stage 3 code to have a delivering stage that is TESTED. EN7's only delivering stage is S31 itself, which cannot be TESTED while this criterion is open. | Exempt S31, or check the other delivering stages only. |
| AUD3-R3-14 | 3 | Fact | S10 criterion line 202 | Requires an unknown form version to "raise the technical team's alert". No alert exists before S30. At S10 the only signal is S08's `sync.unreadable` audit entry. | Say "writes `sync.unreadable`, which S30 alerts on". |
| AUD3-R3-15 | 3 | Fact | S04 line 207; S09 lines 13, 58, 146, 173, 175, 203; FV-S04-01 | These cite master-plan lines 1476 to 1482. Commit dbb4b03 inserted a 2-line pointer at the top of the plan, so "Accepted when" is now line 1483 and "Before moving on" is 1484. S09's record of "lines 1478 to 1482" would skip both. | Cite them as "Part 18, Stage 1, Accepted when", per the planning-docs rule. |
| AUD3-R3-16 | 3 | Fact | OPEN-QUESTIONS Part A row 6; S38 Open decisions; S38 Status | Part A says OQ-29 is needed before S38 starts, and CLAUDE.md tells an agent to stop for any Part A decision. S38's own row says the stage builds answer corrections only until OQ-29 is answered. S38's Status (unlike S06's) does not say which applies. A fresh agent cannot tell whether to stop at S38. | S38 Status: state whether it waits or proceeds, without choosing an answer to OQ-29. |
| AUD3-R3-17 | 3 | Fact | S46 line 117; S50 lines 118 and 198 | S46 says Help shows the leader's name and number; S50 says Help shows neither. S50 also hands its "Who to ask" line to S46, an earlier stage that does not depend on S50. | S46: point to Profile's "Your leaders" (S25); drop the backward hand-off. |
| AUD3-R3-18 | 3 | Opinion | S44 line 192; S49 line 189 | Both [A] criteria need "3 consecutive nights" of real time, which puts calendar waits on the critical path. S03 shows how to avoid this: start the scheduled workflow by hand. | Use S03's pattern. |
| AUD3-R3-19 | 4 | Fact | S09 activity 3; sync-protocol section 5 | S09 says the receipt's epoch must be "not below the phone's". Section 5 says it must be "the phone's, or older with the floor rule". A newer-epoch receipt passes one rule and fails the other. Harmless either way, but the texts disagree. | Align S09 with section 5. |
| AUD3-R3-20 | 4 | Fact | S02 Documentation updates; S19 Inputs; PA-24; S13 activity 11 | Four stale or miscounted texts: S02 says data-model section 2 lacks `audit_checkpoint`, which it now lists. S19 says screen capture is likely missing from S01's library list; S01 already installs `expo-screen-capture`. PA-24 says "38 edges" but lists 37 (FIX-TRACKER K2 says 36). S13's activity 11 is named "Server columns", but its progress line says "server check of the consent record". | Correct each. |

## Could not check

- Whether the iPhone simulator can run VoiceOver (finding 4 rests on this).
- Whether a large CI runner will be available.
- S34–S42, S44–S53 and S55–S57 were read only where a check led, not end to end.
- The 109 findings one by one, which belongs to the other reviewers.
- Architecture text beyond the sections named above.

## Verdict

1. **The fixes in my area mostly hold.** These interfaces agree across stages: S13↔S06↔S08 on consent; S27↔S33 on the bulk cap; S28↔S37/S38 on the task registry; S37's backfill with S38, S40 and S43; S39's marker with S43; S29's eleven release checks; the S05/S41 row split; S55/S56 with the export map. The exceptions are findings 1, 2, 5 and 6.
2. **Some new inconsistencies were introduced.** Findings 2, 3, 7, 9 and 12 trace to the S48/S51 reclassification, the PA-23 gate rule, PA-26 and IN-G1-12.
3. **The graph is consistent.** G1 holds only S01–S31 rows and is reachable, except for finding 4. G2 needs finding 3 resolved first.
4. **The order of work is intact.** A fresh agent can build S01–S31 in order. Nothing before the pilot waits on a later stage or a field result, and the only owner wait is OQ-28 on S06, as Part F describes. But until fixed, findings 7, 12, 13 and 14 each stop a stage reaching TESTED, and findings 5, 6 and 10 risk a wrong build. For early release, the critical path runs through OQ-28 (Part F offers a way to avoid that wait), then OQ-29 at S38 (finding 16), then the night waits of finding 18.
5. **Committed and clean** at 3ec8f09.

No severity 1 found.
