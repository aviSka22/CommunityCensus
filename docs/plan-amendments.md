# Plan amendments

The register of every change to the approved master plan. The text of `docs/master-plan.md` is never rewritten; this file says what has changed, why, and what replaces it. Where an amendment and the plan's text differ, the amendment wins. Everything the plan says that is not listed here stands.

**Authority.** The owner's final revalidation brief of 2026-12-19 told the planning session to challenge the plans, to update the master plan where necessary, never to overwrite an approved decision silently, and to record why a decision changed and what replaced it. Each amendment below was made under that instruction after six independent audits. All are open to the owner's review in the pull request; an amendment the owner rejects is struck here with the date and reason.

**Kinds.** *Owner requirement*: asked for in the brief. *Correction*: the plan contradicted itself or could not work as written. *Clarification*: the plan was silent and work needed an answer. *Reordering*: the same work, in a different stage.

| ID | Kind | The plan said | Now | Why |
| --- | --- | --- | --- | --- |
| PA-01 | Owner requirement | Part 18: "A stage that has not passed does not hand over to the next." Acceptance lists mix checks a session can run with checks that need people and real phones. | A stage hands over when everything a session and CI can run has passed (TESTED). Checks that need people, phones or real accounts are tracked in `docs/FIELD-VERIFICATION.md` and gate the three releases, not the next stage. Nothing reaches real members without them. | The owner wants the stages worked in order without his supervision, and no false claims. 26 of the 42 earlier stages had a check only a person could do. |
| PA-02 | Owner requirement | Decisions 1 to 17 "need your approval"; D1 and D16 are needed "before anything is built"; several stages waited for accounts, hosting and legal review. | Accounts, hosting, legal review and credentials are inputs with documented stand-ins and never block engineering. A plan decision that carries a recommendation is adopted as the default and stays changeable until the stage that uses it starts. Only the decisions listed under "Decisions that need the owner" in OPEN-QUESTIONS wait for him. | The brief: these prerequisites "are considered planned and will be arranged separately". |
| PA-03 | Reordering | Part 18 puts the inbox and push in Stage 6. Parts 3, 9 and 12 need leaders and owners to be told things from Stage 3. | The inbox and system notices are built in Phase 3 (S26), push in Phase 4 (S41), and composing announcements in Phase 6 (S55), on one inbox model. | The plan's order could not work (earlier OQ-02). |
| PA-04 | Reordering | OP1 (backups) is assigned to Stage 5, yet Stage 1 needs backups from the first day and Stage 2 needs a verified off-site copy. | Backup, restore and verification scripts are built and proven in Phase 1 (S03). OP1 is completed in Phase 5 (S44). | Earlier OQ-03. Phones trim records on the strength of the backup. |
| PA-05 | Reordering | Part 19: practice mode "is part of Stage 5". | Practice mode is built in Phase 2 (S20), before the pilot build. | Training enrols practice families, and the pilot trains members first. Without it, practice entries would become real register rows before withdrawal exists. |
| PA-06 | Reordering | Nightly reconciliation is in Stage 4; error reports, the uptime check and the breach procedure are in Stage 5. | Reconciliation and the ledger check are built in Phase 2 (S17). Error reports, the uptime check, alerts to the technical team and the one-page breach procedure are built before the pilot (S30). | The pilot's own acceptance needs a balanced reconciliation every night, and real family data first exists in the pilot. |
| PA-07 | Reordering | Release builds, signing, the archive of released builds and over-the-air updates first appear in Stage 5. | One stage before the pilot build (S29) owns build variants, signing, version numbers, the build archive and the update channel. The update client is installed in S01. | An update channel and its signing certificate are compiled into each build, so the pilot build could not otherwise receive a wording fix. Upgrade tests need every earlier build. |
| PA-08 | Owner requirement | Part 19: "The app reaches members through the two stores." | The stores stay the main route. The pipeline also produces a signed APK for direct hand-out on Android, and the iPhone app is prepared for unlisted distribution, with TestFlight for the pilot only. The limits of each route are written down in `docs/architecture/release-and-operations.md`. | The brief asks for distribution that does not depend only on public stores, with the real restrictions documented. |
| PA-09 | Owner requirement | Part 9: nobody downloads anything; a named extract covers one district at most. No complete export is described. | A portable export exists as a technical-team script, never a screen or a route: the whole register in CSV and JSON with a schema, code lists and checksums. It is written into the encrypted offline copy and the closure archive. Releasing a full export to anyone else needs two owners through the approvals mechanism. | The brief: the organisation must not be locked into one application, database or vendor. |
| PA-10 | Correction | Part 11: "Firebase, for push only." | Android phones are reached through Firebase. iPhones are reached through Apple's push service directly. No push goes through a third relay. | The library gives an Apple token on iPhone, so Firebase alone does not reach iPhones without adding Firebase's iPhone software. |
| PA-11 | Clarification | Part 7: drafts "are never removed by the app". A family that does not agree has nothing stored. | The app still never removes a draft by itself. A member may discard their own unfinished draft after a confirmation; it is then erased. A saved record can never be discarded. | A family that stops part-way has not agreed to be recorded, and mistaken starts otherwise pile up. |
| PA-12 | Correction | Part 7: consent is step 1 and place is step 2, yet the declined tally is "for that village". "Who is answering" is picked from the members list but asked before members exist. The head's name is typed in step 3 and again as a member. | On a decline the app shows the remembered village with a Change button and stores only the village and a count. "Who is answering" is asked at the end of the members step. The head typed in step 3 becomes member 1, already filled in. | The steps could not be built as written. |
| PA-13 | Correction | Parts 10 and 15 restore live backups to "a test server". Parts 16 and 19 say test servers never hold real family data. | A restore of live data goes to a restore target: a short-lived, isolated database inside the live account, unreachable by test builds, destroyed after the run with the destruction logged. | The two rules contradicted each other. |
| PA-14 | Clarification | Part 4: leaders read named records "if switched on", yet they must review duplicates and held records, approve corrections and make verification calls. | The viewing switch governs browsing. A review task gives a logged, online read of only the records in that task, whatever the switch says. The switch is off by default. | With viewing off, review work would stall. The plan already treats the data team this way. |
| PA-15 | Correction | Stage 4 tests use "the pilot data". | Engineering checks use a synthetic set shaped like pilot data. Real pilot records are reviewed only on live, through the app. | Test servers never hold real family data. |
| PA-16 | Clarification | Part 11 leaves out "container orchestration". | The server is packaged as one container image, run as the API, the worker and the migration job. No orchestrator is used. | Packaging is not orchestration; it keeps CI and live identical and makes roll-back the previous image. |
| PA-17 | Clarification | Part 9 lists seven two-person actions; Part 12 adds switching off more than 20 members. The table sketch has one decider. | Nine kinds go through the one approvals mechanism: the seven, bulk switch-off, and release of a full export (PA-09). A request can need more than one confirmer. | Erasure needs an owner and one more; a core form change needs a data team member and an owner. |
| PA-18 | Reordering | The earlier planning set had 42 stages. | 57 stages: the largest stages are split, and three areas that had no stage are added (release pipeline, observability and pilot readiness, portable export). The mapping is below. | Two audits found the largest stages too big to finish and verify in one session, and found release engineering missing. |
| PA-19 | Correction | Part 9: "All tokens die on deactivation or a lost-phone report." Part 8: a switched-off member's phone and an old phone "can still upload". | Each phone gets an upload credential at first sign-in. It works only for sending records and checking in, never for reading, and survives sign-out, switch-off, a new phone and a lost-phone report. Records that arrive on it alone are held. | Without it, the plan's own promise that a switched-off phone can still upload could not be kept. |
| PA-20 | Clarification | Erasure needs "two people" (QL4), "an owner and one more owner or super admin" (Part 9), "2, with an owner" (matrix). | A leader logs the family's request. Two different people then approve it, at least one of them an owner, neither of them the person who logged it or the collector. | The strictest reading that fits all three texts (earlier OQ-05). |
| PA-21 | Clarification | The permission matrix has 35 rows; the app needs more routes than that. Prose and matrix differ in places. | The matrix is authoritative where prose differs. Routes the matrix does not list get rows derived by written rules, recorded in `docs/architecture/security.md` and approved once with this register. | Otherwise every new route would need the owner. |
| PA-22 | Clarification | Part 8 is silent on a phone used by two members, and on a database whose key is lost. | Each member has their own encrypted database on a phone. Nothing ever deletes or recreates a database; an unreadable one is set aside and kept. | Both cases could otherwise destroy unsent records. |

