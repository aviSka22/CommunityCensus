# Roadmap

One line per stage, in the order the work is done. The order of work lives here and nowhere else. Current position and handoff notes are in [PROGRESS](PROGRESS.md). Detail is in each stage file under [stages/](stages/README.md).

This file holds no dates, hours or history. The master plan's own six stages are called phases here; each is split into stages small enough for one session.

## Status words

Used with exactly these meanings in this file, in PROGRESS and in every stage file. This is the only place they are defined.

| Status | Meaning | Evidence needed to enter it |
| --- | --- | --- |
| NOT PLANNED | Only an outline exists. | None. |
| PLANNED | A complete stage file exists. No work has started. | The stage file has every section of the template. |
| BLOCKED | Work cannot start, or cannot continue, because of a named open decision or outside input. | The blocker's ID is written in the stage file and in PROGRESS. |
| READY | Planned, nothing blocks the start, and the user has asked for it to start. | Every dependency is TESTED (or IMPLEMENTED with the user's recorded agreement to go on); no "blocks start" decision is open; PROGRESS quotes the user's instruction. |
| IN PROGRESS | A session has begun the work. | The stage file's Progress notes show which tasks are done and which remain. |
| IMPLEMENTED | Every in-scope task is done and automated tests pass, but at least one acceptance criterion is not yet checked. | Code is committed; CI passes; the unchecked criteria are listed in the stage file. |
| TESTED | Complete. | Every acceptance criterion has a recorded result in the stage file, and the exit conditions are met. |

Rules:

- Only TESTED counts as complete. "Planned" or "started" in a document is never proof that code exists: check the repository.
- A stage leaves BLOCKED only when the decision is recorded as resolved in [OPEN-QUESTIONS](OPEN-QUESTIONS.md). It then returns to the status it had before.
- Normally one stage is IN PROGRESS at a time. Two developers may run two stages at once only when neither depends on the other.
- A status change is made in three places in the same commit: the stage file, this file, PROGRESS.

## Start gate

Nothing is READY. Implementation starts only when the user approves these plans and says to start S01. The master plan also says decisions D1 (team and money) and D16 (the contract) are needed "before anything is built"; when the user gives the instruction to start, ask whether D1 and D16 are settled and record the answer in OPEN-QUESTIONS.

## Order while stages are blocked

A blocked stage is skipped and the next stage whose dependencies are met is taken. S03 (hosting) is blocked now; S01, S02, S04, S05, S06 do not depend on it, and S07 can be built but not fully accepted without it.

## Phase 1. First record end to end (master plan Stage 1)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S01](stages/S01-repo-tooling-ci.md) | Repository, tooling and CI baseline | PLANNED | - | - |
| [S02](stages/S02-server-data-foundations.md) | Server data foundations: database, logins, submissions, ledger | PLANNED | S01 | - |
| [S03](stages/S03-hosting-environments-backups.md) | Hosting environments and backups from the first day | BLOCKED | S01, S02 | D14 |
| [S04](stages/S04-design-system-gallery.md) | Design system, both languages and the component gallery | PLANNED | S01 | - |
| [S05](stages/S05-welcome-otp-sign-in.md) | Welcome, language and OTP sign-in | PLANNED | S01, S02, S04 | - |
| [S06](stages/S06-encrypted-store-core-form-save.md) | Encrypted store, the fixed core form and Save | PLANNED | S04, S05 | - |
| [S07](stages/S07-send-signed-receipt-acceptance.md) | Send, signed receipt and Phase 1 acceptance | PLANNED | S02, S06 | - |

## Phase 2. Complete collection, offline hardened (master plan Stage 2)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S08](stages/S08-versioned-form-definitions.md) | Versioned form definitions | PLANNED | S02, S07 | - |
| [S09](stages/S09-form-engine-conditions-checks.md) | Form engine: conditions and checks | PLANNED | S04, S08 | - |
| [S10](stages/S10-household-member-entry-drafts.md) | Household and member entry, drafts and review | PLANNED | S06, S09 | - |
| [S11](stages/S11-place-lists-pickers.md) | Place lists and pickers | PLANNED | S08, S10 | - |
| [S12](stages/S12-location-rule-duplicate-warning.md) | Location rule and the duplicate warnings | PLANNED | S10, S11 | - |
| [S13](stages/S13-full-sync-engine.md) | The full sync engine | PLANNED | S07 | - |
| [S14](stages/S14-secured-trimming-checkins-worker.md) | Secured, trimming, check-ins and the worker | PLANNED | S13 | - |
| [S15](stages/S15-home-my-entries-nudges-app-lock.md) | Home, My entries, sync details, nudges and app lock | PLANNED | S10, S13, S14 | - |
| [S16](stages/S16-speed-upgrade-safety-phase2-acceptance.md) | Low-cost phone speed, upgrade safety and Phase 2 acceptance | PLANNED | S11, S12, S15 | - |

## Phase 3. People, roles and access, then the pilot (master plan Stage 3 and the pilot)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S17](stages/S17-assignments-permission-check.md) | Assignments and the single permission check | PLANNED | S02, S05, S11 | - |
| [S18](stages/S18-invitations-otp-protection.md) | Invitations and OTP protection | PLANNED | S17 | - |
| [S19](stages/S19-onboarding-profile-photo-settings.md) | Onboarding, profile, photo and settings | PLANNED | S15, S18 | - |
| [S20](stages/S20-phone-binding-sessions-notices.md) | Phone binding, sessions, secure connection and system notices | PLANNED | S15, S17, S19 | - |
| [S21](stages/S21-member-lifecycle-held-list.md) | Member lifecycle and the held list | PLANNED | S17, S20 | - |
| [S22](stages/S22-team-tab-organisations-viewing-switch.md) | Team tab, organisations and the viewing switch | PLANNED | S18, S21 | - |
| [S23](stages/S23-demo-sign-in-phase3-acceptance-pilot-build.md) | Demonstration sign-in, Phase 3 acceptance and the pilot build | PLANNED | S16, S22 | - |
| [S24](stages/S24-pilot-two-taluks.md) | Pilot in two taluks, and its fixes | BLOCKED | S23 | D2, D3, D6 |

Milestone after S24: pilot accepted.

## Phase 4. Map, basic overview and quality essentials (master plan Stage 4)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S25](stages/S25-approvals-mechanism-audit-trail.md) | Approvals mechanism and the audit trail in full | PLANNED | S22 | - |
| [S26](stages/S26-daily-totals-basic-overview.md) | Daily totals and the basic overview | PLANNED | S14, S22 | - |
| [S27](stages/S27-district-taluk-map-assignment.md) | The district and taluk map with assignment | BLOCKED | S26 | OQ-14 |
| [S28](stages/S28-duplicate-finding-review.md) | Duplicate finding and review | PLANNED | S25, S26 | - |
| [S29](stages/S29-held-records-corrections.md) | Held records and corrections | PLANNED | S21, S25 | - |
| [S30](stages/S30-withdrawals-erasure-family-requests.md) | Withdrawals, erasure and families' requests | PLANNED | S25, S29 | - |
| [S31](stages/S31-quality-marker-verification-calls.md) | Quality marker and verification calls | PLANNED | S26, S28 | - |
| [S32](stages/S32-owner-alerts-digest-freeze.md) | Owner alerts, the daily digest, push and account freeze | PLANNED | S20, S25 | - |
| [S33](stages/S33-reconciliation-rebuild-status-card.md) | Reconciliation, ledger check, register rebuild, the status card and Phase 4 acceptance | PLANNED | S26, S27, S28, S29, S30, S31, S32 | - |

## Phase 5. Hardening and launch readiness (master plan Stage 5)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S34](stages/S34-backups-drills-monitoring-procedures.md) | Backups, restore drills, monitoring and written procedures | PLANNED | S03, S33 | - |
| [S35](stages/S35-named-data-request-route-weekly-sheet.md) | The named data request route and the weekly totals sheet | PLANNED | S25, S26, S32 | - |
| [S36](stages/S36-analytics-proof-reports-contract.md) | Proof for later analytics and the written reports interface | PLANNED | S26, S28 | - |
| [S37](stages/S37-load-security-upgrade-device-testing.md) | Load, security, upgrade and device testing | PLANNED | S34, S35, S36 | - |
| [S38](stages/S38-practice-mode-help-training.md) | Practice mode, in-app help and training material | PLANNED | S16, S22 | - |
| [S39](stages/S39-android-release-go-live.md) | Android production release and the go-live checklist | BLOCKED | S37, S38 | D2, D17, D8 |

Milestone after S39: first districts open on Android.

## Phase 6. Announcements, form management and iPhone (master plan Stage 6)

| Stage | Title | Status | Depends on | Blocks the start |
| --- | --- | --- | --- | --- |
| [S40](stages/S40-announcements.md) | Announcements | PLANNED | S27, S32 | - |
| [S41](stages/S41-forms-area-data-team.md) | The Forms area for the data team | BLOCKED | S08, S12, S25, S32 | D7 |
| [S42](stages/S42-iphone-release-first-release-acceptance.md) | iPhone release and acceptance of the complete first release | BLOCKED | S39, S40, S41 | D2 |

Milestone after S42: the whole state opens with the complete first release.

## After the first release

Outline only. These have no stage files and no acceptance criteria yet; see [the outline](stages/after-first-release-outline.md). They are planned properly when their requirements are written (master plan Part 22).

| Item | Title | Status |
| --- | --- | --- |
| C01 | Closure tools (built during the count, before the closing date) | NOT PLANNED |
| A01 | Analytics: requirements, website or desktop, analyst role | NOT PLANNED |
| A02 | Analytics: sign-in with authenticator code, permissions switched on | NOT PLANNED |
| A03 | Analytics: totals with filters and the small-number rule | NOT PLANNED |
| A04 | Analytics: controlled downloads | NOT PLANNED |
| A05 | Analytics: desk review tools for duplicates and quality | NOT PLANNED |
| A06 | Analytics: charts, comparisons and collector reports | NOT PLANNED |
| A07 | Analytics: record search | NOT PLANNED |
| A08 | Analytics: detailed maps and constituency links | NOT PLANNED |
| A09 | Analytics: audit search, system pages, invitations from a list, requests register | NOT PLANNED |
| A10 | Analytics: repeat outside security test and release | NOT PLANNED |
| X01 | Priority 3, optional: voice announcements | NOT PLANNED |
| X02 | Priority 3, optional: per-member delivery lists | NOT PLANNED |
| X03 | Priority 3, optional: tablet-specific layouts | NOT PLANNED |
| X04 | Priority 3, optional: a wording editor for the data team | NOT PLANNED |

## If the whole state must open sooner

The master plan (Part 17) names what to defer, in this order: the Forms area (S41), iPhone (S42), announcements (S40), verification calls in the app (part of S31), dark theme (part of S04), profile photo (part of S19). It recommends deferring nothing in Phases 1 to 5. Deferring is the user's decision; record it in OPEN-QUESTIONS and change the lines above.
