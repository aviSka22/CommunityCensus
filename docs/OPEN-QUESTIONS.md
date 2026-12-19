# Open questions and pending decisions

The one place for anything that is undecided. Stage files, the roadmap and the ledger link here by ID and do not restate the question.

- **Part A** is the master plan's own list of decisions (D1 to D17), in the plan's words. Nothing in it has been answered by this planning work.
- **Part B** is questions found while planning (OQ-01 onward): things in the plan that contradict each other, are unclear, or are missing.
- **Part C** is outside dependencies: things people must supply.
- **Part D** points to what the plan itself says it could not verify.

How statements are labelled across the planning documents:

| Label | Meaning |
| --- | --- |
| Confirmed requirement | Stated in the master plan as confirmed, or carrying a requirement code |
| Approved decision | A design choice the master plan makes; recorded in [decisions/](decisions/README.md) |
| Assumption | Taken as true so that planning could continue. Needs the user's confirmation. |
| Unresolved | Nobody has decided. Work that depends on it follows the plan as written, or waits. |

When something here is settled: write the answer and who gave it under the item, change its state to RESOLVED, and update the stage files that cite it. Do not delete the item.

## Part A. The master plan's decisions that need approval

From "Decisions that need your approval" in the master plan. State of every row: OPEN (no answer is recorded in the repository), except D5, which is partly answered (see the note under the table). The plan says the first six block the build or the pilot.

| ID | Decision | The plan's recommendation | Who decides | Needed before (plan) | Stages |
| --- | --- | --- | --- | --- | --- |
| D1 | Team and money: one developer or two, and the first release at about Rs 26 to 33 lakh | Two developers. Tell the committee the new figure before any work starts. | Avi, then the committee | Anything is built | Start gate for all |
| D2 | The body that owns the data and both store accounts | The registered organisation, under its exact legal name. Apply for the D-U-N-S number now. Agree the fallback in writing. | Committee | The pilot | Blocks S24, S39, S42; gates exit of S23 |
| D3 | One adult answering for the whole family, children's details, and the wording of the notice | Go ahead as designed only with a lawyer's written view | Committee, with a lawyer | The pilot | Blocks S24; gates S10, S23; affects S30 |
| D4 | The frozen form: the core questions, the three additions, the list of 26 names, the ration card wording | Accept the three additions | Committee | Stage 2 ends | Gates exit of S08 to S11 and S16 |
| D5 | The source for hobli, village and ward lists, and for Kannada names of districts and taluks | One official source, agreed and dated | Avi, then the committee | Stage 2 ends | Gates exit of S11, S16; completion of S27 |
| D6 | Named people: two or three owners, the super admins, the data team. And the written no-misuse rule they sign. | At least two owners | Committee | The pilot | Blocks S24 |
| D7 | Where the data team manages the form | In the app's Forms area. The alternative is one small web page, at about the same cost. | Avi | Stage 6 | Blocks S41 |
| D8 | The order of opening | First districts on Android, the whole state with the complete release. iPhone never holds Android back. | Avi, then the committee | Stage 5 | Blocks S39 |
| D9 | How named data leaves the system before the analytics application exists | Only by the request route in Part 12, plus the weekly totals sheet without names | Committee | Stage 5 | S35 follows the recommendation |
| D10 | Quality essentials in the first release: duplicate review in the app, the quality marker, verification calls, the online "already counted" check, door slips | Yes to all five | Avi, then the committee | Stage 4 | S12, S28, S31 follow the recommendation |
| D11 | The meaning of "district-level leadership" | The admin role assigned to a district, not an eighth role | Avi | Stage 3 | S17 follows the recommendation |
| D12 | Three behaviours that differ from the final draft: other people's records are read online only, a switched-off member's waiting records are held for review, and phones trim only after Secured | Approve all three | Avi | Stage 2 | S13, S14, S21, S22 follow the recommendation |
| D13 | The default location rule | Try everywhere. Required only where a district asks for it. Never blocks saving. | Avi, then the committee | Stage 2 | S12 follows the recommendation |
| D14 | Hosting provider, a monthly budget, and the outside security test | A managed PostgreSQL in India with a standby. Rs 16,000 to 32,000 a month. One quote for the test. | Avi | Stages 1 and 5 | Blocks S03; gates exit of S37; affects S34, S36 |
| D15 | How long named data is kept after closure, and a provisional closing date | A review date one year after closure, set with the lawyer | Committee | The whole state opens | Gates the opening after S42; on the checklist in S39; C01 |
| D16 | The contract between Avi and the committee: who owns the code, duties as the party handling the data, support after launch | In writing before work starts | Avi and the committee | Anything is built | Start gate for all |
| D17 | The app's name and store wording | The organisation's name in front, and nothing that reads as the government census | Committee | Stage 5 | Blocks S39 |

