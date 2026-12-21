# AUD3-R1. Third audit: the 109 findings, checked against the documents

Reviewer AUD3-R1, read-only, on head 118075f. Kept as written; the fixes are recorded in [README](README.md).

## Scope reviewed

**Read in full:** the five reports, writer-points.md and FIX-TRACKER.md. Then, for every finding, each place it named, in the documents as they stand now:
- ROADMAP, plan-amendments, OPEN-QUESTIONS (Parts A, C, D and F), FIELD-VERIFICATION and TRACEABILITY.
- Architecture: sync-protocol, security sections 4 to 6, data-model, design-system, release-and-operations and test-strategy.
- The rules files.
- ADR-0002, 0011, 0012, 0018, 0022, 0024, 0029 and 0034.
- The named sections of S02 to S57. S06, S13 and S32 I read in full.

Stage text that no finding names was searched, not read.

**Scripts** (scratch folder only; `git status` was clean before and after, head 118075f):
- `check_stages.py` reports 0 problems (A 808, F 123, X 92). `build_codes.py` and `--ids` exit 0, and their output equals TRACEABILITY sections 1 and 8.
- `gen_field_verification.py`, run on a `git archive` copy, reproduces FIELD-VERIFICATION exactly.
- All 950 stage-criterion citations in TRACEABILITY exist, with the class they cite.
- ROADMAP dependencies: 175 edges; 37 added since 551b43b and none removed. No edge points forward, and no stage depends on S32. Every "Earlier stages" section names all of its ROADMAP dependencies and no earlier stage that is not an ancestor. Stage order and titles, master-plan.md and data/boundaries are unchanged since 551b43b.
- FIELD-VERIFICATION placement: G1 holds only S01 to S31 rows; G2 only S32 to S54; G3 holds the iPhone rows plus S55 to S57. Each row's own text was compared with the gate it sits under. One mismatch (R1-03).
- Tables created in stage "Database changes" sections were checked against data-model section 2.
- All 15 commit hashes in the tracker exist, and each touches the files its findings name.

## Verification table

