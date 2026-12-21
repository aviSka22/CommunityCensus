# AUD3-V. Read-only check of the third audit's fixes

Reviewer AUD3-V, read-only, on head 9490c06, given the four reports, the fix commits and a brief to find what the fixes broke. Kept as written; the fixes are recorded in [README](README.md).

Head is `9490c06`. The fix commits are d4eaa0d, a94a768, f6789d6 and 63c6a6f; 9490c06 adds only the README table. No file in the repository was changed. `git status` was clean before and after.

**Summary:** the third audit should not be closed yet. Of the 63 findings, 56 are resolved, 6 are partly resolved and 1 is deferred by design. The fixes are committed and the registers regenerate exactly. But I found two ways the documented restore rules can still lose a saved record (V-01 and V-02, severity 1). V-01 was introduced by the fixes themselves.

## Scope reviewed

**Read in full:**
- CLAUDE.md
- The four AUD3 reports, the reviewer brief and the README
- ROADMAP, OPEN-QUESTIONS (Parts A to F), plan-amendments (PA-22 to PA-27)
- sync-protocol, S17, PROGRESS
- The diffs of all five commits (`git diff 3ec8f09 HEAD`)

**Read in the parts the fixes touched:**
- Stages: S02, S04, S06, S09, S10, S12, S13, S16, S20 to S22, S27, S29 to S33, S38 to S40, S43, S44, S46, S49, S50, S53 to S57.
- Decision records ADR-0002, 0011, 0018, 0022, 0024, 0026, 0032, and the decisions README.
- The changed rules files; system-overview, release-and-operations, data-model, security section 5.
- FIELD-VERIFICATION: G1 in full; G2 and G3 by script and search.
- TRACEABILITY sections 5, 7 and 9; the FIX-TRACKER diff.
- Master plan Parts 7, 9, 16, 18 and 19.

**Greps:** every term in the brief.

**Supplied checks (task 6):**
- `check_stages.py`: `57 of 57; criteria A/F/X: {'A': 812, 'F': 124, 'X': 93}; problems: 0`.
- `build_codes.py`: exit 0; stderr `codes: 67; with no stage: 0 []`. Output equals TRACEABILITY section 1.
- `build_codes.py --ids`: exit 0, no stderr. Output equals section 8.
- `checkall.sh`:
  - The same three results.
  - Citations: 950 checked, 0 errors.
  - Dependencies: no forward edge, none to S32, no stage names a non-ancestor.
  - Links: 1,431 checked, 0 broken.
  - FIELD-VERIFICATION regenerated identically: F 124, X 93; G1 90, G2 94 plus 13 pilot rows, G3 20. `git diff` was empty, so no restore was needed.
  - Sizes: no hard limit broken. The largest stage is S22 at 285 lines. sync-protocol is 224 lines against "about 200". PROGRESS is 57.

**My own scripts** (in `/tmp/claude-0/s/325466068425/scratchpad/aud3v/`):
- The longest dependency chain is 23 stages to S31 and 38 to S54. PA-24's new sentence is correct.
- S06 has 51 descendants and S38 has 18, as Part A and Part F say.
- No FV row ID is cited outside the register and the audit reports.
- The gate of every row matches its text.
- A toy model of the documented restore rules (`/tmp/claude-0/s/325466068425/scratchpad/aud3v/model.py`):
  - R4-01's two-restores case now ends with the record sent again.
  - V-01 and V-02 below end with a record Secured while the server lacks it.

## Verification of the 63 findings

Totals: 56 Resolved, 6 Partly resolved, 1 Deferred by design.

