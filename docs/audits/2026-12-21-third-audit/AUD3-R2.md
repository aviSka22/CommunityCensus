# AUD3-R2. Third audit: the governing documents as one consistent set

Reviewer AUD3-R2, read-only, on head 118075f. Kept as written; the fixes are recorded in [README](README.md).

The governing documents were checked at 118075f. The only later commit, 3ec8f09, changes audit-folder files and nothing else.

## Scope reviewed
- **Read in full:** CLAUDE.md, ROADMAP, OPEN-QUESTIONS, plan-amendments, FIELD-VERIFICATION, all 11 rules files and all 9 architecture documents. Also the decisions README, ADR-0002, 0011, 0012, 0018, 0022, 0024, 0029 and 0034 (0026 and 0032 in part), the stages README, the after-first-release outline, and TRACEABILITY's header and sections 5, 7, 8 and 9.
- **Sampled for gates, PA-23 to PA-27 and OQ-28/29:** S03, S06, S16, S17, S19, S20, S21, S25, S29, S30, S38, S39, S40, S41, S43, S44, S53, S56, S57. Also master plan Part 16 and Stages 2, 4 and 6, AUD-D, and FIX-TRACKER.
- **Supplied tools:**
  - check_stages.py: `57 of 57; A 808, F 123, X 92; problems: 0`.
  - build_codes.py: stderr `codes: 67; with no stage: 0 []`, exit 0.
  - build_codes.py `--ids`: no stderr, exit 0.
  - Both outputs equal TRACEABILITY sections 1 and 8.
- **My scripts** (in /tmp/claude-0/s/352234567566/scratchpad/aud3/):
  - fvcheck.py: 215 rows, exactly one per [F]/[X] criterion, with the same class and text. None missing, none extra. G1 has 88, G2 107, G3 20; the header counts are right, and the register is identical to its generator's output.
  - citecheck.py: all 868 criterion citations in TRACEABILITY resolve, with the right class.
  - edges.py: 37 edges added since 551b43b. None removed, none forward, none to S32.
  - r2_links.py: 1,421 relative links, 0 broken, 0 bad anchors.
- **Found consistent:**
  - The gate rule reads the same in ROADMAP, PA-23, ADR-0018, test-strategy s5 and the register's header.
  - PA-25 is reflected in sync-protocol s3, s4, s5, s10 and s13, ADR-0022, the offline-sync rule and S17.
  - PA-26 is reflected in security s5, data-model s8, screen-map, system-overview s2, release-and-operations s2 and s5, design-system s6 and s10, test-strategy s2 and ui-i18n.
  - PA-27 is reflected everywhere.
  - OQ-28 reads the same in its 7 stage files, sync-protocol, security, ADR-0024 and offline-sync.
  - OQ-30 to OQ-34 are cited where they apply.
  - Status words are defined only in ROADMAP.
  - Size limits hold (sync-protocol is 223 lines against "about 200").
- **FIX-TRACKER:** 106 Fixed, 2 Pending on OQ-29, and 1 Open (AUD-D-06, PROGRESS, rewritten after this audit).

## Findings