**D5, partly answered on 2026-12-19 by Avi.** Kannada names of districts and taluks: Avi told the planning session to write them itself ("all these Kannada names you only manually write"), in place of waiting for a source. They are in [data/reference/places/](../data/reference/places/README.md): 31 districts and 240 taluks, written by the session, with 61 marked for a first look. No native Kannada reader has checked them, so they are awaiting review and not final (master plan Part 6; OQ-16). Still OPEN under D5: the source for hobli, village and ward lists, and whether the committee agrees (the plan names "Avi, then the committee").

"Stage" in the "Needed before" column means the master plan's stage, which is a phase in [ROADMAP](ROADMAP.md).

Where a row says a stage "follows the recommendation", the stage is planned exactly as the master plan recommends and is not blocked. The decision still needs the user's yes before that stage is marked TESTED.

**For later, not now** (the plan's words): website or desktop for the analytics application (A01); whether it gets a read-only analyst role (A01); each Priority 3 item (X01 to X04); a visual designer for two weeks at the start, which the plan recommends and does not budget (would affect S04).

## Part B. Questions raised by planning

State of every item: OPEN. "Meanwhile" is what the stage plans assume so that work is not stopped; each is an assumption until the user confirms it.

**OQ-01. Requirement codes that the plan places before the things they need.** Part 18. CO2 (entries outside the member's area) is listed in both Stage 2 and Stage 3; areas and assignments only exist from Stage 3. EN8 (Home shows photo, role, area) is in Stage 2; profile photo and roles arrive in Stage 3. Meanwhile: CO2 is delivered in S22; EN8 is started in S15 and completed in S19 and S22. Stages: S15, S19, S22.

**OQ-02. How are leaders and owners told things before announcements exist?** Parts 3, 9, 12, 14, 18. EN6 tells a leader about a new phone (Stage 3). Owner alerts go "by push" with a daily digest (Stage 4). Collectors are told the result of a correction (Stage 4). The weekly totals sheet is delivered "to the inbox" (Stage 5). But push, the inbox and system messages are all part of announcements, which is Stage 6 and is also on the plan's list of things that may be deferred. Meanwhile: S20 adds a plain read-only list of system notices in the Announcements tab; S32 adds push and owner alerts; S40 adds leader-written announcements on top. This pulls a small part of Stage 6 forward and needs the user's yes. Stages: S20, S32, S35, S40.

**OQ-03. When are backups built?** Parts 3, 8, 18. OP1 is assigned to Stage 5, but Stage 1 requires backups from the first day and one restore, Stage 2 needs a verified nightly off-site copy for the Secured state, and Stages 3 and 4 each need a restore drill. Meanwhile: S03 sets up continuous backup and a checksummed nightly off-site copy; S34 completes OP1 (write-once lock, monthly offline copy, scripted drill, procedures). Stages: S03, S07, S14, S34.

**OQ-04. Do taluk leaders use the map?** Parts 3, 4, 5, 13. MA1 says the map is for admins and above, and the role table in Part 5 adds the map at admin level. The permission matrix gives taluk leaders the map for their own taluks and lets them assign from it, and Part 13 says a taluk leader sees the card for their own taluk only. Meanwhile: the matrix is followed (taluk leaders get their own taluk's card). Stages: S17, S27.

**OQ-05. How many people does an erasure need?** Parts 3, 4, 9. QL4 says two people. The matrix says an owner confirms with a second person, or a super admin "with an owner". The table in Part 9 says it is asked by any leader and confirmed by an owner and one more owner or super admin, which reads as three people. Unresolved. Stages: S25, S30.

**OQ-06. Other places where the matrix and the text differ.** Parts 4, 5, 9, 13. (a) Withdrawal: Part 9 says asked by an admin and confirmed by a super admin; the matrix also lets owners and super admins propose and owners confirm. (b) Part 5 gives hobli leaders "reviews" in the Team tab; the matrix gives them no review action. (c) Verification calls are by "leaders one level up" in Part 13, listed under admins in Part 5, and allowed from taluk leader upward in the matrix. Meanwhile: the matrix is followed in every case, because the plan generates the permission tests from it. Stages: S17, S30, S31.

**OQ-07. Can a data team member ask for a correction to a household they collected?** Parts 3, 4. Data team members collect like everyone else, and CO11 lets a collector raise a correction on their own record, but the matrix says "Raise a correction request: Data team, No". Unresolved; the matrix is followed meanwhile. Stages: S17, S29.

**OQ-08. Numbers the plan leaves open.** Various parts. OTP limits per number, per phone and per network address; lifetimes of the two sign-in tokens; online "already counted" checks allowed per day; broadcasts allowed per sender per day; the threshold of the reading alarm and of the repeated-refusals alarm; thresholds for each quality check (too fast, too many in a day, how far from the village); how long an approval request lives before it expires; how often totals refresh ("every few minutes"); the low free-space warning level. Meanwhile: each stage proposes a value, records it, and asks. Stages: S05, S12, S18, S20, S25, S26, S31, S32, S40.

**OQ-09. Technical choices the plan leaves open.** Parts 8, 10, 11. The byte format of a saved record; the receipt signature scheme and how its key is kept and changed; the sign-in token format; the sound-alike key for Kannada and English names; the job-queue implementation inside PostgreSQL; the database migration tool and access library; how map shapes are stored and drawn in the app; the CI service and the build and update service; error-report and uptime services; the file store; the second OTP provider. None may add infrastructure the plan leaves out. Each is decided in the stage that first needs it and recorded as a decision file. Stages: S01, S02, S05, S06, S07, S14, S18, S19, S27, S28, S34, S37.

**OQ-10. Repository layout.** Part 11. The plan names the app's layers and the server's modules but no folder layout. Meanwhile: the layout in [ADR-0002](decisions/0002-repository-layout.md), an assumption. The path scopes of the rules files depend on it. Stages: S01.

**OQ-11. The declined tally.** Part 7. When a family does not agree to be counted, "nothing about it is stored" except one added to a declined tally for that village. The plan does not say whether the tally stays on the phone or goes to the server, who sees it, or what it is for. It has no requirement code and is not in the data sketch. Unresolved. Stages: S10.

**OQ-12. The demonstration sign-in and "ask to leave".** Parts 3, 19. EN7 reaches "sample data only" but the plan does not say how sample data is kept apart from the register. Settings offers "ask to leave" because stores expect a way to close an account; the plan marks that expectation unverified, and does not say what the request does in a system with no deletion. Meanwhile: "ask to leave" creates a request to the member's leader, who may deactivate. Stages: S19, S23.

**OQ-13. An Apple account for early iPhone builds.** Parts 17, 18, 19. Stage 1 delivers test builds for Android and iPhone, but the Apple account in the organisation's name depends on D2 and is expected only "before the pilot". Which account is used until then is not stated. Stages: S01, S42.

**OQ-14. The Karnataka boundary files.** Part 13. State: PARTLY RESOLVED. (a) The files in the repository: RESOLVED on 2026-12-19. The user supplied them and asked for them to be saved and used; they are in `data/boundaries/`, unchanged, with checksums and the checks done in [PROVENANCE](../data/boundaries/PROVENANCE.md). They hold 31 districts and 240 taluks, as the plan records. No substitute is ever downloaded. (b) Terms of use: OPEN. The supplied README names KGIS (KSRSAC, Government of Karnataka) as the base source and states no licence. (c) Who prepared the files, including the seven rebuilt or drawn taluks: OPEN. (d) A yes to 240 as the list of taluks; the plan could not confirm the official number: OPEN. Meanwhile (assumption): the supplied 240 are the list the app uses. (e) Kannada names for districts and taluks: written by the session on the user's instruction, in `data/reference/places/`; a native reader's check is still needed (see D5). (f) Two taluks lack LGD codes and four lack KGIS codes: the stages use the area's own ID and treat the codes as attributes. Stages: (b) to (e) gate completion of S27; affects S11.

**OQ-15. Who changes the form and the location rule before the Forms area exists?** Parts 7, 17, 18. Stage 2 needs versioned forms and a working location rule; the data team's Forms area (FM1, FM4) arrives in Stage 6. Meanwhile: the technical team publishes form versions and sets the rule from reviewed files, as the plan's deferral table already describes for a deferred Forms area. Stages: S08, S12.

**OQ-16. Who writes and reviews Kannada wording?** Parts 6, 17. The plan requires Kannada written first by a native speaker and not machine translated, and lists "Kannada wording" as an input to Stage 2, without naming who supplies it. Meanwhile: any Kannada written in a coding session is marked as awaiting native review and is never treated as final. On 2026-12-19 the user told the session to write the Kannada names of districts and taluks itself (see D5); that covered place names, and whether it extends to the app's wording has not been asked. Stages: S04, S38, and every stage with screens.

**OQ-17. Schedule details.** Part 17. The text says the whole state opens about 10 May 2027 and the chart shows 11 May. The chart starts Stage 4 on the same day as the pilot, while Part 18 says Stage 4 depends on the pilot data. The roadmap here is one ordered list; with two developers some stages could run side by side, and which ones is not decided. No dates are tracked in these planning documents. Stages: ordering of S24 and S25 onward.

**OQ-18. What sends a record to Held, and what happens to out-of-area entries?** Parts 3, 10. Held is for a switched-off member's records "or failed a serious check", but no check is named as serious. CO2 says out-of-area entries are "flagged for review" without saying who reviews or what the review decides. "Returned" records appear in the screen list without a definition. Unresolved. Stages: S21, S22, S29.

**OQ-19. The test group and the pilot group.** Parts 7, 11. Form changes go to "a test group of phones" and over-the-air updates to "a pilot group" first. How a phone joins either group, and who decides, is not stated. Stages: S08, S37, S41.

**OQ-20. Acceptance steps a coding session cannot do.** Parts 16, 18. Many acceptance criteria need real phones, older members, trainers, an outside security firm or the committee. The plan does not say who runs them or how results come back. Meanwhile: a stage with such steps stays IMPLEMENTED until a person records the result in the stage file. Stages: S16, S24, S33, S37, S38, and any stage with a reference-phone timing.

## Part C. Outside dependencies

From Parts 17 and 21 of the master plan. State is as the plan records it; nothing newer is known to the repository.

| Dependency | Who | State (per the plan) | Gates |
| --- | --- | --- | --- |
| The registered body, its D-U-N-S number, a website on its own domain | Committee | Not started | S23 exit, S24, S39, S42 |
| Google and Apple developer accounts | Committee, with Avi | Not started | S23 exit, S24, S39, S42 |
| SMS sender and OTP template registration | Avi | Not started | S05 (a stand-in route is used until then) |
| The frozen form, the 26 names, the ration card wording | Committee | Open | S16 exit |
| Hobli, village and ward lists | Avi, then the committee | No source chosen | S11 exit |
| A native reader's check of the Kannada district and taluk names in `data/reference/places/` | Not named | Names written 2026-12-19; not yet checked | S11 exit, S27 exit |
| The Karnataka boundary files in the repository | The user | Supplied 2026-12-19, in `data/boundaries/` | S27 (start no longer blocked) |
| Terms of use and preparer of the boundary files | The user | Not stated in the files | S27 exit |
| Kannada wording by a native speaker | Not named (OQ-16) | Unknown | Every stage with screens; S38 |
| The lawyer's review | Committee | Not started | S23 exit, S24 |
| Name, logo and colours | Committee | Placeholders until supplied | S04, S39 |
| A low-cost reference phone; a device set of at least eight | Avi | Not stated | S07, S16, S37, S42 |
| Pilot taluks, their leaders and trainers | Committee | Not named | S24 |
| Slips or stickers for counted households | Committee | Not stated | S24 |
| A second developer, or at least a second technical person | Avi | Undecided | S34; D1 |
| An outside security tester and a quote | Avi | No quote yet | S37 |
| Trainers and the committee's support people | Committee | Not named | S38, S39 |
| The announcement rule signed by senders | Committee | Not stated | S40 exit |

## Part D. What the plan says it could not verify

The master plan ends with 24 unverified points ("What could not be verified"). They are not copied here. Those that can change a stage: the official number of taluks (OQ-14, S27); Google Play's rules for an app that records caste, and whether stores require an account-closing option (S19, S39); how the encrypted database and key store behave on low-cost Android phones across system updates (S06, S16); that some Android phones hold back push alerts (S32, S40); the number of villages and wards, about 30,000 (S11); how well duplicate matching works on Kannada and English names (S28); whether the chosen host offers a read-only copy of the database (S03, S36).