| ID | Verdict | Evidence |
| --- | --- | --- |
| AUD3-R1-01 | Resolved | FIX-TRACKER B1-04 now reads "Pending Avin's decision (OQ-28)". Part F: "S06 is BLOCKED". PROGRESS already lists OQ-28. |
| AUD3-R1-02 | Resolved | S20 [A] and [F], S21 C16 and S50 [A] now say "production-variant build"; FV-S20-02 regenerated. |
| AUD3-R1-03 | Resolved | FV-S39-02 is under G1: the generator now reads "before Gn". S39's input row says [F]. IN-G1-02 is widened. |
| AUD3-R1-04 | Resolved | PA-22: "kept, never deleted. Whether collection then continues in a fresh file is OQ-28". ADR-0011 has a "Changed 2026-12-21" line. |
| AUD3-R1-05 | Resolved | PA-22, ADR-0024 bullet 2 and ADR-0011 carry the S20 practice-file exception. |
| AUD3-R1-06 | Resolved | data-model section 2 lists `expected_households` and `duplicate_scan_state`. |
| AUD3-R1-07 | Resolved | Part A defaults now include the lock before the pilot, the device set, and the 20 [X] checks with the paid runner. |
| AUD3-R1-08 | Resolved | Part F, OQ-29 "When it is needed": S38 BLOCKED unless the owner lets it go ahead; IN-G2-11. |
| AUD3-R1-09 | Resolved | "37" in PA-24, TRACEABILITY sections 5 and 9, and FIX-TRACKER K2's total. K2's own list is incomplete (V-15). |
| AUD3-R1-10 | Deferred by design | TRACEABILITY has sections 1 to 9 only. Section 9 still ends "recorded in section 10". |
| AUD3-R1-11 | Resolved | S16 documentation updates: "an engineering default, recorded in Progress notes". |
| AUD3-R1-12 | Resolved | S10 [A] covers "an unreviewed Kannada question, option or sub-community label … (3 of 3 cases)", with a "Live guards" test row. |
| AUD3-R1-13 | Resolved | Part A row 3 and Part B D15: "A provisional closing date at G2 (IN-G2-08)". |
| AUD3-R2-01 | Resolved | ROADMAP: "A gate lets new people in, by invitation … Later work reaches people already let in". Matching text in PA-23 and ADR-0018; FV-S54-03, FV-S55-02 and FV-S56-01 follow. One leftover wording: V-08. |
| AUD3-R2-02 | Resolved | Part A row 6, Part F, S38 Status and Open decisions; IN-G2-11. |
| AUD3-R2-03 | Resolved | Part F: "Under every option such a record stays on the phone and never trims … unless a rule is added". New options-table row. |
| AUD3-R2-04 | Resolved | As R1-03. |
| AUD3-R2-05 | Resolved | S21 C28: Accessibility Inspector on the simulator; "VoiceOver … is checked by ear on a real iPhone in S57". |
| AUD3-R2-06 | Resolved | FV-S29-04 and -05: "or it is recorded that … (OQ-27)". S53 [X] aligned. Part D row and IN-G1-13 added. |
| AUD3-R2-07 | Resolved | release-and-operations section 7 item 3: "The lock is set from S44 … during the pilot … verified by read-back". S44 input row and the ops rule agree. |
| AUD3-R2-08 | Resolved | Part A defaults add OQ-31, OQ-33, the lock and the device set. |
| AUD3-R2-09 | Resolved | ROADMAP "If Apple is late at G3 … a row in plan-amendments deferring S57's iPhone part". S57 activity 12 and FV-S57-09 follow. |
| AUD3-R2-10 | Resolved | system-overview section 6: "its token is blanked and the row is kept". |
| AUD3-R2-11 | Resolved | "Changed" lines in ADR-0011, 0024 and 0032; mobile-app "Navigation"; server-api "Errors carry a code and parameters". |
| AUD3-R2-12 | Resolved | tests-ci paths `apps/mobile/e2e/**`; ADR-0002 Changed line and "Files and modules"; S29 uses `server/app/core/ops/`. |
| AUD3-R2-13 | Resolved | FV-S20-02 now says "with a production-variant build". |
| AUD3-R2-14 | Resolved | Part F: S06 BLOCKED; "If it is B, the work listed under B … must be TESTED before G1"; IN-G1-14. |
| AUD3-R2-15 | Resolved, except section 10 (Deferred by design) | Counts now 37; ADR-0026 "34 action rows"; sync-protocol section 4 step 2 "and answer with its receipt"; decisions README allows the dated exception. Section 10 is still absent. |
| AUD3-R3-01 | Resolved | S40 activity 10: "no route returns the full record for a `verification` task". S28 refuses it. |
| AUD3-R3-02 | Resolved | S49 [X] with `analytics-1l` as stand-in, Gate G2 (FV-S49-04). |
| AUD3-R3-03 | Resolved | ROADMAP gate paragraph and PA-23. FV-S54-03 says who installs: "(a committee reviewer)". |
| AUD3-R3-04 | Resolved | As R2-05. |
| AUD3-R3-05 | Resolved | S06 "Where each key comes from at Save" (store, draft, finalAnswers), and unanswered "written as `null`". |
| AUD3-R3-06 | Resolved | S22 step 7: "first the repeat key is looked up … otherwise the proof". |
| AUD3-R3-07 | Resolved | As R1-02. |
| AUD3-R3-08 | Resolved | sync-protocol section 3: "Two things rest on the unsigned check-in answer". S16 activity 1 and its [A] name both. |
| AUD3-R3-09 | Partly | S17 `store_events` now uses `key_absent` and `file_unreadable`. But S20 [A] still says "reports no set-aside file", and S06's Out of scope still says "set-aside files at check-in" (V-10). |
| AUD3-R3-10 | Resolved | S06 activity 9: "The count is a cache: the record store rewrites it after every commit that moves a record into or out of Saved". |
| AUD3-R3-11 | Resolved | S06 [A] 23: "Reference counter: after a crash between the reservation and Save". |
| AUD3-R3-12 | Partly | S30 now counts from Part D, but writes "(13 today)". There are already 14 IN-G1 rows and 14 Part D inputs at G1 (V-11). |
| AUD3-R3-13 | Resolved | S31 [A]: "other than S31 … or, where S31 delivers it alone (EN7)". |
| AUD3-R3-14 | Resolved | S10 [A]: "writes S08's `sync.unreadable` audit entry, on which S30 raises the … alert". |
| AUD3-R3-15 | Resolved | S04 and S09 cite "Part 18, Stage 1" by name. No master-plan line numbers remain in docs. |
| AUD3-R3-16 | Resolved | S38 Status has the OQ-29 and BLOCKED paragraph. |
| AUD3-R3-17 | Resolved | S46 points to Profile's "Your leaders" (S25). S50's handoff to S46 is gone. |
| AUD3-R3-18 | Resolved | S44 and S49 [A]: "started by hand three times in a row … (as S03 …)". |
| AUD3-R3-19 | Resolved | S09 activity 3: "`ledger_epoch` is the phone's (S17 adds the floor rule …)". |
| AUD3-R3-20 | Resolved | S02 "confirm that the Operations group lists `audit_checkpoint`"; S19 input row; PA-24 "37"; S13 progress "11 Server columns". |
| AUD3-R4-01 | Resolved (its case) | Every instruction above the phone's epoch is sent, oldest first, one epoch at a time: sync-protocol sections 4, 5, 10; S17 activities 9 and 12; test `two-restores-offline`. The model confirms it. Other loss paths remain: V-01, V-02. |
| AUD3-R4-02 | Resolved | S17 activity 5: "the floor is the restored head's last number … never typed"; test `floor-is-head`. Its wording "read in that transaction" feeds V-01. |
| AUD3-R4-03 | Partly | `reapply_erasure_list` now re-applies `household.erased`, and S44 step 8 and the tests check status and counts. But in the documented reopen order these new ledger entries are written in the old epoch before the raise (V-01). |
| AUD3-R4-04 | Resolved | ROADMAP, PA-23 and ADR-0018, as R2-01. Leftover wording: V-08. |
| AUD3-R4-05 | Partly | PA-23, S31 failure row, Part A and the new FV-S31-10 at G1. But FV-S31-10 cannot pass by its iPhone path as written (V-05). |
| AUD3-R4-06 | Resolved | IN-G1-02 lists the plan's whole legal review. FV-S39-02 is under G1. |
| AUD3-R4-07 | Partly | S12 offers only members aged 18 or over; S13's Scope and [A] say "as parent or guardian"; D3 asks the lawyer. But S13 activity 5 still says "The respondent's consent stands for every member under 18", and the new all-minor block is not recorded (V-07). |
| AUD3-R4-08 | Partly | S27 sends every switch-off through `switch_off` and the cap, with a test and an [A]. S33 was not aligned (V-06). |
| AUD3-R4-09 | Resolved | As R2-07, plus a Part A default. |
| AUD3-R4-10 | Resolved | Part F, risk row for option B: "A correction made after a phone call carries no fresh notice, consent or 'at the family's home' tick … (D3)". |
| AUD3-R4-11 | Resolved | PA-22 reworded and says why ("'set aside' was the wording of one answer"). |
| AUD3-R4-12 | Resolved | Part A: "Twenty full-size checks (7 of S48, 1 of S49, 12 of S51) are [X] … A paid large CI runner would keep them [A]". |
| AUD3-R4-13 | Resolved | S29 activity 3: live refuses `development` and `preview` with `variant_not_allowed`; test and [A] added. |
| AUD3-R4-14 | Resolved | PA-24 "37 edges"; K2 "37 edges in all". |
| AUD3-R4-15 | Resolved | (a) PA-27 is a Correction. (b) The README and planning-docs rule allow the dated exception. (c) FV-S48-01/02 and FV-S51-01 to 04 match their 551b43b IDs and new rows follow. (d) BLOCKED is used. (e) OQ-31 and OQ-33 are in Part A. |