| ID | Verdict | Evidence |
| --- | --- | --- |
| A-01 | Resolved | S32 rows are in G2's "pilot's results" block; the generator matches; G2 needs S32 ACCEPTED |
| B1-01 | Resolved | S13 activity 5, test and [A] use S06's `consent{at, notice_version}` plus coded answers |
| B1-02 | Resolved | S29 activity 5 has the four checks plus screen protection; 11 bad fixtures; S29 depends on S26 |
| B1-03 | Resolved | ACCEPTED happens at the gate of each row; FV-S04-04, S05-03 and S06-03 are under G3; S32's input row matches |
| B1-04 | Owner | S06 is split into 4a and 4b; S07 to S57 still wait for OQ-28 (R1-01) |
| B2-01 | Resolved | S33 and S34 depend on S31 |
| B2-02 | Resolved | S38 and S39 gain S34 and S37; "if absent, create it" is gone |
| B2-03 | Resolved | S40 gains S35, S38 and S39; the hedge is gone |
| B2-04 | Resolved | S45 gains S44 |
| B2-05 | Resolved | S51 gains S45 |
| B2-06 | Resolved | Test kind's core variant in S33; the real case is in S56 |
| B2-07 | Resolved | This call plus the window, through S27's function; 15-then-6 is in the test and the [A] |
| B2-08 | Resolved | 19 full-size rows are [X] at G2 with stand-ins; limits unchanged (see R1-07) |
| B2-09 | Owner | S38 points to OQ-29; the Part F brief is written |
| C-01 | Resolved | PA-25; sync-protocol sections 3, 5, 10 and 13; ADR-0022; S17 activities 10 and 12, test and [A] |
| C-02 | Owner | OQ-29 options A to C; S34, S38, S40, S50 and sync-protocol section 8 stay neutral |
| C-03 | Resolved | S44 and S46 rows are at G2; S31 part F gives a restore target and migration rehearsal by hand |
| C-04 | Partly | Build constant in S19, S29, security and design-system; not carried into S20, S21 or S50 (R1-02) |
| C-05 | Resolved | Both consequences are in OQ-28; the counter is reserved in the device index |
| D-01 | Resolved | As A-01 |
| D-02 | Resolved | The five rows are at G2 and name their counterparts FV-S03-03, FV-S03-04, FV-S30-05 and FV-S31-05 |
| D-03 | Partly | The named rows are fixed, but FV-S39-02 is not (R1-03) |
| A-02 | Resolved | The three rows point to inputs, OQ-28 and PA-27 |
| A-03 | Resolved | Part D, IN-G1-11, IN-G2-10, S32, S50 and S54 line 17 |
| A-04 | Resolved | PA-27, cited in Parts 6, 7 and 12 |
| A-05 | Resolved | OQ-31; failure 13 cites it |
| A-06 | Resolved | S32 input, IN-G1-12, IN-G2-08, OQ-17 |
| A-07 | Resolved | S13 new [A] and data-dictionary line |
| A-08 | Resolved | S27 [A]14 and [A]15; PE5 cites them |
| A-09 | Resolved | S05 [A]15, S16 [A]16 |
| A-10 | Resolved | S57 [F]22; the timing rows list the stages |
| A-11 | Resolved | OQ-32; security section 6 cites it |
| A-12 | Resolved | OQ-33; C01 bullet |
| B1-05 | Resolved | Edges added; S17 and S20 wording corrected |
| B1-06 | Resolved | `save(draftId, finalAnswers)` in S06, S11 and S12 |
| B1-07 | Resolved | S13 names `position` and reuses S06's time columns |
| B1-08 | Resolved | `comparison_key` removed; database rule |
| B1-09 | Resolved | `study_class` in S06, S08, S10 and S11 |
| B1-10 | Resolved | S02: no area foreign key |
| B1-11 | Resolved | security section 5, data-model section 8, the rule (leftovers in R1-05) |
| B1-12 | Resolved | screen-map, system-overview, S25 activity 8 |
| B1-13 | Resolved | S30 uses `own_data.use` |
| B1-14 | Resolved | UPDATE grants stated in all 7 stages |
| B1-15 | Resolved | S24 checks "unfrozen" |
| B1-16 | Resolved | S30: 60-day warning; S39 handoff; owner exception in ROADMAP |
| B1-17 | Resolved | 16 pairs throughout |
| B1-18 | Resolved | Retries at 1, 5, 30 and 60 minutes; 5 attempts |
| B2-10 | Resolved | Edges in ROADMAP |
| B2-11 | Resolved | `tools/fault-injection/recovery/` everywhere |
| B2-12 | Resolved | One tool, which S46 extends |
| B2-13 | Resolved | S37 to S40 name the register calls; S28 activity 4 |
| B2-14 | Resolved | S41 raises it once, key `form:<v>:published` |
| B2-15 | Resolved | phase-codes checks [A] only; FV-S57-11 at G3 |
| B2-16 | Resolved | S33 activity 3 fixes the order |
| B2-17 | Resolved | `area_id` set per kind; S37 review area |
| B2-18 | Resolved | Test policy; export kind names no action |
| B2-19 | Resolved | S38, S39 and S43 clean (S16 still has it: R1-11) |
| B2-20 | Resolved | S53 seed is neutral and cites OQ-28 |
| B2-21 | Resolved | S45 re-tests the alarm only |
| B2-22 | Resolved | Weekly check runs inside the nightly copy |
| B2-23 | Resolved | S32 appears only as an input |
| C-06 | Resolved | Edges in ROADMAP |
| C-07 | Resolved | `register.derive_backfill` in S37, S38, S40 and S43 |
| C-08 | Resolved | design-system section 6, S18 fixture and [A] |
| C-09 | Resolved | `sources.yaml`; S31 preflight [A] (gap in R1-12) |
| C-10 | Resolved | release-and-operations sections 2 and 5; ADR-0029 |
| C-11 | Resolved | S31 part B; 80-day rule in S32 and S46 |
| C-12 | Resolved | Provider checklist; S26 tests on API 24 |
| D-04 | Resolved | "Recorded passing result" |
| D-05 | Partly | PA-22 itself has no pointer (R1-04) |
| D-06 | Open | Excluded by the brief |
| D-07 | Resolved | ADR-0012 cites S48 |
| D-08 | Resolved | ADR-0002 change bullet; rules-file paths widened |
| D-09 | Resolved | Homes table; tests-ci links test-strategy section 6 |
| D-10 | Resolved | Google at G1 and Apple at G3 agree everywhere |
| D-11 | Resolved | One table of homes |
| D-12 | Resolved | S52 no longer reads SEC-report |
| D-13 | Resolved | Deferral is a plan-amendments row |
| A-13 | Resolved | Parts (a) to (g) all present (leftover in R1-13) |
| B1-19 to B1-26 | Resolved (8) | Database rule; no "(built)"; S12 names S13; S04 rule; `test_only`; route order; S07 `notice_version` 1; S29 reads `build-info.json` |
| B2-24 | Resolved | No phrasing that claims built work remains |
| B2-25 | Resolved | All four fixes present |
| B2-26 | Resolved | S33 and S45 criteria; tables listed |
| C-13 | Resolved | Screen-map "W"; sync-protocol section 8 |
| C-14 | Resolved | S55 and S56 export map entries; both depend on S49 |
| D-14 | Resolved | S32 Status |
| D-15 | Resolved | decisions README; OQ-09 |
| D-16 | Resolved | Size limits only in planning-docs |
| W-01 to W-05 | Resolved (5) | sync-protocol section 3; S45 keys; S23 frozen row; OQ-30; anchor check named in S17, S41 and S42 |
| W-06 | Partly | Two tables missing (R1-06) |
| W-07 to W-14 | Resolved (8) | OQ-23; sync-protocol section 4 step 2; OQ-34; S24; S08 `flags` and `at_home`; Part A table; S51 sentence; S44 step 11 |

