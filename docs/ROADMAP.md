# Roadmap

One line per stage, in the order the work is done. The order of work lives here and nowhere else. Current position and handoff notes are in [PROGRESS](PROGRESS.md). Detail is in each stage file under [stages/](stages/README.md).

This file holds no dates, hours or history. The master plan's own six stages are called phases here; each is split into stages sized for one focused working session. Why there are 57 stages for the first release, and how the earlier 42 map to them, is in [plan-amendments](plan-amendments.md) (PA-18). Phases 7 to 10 (S58 to S70) are the desktop application (PA-40): S58 may start once S57 is TESTED, and the desktop reaches live data only when G4 is signed.

## Status words

Used with exactly these meanings in this file, in PROGRESS and in every stage file. This is the only place they are defined.

| Status | Meaning | Evidence needed to enter it |
| --- | --- | --- |
| NOT PLANNED | Only an outline exists. | None. |
| PLANNED | A complete stage file exists. No work has started. | The stage file has every section of the template. |
| BLOCKED | Work cannot start or continue because of a product decision only the owner can make, with no safe default. | The decision's ID is in the stage file and in PROGRESS. |
| READY | Planned, and nothing stops the start. | Every dependency is TESTED; every input is present or has its documented stand-in; no blocking decision is open; the owner's one standing instruction to build is recorded in PROGRESS. |
| IN PROGRESS | A session has begun the work. | The stage file's Progress notes show which activities are done and which remain. |
| IMPLEMENTED | Every activity is done and the code is committed, but at least one [A] criterion has no recorded passing result. | The open criteria are listed in the stage file. |
| TESTED | Verified by everything a development session and CI can run. The next stage may start. | Every [A] criterion has a recorded passing result, and every [X] criterion has passed against its stand-in, unless its row says it has none. Every CI workflow, the nightly ones included, is green on the stage's last commit that changes anything outside `docs/`, with the commit and run recorded (PA-48). Every [F] and [X] criterion is entered in [FIELD-VERIFICATION](FIELD-VERIFICATION.md). The only items that may stay open are those rule 5 of "How work proceeds" allows, each listed in PROGRESS. |
| ACCEPTED | Also verified by people, real phones and real accounts. | Every [F] and [X] criterion of the stage has a recorded passing result in FIELD-VERIFICATION. A stage with a row under a later gate (an iPhone check, for example) becomes ACCEPTED at that gate. |

Criteria classes, used in every stage file:

- **[A] Automated.** Checked by a command in the session or by CI, including the CI phone emulator. The result is a number or pass/fail with the command and run.
- **[F] Field.** Needs a person, a physical phone, real members or an outside firm.
- **[X] External.** Needs a real account, credential or hosted service. It is proven now against a stand-in, and run again by a written runbook when the real thing exists.

Rules:

- TESTED lets work move on. It never means field-verified, and no document may say it does.
- ACCEPTED is reached at the four release gates below. No one is let in before the gate that covers them is signed; later work of TESTED stages reaches people already let in through the release gate ("Release gates" below).
- A failed check of any class opens a fix rated by the severity scale in `.claude/rules/tests-ci.md`. Severity 1 and 2 fixes come before any new stage. While no real data exists (before gate G1 is signed), a session fixes them at once and does not ask (PA-48).
- BLOCKED is not used for accounts, hosting, legal review, credentials or other things people arrange. Those are inputs with stand-ins ([plan-amendments](plan-amendments.md), PA-02).
- A status change is made in three places in the same commit: the stage file, this file, PROGRESS.
- Normally one stage is IN PROGRESS at a time. Two developers may run two stages at once only when neither depends on the other.

## How work proceeds

The build runs unattended (PA-48, [ADR-0053](decisions/0053-the-build-runs-unattended.md)). The owner is one person. He gives each session one word, "Proceed", and looks again at Stage 70. Nobody answers questions in between.

