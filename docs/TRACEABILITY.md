# Traceability

> **Out of date.** This map describes the earlier 42-stage plan. It is being rebuilt for the 57-stage roadmap as part of the planning revalidation; see `docs/audits/2026-12-19-revalidation/RESUME.md`, step 4. Do not rely on it until this notice is gone.

Maps every first-release requirement of [the master plan](master-plan.md) to the stage or stages that deliver it, and records the planning audit. Stage order and status are in [ROADMAP](ROADMAP.md); this file does not repeat them.

How to use it: when a stage reaches TESTED, nothing changes here unless the stage that delivers a requirement changed. If a requirement moves between stages, change this file in the same commit.

## 1. The 67 requirement codes (master plan Part 3)

Where two stages are listed, the first delivers the main part and the others complete it. The master plan's own mapping is in Part 18; differences from it are listed under OQ-01.

| Code | Requirement (short) | Delivered by |
| --- | --- | --- |
| EN1 | Welcome screen, logo and name, language first | S05 |
| EN2 | OTP sign-in only for invited or member numbers | S05 |
| EN3 | Invitations: one number, role and area; expire; revocable; shareable link | S18 |
| EN4 | Onboarding in four steps | S19 |
| EN5 | Offline unlock by PIN or fingerprint | S15 |
| EN6 | One active phone per member; second phone needs OTP and tells the leader | S20 |
| EN7 | Demonstration sign-in for store reviewers, sample data only | S23 |
| EN8 | Home shows name, photo, role, assigned area | S15 |
| CO1 | Every active member can enrol households | S10 |
| CO2 | Entries outside own area allowed and flagged | S22 |
| CO3 | Form in short steps: consent, place, household, members, review | S10 |
| CO4 | Members added one at a time, editable running list | S10 |
| CO5 | Draft saved at every step, reopens after crash | S10 |
| CO6 | Questions can depend on earlier answers | S09 |
| CO7 | Plain-word mistakes beside the question; review before Save | S09 |
| CO8 | Location attempted under the data team's rule | S12 |
| CO9 | On-phone duplicate warning; online "already counted?" | S12 |
| CO10 | Household reference and Add next household with place kept | S10 |
| CO11 | Change own record until synced; afterwards a correction request | S15, S29 |
| SY1 | Collection works with no network | S06 |
| SY2 | Saved record goes straight into encrypted storage | S06 |
| SY3 | Never delete, overwrite or discard an unsent record | S06, S13 |
| SY4 | Sync on open with network, on tap, and in the background when allowed | S07, S13 |
| SY5 | Synced only on a verified, signed receipt | S07 |
| SY6 | Sending the same record twice is harmless | S07 |
| SY7 | Member sees waiting count, last sync, state of each record | S15 |
| SY8 | Every released app and form version can upload for the whole census | S08, S16 |
| SY9 | Nudge at 24 hours without sync, warning at 48 | S15 |
| PE1 | Seven roles | S17 |
| PE2 | Several people per level; assignment is role plus area; several per person | S17 |
| PE3 | Each level invites and manages levels below, inside its area | S18, S22 |
| PE4 | An organisation can be an admin, with a named lead | S22 |
| PE5 | Deactivate, reactivate, replace, move, new number, lost phone | S21 |
| PE6 | Admin switches data viewing on or off for members below | S22 |
| PE7 | Server enforces role and area on every request | S17 |
| PE8 | Owners' and super admins' numbers never sent to lower levels | S17 |
| PE9 | Profile and short activity history per member | S19, S21 |
| MA1 | Map of districts and taluks with staffing and activity views | S27 |
| MA2 | Assign people from a district or taluk on the map | S27 |
| MA3 | Basic counts within the viewer's area | S26 |
| MA4 | Server-held counts apart from phones' waiting; phones not seen | S26 |
| MA5 | Expected households per taluk for rough coverage | S26 |
| QL1 | No role can delete; every change adds a version | S02 |
| QL2 | Duplicate marked by one person, confirmed by a second | S28 |
| QL3 | Made-up record withdrawn with a reason, by two people | S30 |
| QL4 | Family's details erased at its request, by two people | S30 |
| QL5 | Corrections applied by the data team on an approved request | S29 |
| QL6 | Server suggests likely duplicates; leader reviews in the app | S28 |
| QL7 | Quality checks for every collector; "needs a look" marker | S31 |
| QL8 | Leaders verify a random sample by phone call from the app | S31 |
| QL9 | Audit trail of every important action; owner alerts and daily digest | S25, S32 |
| AN1 | Text announcements to an area, role or member, downward | S40 |
| AN2 | Every announcement lands in an inbox; push is the alert only | S40 |
| AN3 | Important announcements pinned until acknowledged; sender counts | S40 |
| AN4 | Members can mute ordinary alerts, not important or security ones | S40 |
| FM1 | Data team adds questions and options, sets mandatory, in a Forms area | S41 |
| FM2 | Change published by two people, test group first, with a start date | S41 |
| FM3 | Records on older form versions always accepted | S08 |
| FM4 | Data team sets where location is required | S41 |
| OP1 | Continuous backup, nightly write-once copy, monthly offline copy, monthly drill | S03, S34 |
| OP2 | Status card for owners and one named super admin | S33 |
| OP3 | Controlled route for data requests; weekly totals sheet | S35 |
| OP4 | Monitoring and alerts; production deployment in India | S03, S34, S39 |
| LA1 | Kannada and English on every screen, switchable | S04 |
| LA2 | Light and dark, adjustable text size, accessibility settings | S04 |
| LA3 | One adaptive layout from small phones to tablets | S16 |
| LA4 | Written speed limits met on a low-cost reference phone | S16 |