## Stage numbering (PA-18)

| Earlier | Now | Earlier | Now |
| --- | --- | --- | --- |
| S01 | S01 | S22 | S28 |
| S02 | S02 | (new) | S29 release pipeline |
| S03 | S03, restructured | (new) | S30 observability and pilot readiness |
| S04 | S04 | S23 | S31 |
| S05 | S05 | S24 | S32 |
| S06 | S06, S07 | S25 | S33 |
| S07 | S08, S09 | S26 | S34 |
| S08 | S10 | S27 | S35, S36 |
| S09 | S11 | S28 | S37 |
| S10 | S12, S13 | S29 | S38 |
| S11 | S14 | S30 | S39 |
| S12 | S15 | S31 | S40 |
| S13 | S16 | S32 | S41 |
| S14 | S17 | S33 | S42, S43; reconciliation to S17 |
| S15 | S18, S19 | S34 | S44, S45, S46; parts to S03 and S30 |
| S16 | S21 | S35 | S47 |
| S17 | S22, S23 | S36 | S48 |
| S18 | S24 | (new) | S49 portable export |
| S19 | S25 | S37 | S51, S52, S53 |
| S20 | S26 | S38 | S20 practice mode, S50 help and training |
| S21 | S27 | S39 | S54 |
|  |  | S40, S41, S42 | S55, S56, S57 |

## What the audits confirmed and left unchanged

The stack (React Native with Expo and TypeScript, FastAPI, PostgreSQL with PostGIS, encrypted SQLite); one app, one server program, one database, one worker; the four conditions of a successful sync; submissions kept as received and a register that can be rebuilt; no sync framework; trimming only after a verified backup and seven days; access by role and area; two-person approvals; no deletion; the inbox as the delivery and push as the bell; five backup layers and a monthly drill; four tabs and one large Add household button; record states in the member's own words. Each was challenged against its strongest alternative and kept.