## New findings

| ID | Sev | F/O | Where | Finding | Fix and its home |
| --- | --- | --- | --- | --- | --- |
| V-01 | 1 | Fact | S44 activity 9 (order: "the erasure list is applied, the epoch is raised"); S43 test "Restore, resend, rebuild" ("reapply; raise-epoch"); S17 activity 5 ("restored head's last number, read in that transaction"); S39 reapply ("a new ledger entry"); S02 (audit checkpoint ledger entry every 300 s) | **Introduced by d4eaa0d.** Reapply now writes ledger entries, and the documented order runs it before the epoch raise. Those entries take numbers h+1 to h+k in the old epoch, so the floor read at raise time is h+k, not the restored head h. Steps: (1) a copy is taken with head h. (2) Record R is received at h+1. (3) The database is restored from the copy. (4) A family erased after the copy is re-erased, taking entry h+1 in the old epoch. (5) raise-epoch reads floor h+1. (6) The phone keeps R as Received, because its number is at or below the floor. (7) The next new-epoch marker secures R. (8) Seven days later R is trimmed, but the server lost R in the restore. The worker's audit checkpoint before the raise has the same effect. The re-erasure status also misses phones whose status marker was above h. | Raise the epoch first after any restore, before any other write. Fix the floor as the head the restore left, recorded by the restore step. Then reapply. Keep the worker stopped until reopen. Homes: S17 activity 5, S44 activity 9, S43 test order, sync-protocol section 10 step 5, PA-25. Add a test with an erasure made after the copy. |
| V-02 | 1 | Fact | S17 activity 5 ("raise … by one") and activity 12 ("one above the phone's"); sync-protocol section 10 step 5; S44 activity 10 (`--copy previous`, `--from-drive`) and failure row "Restore the newest usable copy" | **Older hole, not closed.** The epoch is read from the restored database, so restoring a copy older than an earlier raise reuses an epoch number. Steps: (1) copy C has head h, epoch 1. (2) Restore #1 from C gives epoch 2, floor h. (3) Phone P applies it, sends R, and gets receipt (2, h+2). (4) The new primary fails before the next nightly copy. (5) Restore #2 from C again gives epoch 1+1 = 2 again. (6) P is already at epoch 2, so it is sent nothing. (7) Numbers above h are reused. (8) The next epoch-2 marker secures R; R is trimmed; the server lacks R. The fixes' "by one" and "one above" wording makes this certain. | Never reuse an epoch. Keep every resend instruction, or the highest epoch issued, outside the database being restored, e.g. in the write-once store beside the erasure list. Reopen puts the earlier instructions back and raises to one above the highest ever issued. Test: restore the same copy twice. Homes: S17, S44, sync-protocol section 10, ADR-0022, PA-25. |
| V-03 | 2 | Fact (impact: Opinion) | S17 Out of scope ("The restore procedure and reopening: S44"); S31 runbook part F (restore target only); FV-S17-01 (markers on live from G1); S39 pilot-family note; S44 layer 1 ("the server reconnects by itself"); S03 provider checklist | Live's ledger head can go back with no epoch raise in two ways. (a) A restore of live during the pilot or Phase 4: markers already run, the new gate rule puts S38 and S39 (erasure) on live before S44, and no runbook or `reopen` exists yet. (b) A failover to a standby that missed the last commits: nothing requires a lossless standby or treats such a failover as a restore. Either way phones keep same-epoch receipts for lost entries, the numbers are reused, and the records are secured and trimmed. Reconciliation's newest-receipt check would flag a difference, but nothing stops markers. | Add an incident-restore page for the pilot period: stop the API and worker, raise-epoch first, then reapply, reconcile, smoke. S17: a check-in that reports a receipt above the head in the head's epoch stops marker publication and raises a severity 1 alert. Provider checklist: a standby that loses no committed transaction, or failover handled as a restore. |
| V-04 | 2 | Fact | S16 activity 9 ("each member in S06's device index with waiting records"); S17 activity 9 ("once per member file the run sends"); S09 activity 5 | **Older gap.** A member file with no Saved records never checks in, so it never receives a resend instruction. Received records of a signed-out member, or of another member on a shared phone, that a restore lost are never resent. They stay on the phone and never reach the server, unless that member signs in there again. | Check in on the upload credential for every member file in the device index, or at least each file holding Received, Held or Secured records. Add a shared-phone case to the restore tests. Homes: S16, S17, sync-protocol section 9. |
| V-05 | 2 | Fact | FV-S31-10 ("S21's device protocol passes on a physical iPhone with the TestFlight build"); S21 activity 13 (protocol steps: self-check, server error after commit, resend after a restore, upgrade from Phase 1); S29 activity 5 and S09 [A] (production variant has no self-check screen or fault client; live refuses fault switches); S29 (pilot build is the production variant) | **Introduced by a94a768.** The protocol cannot be run on the TestFlight pilot build, so only the row's "Android only" branch can ever pass. That silently turns the plan's "iPhones if the Apple account is ready" into "never". The S31 failure row "they join once that row passes" is also unclear once G1 is signed with "Android only". | Run S21's protocol on the iPhone with a preview build of the same commit against hosted test, as S57 does with S53's protocol. Check install from TestFlight, reinstall and autofill with the pilot build. Say how a later iPhone join is recorded. Homes: S31, FIELD-VERIFICATION, PA-23. |
| V-06 | 3 | Fact | S27 API (`/end`, `/replace` now 409 `bulk_cap`) and handoff ("S33 replaces the `bulk_cap` refusal"); S33 activity 6, "Changed routes", completion condition | S33 turns only the switch-off route's cap refusal into a `bulk_switch_off` request, whose effect switches off "the members named". It does not say what happens to role endings and replacements past the cap, which S27 now also refuses. | S33: say whether they stay refused or become requests; if requests, the effect ends the role and switches off. Add the case to S33's test. |
| V-07 | 3 | Fact | S12 activity 8, test row and new [A]; plan Part 7 checks; Part B D3; S13 activity 5 | **New rule.** A household whose members are all under 18 cannot be saved at all. Plan Part 7 has no such hard check, and its soft check "a head under 18" expects child-headed households to be saved and flagged. The exclusion is in no plan-amendments row, Part A default or D3 question. Collectors have no instruction, because an adult outside the household cannot be picked. S13 activity 5 keeps "The respondent's consent stands for every member under 18". | Put the all-minor case to the owner and the lawyer (D3). Record the choice and the field instruction in Part A or a PA row. Align S13 activity 5 with its Scope line. |
| V-08 | 3 | Fact | OPEN-QUESTIONS Part A row 4 ("Engineering continues past each gate; nothing reaches real members"); ROADMAP Rules ("Nothing reaches real members before the gate…") vs ADR-0018 ("No one is let in before the gate…") | Part A row 4 contradicts the new rule that later work reaches people already let in, which G2's and G3's own rows need. ROADMAP's Rules bullet keeps the wording that ADR-0018 replaced. | Part A row 4: "no one new is let in until it is signed". Use ADR-0018's sentence in ROADMAP Rules. |
| V-09 | 3 | Fact (reason: Opinion) | FV-S56-01; Part A default; plan Part 18 Stage 6 "Accepted when" ("reaches the test group and then all phones"); Part 7 "Questions added by the data team" | Running Stage 6's form-change acceptance on hosted test narrows a plan acceptance item, with no plan-amendments row. The stated reason ("the live form stays as the committee froze it") is not the plan's rule: Part 7 lets the data team add questions after the freeze. | A plan-amendments row giving the real reason (no trial question on the live census), or a live run with a real question. |
| V-10 | 4 | Fact | S20 [A] ("the check-in reports no set-aside file"); S06 Out of scope | Leftover of R3-09: OQ-28 answer B's word is still used for what S17 now reports as `key_absent` and `file_unreadable`. | Use S06's two kinds. |
| V-11 | 4 | Fact | S30 [A] "(13 today)" | Already stale: there are 14 IN-G1 rows and 14 Part D inputs at G1. | Drop the number. |
| V-12 | 4 | Fact | S31 Documentation updates ("two [F] rows"); ROADMAP G1 row ("the checks of S01 to S31 placed there") | S31 now has three [F] rows. G1 also holds S39's FV-S39-02. | Correct both. |
| V-13 | 4 | Fact | TRACEABILITY sections 7 and 5 | Section 7 lacks the build and update service account (IN-G1-13), OQ-28 at G1 (IN-G1-14) and OQ-29 at G2 (IN-G2-11). Section 5's PA-23 row omits the gate rule change and S31, S39, S55, S56. | Add them. |
| V-14 | 4 | Fact | Part F, OQ-29 "When it is needed" | Calls the 18 dependent stages BLOCKED. Under ROADMAP they are only not READY; Part A row 6 correctly says "wait". | Say "wait". |
| V-15 | 4 | Fact | Third-audit README rows R1-10 and R2-15; FIX-TRACKER K2 | The README says TRACEABILITY section 10 was written in "this commit", but 9490c06 changed only the README. K2 lists 34 edges yet says "37 in all": S50+S39, S55+S49 and S56+S49 are missing from its list. | Cite the real commit once section 10 exists. Complete K2's list. |