**Totals:** Resolved 101; Partly 4; Owner 3; Open 1 (D-06).

## Findings

| ID | Sev | F/O | Where | Finding | Fix and its home |
| --- | --- | --- | --- | --- | --- |
| R1-01 | 3 | Fact | FIX-TRACKER B1-04; OPEN-QUESTIONS Part F, OQ-28 | The tracker says "Fixed", but S06 still cannot be TESTED until OQ-28 is answered, so S07 to S57 wait unless the owner takes the placeholder route. Part F also says S06 then "stays IN PROGRESS", whereas ROADMAP defines that situation as BLOCKED. | Tracker: "Pending Avin's decision (OQ-28); split done in a39318b". Part F: S06 becomes BLOCKED. List OQ-28 in PROGRESS. |
| R1-02 | 3 | Fact | S20 [A] (line 160) and [F] (FV-S20-02); S21 [A] C16; S50 [A] (line 167) | PA-26 turns screen protection off in development and preview builds. These four criteria still expect the secure flag "present" or "on" without naming the build, so they cannot pass on the default CI build. S19 says "production-variant build"; these do not. | Add "on a production-variant build" to each and regenerate FIELD-VERIFICATION. Homes: S20, S21, S50. |
| R1-03 | 3 | Fact | FV-S39-02 (filed under G2); S39 lines 52, 219, 241, 247; IN-G1-02; TRACEABILITY section 7, D3 row | S39 and TRACEABILITY need the lawyer's view on erasure by blanking "before G1". The row sits under G2, because the generator reads only "Gate Gn", and IN-G1-02 omits erasure. S39 line 52 also calls the row [X]; it is [F]. | Mark the criterion "Gate G1" and widen IN-G1-02, or restate the need as G2 everywhere. |
| R1-04 | 3 | Fact | plan-amendments PA-22 "Now"; ADR-0011 line 12 | Both still say an unreadable database "is set aside and kept", which is option B's wording, with no OQ-28 pointer. AUD-D-05 named PA-22; the pointer went into TRACEABILITY's PA-22 row instead. A PA row wins over the plan, so this reads as a decision. | Append "Whether collection continues in a fresh file is OQ-28 (owner decision)" to both. |
| R1-05 | 4 | Fact | PA-22; ADR-0024 Decision bullet 2; ADR-0011 | Each still says "nothing ever ... recreates a database", without PA-26's practice-file exception. | Add the exception, or a pointer to PA-26. |
| R1-06 | 4 | Fact | data-model.md section 2 | `expected_households` (S34) and `duplicate_scan_state` (S37) are missing, although W-06's fix claims every table. | Add both. |
| R1-07 | 3 | Opinion | PA-23 "Why"; FIX-TRACKER B2-08 | Choices the fixes leave to the owner are recorded only in PA-23 or the tracker, not in OPEN-QUESTIONS (the one home for open items): (1) the write-once lock before the pilot; (2) the device set at G2; (3) a paid large runner that would keep 19 rows [A]. On (3), the stage README says moving a criterion off [A] needs the owner's agreement. | Add all three to Part A's table of defaults the owner may wish to look at. |
| R1-08 | 3 | Opinion | OPEN-QUESTIONS Part A row 6; Part F, OQ-29; S38 Open decisions | "Needed before S38 starts" makes a session stop at S38. Nothing says whether S38, and S39 to S57 behind it, wait if no answer has come. OQ-28's brief does say this for S06. | State the sequencing consequence in Part F without choosing the answer, and ask the owner to confirm it. |
| R1-09 | 4 | Fact | PA-24; TRACEABILITY section 9; tracker K2 | Edge counts disagree: PA-24 says 38, TRACEABILITY 36, the tracker 36. The list and ROADMAP have 37. | Correct all three to 37. |
| R1-10 | 4 | Fact | TRACEABILITY section 9, last line | Points to "section 10", which does not exist. This is the same defect as AUD-A-02's missing "Gaps" section. | Write section 10, or remove the sentence for now. |
| R1-11 | 4 | Fact | S16 line 179 | "(only after the lead agrees...)" is left. It is the writer-process wording that the B2-19 fix removed from S17, S39 and S43. | Replace with "engineering default, recorded in Progress notes". |
| R1-12 | 4 | Fact | S10 [A] (line 198) | The live guard's criterion does not cover the unreviewed Kannada labels that activity 6 added (PA-26). | Extend the criterion and add a test row. |
| R1-13 | 4 | Fact | OPEN-QUESTIONS Part A row 3; Part B, D15 | D15 is shown as needed at G3 only, while IN-G2-08 and TRACEABILITY need a provisional closing date at G2. | Add "a provisional date at G2". |