1. **The start.** Building begins only when the owner plainly says to begin Stage 1 (for example "Start building Stage 1"). The session that receives it quotes it in PROGRESS, with the date, as its first commit. Until it is quoted, "Proceed" starts nothing: the session says so and stops. Once it is quoted, "Proceed", or any go-ahead, means: continue from PROGRESS's next action. No session asks again.
2. **The branch.** All work is on the one build branch named in PROGRESS. Pull it first. Never force-push, never rewrite history, never leave work on another branch. If a session is not allowed to push to the build branch, it starts its own branch from the build branch's newest commit, writes that branch's name in PROGRESS as the build branch in its first commit, and pushes there. So at the start a session also looks on the remote for a branch that contains the build branch and is ahead of it, and continues from the furthest one. A session opened on any other branch, `main` included, switches to the build branch first. "The base" for any comparison in a stage file is the build branch's last green commit.
3. **Start of a session.** Read CLAUDE.md's list. Then compare `git log`, the last CI and nightly runs and the ticked activities with PROGRESS; where they differ, the repository is the fact and PROGRESS is corrected first. Run the existing tests. If they or CI are red, repair that before any new work. If the last session died part-way, finish or redo its open activity from the files as they are.
4. **During a session.** One stage at a time, in the order below; a stage starts when it is READY, and a session may go on to the next stage when one is finished. Several agents may prepare parts of the next stages in worktrees; they are integrated, checked and recorded in this order, by the lead session alone (PA-54). After each activity: run its tests, tick its line in the stage file, update PROGRESS's "Now" and "Next action", commit, push. Where one tick line covers several activities, the number of the last one finished is written after it. A session that is running out of room stops after a push, never in the middle of an edit.
5. **Never stall, never pretend.** No session waits for the owner, with one exception: the instruction to begin Stage 1 (rule 1). Every other row under "Decisions that need the owner" in [OPEN-QUESTIONS](OPEN-QUESTIONS.md) has a default or a stand-in.
   - A criterion about saved records, access, privacy or sync correctness is never passed over: keep fixing. If the only thing missing is CI capacity (no minutes, no emulator), run every test that needs none, list the criterion in PROGRESS under "Waiting for the owner", and go on with the next stage; the stage stays IMPLEMENTED until the criterion has run, that run comes first when capacity returns, and this is the one case where a stage may start on a dependency that is not yet TESTED.
   - A timing or size limit that is missed on the CI stand-in, with correct code, after three measured attempts: record the values in the stage file and in PROGRESS under "Waiting for the owner", leave the criterion unticked and its gate row open, and the stage may become TESTED. The gate still blocks the release.
   - Any other criterion that needs something outside the code (CI capacity, an account, a device, a person): the same. A check that requires every named [A] result (`phase-codes`, `desk-acceptance`) lists such an item as OPEN with its PROGRESS line and does not fail on it.
   - A decision nobody has made: take the simplest option that keeps every record and adds no step for a volunteer, write it in OPEN-QUESTIONS as a default and in PROGRESS, and go on.
   - A stage whose work needs people (S32, a store upload, a gate sign-off) stays as it is and the next stage is taken.
6. **End of a session.** CLAUDE.md's list, then a clean tree, everything pushed, and CI checked.
7. Everything else follows the documented default, and the session records what it did.

## Release gates

The only points where engineering waits for people. Each gate's checklist is in [FIELD-VERIFICATION](FIELD-VERIFICATION.md): every [F] and [X] criterion is a row there under the gate that first needs it, which is the gate the criterion names, or else the gate of its stage's phase (G1 for S01 to S31, G2 for S32 to S54, G3 for S55 to S57, G4 for S58 to S70). The inputs people supply are rows there too (PA-23).

| Gate | Opens | Needs |
| --- | --- | --- |
| G1 Pilot | Real members in two taluks use the pilot build | S01 to S31 TESTED; every row under G1 passed: the inputs for the pilot, test and live provisioned by the runbook, and the checks placed there (those of S01 to S31, and S39's record of the lawyer's view); the owner's sign-off |
| G2 Android opening | First districts on Android | G1 signed; S33 to S54 TESTED; every row under G2 passed, including the pilot's results (S32 ACCEPTED) and the go-live checklist (S54); the owner's sign-off |
| G3 Complete first release | The whole state, Android and iPhone | G2 signed; S55 to S57 TESTED; every row under G3 passed, including the iPhone checks earlier stages placed there; the owner's sign-off |
| G4 Desktop application | The desktop application on live data, for the people an owner grants desk access (PA-40) | G3 signed; S58 to S70 TESTED; every row under G4 passed, including the outside security test of the desktop, the hosted load run with desk traffic and the lawyer's view of desk exports; the owner's sign-off |