## Restore rules (task 3)

Sequences I tried, which come out safe under the documents:
- One restore, and two restores with the phone offline, with floors below and above a record. R4-01's case is now resent.
- A reply lost before one or two restores: the old-epoch `already_held` receipt passes only when it is at or below every later floor.
- A new phone or new member file at its first check-in after several restores.
- A missing or invalid instruction: the phone keeps its epoch and secures nothing. Safe, but stuck, and no alert is defined.
- Trimmed records above a floor are reported, and erased ones are left off the list to visit.
- An erased household brought back by a restore is erased again, and marker-only submissions handle absent ones.
- The status marker reset after an epoch change.

Losses found: V-01 (the reapply order) and V-02 (an epoch reused). Loss or stranding is also possible when the epoch raise never happens (V-03) and when a member file never checks in (V-04).

## OQ-28 and OQ-29 (task 4)

No text chooses an answer. I checked:
- Part A rows 5 and 6, and Part F.
- S06 (activity 4b and criterion 22 cover both answers), S38, PA-22, ADR-0011.
- ADR-0024 and security.md section 5 still describe option B, each marked "Open: OQ-28". That is the conflict the brief describes, not a choice.
- The two "go ahead now" routes (S06 with answer A as a placeholder; S38 with answer corrections only) are offered to the owner as options, with what each would undo.