## 2. Other first-release obligations, by plan part

Requirements stated in the plan's text without a code. "Rules" means the item is a standing rule in `CLAUDE.md` or `.claude/rules/`, checked in every stage.

| Plan part | Obligation | Stage or place |
| --- | --- | --- |
| 1 | Order that decides when goals conflict | Rules (`CLAUDE.md`) |
| 1 | Objectives and their measures: zero reconciliation difference, time to enrol, call-back agreement | S33, S24, S31 |
| 2 | Out-of-scope list (no family sign-in, no Aadhaar, no health questions, no household dots, no chat and so on) | Rules (`CLAUDE.md`, `privacy-and-data.md`) |
| 4 | Seven roles, role plus area, the permission matrix | S17 |
| 4 | Permissions reserved for the analytics application, present and switched off | S17, S36 |
| 4 | A member's life: invite, first sign-in, new phone, new number, lost phone, move, replace, leave, quiet for 30 days | S18, S19, S20, S21 |
| 4 | Nobody approves their own records or request; peers cover absences | S17, S25 |
| 5 | What each role sees; never more than four tabs; role screens loaded only when opened | S15, S22 |
| 5 | The 57 screens: entry | S05, S15, S18, S19 |
| 5 | The 57 screens: home (home, sync details, update available or required) | S15, S16 |
| 5 | The 57 screens: collection | S10, S11, S12 |
| 5 | The 57 screens: my entries | S15, S29 |
| 5 | The 57 screens: announcements | S20, S40 |
| 5 | The 57 screens: settings | S19, S38 |
| 5 | The 57 screens: team | S18, S21, S22, S25, S26, S27, S28, S29, S30 |
| 5 | The 57 screens: forms; status | S41; S33 |
| 5 | Five states on every screen; record states in the member's words | S04, S15, Rules (`ui-i18n.md`) |
| 6 | Design values, about 25 components, form rules, language rules, the gallery | S04 |
| 6 | WCAG 2.1 AA on the collection flow; trial with five to eight older members | S04, S10, S16, S42 |
| 7 | Five steps; consent and the declined tally; "who is answering" | S10 |
| 7 | Core questions for household and member | S06, S08, S10 |
| 7 | Hard and soft checks | S09 |
| 7 | Drafts never removed, highlighted after 7 days | S10, S15 |
| 7 | Location: permission, one-minute attempt, Off, Try, Required, never tracks | S12 |
| 7 | Duplicate layers: on the phone, online check, on the server | S12, S28 |
| 7 | Duplicate layer: door slip with the household reference (printing is the committee's) | S10 shows the reference |
| 7 | Corrections after sync | S29 |
| 7 | Rules for added questions; safe publishing | S08, S09, S41 |
| 8 | Encrypted storage, start-up cipher check, key not tied to a fingerprint, no cloud backup | S06 |
| 8 | App lock: wrong PINs wait, never wipe | S15 |
| 8 | Save as final bytes with a hash in one flushed transaction | S06 |
| 8 | Free-space check before a form opens | S10 |
| 8 | The four conditions of a successful sync | S07 |
| 8 | Secured, trimming after 7 days, send again on request | S14 |
| 8 | Batches, per-record answers, retries, triggers, revisions, minimum version | S13 |
| 8 | Daily reconciliation and phone check-ins | S14, S33 |
| 8 | Every row of the failure-case table | S07, S13, S14, S15, S16, S21 |
| 8 | Safeguards: nudges, leader's view of phones last seen, no side copies | S15, S22, S26, Rules (`offline-sync.md`) |
| 9 | Layer: phone storage (own records only, trimming, no personal data in crash reports, screenshots blocked) | S06, S14, S15, S22, S34 |
| 9 | Layers: sign-in and sessions | S05, S18, S20 |
| 9 | Layer: connection (server key and one spare) | S20 |
| 9 | Layer: server rules, closed by default, area limit in the query | S17 |
| 9 | Layer: database logins, append-only tables, private network, encrypted disks | S02, S03 |
| 9 | Layer: administrative actions (PIN again, new-phone alert, freeze) | S25, S32 |
| 9 | Layer: data leaving the system | S35 |
| 9 | Layer: backups encrypted, key apart, two key holders | S34 |
| 9 | Insiders: read log, reading alarm, digest of owners' actions, daily ledger checksum to owners | S22, S32, S33 |
| 9 | The seven two-person actions through one mechanism | S25, then S28, S30, S35, S41 (closing: C01) |
| 9 | The audit trail: contents, append-only, chained, off-site copy, kept a year | S02, S25, S34 |
| 9 | Notice and consent record; least data | S10, Rules (`privacy-and-data.md`) |
| 9 | People's requests with due dates | S30 |
| 9 | Breach plan and the freeze switch | S34, S35, S32 |
| 9 | Data, backups and OTP provider in India; push carries no family data | S03, S05, S32 |
| 9 | Retention date after which names are blanked | C01 (decision D15); the data model allows it from S02 |
| 10 | Submissions, ledger, register, history, people, reference, workflows, messages, operations tables | S02, S08, S11, S17, S25, S26, S40 |
| 10 | Design choices: IDs from the phone, area IDs on every household, name key, mobile last four digits | S02, S06, S11, S22, S28 |
| 10 | Household statuses: Active, Held, Duplicate, Withdrawn, Erased | S07, S21, S28, S30 |
| 10 | Erasure in practice, and the erasure list after a restore | S30, S34 |
| 10 | Structure changes: forward only, tried on a restored backup, restore point, rebuild | S02, S33, S34 |
| 10 | Built now for the analytics application; the rule for change; proof before the opening | S36, Rules (`database.md`) |
| 11 | The stack; one app, one server program, one database, one worker; what is left out | S01, S14, Rules |
| 11 | File store with expiring links | S03, S19 |
| 11 | Store releases plus staged, reversible over-the-air updates | S37, S39 |
| 11 | Low-cost phone rules and the four speed limits | S16, and timings in S07, S09, S10, S15, S26, S27 |
| 11 | Interface rules: one version, unique key on writes, pages, error shape, fetch only changes, reserved report paths | S01, S07, S14, S17, S36 |
| 11 | Size and load targets | S37 |
| 12 | Each administrative job done in the app by role (the table of jobs) | S22, S25 to S30, S33, S40, S41 |
| 12 | The request route for named data; the weekly totals sheet | S35 |
| 12 | Audit search by the technical team on an owner's written request | S34 |
| 12 | Wording corrected without a store release | S37 |
| 12 | Guard rails: reason and PIN again, bulk cap of 20, undo, nothing can delete | S21, S25, S28, S29 |
| 13 | The map: districts, taluks, card, two views, list, who sees what, no map service | S27 |
| 13 | The basic overview, refresh times, nothing called real time | S26 |
| 13 | Team list, the marker, verification calls | S22, S26, S31 |
| 14 | Announcements: audiences, kinds, travel, counts, permissions, limits | S40 |
| 14 | System messages to one member; push as the bell | S20, S32 (assumption, OQ-02) |
| 15 | Five places the data lives; targets of 5 minutes and 4 hours | S03, S14, S34 |
| 15 | Monthly restore drill; ten written procedures; routine jobs | S34, S33 |
| 15 | Keys and accounts held by two named people | S34 (checklist; the people are the committee's) |
| 15 | Closing the census | C01 |
| 16 | Tests 1 and 2 (unit and interface) | Every stage; set up in S01 |
| 16 | Test 3 (permission matrix) | S17 |
| 16 | Test 4 (sync failure) | S07, S13, S16, S37, S42 |
| 16 | Tests 5, 6, 7 (soak, upgrade, device set) | S16, S37, S42 |
| 16 | Tests 8 and 9 (load, security) | S37; scans from S01 |
| 16 | Tests 10 and 11 (accessibility, usability with real members) | S04, S10, S16, S38, S42 |
| 16 | Test 12 (duplicate matcher) | S28 |
| 16 | Test 13 (recovery) | S33, S34 |
| 16 | Test 14 (field pilot) | S24 |
| 16 | Test 15 (low-cost phone speed) | S16 and each stage's timings |
| 16 | Definition of done; release gate; severity levels; synthetic data generator | Rules (`tests-ci.md`), S39, S01 |
| 18 | Acceptance lists of plan Stages 1 to 6 and the pilot | S07, S16, S23, S24, S33, S39, S42 |
| 19 | Store listings, demonstration sign-in, "ask to leave" | S39, S42, S23, S19 |
| 19 | Environments and release rules | S03, S39 |
| 19 | Training material, practice mode, in-app help | S38 |
| 19 | Support lines, waves, go-live checklist | S39 (documents; the people are the committee's) |
| 20 | What is watched and who is told | S34 |
| 20 | Documents handed over | S02, S34, S36, S38, S39 |
| 21 | Failure modes 1 to 11 and 13 to 18 | S21, S10, S13, S34, S33, S34, S32, S21, S41, S28, S17, S40, S34, S34, S35, S18, S39 (in that order) |

## 3. Not in the first release

No first-release stage may build these. They are held as outline items only.

| Plan item | What | Outline item |
| --- | --- | --- |
| RP1, RP6 | Totals with filters; the small-number rule | A03 |
| RP2 | Named downloads | A04 |
| RP3 | Collector reports, record search, charts and comparisons | A06, A07 |
| RP4 | Detailed maps | A08 |
| RP5 | Desk tools, audit search, invitations from a list, system pages | A05, A09 |
| RP7 | Closure tools | C01 |
| RP8 | Voice, per-member delivery lists, tablet layouts, a wording editor | X01 to X04 |
| Part 21, failure 12 | A large export failing half way | A04 |
| Part 2 | Designed for, not built: scheme eligibility, a members' own app, guidance, a second round | No item. Not planned by the master plan. |

## 4. Obligations that belong to people, not to the build

The plan gives some work to the committee or to Avi: the registered body and store accounts, SMS registration, the form freeze, place lists, the lawyer's review, branding, test phones, pilot arrangements, the security tester, the second technical person and the boundary files. None has a stage, but each gates one. They are listed once, with their state and the stages they gate, in Part C of [OPEN-QUESTIONS](OPEN-QUESTIONS.md).

## 5. Decisions and open questions against stages

Built from the "Blocking open decisions" table of every stage file. D numbers are the master plan's own decision list; OQ numbers are questions raised by this planning work. Both are explained in [OPEN-QUESTIONS](OPEN-QUESTIONS.md).

| ID | Blocks the start of | Gates exit or completion of | Other stages affected |
| --- | --- | --- | --- |
| D1 | every stage (start gate) | - | - |
| D2 | S24, S39, S42 | S23 | - |
| D3 | S24 | S10, S23 | S30 |
| D4 | - | S08, S09, S10, S11, S16 | S06 |
| D5 | - | S11, S16, S27 | - |
| D6 | S24 | - | - |
| D7 | S41 | - | - |
| D8 | S39 | - | - |
| D9 | - | - | S35 |
| D10 | - | - | S12, S28, S31 |
| D11 | - | - | S17 |
| D12 | - | - | S13, S14, S21, S22 |
| D13 | - | - | S12 |
| D14 | S03 | S37 | S34, S36 |
| D15 | - | S42 | S39 |
| D16 | every stage (start gate) | - | - |
| D17 | S39 | - | - |
| OQ-01 | - | - | S15, S19, S22 |
| OQ-02 | - | - | S20, S32, S35, S40 |
| OQ-03 | - | - | S03, S07, S14, S34 |
| OQ-04 | - | - | S17, S27 |
| OQ-05 | - | - | S25, S30 |
| OQ-06 | - | - | S17, S30, S31 |
| OQ-07 | - | - | S17, S29 |
| OQ-08 | - | - | S05, S12, S18, S20, S25, S26, S31, S32, S40 |
| OQ-09 | - | - | S01, S02, S05, S06, S07, S14, S18, S19, S27, S28, S34, S37 |
| OQ-10 | - | - | S01 |
| OQ-11 | - | - | S10 |
| OQ-12 | - | - | S19, S23 |
| OQ-13 | - | - | S01, S42 |
| OQ-14 | - | S27 | S11 |
| OQ-15 | - | - | S08, S12 |
| OQ-16 | - | - | S04, S38 |
| OQ-17 | - | - | S24, S25 |
| OQ-18 | - | - | S21, S22, S29 |
| OQ-19 | - | - | S08, S37, S41 |
| OQ-20 | - | - | S16, S24, S33, S37, S38 |

## 6. Assumptions inside the stage plans

No stage adds a feature or a technology that the master plan does not contain. Where the plan was silent, the stage plans assume the following; each needs the user's confirmation and is tracked under the ID shown.

| Assumption | Why it was needed | ID |
| --- | --- | --- |
| Folder layout of the repository | Rules files load by path | OQ-10, ADR-0002 |
| A plain list of system notices in S20 and push in S32, before announcements in S40 | The plan tells leaders and owners things in Stages 3 to 5 but builds the channel in Stage 6 | OQ-02 |
| Basic backups in S03, the rest of OP1 in S34 | The plan needs restores from Stage 1 but lists OP1 under Stage 5 | OQ-03 |
| The technical team publishes forms and sets the location rule until S41 | Stage 2 needs both; the Forms area is Stage 6 | OQ-15 |
| CO2 delivered in S22; EN8 finished in S19 and S22 | They need areas, roles and photos, which arrive in Stage 3 | OQ-01 |
| The permission matrix is followed where the prose differs | The plan generates the permission tests from the matrix | OQ-04, OQ-06, OQ-07 |
| A stage with steps only people can do stays IMPLEMENTED until they record results | A coding session cannot run a pilot, a usability trial or an outside security test | OQ-20 |
| Developer aids not named in the plan: a developer set-up note, test records under `docs/test-records/`, a fault-injection tool, a test-group flag on phones | Needed to carry out tests the plan does name (Part 16, tests 4 to 8; Part 7, test group) | None |

## 7. Why 42 stages and not 35 to 40

The first release is split into 42 stages: 41 build stages and the pilot. That is two more than the range asked for. The reasons:

- Six stages were blocked by a decision or an outside input when this was planned (S03, S24, S27, S39, S41, S42; S27 has since been unblocked). Each is kept as its own stage so that it blocks nothing else. Merging any of them into a neighbour would block that neighbour too.
- The master plan sizes the first release at about 1,300 hours. At 42 stages each is already a large single session; fewer stages would make several of them too big to finish and test in one sitting.
- Each phase ends with a stage that runs the plan's own acceptance list for that phase, so that the plan's rule holds: a stage that has not passed does not hand over.

Merges that would bring the count to 40, if the user prefers: S28 with S31 (duplicates with the quality marker), and S35 with S36 (the request route with the analytics proof). Neither is recommended, because the halves have different dependencies and tests.

## 8. Planning audit record

Carried out on 2026-12-19 at the end of the planning session, by script and by reading. "Stage files" means the 42 files `docs/stages/S01` to `S42`.

| Check | Method | Result |
| --- | --- | --- |
| Every requirement code maps to at least one stage | Script over the stage data: 67 codes (EN 8, CO 11, SY 9, PE 9, MA 5, QL 9, AN 4, FM 4, OP 4, LA 4) | Pass. 67 of 67 covered; table in section 1. |
| Every uncoded obligation in Parts 1 to 21 maps to a stage, a rule, or a later outline item | Read the master plan end to end and listed obligations by part; script checked every stage ID cited exists | Pass. Table in section 2. Items for people are in OPEN-QUESTIONS Part C. |
| Every acceptance item in Part 18 (Stages 1 to 6 and the pilot) appears in a stage's acceptance criteria | Compared item by item | Pass. They sit in S04, S06, S07, S08, S12, S16 to S18, S21 to S24, S26 to S28, S32 to S42. |
| Every stage has measurable acceptance criteria | Script: at least four criteria per stage and at least one stated number; then read each | Pass. 42 of 42. Some criteria need people or real devices (OQ-20). |
| Every stage file has all required sections | Script: 15 headings in each of 42 files | Pass. |
| Dependencies point only backward, so there is no cycle | Script: every dependency has a lower stage number | Pass. |
| No unauthorised feature or technology | Read each stage's scope against the plan; searched the new documents for names of technology the plan leaves out | Pass, with the assumptions in section 6. Technology names appear only in "left out" lists. |
| Nothing is marked READY, IN PROGRESS, IMPLEMENTED or TESTED | Script over ROADMAP and the Status line of each stage file | Pass. 36 PLANNED, 6 BLOCKED. Later work: 15 items NOT PLANNED. |
| ROADMAP, PROGRESS and stage files agree on status | Script compared the roadmap table with each stage file; PROGRESS's blocked list compared by reading | Pass. |
| Open decisions are linked to the stages they affect | Script: every D and OQ ID used in a stage file is defined in OPEN-QUESTIONS; the stage lists under each OQ match the stage files | Pass. Table in section 5. |
| Blocked stages name the decision that blocks them | Read | Pass. S03: D14. S24: D2, D3, D6. S27: boundary files, OQ-14, D5. S39: D2, D8, D17. S41: D7. S42: D2. |
| Update, same day: the boundary files arrived | The user supplied them; saved in `data/boundaries/` and checked (see PROVENANCE there). Status script and link script run again | S27 moved from BLOCKED to PLANNED in its stage file, ROADMAP and PROGRESS. Now 37 PLANNED, 5 BLOCKED. Rows above record the state before this. |
| Update, same day: Kannada place names written | On the user's instruction; `data/reference/places/`. Script: the 31 districts and 240 taluks match the boundary list; only Kannada letters | Pass for completeness and form. Correctness of spelling is not checked: it needs a native reader (D5, OQ-16). No status changed. |
| Links between documents resolve | Script over every relative link in the new files | Pass. No broken link. |
| Size limits | `wc -l` | Pass. `CLAUDE.md` 87 lines (limit 100). Rules files 25 to 64 lines (limit about 150). Stage files 102 to 121 lines (target about 120). PROGRESS 66 lines. Decision files at most 23 lines. |
| The master plan and the earlier draft are unchanged | `git status` | Pass. |
| A new session can resume without this conversation | Walked the resume procedure in `CLAUDE.md` from a cold start: index, roadmap, ledger, S01 | Pass. The ledger states the mode, the next action and the first file to read. |
| No real personal data, secrets or keys | Read the new files | Pass. The documents hold no personal data. |

Known weaknesses of this audit, stated plainly:

- The uncoded-obligation table was built by one reader. A second read of Parts 7 to 9 against section 2 before Phase 2 starts would be cheap insurance.
- "Small enough for one session" is a judgement. S10, S17, S27 and S34 are the largest; if a session cannot finish one, it should stop at a clean point and record it, not split the stage silently.
- The Claude Code documentation for `CLAUDE.md` and `.claude/rules/` was read online on the audit date. The format may change; `planning-docs.md` does not restate it.