A gate opens only when every row under it has passed. A stage becomes ACCEPTED when all its rows have passed, so one with a row under a later gate is ACCEPTED at that gate. A gate lets new people in, by invitation: G1 the pilot (its collectors and leaders in the pilot taluks, the owners, super admins and data team, and the committee's reviewers), G2 the first districts, G3 the whole state, G4 desk users to live data (before G4 the desktop reaches only the test environment and synthetic data). Later work reaches people already let in before the next gate, because that gate's own rows measure it (the plan's Stage 4 has the committee review the pilot data in the app; its Stage 5 sends a staged update to the pilot group; its Stage 6 sends a new build to the open areas). Only work of TESTED stages is released this way, through S29's release gate, in Part 19's order (internal testers, then the pilot group, then a share of members, then everyone); a table change released to live before S44 is first rehearsed on a restore target (S31's runbook, part F). Letting in people whom no signed gate has opened is an exception only the owner can make, recorded as a row in [plan-amendments](plan-amendments.md). Engineering does not wait at a gate. Stages after S31 do not depend on S32, so Phase 4 proceeds while the pilot runs; S32 itself is never READY before the owner has signed G1. A gate may be signed long after its stages are TESTED, even after S70: it then uses the newest TESTED production build and the finished tools, not the build that existed when the stage was written (PA-48).

## Phase 1. First record end to end (master plan Stage 1)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S01](stages/S01-repo-toolchain-ci.md) | Repository, toolchain and CI baseline | IMPLEMENTED | - |
| [S02](stages/S02-server-data-foundations.md) | Server data foundations: database, ledger, route registry, worker | TESTED | S01 |
| [S03](stages/S03-deployable-package-backup-scripts.md) | Deployable package, production-like stack, backup and restore scripts | IMPLEMENTED | S02 |
| [S04](stages/S04-design-system-gallery.md) | Design system, language mechanics and the component gallery | IMPLEMENTED | S01 |
| [S05](stages/S05-welcome-otp-sessions.md) | Welcome, language, OTP sign-in and sessions | TESTED | S02, S04 |
| [S06](stages/S06-encrypted-store-record-bytes.md) | Encrypted store, per-member database and record bytes | TESTED | S04, S05 |
| [S07](stages/S07-core-form-save.md) | The fixed core form and Save | TESTED | S06 |
| [S08](stages/S08-sync-route-receipts-projector.md) | Server sync route, signed receipts and the register projector | TESTED | S02, S05, S06 |
| [S09](stages/S09-sender-fault-harness-phase1.md) | Phone sender, fault harness and Phase 1 acceptance | IN PROGRESS | S03, S07, S08 |

## Phase 2. Complete collection, offline hardened (master plan Stage 2)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S10](stages/S10-versioned-form-definitions.md) | Versioned form definitions | IMPLEMENTED | S08, S09 |
| [S11](stages/S11-form-engine-conditions-checks.md) | Form engine: conditions, checks and form behaviour | IMPLEMENTED | S04, S10 |
| [S12](stages/S12-household-member-entry-review.md) | Household and member entry, review and saved | IMPLEMENTED | S07, S11 |
| [S13](stages/S13-drafts-consent-resume.md) | Drafts, crash safety, consent and resume | IMPLEMENTED | S12 |
| [S14](stages/S14-place-lists-pickers.md) | Place lists and pickers | IMPLEMENTED | S10, S12, S13 |
| [S15](stages/S15-location-duplicate-warnings.md) | Location rule and the duplicate warnings | IMPLEMENTED | S13, S14 |
| [S16](stages/S16-full-sync-engine.md) | The full sync engine | IMPLEMENTED | S09, S12, S13 |
| [S17](stages/S17-checkins-secured-trim-reconciliation.md) | Check-ins, the secured marker, trimming and nightly reconciliation | IN PROGRESS | S03, S10, S13, S14, S15, S16 |
| [S18](stages/S18-home-my-entries-settings-shell.md) | Home, My entries, sync details and the settings shell | IN PROGRESS | S13, S16, S17 |
| [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) | App lock, step-up proof, guarded sign-out and nudges | PLANNED | S18 |
| [S20](stages/S20-practice-mode.md) | Practice mode | PLANNED | S13, S15, S18, S19 |
| [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | Upgrade safety, low-cost phone speed and Phase 2 acceptance | PLANNED | S14, S15, S19, S20 |

## Phase 3. People, roles and access, then the pilot (master plan Stage 3 and the pilot)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S22](stages/S22-assignments-permission-matrix-check.md) | Assignments, the permission matrix and the one check | PLANNED | S05, S14, S17, S19 |
| [S23](stages/S23-permission-retrofit-generated-tests.md) | Permission retrofit, generated tests and response scans | PLANNED | S15, S18, S19, S22 |
| [S24](stages/S24-invitations-otp-protection.md) | Invitations and OTP protection | PLANNED | S18, S19, S23 |
| [S25](stages/S25-onboarding-profile-photo-settings.md) | Onboarding, profile, photo and settings | PLANNED | S03, S15, S18, S24 |
| [S26](stages/S26-phone-binding-sessions-pinning-inbox.md) | Phone binding, sessions, the pinned connection and the inbox | PLANNED | S16, S17, S19, S23, S25 |
| [S27](stages/S27-member-lifecycle-held-list.md) | Member lifecycle and the held list | PLANNED | S23, S26 |
| [S28](stages/S28-team-tab-organisations-viewing-switch.md) | Team tab, organisations and the viewing switch | PLANNED | S24, S25, S27 |
| [S29](stages/S29-release-build-pipeline.md) | Release build pipeline and signing | PLANNED | S21, S26 |
| [S30](stages/S30-observability-pilot-readiness.md) | Observability baseline and pilot readiness | PLANNED | S03, S17, S22, S23, S29 |
| [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | Demonstration sign-in, Phase 3 acceptance and the pilot build | PLANNED | S21, S28, S29, S30 |
| [S32](stages/S32-pilot-two-taluks.md) | Pilot in two taluks, and its fixes (field stage, gate G1) | PLANNED | S31 |

## Phase 4. Map, basic overview and quality essentials (master plan Stage 4)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S33](stages/S33-approvals-audit-trail.md) | Approvals mechanism and the audit trail in full | PLANNED | S28, S31 |
| [S34](stages/S34-daily-totals-basic-overview.md) | Daily totals and the basic overview | PLANNED | S17, S28, S31 |
| [S35](stages/S35-map-data-area-figures.md) | Map data pipeline and area figures | PLANNED | S14, S34 |
| [S36](stages/S36-map-screen-assignment.md) | The district and taluk map screen, with assignment | PLANNED | S28, S35 |
| [S37](stages/S37-duplicate-finding-review.md) | Duplicate finding and review | PLANNED | S33, S34 |
| [S38](stages/S38-held-records-corrections.md) | Held records and corrections | PLANNED | S27, S33, S34, S37 |
| [S39](stages/S39-withdrawals-erasure-family-requests.md) | Withdrawals, erasure and families' requests | PLANNED | S33, S34, S37, S38 |
| [S40](stages/S40-quality-marker-verification-calls.md) | Quality marker and verification calls | PLANNED | S34, S35, S37, S38, S39 |
| [S41](stages/S41-owner-alerts-digest-push-freeze.md) | Owner alerts, the daily digest, push and the owner lock | PLANNED | S26, S33, S40 |
| [S42](stages/S42-status-card-ledger-checksum.md) | The status card and the ledger checksum to owners | PLANNED | S17, S33, S34, S41 |
| [S43](stages/S43-register-rebuild-phase4-acceptance.md) | Register rebuild, recovery tests and Phase 4 acceptance | PLANNED | S36, S37, S38, S39, S40, S41, S42 |

## Phase 5. Hardening and launch readiness (master plan Stage 5)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | Backups in full, restore drills and migration rehearsal | PLANNED | S03, S43 |
| [S45](stages/S45-monitoring-alerts.md) | Monitoring and alerts in full | PLANNED | S30, S41, S43, S44 |
| [S46](stages/S46-procedures-operations-documents.md) | Written procedures and operations documents | PLANNED | S44, S45 |
| [S47](stages/S47-named-data-request-weekly-sheet.md) | The named data request route and the weekly totals sheet | PLANNED | S33, S34, S41, S46 |
| [S48](stages/S48-analytics-proof-reports-contract.md) | Proof for later analytics and the reports contract | PLANNED | S34, S37 |
| [S49](stages/S49-portable-export-data-dictionary.md) | Portable export and the data dictionary | PLANNED | S33, S44, S46, S48 |
| [S50](stages/S50-in-app-help-training.md) | In-app help and training material | PLANNED | S20, S21, S28, S39 |
| [S51](stages/S51-load-performance-testing.md) | Load and performance testing | PLANNED | S44, S45, S47, S48, S49 |
| [S52](stages/S52-security-testing-hardening.md) | Security testing and hardening | PLANNED | S46, S47, S49, S50 |
| [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | Upgrade tests and the device protocol | PLANNED | S29, S50, S51 |
| [S54](stages/S54-android-release-readiness-go-live.md) | Android release readiness and the go-live checklist | PLANNED | S51, S52, S53 |

## Phase 6. Announcements, form management and iPhone (master plan Stage 6)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S55](stages/S55-announcements.md) | Announcements | PLANNED | S36, S41, S49, S50 |
| [S56](stages/S56-forms-area-data-team.md) | The Forms area for the data team | PLANNED | S10, S15, S33, S34, S38, S41, S49, S50 |
| [S57](stages/S57-iphone-complete-release-acceptance.md) | iPhone verification, the complete release and first-release acceptance | PLANNED | S54, S55, S56 |

## Phase 7. Desktop foundation (master plan Part 22; PA-40)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S58](stages/S58-desk-server-surface.md) | Desk server surface: grants, the reading login, the desk process and the contract | PLANNED | S33, S48, S57 |
| [S59](stages/S59-electron-shell-security-build.md) | Electron shell, security baseline, build, signing and updates | PLANNED | S29, S58 |
| [S60](stages/S60-desk-sign-in-computers-grants.md) | Desk sign-in, computer binding, idle lock and grants | PLANNED | S58, S59 |

## Phase 8. Reading and counting (master plan Part 22; PA-40)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S61](stages/S61-desk-records-browsing.md) | Records: area tree, household lists and detail, freshness | PLANNED | S60 |
| [S62](stages/S62-desk-search.md) | Record search | PLANNED | S37, S61 |
| [S63](stages/S63-desk-statistics.md) | Statistics: combinable filters, totals, percentages and crosses | PLANNED | S48, S61 |

## Phase 9. Exports (master plan Part 22; PA-41)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S64](stages/S64-export-engine-server.md) | Export engine on the server: series, runs, chunks and checks | PLANNED | S39, S58 |
| [S65](stages/S65-desk-downloads-local-dataset.md) | Download manager and the encrypted local dataset | PLANNED | S60, S61, S64 |
| [S66](stages/S66-desk-saved-files-export-register.md) | Saving files, the export register and erasure follow-through | PLANNED | S65 |

## Phase 10. Maps, charts, owner tools and the desktop release (master plan Part 22; PA-40)

| Stage | Title | Status | Depends on |
| --- | --- | --- | --- |
| [S67](stages/S67-desk-maps-constituencies.md) | District and taluk maps, and constituency links | PLANNED | S35, S63 |
| [S68](stages/S68-desk-charts-trends-collector-reports.md) | Charts, comparisons, trends, collector reports and PDF summaries | PLANNED | S63 |
| [S69](stages/S69-desk-owner-tools-audit-procedures.md) | Owner tools: export register, audit search and desk procedures | PLANNED | S46, S61, S62, S66 |
| [S70](stages/S70-desk-security-load-release.md) | Desktop security test, load with desk traffic, and the desktop release (gate G4) | PLANNED | S62, S66, S67, S68, S69 |

## After the first release

Outline only. These have no stage files and no acceptance criteria yet; see [the outline](stages/after-first-release-outline.md). The analytics items A01 to A10 are now the desktop application's stages S58 to S70, except A05 and part of A09, which stay here (PA-40). C01 must be planned properly by the middle of the count. X01 (voice announcements) and X02 (per-member delivery lists) were dropped by the owner ([plan-amendments](plan-amendments.md), PA-31 and PA-30); their IDs are not reused.

| Item | Title | Status |
| --- | --- | --- |
| M01 | Platform upgrade during the count (toolchain, store minimums) | NOT PLANNED |
| C01 | Closure tools (built during the count, before the closing date) | NOT PLANNED |
| A05 | Desktop: desk review tools for duplicates, held records and quality (they write; each needs its own justification and amendment) | NOT PLANNED |
| A09 | Desktop: invitations from a list and the register of families' requests (they write) | NOT PLANNED |
| X03 | Priority 3, optional: tablet-specific layouts | NOT PLANNED |
| X04 | Priority 3, optional: a wording editor for the data team | NOT PLANNED |

## If the whole state must open sooner

The master plan (Part 17) names what to defer, in this order: the Forms area (S56), iPhone (S57), announcements (S55), verification calls in the app (part of S40), dark theme (part of S04), profile photo (part of S25). It recommends deferring nothing in Phases 1 to 5. Deferring is the owner's decision: record it as a row in [plan-amendments](plan-amendments.md), from Part 17's list, then change the lines above.

If Apple is late at G3, Android opens the state on its date (Part 18, Stage 6; D8). The owner records that as a row in plan-amendments deferring S57's iPhone part: S57's iPhone rows, and the rows earlier stages placed under G3 for an iPhone, then form the checklist of a later iPhone release, which needs every one of them passed; every other G3 row still applies.