## Master-plan fidelity of the new rules (task 5)

- **Adult respondent:**
  - Only an adult may be the respondent. This follows Part 9 ("the adult who answered"; "the answering parent or guardian") and is recorded in D3.
  - Blocking households with no adult changes Part 7. It is recorded nowhere (V-07).
- **Gate rule:**
  - Later work reaching people already let in follows Stage 4 "Before moving on", Stage 5 "Accepted when" and Part 19's release order.
  - Recorded in PA-23 and ADR-0018, where the owner will see it. Leftover wording: V-08.
- **iPhones in the pilot:**
  - Requiring S31's new G1 row follows Part 16 test 4, and narrows Stage 3 "Delivers". It is recorded in PA-23 and Part A.
  - As written, the row cannot pass for iPhones, so Stage 3's iPhone pilot becomes impossible (V-05).
- **S56 on hosted test:** narrows Stage 6 "Accepted when". It is listed in Part A only, with no plan-amendments row (V-09).
- **S44 and S49 started by hand:**
  - No plan text is involved; Part 16 test 13 says only "Stage 4, then monthly".
  - It follows S03's pattern. It relaxes a planning criterion (three real nights became three manual runs, with a nightly schedule kept) without a Part A note. Low risk, so I list it here rather than as a finding.

## Could not check