| ID | Sev | F/O | Where | Finding | Fix and home |
|---|---|---|---|---|---|
| AUD3-R2-01 | 2 | Fact | ROADMAP "Release gates" (sentence added in 16f374a); FV-S43-02/03/04, FV-S37-02, FV-S40-01 (G2); FV-S57-04 (G3) | The new sentence makes any release of a later stage's work to real members before its gate an owner exception, recorded as a plan-amendments row. G2's own rows require such releases: the Phase 4 build on the closed track for pilot leaders, and leaders using Phase 4 screens on live (the plan's Stage 4: "the committee's own people review the pilot data in the app"). G3 needs 1.1.0 (S55, S56) in production before sign-off. No such row exists. FV-S55-02 and FV-S56-01 name no environment; done on live, FV-S56-01 would add a question and a core change to the frozen form. | ROADMAP: name these as planned pre-sign-off releases that the gate's rows measure, separate from exceptions. S55 and S56 criteria: say they run on test. |
| AUD3-R2-02 | 2 | Fact (texts); Opinion (stall) | OPEN-QUESTIONS Part A row 6 and Part F "When it is needed"; S38 Out of scope and Open decisions | Part A says OQ-29 is needed before S38 starts. Under ADR-0019 that makes S38 BLOCKED, and S39 to S57 behind it. S38 says that until it is answered it builds answer corrections only, so it may start. Unlike OQ-28, no text says which holds, or where options B and C are built if the answer comes after S38 is TESTED. "At the latest G2" has no IN-G2 row. | Part A row 6 and Part F: state what happens at S38 without an answer, as owner options, not decided. Add an IN-G2 row for OQ-29. |
| AUD3-R2-03 | 3 | Fact | Part F OQ-29: "Why it matters" and the options table; sync-protocol s8; S17 activity 11 | The brief says the record "trims" under B, and implies an answers-only change trims once corrected. sync-protocol s8 and S17 never trim a `change_not_sent` record, even after the correction, under any option. The owner is shown a difference that does not exist. | Part F: under every option the record stays on the phone unless a flag-clearing rule is added. List that rule as a design point. |
| AUD3-R2-04 | 3 | Fact | FV-S39-02 (under G2); IN-G1-02; S30 inputs; S39 Handoff; TRACEABILITY s7 (D3 row) | The row says the lawyer's view on erasure and on who may ask for a family "is recorded before G1", and S30, S39 and TRACEABILITY also say G1. The generator matches only "Gate Gn" or "Gn)", so the row went to G2. IN-G1-02 covers only consent, children and the notice, so G1 can open without it. | S39 criterion: "Gate G1.", then regenerate, or widen IN-G1-02. Make the generator honour every gate a criterion names. |
| AUD3-R2-05 | 3 | Fact | FV-S21-08 (G1); S21 C28 | The row asks that "VoiceOver does the same on the iPhone simulator". VoiceOver does not run in the iOS Simulator, so this G1 row cannot pass and G1 cannot open as written. VoiceOver on a real iPhone is already FV-S57-06 under G3 (PA-23). | S21 C28: drop the clause or use Accessibility Inspector, and point to S57. |
| AUD3-R2-06 | 3 | Fact | FV-S29-04, FV-S29-05 (G1); OQ-27; S53 inputs | Both rows need the hosted update service with the real key, and that needs the paid tier the owner may decline (OQ-27). Unlike FV-S31-02, neither has an "or recorded that…" clause. S53 places the same service at G2. The build and update service account is in no gate's inputs. | S29 criteria: add "or it is recorded that the tier is not taken (OQ-27)". Align S53. Add the account to Part D and the G1 inputs. |
| AUD3-R2-07 | 3 | Fact | release-and-operations s7 item 3; S44 inputs; PA-23; FV-S44-01; S03 Out of scope | The architecture promises write-once copies "for 90 days from the first real data" (the pilot), and S44's inputs want the locked account at G1. PA-23, FV-S44-01 (G2) and S03 put the lock after the pilot. This protects real pilot backups, and the two texts disagree on whether it exists then. | release-and-operations s7 and S44 inputs: say what protects copies before S44, per PA-23. |
| AUD3-R2-08 | 3 | Fact | PA-23 (closing sentences); OPEN-QUESTIONS Part A defaults table; TRACEABILITY s9 | PA-23 leaves two choices to the owner: the write-once lock before the pilot, and the device set at G2. Neither is in OPEN-QUESTIONS. The defaults table lists OQ-30, OQ-32 and OQ-34 but not OQ-31 (which narrows Part 21, failure 13) or OQ-33, yet TRACEABILITY s9 says "five defaults recorded for review". | Add all four to Part A's defaults table. |
| AUD3-R2-09 | 3 | Fact | ROADMAP G3 row and "If the whole state must open sooner"; S57 activity 12, failure table, FV-S57-09 and D8 row | G3 opens only when every row under it has passed, iPhone rows included. S57 (Part 18, D8) lets Android open the state alone on "the owners' note" if Apple is late. ROADMAP needs a plan-amendments row to defer iPhone, and nothing says what happens to the G3 iPhone rows. | ROADMAP: the plan-amendments row that defers S57's iPhone part moves its rows to a later gate. S57 cites it. |
| AUD3-R2-10 | 3 | Fact | system-overview s6 (line 79); ADR-0034 line 14; S41 | The architecture says a push registration "is deleted". ADR-0034 (changed on 2026-12-20) and S41 blank the token and keep the row. The application login cannot delete rows, so code that follows the architecture text fails. | Correct system-overview s6. |
| AUD3-R2-11 | 3 | Fact | ADR-0011 line 12; ADR-0024 line 10; ADR-0032 line 11; mobile-app.md "Navigation"; server-api.md "Interface rules" | PA-26 was not carried into these. ADR-0011 and ADR-0024 have no practice-file exception. ADR-0011 also states OQ-28's option B ("set aside and kept") with no OQ-28 note, and it is on S06's Read first list. ADR-0032 and mobile-app.md give the gate order without the onboarding deferral. server-api.md still has the server send "a sentence … in Kannada and English", not a code with parameters worded on the phone. | Dated change lines in the ADRs (as ADR-0034 has); one line in each rules file. |
| AUD3-R2-12 | 3 | Fact | tests-ci.md `paths:`; S01, S04, S52 and S57 Files; ADR-0002 | tests-ci loads for `apps/mobile/.maestro/**`, but the stages put Maestro flows in `apps/mobile/e2e/`, so it never loads there. ADR-0002's "layout as the 57 stage files use it" omits `e2e/`, `src/dev/`, `src/navigation/`, `eslint/` and `server/openapi/`. S29 uses `server/app/ops/` where ADR-0002 has `core/ops`. ADR-0002 cites a stage heading, "Areas and files touched", that does not exist. | ADR-0002 and the tests-ci paths, in one commit. |
| AUD3-R2-13 | 3 | Fact | FV-S20-02 (S20's last [F]); FV-S19-03; security s5 | The row names no build. Under PA-26 a preview build has protection off, so "Review … refused or blank" fails there. FV-S19-03 names the production variant. | S20 criterion: say "with a production-variant build". |
| AUD3-R2-14 | 3 | Fact | Part F OQ-28 "When it is needed"; ROADMAP BLOCKED; ADR-0019 | It says S06 "stays IN PROGRESS" while it waits, but ROADMAP and ADR-0019 make that BLOCKED. The "third way" "creates nothing that would need undoing", yet a later answer B reopens S16 and S17 after they are TESTED (Part F's own list), and no G1 row would track the final answer. | Correct the Part F wording. Add an IN-G1 row if the third way is chosen. |
| AUD3-R2-15 | 4 | Fact | PA-24; TRACEABILITY s5, s9 and its last line; ADR-0026 line 19; sync-protocol s4 step 2; decisions README line 9 | The edge count is 38 in PA-24 and s5 and 36 in s9; 37 were added, which is also how many PA-24 lists. ADR-0026 still says 35 matrix rows (PA-21: 34). TRACEABILITY points to a "section 10" that does not exist. "with its ledger entry and receipt that" is garbled. ADRs were changed in place although the README says a new record replaces an old one. | Fix the counts and the sentence; write or remove section 10; let the README allow dated change lines that cite a plan-amendments row. |

## Could not check
- Whether the owner intends the pre-sign-off releases in R2-01; that is his call.
- The Simulator fact in R2-05 rests on Apple's developer forum and accessibility mailing list. One third-party guide disagrees, and I did not test it on a Mac. Sources: [Apple Developer Forums](https://developer.apple.com/forums/thread/83458), [accessibility-dev list](https://lists.apple.com/archives/accessibility-dev/2016/Aug/msg00015.html).
- Whether Expo still charges for signed updates (OQ-27).
- Stage files beyond the sections sampled. PROGRESS and RESUME were excluded by the brief.

## Verdict
1. **All 109 addressed or awaiting the owner:** met. 106 are fixed, 2 wait on OQ-29, and 1 (PROGRESS) is rewritten after this audit by design.
2. **No new inconsistencies:** not met. 16f374a's exception sentence (R2-01), ADR-0034's change without system-overview (R2-10), and the counts (R2-15) are new.
3. **Stages, gates, criteria, dependencies consistent:** partly met.
   - Dependencies are sound: 0 check problems, 37 edges, no forward edges, no cycle.
   - Each criterion has exactly one row, and the gate rule reads the same in every document.
   - G1 has one row that cannot pass (R2-05), one row placed under the wrong gate (R2-04) and one that depends on an owner cost choice (R2-06).
   - G2 depends on releases the gate rule forbids (R2-01), and G3's "Android alone" path is undefined (R2-09).
4. **Sequence and early release:** the order of work is unchanged, and Phase 4 follows S31. There are two owner-dependent stall points: S06 (documented) and S38 (ambiguous, R2-02). Met once R2-02 is clarified.
5. **Documented and committed:** largely met. The registers regenerate identically, apart from R2-15.

No severity 1 finding. The plan is close to one consistent, executable system. R2-01 and R2-02 should be fixed before this audit is declared complete, and R2-03 to R2-07 before G1. Nothing from memory was used.