## Could not check

- I ran no platform behaviour.
- I did not read the stage files end to end, so a contradiction inside text that no finding names could be missed.
- PROGRESS, RESUME and the pull request description were excluded by the brief.
- Whether the release job's tagged ARM builds carry the self-check screen that FV-S29-09 uses.

## Verdict

1. **All 109 findings addressed or awaiting the owner:** in substance, yes. 101 are resolved and 4 are partly resolved, with small leftovers (R1-02 to R1-04, R1-06). 3 honestly await the owner: B1-04 on OQ-28; B2-09 and C-02 on OQ-29. No document chooses either answer, except the ambiguous wording of PA-22 and ADR-0011 (R1-04). D-06 is open by design.
2. **No new inconsistencies or dependencies:** no cycles, forward edges or links to S32. A few new inconsistencies were introduced: R1-02, R1-07, R1-09 and R1-10.
3. **Stages, gates, criteria and dependencies consistent:** dependencies and the registers are consistent; the only gate mismatch is R1-03.
4. **Sequence and early release intact:** the order of stages and the master plan are unchanged. Phase 4 now starts after S31. G1 now needs the device set's Android phones, as the plan's Stage 2 requires. The critical path depends on the owner answering OQ-28 before S06 can be TESTED (R1-01), and possibly OQ-29 at S38 (R1-08).
5. **Documented and committed:** yes, apart from R1-01.

No severity 1 or 2 problem found.