- Platform facts:
  - Whether a preview build can be distributed on TestFlight; this would change V-05's fix.
  - What Accessibility Inspector does on the simulator.
  - The provider's standby replication mode.
- Whether the consent and erasure design is legally adequate (D3).
- Stage files beyond the sections listed were not read end to end. The G2 and G3 rows were checked by script and search, not read row by row.
- PROGRESS and TRACEABILITY section 10 are deferred by design.

## Verdict

1. **All findings addressed or awaiting the owner:** largely met. 56 resolved, 6 partly, 1 deferred by design. OQ-28 and OQ-29 honestly await the owner.
2. **No new inconsistencies:** not met.
   - Introduced by the fixes: V-01 (severity 1), V-05, V-06, V-07 and V-08, among others.
   - V-02 to V-04 are older restore holes that the fixes did not close.
3. **Stages, gates, criteria and dependencies consistent:** mostly.
   - Dependencies are unchanged and sound, and the registers regenerate identically.
   - The gate rule now fits G2's and G3's own rows.
   - Exceptions: V-05 (the G1 iPhone row), V-06, and small counts.
4. **Order of work and early release:** intact.
   - No edge was added or removed. The chains are 23 stages to G1 and 38 to G2.
   - G1 gains only inputs people supply and one conditional row.
   - The owner waits at S06 and S38 are documented, with ways around them.
5. **Documented and committed:** yes. Everything is committed and the tree is clean. V-15 is minor. PROGRESS and section 10 are pending by design.

**Recommendation:** fix V-01 and V-02 before closing the third audit, then V-03 to V-05.

Nothing from memory was used, and there is nothing new for memory.
