# Traceability

Proof that every first-release obligation of the [master plan](master-plan.md), as changed by [plan-amendments](plan-amendments.md), has a home: a stage, a rules file, an architecture document, an input people supply, or an item of the [after-the-first-release outline](stages/after-first-release-outline.md). Stage order and status are in [ROADMAP](ROADMAP.md); undecided points are in [OPEN-QUESTIONS](OPEN-QUESTIONS.md); checks that need people, phones or real accounts are in [FIELD-VERIFICATION](FIELD-VERIFICATION.md).

How to read a citation. "S12 [A]3" is the third line of S12's Acceptance criteria list, counting [A], [F] and [X] lines alike; the letter is that line's class. Section 1 links every stage file; elsewhere stage numbers are those of [ROADMAP](ROADMAP.md). If a requirement moves between stages, or a criterion is renumbered, change this file in the same commit. Section 1 is built by `docs/audits/2026-12-19-revalidation/tools/build_codes.py`, and section 8 by the same script with `--ids`. The script reads each stage's "Requirement codes delivered here" line, fails if any of the 67 codes has no stage, and checks that every cited criterion exists and is [A].

## 1. The 67 requirement codes (master plan Part 3)

"(part)" marks a stage that delivers part of a code; "(supports)" a stage that builds what the code needs without delivering it. The first stage listed is the main deliverer. The per-code evidence record for the release is S57's evidence table.

| Code | Requirement (short) | Delivered by | Proven by |
| --- | --- | --- | --- |
| EN1 | Welcome screen, logo and name, language first | [S05](stages/S05-welcome-otp-sessions.md) | S05 [A]11, [A]15 |
| EN2 | OTP sign-in only for invited or member numbers | [S05](stages/S05-welcome-otp-sessions.md) | S05 [A]1, [A]2; S24 [A]5 |
| EN3 | Invitations: one number, role and area; expire; revocable; shareable link | [S24](stages/S24-invitations-otp-protection.md) | S24 [A]3, [A]4, [A]5, [A]10 |
| EN4 | Onboarding in four steps | [S25](stages/S25-onboarding-profile-photo-settings.md), [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) (part) | S25 [A]1, [A]2; S19 [A]1 |
| EN5 | Offline unlock by PIN or fingerprint | [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) | S19 [A]2, [A]4 |
| EN6 | One active phone per member; a second phone needs OTP and tells the leader | [S26](stages/S26-phone-binding-sessions-pinning-inbox.md) | S26 [A]1, [A]2 |
| EN7 | Demonstration sign-in for store reviewers, sample data only | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | S31 [A]1, [A]2, [A]3 |
| EN8 | Home shows name, photo, role, assigned area | [S25](stages/S25-onboarding-profile-photo-settings.md), [S18](stages/S18-home-my-entries-settings-shell.md) (part), [S28](stages/S28-team-tab-organisations-viewing-switch.md) | S25 [A]1 |
| CO1 | Every active member can enrol households | [S23](stages/S23-permission-retrofit-generated-tests.md), [S12](stages/S12-household-member-entry-review.md) | S23 [A]11; S12 [A]12 |
| CO2 | Entries outside own area allowed and flagged | [S28](stages/S28-team-tab-organisations-viewing-switch.md) | S28 [A]4 |
| CO3 | Form in short steps: consent, place, household, members, review | [S12](stages/S12-household-member-entry-review.md), [S07](stages/S07-core-form-save.md) (part), [S11](stages/S11-form-engine-conditions-checks.md), [S13](stages/S13-drafts-consent-resume.md), [S14](stages/S14-place-lists-pickers.md) | S12 [A]1; S13 [A]4; S14 [A]11 |
| CO4 | Members added one at a time, editable running list | [S12](stages/S12-household-member-entry-review.md) | S12 [A]3 |
| CO5 | Draft saved at every step, reopens after a crash | [S13](stages/S13-drafts-consent-resume.md) | S13 [A]1, [A]2, [A]3 |
| CO6 | Questions can depend on earlier answers | [S11](stages/S11-form-engine-conditions-checks.md), [S10](stages/S10-versioned-form-definitions.md) | S11 [A]4, [A]5 |
| CO7 | Plain-word mistakes beside the question; review before Save | [S11](stages/S11-form-engine-conditions-checks.md), [S12](stages/S12-household-member-entry-review.md) | S11 [A]2; S12 [A]5, [A]6 |
| CO8 | Location attempted under the data team's rule | [S15](stages/S15-location-duplicate-warnings.md) | S15 [A]1, [A]2 |
| CO9 | On-phone duplicate warning; online "already counted?" | [S15](stages/S15-location-duplicate-warnings.md), [S37](stages/S37-duplicate-finding-review.md) | S15 [A]8, [A]9; S37 [A]1 |
| CO10 | Household reference and Add next household with place kept | [S12](stages/S12-household-member-entry-review.md) | S12 [A]8 |
| CO11 | Change own record until synced; afterwards a correction request | [S38](stages/S38-held-records-corrections.md), [S18](stages/S18-home-my-entries-settings-shell.md) (supports) | S18 [A]6; S38 [A]3 |
| SY1 | Collection works with no network | [S07](stages/S07-core-form-save.md) | S07 [A]1; S21 [A]14 |
| SY2 | Saved record goes straight into encrypted storage | [S06](stages/S06-encrypted-store-record-bytes.md), [S07](stages/S07-core-form-save.md) | S06 [A]2, [A]8; S07 [A]1 |
| SY3 | Never delete, overwrite or discard an unsent record | [S16](stages/S16-full-sync-engine.md), [S06](stages/S06-encrypted-store-record-bytes.md), [S17](stages/S17-checkins-secured-trim-reconciliation.md), [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) (supports) | S06 [A]3, [A]11; S16 [A]3; S17 [A]4, [A]6 |
| SY4 | Sync on open with network, on tap, and in the background when allowed | [S16](stages/S16-full-sync-engine.md), [S09](stages/S09-sender-fault-harness-phase1.md) | S09 [A]13; S16 [A]4, [A]16 |
| SY5 | Synced only on a verified, signed receipt | [S09](stages/S09-sender-fault-harness-phase1.md), [S08](stages/S08-sync-route-receipts-projector.md), [S02](stages/S02-server-data-foundations.md) (supports) | S08 [A]1; S09 [A]10 |
| SY6 | Sending the same record twice is harmless | [S08](stages/S08-sync-route-receipts-projector.md), [S09](stages/S09-sender-fault-harness-phase1.md), [S16](stages/S16-full-sync-engine.md), [S02](stages/S02-server-data-foundations.md) (supports), [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) (supports) | S08 [A]2, [A]7; S16 [A]3 |
| SY7 | Member sees waiting count, last sync, state of each record | [S18](stages/S18-home-my-entries-settings-shell.md) | S18 [A]1, [A]5 |
| SY8 | Every released app and form version can upload for the whole census | [S21](stages/S21-upgrade-speed-phase2-acceptance.md), [S16](stages/S16-full-sync-engine.md), [S17](stages/S17-checkins-secured-trim-reconciliation.md), [S29](stages/S29-release-build-pipeline.md) (supports), [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) (supports) | S21 [A]4; S16 [A]9; S29 [A]9; S53 [A]8 |
| SY9 | Nudge at 24 hours without sync, warning at 48 | [S19](stages/S19-app-lock-step-up-sign-out-nudges.md), [S17](stages/S17-checkins-secured-trim-reconciliation.md) (supports) | S19 [A]12, [A]13 |
| PE1 | Seven roles | [S22](stages/S22-assignments-permission-matrix-check.md) | S22 [A]1, [A]10 |
| PE2 | Several people per level; assignment is role plus area; several per person | [S22](stages/S22-assignments-permission-matrix-check.md) | S22 [A]5 |
| PE3 | Each level invites and manages the levels below, inside its area | [S24](stages/S24-invitations-otp-protection.md) (part), [S27](stages/S27-member-lifecycle-held-list.md) | S24 [A]2; S27 [A]7 |
| PE4 | An organisation can be an admin, with a named lead | [S28](stages/S28-team-tab-organisations-viewing-switch.md) | S28 [A]6 |
| PE5 | Deactivate, reactivate, replace, move, new number, lost phone | [S27](stages/S27-member-lifecycle-held-list.md) | S27 [A]1, [A]3, [A]5, [A]14, [A]15 |
| PE6 | Admin switches data viewing on or off for members below | [S28](stages/S28-team-tab-organisations-viewing-switch.md) | S28 [A]2 |
| PE7 | Server enforces role and area on every request | [S23](stages/S23-permission-retrofit-generated-tests.md), [S22](stages/S22-assignments-permission-matrix-check.md) | S22 [A]4; S23 [A]2 |
| PE8 | Owners' and super admins' numbers never sent to lower levels | [S23](stages/S23-permission-retrofit-generated-tests.md) | S23 [A]9, [A]10 |
| PE9 | Profile and short activity history per member | [S27](stages/S27-member-lifecycle-held-list.md), [S25](stages/S25-onboarding-profile-photo-settings.md), [S28](stages/S28-team-tab-organisations-viewing-switch.md) | S25 [A]1; S27 [A]8 |
| MA1 | Map of districts and taluks with staffing and activity views | [S36](stages/S36-map-screen-assignment.md), [S35](stages/S35-map-data-area-figures.md) | S36 [A]1, [A]5; S35 [A]2, [A]9 |
| MA2 | Assign people from a district or taluk on the map | [S36](stages/S36-map-screen-assignment.md), [S35](stages/S35-map-data-area-figures.md) | S36 [A]4 |
| MA3 | Basic counts within the viewer's area | [S34](stages/S34-daily-totals-basic-overview.md) | S34 [A]1, [A]10 |
| MA4 | Server-held counts apart from phones' waiting, an area total only; no list of phones not seen; activity from households (PA-29) | [S34](stages/S34-daily-totals-basic-overview.md), [S17](stages/S17-checkins-secured-trim-reconciliation.md) (supports) | S34 [A]4, [A]13 |
| MA5 | Expected households per taluk for rough coverage | [S34](stages/S34-daily-totals-basic-overview.md) | S34 [A]12 |
| QL1 | No role can delete; every change adds a version | [S43](stages/S43-register-rebuild-phase4-acceptance.md), [S02](stages/S02-server-data-foundations.md) (part), [S08](stages/S08-sync-route-receipts-projector.md) (part) | S43 [A]12; S02 [A]2 |
| QL2 | Duplicate marked by one person, confirmed by a second | [S37](stages/S37-duplicate-finding-review.md), [S33](stages/S33-approvals-audit-trail.md) (supports) | S37 [A]4, [A]6 |
| QL3 | Made-up record withdrawn with a reason, by two people | [S39](stages/S39-withdrawals-erasure-family-requests.md), [S33](stages/S33-approvals-audit-trail.md) (supports) | S39 [A]7 |
| QL4 | Family's details erased at its request, by two people | [S39](stages/S39-withdrawals-erasure-family-requests.md), [S33](stages/S33-approvals-audit-trail.md) (supports) | S39 [A]1; S33 [A]3 |
| QL5 | Corrections applied by the data team on an approved request | [S38](stages/S38-held-records-corrections.md) | S38 [A]3, [A]4 |
| QL6 | Server suggests likely duplicates; a leader reviews in the app | [S37](stages/S37-duplicate-finding-review.md) | S37 [A]1, [A]2, [A]7 |
| QL7 | Quality checks for every collector; "needs a look" marker | [S40](stages/S40-quality-marker-verification-calls.md) | S40 [A]1, [A]6 |
| QL8 | Leaders verify a random sample by phone call from the app | [S40](stages/S40-quality-marker-verification-calls.md) | S40 [A]3, [A]5 |
| QL9 | Audit trail of every important action; owner alerts and daily digest | [S33](stages/S33-approvals-audit-trail.md), [S41](stages/S41-owner-alerts-digest-push-freeze.md) | S33 [A]10; S41 [A]1, [A]5 |
| AN1 | Text announcements to an area, role or member, downward | [S55](stages/S55-announcements.md) | S55 [A]1, [A]2 |
| AN2 | Every announcement lands in an inbox; push is the alert only | [S55](stages/S55-announcements.md), [S26](stages/S26-phone-binding-sessions-pinning-inbox.md), [S41](stages/S41-owner-alerts-digest-push-freeze.md) | S55 [A]1; S41 [A]9; S57 [A]4 |
| AN3 | Important announcements pinned until opened; nothing about reading reported back (PA-30) | [S55](stages/S55-announcements.md), [S26](stages/S26-phone-binding-sessions-pinning-inbox.md) (part) | S55 [A]6; S57 [A]5 |
| AN4 | Members can mute ordinary alerts, not important or security ones | [S55](stages/S55-announcements.md) | S55 [A]7; S41 [A]8 |
| FM1 | Data team adds questions and options, sets mandatory, in a Forms area | [S56](stages/S56-forms-area-data-team.md) | S56 [A]1, [A]2 |
| FM2 | A change is published by two people, test group first, with a start date | [S56](stages/S56-forms-area-data-team.md) | S56 [A]1, [A]4, [A]5, [A]6 |
| FM3 | Records on older form versions always accepted | [S10](stages/S10-versioned-form-definitions.md) | S10 [A]8; S21 [A]4 |
| FM4 | Data team sets where location is required | [S56](stages/S56-forms-area-data-team.md), [S15](stages/S15-location-duplicate-warnings.md) | S56 [A]8; S15 [A]6 |
| OP1 | Continuous backup, nightly write-once copy, monthly offline copy, monthly drill | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md), [S03](stages/S03-deployable-package-backup-scripts.md) (part) | S44 [A]1, [A]3, [A]10; S03 [A]7 |
| OP2 | Status card for owners and one named super admin | [S42](stages/S42-status-card-ledger-checksum.md), [S43](stages/S43-register-rebuild-phase4-acceptance.md), [S17](stages/S17-checkins-secured-trim-reconciliation.md) (supports) | S42 [A]1, [A]2; S43 [A]7 |
| OP3 | Controlled route for data requests; weekly totals sheet | [S47](stages/S47-named-data-request-weekly-sheet.md) | S47 [A]1, [A]2, [A]7 |
| OP4 | Monitoring and alerts; production deployment in India | [S54](stages/S54-android-release-readiness-go-live.md), [S03](stages/S03-deployable-package-backup-scripts.md) (part), [S30](stages/S30-observability-pilot-readiness.md) (part), [S45](stages/S45-monitoring-alerts.md), [S46](stages/S46-procedures-operations-documents.md), [S29](stages/S29-release-build-pipeline.md) (supports) | S45 [A]1, [A]3; S03 [A]2; S46 [A]1; S54 [A]9 |
| LA1 | Kannada and English on every screen, switchable | [S04](stages/S04-design-system-gallery.md), [S18](stages/S18-home-my-entries-settings-shell.md) | S04 [A]6, [A]12; S18 [A]12 |
| LA2 | Light and dark, adjustable text size, accessibility settings | [S04](stages/S04-design-system-gallery.md), [S18](stages/S18-home-my-entries-settings-shell.md) | S04 [A]3; S18 [A]12 |
| LA3 | One adaptive layout from small phones to tablets | [S21](stages/S21-upgrade-speed-phase2-acceptance.md), [S04](stages/S04-design-system-gallery.md) (part) | S21 [A]10; S04 [A]11 |
| LA4 | Written speed limits met on a low-cost reference phone | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | S21 [A]6, [A]7, [A]8; the [A] rows are trends; S21 [F]21 on the reference phone decides |

## 2. Other first-release obligations, by plan part

Obligations stated in the plan's text without a code. "Rules" means a standing rule in `CLAUDE.md` or `.claude/rules/`, checked in every stage. "Input" means people supply it (section 7). Part 18 is section 3; Part 8's failure table and Part 16's tests are section 4.

| Part | Obligation | Home |
| --- | --- | --- |
| 1 | The order that decides when goals conflict; a census tool and nothing else | Rules: `CLAUDE.md` |
| 1 | Measures: a village or ward from the list on every household; mandatory answers present; offline households all arrive | S14 [A]11; S11 [A]2; S12 [A]6; S21 [A]14, [F]25 |
| 1 | Measures: a family of five in 5 to 8 minutes; zero daily difference; collector, phone, version, times and consent on every record | S12 [F]16; S32 [F]6; S17 [A]9; S32 [F]3; S08 [A]1; S13 [A]4 |
| 1 | Measures: call-back agreement set after the pilot; Part 12's jobs done by administrators alone; consent on every household; speed limits at every stage | S40 [A]4, [F]13; S50 [A]16; S13 [A]5; the reference-phone timings S07 [F]15 to [F]17; S09 [F]20; S11 [F]15; S12 [F]15; S14 [F]16; S18 [F]18, [F]19; S21 [F]21; S28 [F]10; S34 [F]18; S36 [F]9; S50 [F]23; S53 [F]24; S57 [F]22 (the complete release) |
| 2 | Out of scope: family sign-in, Aadhaar, health questions, household dots, chat, photos of families, tracking | Rules: `CLAUDE.md` rule 5, [privacy-and-data](../.claude/rules/privacy-and-data.md); S15 [A]4; S36 [A]5 |
| 2 | No questions beyond Part 7 | [forms-collection](../.claude/rules/forms-collection.md); S10 [A]1 |
| 2 | Later work and "designed for, not built" | Section 6 |
| 4 | Two or three owners, never one, a new owner needs two; an assignment is one role over one area with dates | S22 [A]6, [A]10, [A]12; S33 [A]8 |
| 4 | Access follows the area (a replaced leader changes nothing below); own accounts; an organisation is a name over real people | S27 [A]2; S31 [A]11; S28 [A]6 |
| 4 | Nobody approves their own records or request; peers cover absences | S33 [A]3, [A]9; S37 [A]4; S38 [A]5 |
| 4 | The technical team is not an app role; district level is the admin role (D11) | [security](architecture/security.md) section 9; S46 [A]9; S22 (D11) |
| 4 | The permission matrix, every cell; matrix wins over prose (PA-21) | S22 [A]1; S23 [A]2 |
| 4 | Analytics permissions present and switched off | S22 [A]3; S48 [A]11; switched on in A02 |
| 4 | Member's life: invite (7 days, resend, revoke), first sign-in, new phone | S24 [A]3, [A]4; S25 [A]1; S26 [A]1, [A]2 |
| 4 | Member's life: new number, lost phone, move, replace, leaves; quiet for 30 days (a code at the next use; no flag: PA-29) | S27 [A]1 to [A]5; S26 [A]4 |
| 4 | Invitation link: no secret, used once, a page in both languages | S24 [A]6, [A]10; S31 [A]20 |
| 5 | What each role sees; a collector never meets a leader's screen | S24 [A]11; S28 [A]8; S18 |
| 5 | The 57 screens | [screen-map](architecture/screen-map.md), which names each screen's stage |
| 5 | Navigation: four tabs, one main action, Back, "Step 2 of 5", leaving a form asks nothing | [design-system](architecture/design-system.md) section 8; S04; S12 [A]13; S13 |
| 5 | Sign out guarded; role screens loaded only when opened | S19 [A]15; S24 [A]12 |
| 5 | Five states on every screen; record states in the member's words | design-system sections 5 and 10 (the screen checklist [A] in every screen stage); S18 [A]3 |
| 6 | Named values: colour by job, contrast, Noto type shipped in the app, spacing, targets, themes; status never by colour alone | S04 [A]1, [A]2, [A]4, [A]5; design-system sections 1 to 3 |
| 6 | About 25 components, each in both languages, both themes, three sizes | S04 [A]3; the number field has no stepper (PA-27) |
| 6 | Form rules: label above, seven choices as rows, number keypad, "required" in words, no cut text | S11 [A]12, [A]13; [forms-collection](../.claude/rules/forms-collection.md) |
| 6 | Language rules: no text in screens; dates and lakh grouping. "Corrected without a store release" is replaced by PA-46: wording is corrected in a store build; questions, options and place names are still corrected from the server | S04 [A]6 to [A]8; S29 [A]10; PA-46 |
| 6 | Kannada written first by a native speaker, not machine translated | [ui-i18n](../.claude/rules/ui-i18n.md); input OQ-16; S50 [F]18 |
| 6 | WCAG 2.1 AA on the collection flow; spoken names; reading order | S21 [A]18, [F]28; S57 [A]7, [F]18 |
| 6 | Older members try the flow before the freeze; the gallery; a visual designer (not budgeted) | S21 [F]26, [F]27; S54 [F]18; S04 [A]10, [A]13; OPEN-QUESTIONS Part B |
| 7 | Five steps; the declined tally stores only a village count (PA-12) | S12 [A]1; S13 [A]6, [A]7; S14 [A]11 |
| 7 | Core household and member questions, "Other", ages, the three additions (D4); age first instead of a date picker (PA-27) | S10 [A]1; S11 [A]4; S12 [A]4, [A]7, [A]11 |
| 7 | Hard and soft checks | S11 [A]2, [A]3; S12 [A]6 |
| 7 | Drafts: every answer written, highlighted at 7 days, never removed by the app; own draft may be discarded (PA-11) | S13 [A]1, [A]10, [A]11 |
| 7 | Location: one prompt after an explanation; one minute; Off, Try, Required; reasons; never tracks | S15 [A]1 to [A]5 |
| 7 | Duplicate layers: phone, online check with a daily limit, door slip, server | S15 [A]8, [A]9; S12 [A]8 (reference shown; slips are a committee input); S37 [A]1 |
| 7 | Corrections after sync, result told to the collector | S38 [A]3, [A]11 |
| 7 | Added questions: types, where, both labels, one condition, mandatory forward only, retired options, never allowed, warning past eight | S10 [A]2, [A]17; S11 [A]5, [A]7, [A]11; S56 [A]2, [A]3 |
| 7 | Publishing: test group, second approver (owner for core), 48 hours, open form keeps its version, every version accepted, withdraw never delete, "not asked" | S56 [A]1, [A]4 to [A]6; S10 [A]4, [A]6, [A]8, [A]14; S12 [A]10; S11 [A]9 |
| 8 | Encrypted store; start-up cipher check; key not tied to a fingerprint; out of the cloud backup | S06 [A]8, [A]9, [A]14 to [A]16; S19 [A]7; S57 [A]3 |
| 8 | App lock: growing wait, OTP after ten, never wipes | S19 [A]4, [A]5 |
| 8 | Save: final bytes and SHA-256 in one flushed transaction, never changed; free-space check | S06 [A]2, [A]4; S07 [A]5, [A]9 |
| 8 | The four conditions of a successful sync | S08 [A]1; S09 [A]10; [sync-protocol](architecture/sync-protocol.md) section 5 |
| 8 | Secured marker, trim after 7 days, send again on request | S17 [A]2 to [A]7 |
| 8 | Sending: batches of 20, per-record answers, same ID twice, retries with offsets, triggers, background a bonus, sign-in expired, accept and flag, old versions upload | S16 [A]4, [A]5, [A]7, [A]9; S08 [A]3, [A]4, [A]6; S09 [A]16; S21 [A]9 |
| 8 | Changes before sync are revisions; after sync only corrections, each naming its version | S16 [A]2; S38 [A]6, [A]7 |
| 8 | Daily reconciliation from check-ins, shown on the status card | S17 [A]1, [A]9; S42 [A]1 |
| 8 | Safeguards: nudges; the leader's view as PA-29 leaves it (the area total of records waiting, S34 [A]4; no per-member view of phones, S28 [A]5); paper tally; no side copies | S19 [A]12; S28 [A]5; S34 [A]4; S32 [F]8; S50 [A]6; [offline-sync](../.claude/rules/offline-sync.md) |
| 8 | Safeguard: named places to sync (taluk meetings, sangha offices) | Input: OPEN-QUESTIONS Part D; FIELD-VERIFICATION IN-G1-11 (pilot taluks) and IN-G2-10 (each later taluk); S32 inputs |
| 9 | Phone storage: own records only, trimming, crash reports stripped, screenshots blocked | S28 [A]1; S31 [A]8; S17 [A]4; S30 [A]5; S19 [A]16 |
| 9 | Sign-in: eligible numbers only, six digits, 5 minutes, five tries, limits, a second route | S05 [A]2 to [A]4; S24 [A]8, [A]9 |
| 9 | Sessions tied to the phone, ended on switch-off and lost phone; upload credential (PA-19); the server's key and a spare | S05 [A]5; S26 [A]3, [A]8, [X]11; S27 [A]3, [A]4 |
| 9 | Server rules: one check, closed by default, the area inside the query | S22 [A]4, [A]8; S23 [A]1 |
| 9 | Database: no delete login, append-only tables, a release login, private network, encrypted disks | S02 [A]2, [A]3, [A]17; S03 [X]19; S46 [X]13 |
| 9 | Administrative actions: proof again, freeze (now the owner lock, PA-45); the nine alerts to owners | S19 [A]8; S33 [A]11; S41 [A]1, [A]2 |
| 9 | Data leaving the system: the request route only; the export as a script (PA-09) | S47 [A]1 to [A]4; S49 [A]10 |
| 9 | Backups: encrypted, key apart, write-once, two key holders, monthly drill | S03 [A]8; S44 [A]1, [A]3; S46 [A]7 |
| 9 | Insiders: read log, reading alarm, owners in each other's digest, daily checksum, signed no-misuse rule | S28 [A]2; S41 [A]4, [A]5; S42 [A]4; input D6 |
| 9 | Two-person actions through one mechanism: eight kinds, all about data (PA-17, as changed by PA-44) | S33 [A]1, [A]2; S37, S39, S47, S49, S56 |
| 9 | Audit trail: contents, IDs only, append-only, chained, copied nightly, kept a year | S02 [A]9, [A]10; S33 [A]10, [A]13; [data-model](architecture/data-model.md) section 2 |
| 9 | Notice read aloud; consent record; purpose and least data | S13 [A]4, [A]13; S10 [A]1; [privacy-and-data](../.claude/rules/privacy-and-data.md) |
| 9 | One adult answering for the family; children; erasure by blanking (lawyer) | Input D3 (G1); S39 [F]15 |
| 9 | Families' requests logged with due dates, 15 and 90 days | S39 [A]8; interim route S30 [F]27 |
| 9 | Retention date after which names are blanked | C01; owner decision D15 |
| 9 | Breach plan: 6 and 72 hours, freeze switch for extracts and accounts (an owner's account is locked, PA-45; anyone else is stopped, PA-44) | S30 [F]26; S46 [F]17; S41 [A]2; S47 [A]5 |
| 9 | Data in India; OTP by an Indian provider; push carries no family data | S03 [X]16; S05 [X]12; S41 [A]6; S55 [A]9; S54 [X]17 |
| 10 | Submissions and ledger never altered; the register built from them | S02 [A]2 to [A]7; S08 [A]1; S43 [A]1 |
| 10 | What is stored, and the rule for each kind | [data-model](architecture/data-model.md) section 2; S02 |
| 10 | IDs from the phone; area IDs on every household; name key; mobile stored in full, last four shown | S06 [A]6; S14 [A]10; S11 [A]1; last four on screens: S37, S38, S40 |
| 10 | Five statuses, only Active counts; duplicates scored, reviewed, first entry stays, linked | S27 [A]9; S34 [A]2; S37 [A]1, [A]5 |
| 10 | Erasure in practice; the erasure list applied again after a restore | S39 [A]1, [A]4; S44 [A]6 |
| 10 | Structure changes: forward only, release login, rehearsed on a restored copy, restore point | S02 [A]1, [A]14; S44 [A]11, [A]12 |
| 10 | Built now for analytics; the rule for change; proof before the opening; expected size | S48 [X]1, [X]2, [A]5, [A]13; [database](../.claude/rules/database.md) |
| 11 | The stack; development builds; floors Android 7 and iOS 16.4 | S01 [A]8, [A]9 |
| 11 | Left out: microservices, orchestrator, broker, second database, sockets, sync framework | Rules: `CLAUDE.md` rule 5; [system-overview](architecture/system-overview.md) section 1; PA-16 |
| 11 | One server program in modules; a job queue in PostgreSQL; PostGIS | S02 [A]13; S01 [A]2; [server-api](../.claude/rules/server-api.md) |
| 11 | Caching: daily totals refreshed every few minutes; versioned reference lists | S34 [A]8; S14 [A]12 |
| 11 | File store in India with expiring links; push by Firebase and Apple (PA-10); OTP by MSG91 and a second route | S03 [A]10; S25 [A]5, [X]15; S41 [X]12; S57 [X]15; S24 [A]9, [X]17 |
| 11 | Over-the-air updates: replaced by PA-46. No over-the-air updates; every app change is a store build; the way back from a bad build is a fixed build with a higher number | S29 [A]10 to [A]12 (checks of absence); S53 [A]9, [A]11 |
| 11 | Hosting: managed PostgreSQL with standby and a test copy, in India (D14) | S03 [X]16; S44 [X]19 |
| 11 | The sync engine as one written state machine | S16 [A]1; [system-overview](architecture/system-overview.md) section 2 |
| 11 | Low-cost phones: four speed limits, under 40 MB, 200 households in a sitting, lists draw visible rows, small photos, one district on the map, no idle work | S21 [F]21, [A]7 to [A]9; S14 [A]13; S18 [A]15; S25 [A]3; S36 [A]2 |
| 11 | Interface rules: one version, repeat key, pages with the area limit, error code with two sentences, fetch only changes, reserved report paths | S01 [A]5, [A]7; S02 [A]12; S14 [A]6; S48 [A]11 |
| 11 | Size and load: 100 a second for 10 minutes; 30,000 places in the app | S51 [X]3; S14 [A]13 |
| 12 | The 13 jobs, each in the app by role | S50 [A]16 (the guide maps all 13): people S24, S27, S36; organisations S28; counts S34; reviews S37, S38 (two records compared stacked, not side by side: PA-27); corrections S38; withdrawals and erasure S39; forms S56; announcements S55; status card S42; weekly sheet and extracts S47; audit S33, S41, S46 |
| 12 | The request route for named data, no exceptions for rank | S47 [A]1 to [A]6 |
| 12 | What needs the technical team; audit search on an owner's written request | S46 [A]1, [A]10; [ops](../.claude/rules/ops.md) |
| 12 | Guard rails: reason, what will change, proof again; bulk cap of 20 (dropped by PA-44: nothing is blocked and the owners are told, S41 [A]4); undo where possible; nothing deletes | S33 [A]8, [A]11; S27 [A]6; S37 [A]6; S38 [A]1; S23 [A]14 |
| 13 | The map: card, assign, two views, a list, who sees what, areas only, offline shapes; the boundary files' facts | S36 [A]1 to [A]6; S35 [A]2, [A]4, [A]6, [A]9, [F]15 |
| 13 | Overview figures; waiting never in the count; activity from households, no phones not seen (PA-29); refresh time on every figure | S34 [A]1 to [A]6, [A]13, [A]15 |
| 13 | Team list without ranking; the marker's seven checks; verification calls | S34 [A]13; S40 [A]1 to [A]4 |
| 13 | Deliberately not in the app | Rules: `CLAUDE.md` rule 5 |
| 14 | Who sends to whom, downward only, no replies; the system as a sender | S55 [A]2; S26 [A]7 |
| 14 | Kinds: Ordinary, Important for admins and above, System; title, body, end date | S55 [A]3; S26 |
| 14 | How one travels: store, push title only, fetch when the check-in shows something new; read state kept on the phone; no counts (PA-30, PA-32) | S26 [A]5, [A]6; S41 [A]6; S55 [A]6 |
| 14 | Alert permission asked once; no background checking; a few broadcasts a day; inbox catches up | S19 [A]14; S21 [A]9; S55 [A]4; S41 [A]9 |
| 15 | Five places the data lives; 5 minutes and 4 hours; keys and accounts held by two people | S44 [A]1, [A]8, [X]18, [X]19; S51 [X]10; S46 [A]7; S29 [F]28 |
| 15 | Monthly restore drill; a failed drill is an incident | S44 [A]3, [A]4, [X]17 |
| 15 | Ten written procedures; who is responsible; routine | S46 [A]1, [A]3, [A]5; S44 [F]21 |
| 15 | Closing the census | C01 |
| 16 | "A feature is done only when"; the release gate; severity levels | [tests-ci](../.claude/rules/tests-ci.md); [test-strategy](architecture/test-strategy.md) section 6; S29 [A]20; S54 [A]2 |
| 16 | Test servers never hold real data; a generator of names and households | PA-13; S44 [A]13; S01 [A]16 |
| 17 | Six stages and a pilot; the defer list | [ROADMAP](ROADMAP.md) |
| 17 | Hours, dates, price | Not tracked (OQ-17); D1; the committee |
| 17 | No field work from 9 to 28 February 2027, while the national census counts | Input: OPEN-QUESTIONS Part D; FIELD-VERIFICATION IN-G1-12 (pilot dates) and IN-G2-08 (order of waves); S32 inputs |
| 19 | Store accounts and the fallback | Input D2 (G1) |
| 19 | Listings name the organisation, carry a privacy policy, no government wording | S54 [A]5, [A]6, [F]19; S57 [A]9 |
| 19 | Demonstration sign-in; "ask to leave" | S31 [A]1 to [A]5; S27 [A]11; S57 [X]13 |
| 19 | Environments (real data only on live); release order, one a week, a way back, old versions upload | S31 [A]6; S44 [A]13; S29 [A]10; [ops](../.claude/rules/ops.md); S03 [A]3; S54 [A]4 |
| 19 | Distribution beyond the stores (PA-08) | S29 [X]26; S57 [X]14; [release-and-operations](architecture/release-and-operations.md) section 4 |
| 19 | Training: three levels, six videos, picture guide, help, three rules; practice mode; support lines | S50 [A]1, [A]6, [A]13 to [A]15, [F]17; S20 [A]1; S46 [F]18 |
| 19 | Opening in waves; the go-live checklist | S54 [A]10, [A]12, [F]21; S57 [A]12 |
| 20 | What is watched and who is told; spend check; OTP only to invited numbers; sizes after the pilot; 72-hour files | S45 [A]1 to [A]9; S05 [A]2; S51 [F]19; S47 [A]4 |
| 20 | Upkeep: weekly release, monthly drill and role review, renewals, place-list changes | S46 [A]5, [A]6; S44; S14 [A]4 |
| 20 | Platform upgrade during the count; yearly privacy review and repeat test | M01; the committee; A10 |
| 20 | Documents handed over | S46 [A]11; S49 [A]14; S50 [A]16; S29 [A]20 |
| 21 | Failure modes 1 to 18 | 1 S27, S19, S32; 2 S13, S30; 3 S09, S16, S45; 4 S45, S46, S51; 5 S43, S44; 6 S44; 7 S19, S33, S41; 8 S27, S34, S46 (the leader knows, "Not active", the monthly role review: PA-29); 9 S10, S56; 10 S15, S37; 11 S22, S23, S41, S52; 12 A04; 13 S26, S41, S55, with follow-up through the chain (OQ-31 resolved by the owner, PA-30: no counts, no lists); 14 S44, S43; 15 S46, S44; 16 S47, S46; 17 S24, S45; 18 S31, S54, S57 |
| 21 | Risks, dependencies and the seventeen decisions | Section 7; [OPEN-QUESTIONS](OPEN-QUESTIONS.md) |

## 3. Master plan Part 18, item by item

Each phase-end stage carries the plan's list for its phase, every item classed: S09 (Stage 1), S21 (Stage 2), S31 (Stage 3), S32 (the pilot), S43 (Stage 4), S46 with S54 (Stage 5), S57 (Stage 6). The rows below name the stage and criterion that carry each item; the phase-end stage's own table has the detail. "Input" items are in section 7.

**Stage 1. First record end to end** (record: S09)

| Part 18 item | Carried by |
| --- | --- |
| Implements: project set-up with builds and tests for both platforms; test and live servers in India, backups from day one | S01 [A]1, [A]10, [A]11; S03 [A]2, [A]4, [X]16, [X]17 |
| Implements: the design system and gallery; welcome, language and OTP sign-in for members entered by the technical team | S04 [A]3, [A]10; S05 [A]1, [A]11 |
| Implements: the core form as fixed screens; encrypted storage with the start-up check | S07 [A]1, [A]13; S06 [A]8, [A]9 |
| Implements: save, send and verified receipt; submissions and ledger on the server | S02 [A]4; S08 [A]1; S09 [A]1 |
| Depends on: team and start date, hosting, SMS registration, the draft form, the reference phone | Input (D1, D14, SMS, D4, reference phone) |
| Delivers: test builds for both platforms, the server, the gallery | S09 [A]19 |
| Tests: unit and interface; first sync failure tests | S01 [A]1, [A]18; S02 [A]11; S09 [A]11 |
| Tests: accessibility of the gallery; first timings on the reference phone | S04 [A]4, [A]15, [F]19; S07 [A]12, [F]15 to [F]17; S09 [F]20 |
| Failure: app killed during Save and during upload; network lost; same record twice; no encryption | S06 [A]4; S07 [A]3; S09 [A]4, [A]11; S08 [A]2; S06 [A]9 |
| Accepted: 20 households offline, restart, reconnect; all on the server once with matching hashes | S09 [A]1, [F]2, [X]3 |
| Accepted: ten kills during upload lose nothing | S09 [A]4, [F]5 |
| Accepted: the app refuses to collect when encryption is absent | S09 [A]6 |
| Accepted: every component in both languages, both themes, three sizes | S09 [A]7; S04 [F]17 |
| Accepted: one backup has been restored | S09 [A]8, [X]9; S03 [A]7 |
| Before moving on: the receipt design reviewed line by line; no known way to lose a saved record | S09 completion conditions; S09 [F]21 |

**Stage 2. Complete collection, offline hardened** (record: S21's trace table)

| Part 18 item | Carried by |
| --- | --- |
| Implements: versioned form, entry, drafts, review, places, location, duplicate warning, app lock, full sync engine, My entries, nudges, speed | S10 to S20; S21 [A]20 |
| Depends on: Stage 1; form freeze; place lists; Kannada wording | Input (D4, D5, OQ-16) |
| Delivers: a build for a full day with no network on a low-cost phone | S21 [A]14, [F]21, [F]22 |
| Tests: sync failure suite, soak, upgrade, device set, usability, accessibility, speed | S21 [A]1 to [A]3, [A]11 to [A]13, [A]18, [F]23 to [F]29 |
| Failure: every Part 8 row except a lost phone and a switched-off member | S21 [A]13; S16 [A]13; S17 [A]12 |
| Accepted: the sync failure suite passes on every phone in the device set | S21 [A]13, [F]24 |
| Accepted: 2,000 households entered offline all arrive | S21 [A]11, [A]12, [F]25 |
| Accepted: an older first-time user enrols a family of five in under 10 minutes | S21 [F]26 |
| Accepted: a new form version reaches a test phone; an old-version record is accepted | S21 [A]4, [F]30 |
| Accepted: Off, Try and Required behave as written | S21 [A]15, [F]30 |
| Accepted: an upgrade from the Stage 1 build keeps drafts and waiting records | S21 [A]1, [A]2, [F]23 |
| Accepted: every speed limit of Part 11 on the reference phone | S21 [F]21 |
| Before moving on: the form signed as frozen; usability problems fixed | Input D4, S32 [F]12; S21 [F]27 |

**Stage 3. People, roles and access** (record: S31's trace table)

| Part 18 item | Carried by |
| --- | --- |
| Implements: assignments, the check and its tests, invitations, onboarding, lifecycle, organisations, phone binding, Home and Team by role, team lists, viewing switch, held list | S22 to S28; S31 [A]21 |
| Depends on: Stage 2; pilot taluks and leaders; a Google account | Input (pilot arrangements, D2) |
| Delivers: the pilot build on a closed track and TestFlight; the invitation page | S31 [A]17, [X]23, [X]24, [X]26 |
| Tests: permission matrix; lifecycle cases; invitation expiry and revoking; OTP limits; a restore drill | S31 [A]7, [A]13, [A]14 |
| Failure: a member leaves; reading another area; a lost phone; a forwarded link | S31 [A]9, [A]13; S23 [A]4 |
| Accepted: generated permission tests pass for every route | S31 [A]7 |
| Accepted: a sanchalaka's phone holds only their own records | S31 [A]8, [F]30 |
| Accepted: a forwarded link, an expired or revoked invitation, are refused | S31 [A]9 |
| Accepted: a switched-off member's waiting records arrive in the held list | S31 [A]10 |
| Accepted: replacing a taluk leader changes nothing below | S31 [A]11 |
| Accepted: no lower role ever receives an owner's or super admin's number | S31 [A]12 |
| Accepted: the restore drill passes | S31 [A]14, [X]27 |
| Before moving on: lawyer's review; members invited through the app; agreement to start | Input D3; S32 [F]2; gate G1 sign-off |

**Pilot in two taluks, and its fixes** (S32, field stage)

| Part 18 item | Carried by |
| --- | --- |
| What happens: 20 to 40 members, two taluks, one to two weeks, daily debrief, phone models recorded | S32 [F]1, [F]7, [F]9 |
| Accepted: the nightly reconciliation balances every night | S32 [F]3 |
| Accepted: nine in ten complete their first sign-in without the technical team | S32 [F]5 |
| Accepted: a family of five in 8 minutes or less by the end of the first week | S32 [F]6 |
| Accepted: no phone fails the speed limits by a wide margin; no severity 1 open | S32 [F]7, [F]10 |
| Before moving on: severity 1 and 2 fixed; last wording changes before the freeze | S32 [F]10, [F]12 |

**Stage 4. Map, basic overview and quality essentials** (record: S43's trace table)

| Part 18 item | Carried by |
| --- | --- |
| Implements: map, counts, duplicates, held records, marker, calls, corrections, approvals, withdrawals, erasure, requests, audit, alerts, digest, card, reconciliation, rebuild | S33 to S42, S17; S43 [A]15 |
| Depends on: Stage 3 and pilot data (PA-15); Kannada names; boundary files' terms | S43 [F]21; S36 [F]11; S35 [F]15 |
| Delivers: the build leaders use | S43 [A]17, [X]19 |
| Tests: matcher on the name set; recovery incl. a changed ledger row and the rebuild; approval rules; 240 taluks | S37 [A]1; S43 [A]7, [A]10; S33 [A]2; S35 [A]2; S36 [A]1, [F]9 |
| Failure: same household twice; a leader's account taken over; a ledger row altered; register damaged | S37 [A]4; S41 [A]2, [A]4; S43 [A]5, [A]7 |
| Accepted: a super admin assigns from the map on the reference phone within the limits | S36 [A]4, [F]10 |
| Accepted: counts match a manual count and never mix in waiting records | S43 [A]13, [F]20; S34 [A]1, [A]4 |
| Accepted: planted duplicates found at the target rate | S37 [A]2 |
| Accepted: a duplicate mark needs two people and can be reversed | S37 [A]4, [A]6 |
| Accepted: a changed ledger row is caught the same night | S43 [A]7 |
| Accepted: the rebuilt register equals the live one | S43 [A]1, [X]18 |
| Accepted: an owner freezes a test account (another owner's: the owner lock, PA-45); its sessions end within a minute | S41 [A]2, [F]13 |
| Accepted: every sensitive action in the audit trail and the owners' digest | S33 [A]10; S41 [A]5 |
| Before moving on: the committee's own people review the pilot data | S43 [F]21 |

**Stage 5. Hardening and launch readiness** (record: S46's table and S54 [A]11)

| Part 18 item | Carried by |
| --- | --- |
| Implements: fixes and speed work; analytics proof and contract; request route and weekly sheet; training, practice, help; procedures and support; monitoring | S51, S52, S53; S48 [X]2, [A]12; S47 [A]1, [A]7; S50 [A]1; S20 [A]1; S46 [A]1; S45 [A]1 |
| Implements: the store listing and public release on Google Play | S54 [A]6, [X]14, [X]15 |
| Depends on: Stage 4; the outside tester booked; trainers named | Input (D14, trainers) |
| Delivers: the Android production release and a signed go-live checklist | S54 [X]15, [F]21 |
| Tests: load; outside security test; upgrades from every build; device set; timed rebuild; report queries | S51 [X]3 to [X]7; S52 [F]20; S53 [A]1, [A]2, [F]23; S44 [A]9; S51 [X]10; S48 [X]2 |
| Failure: server unavailable; database corrupted; backup unusable; a change goes wrong; a bad release | S45 [A]3; S51 [X]7; S44 [A]4, [A]8, [A]9, [A]11; S53 [A]9 |
| Accepted: the load targets are met | S51 [X]3, [X]4, [X]6, [X]16 |
| Accepted: no serious finding from the outside test is open | S52 [A]18, [F]20 |
| Accepted: a full rebuild from the off-site copy within 4 hours | S51 [X]10, [X]17 |
| Accepted: the second technical person completes a restore alone | S44 [F]21 |
| Accepted: a staged update reaches the pilot group, is rolled back, nothing lost. Replaced by PA-46: a fixed build with a higher number installs over a bad one with nothing lost, and an ordinary store update reaches pilot phones | S53 [A]9, [F]22 |
| Accepted: report queries answer in a few seconds without slowing sync | S48 [X]2, [X]7 |
| Accepted: the request-route rehearsal gives a watermarked, logged file and refuses a second district | S47 [A]1, [A]2 |
| Accepted: the training tried on one group of real members | S50 [F]17 |
| Before moving on: the committee decides to open the first districts; the order of taluks | S54 [F]20 (D8) |

**Stage 6. Announcements, form management and iPhone** (record: S57's table)

| Part 18 item | Carried by |
| --- | --- |
| Implements: announcements; the Forms area; the iPhone release with a demonstration sign-in | S55 [A]1 to [A]7; S56 [A]1, [A]4 to [A]6; S57 [X]13 |
| Depends on: Stage 5; an Apple account; the announcement rule signed | Input D2; S55 [F]15 |
| Delivers: the complete first release on both stores | S57 [X]13, [X]16 |
| Tests: sync failure suite and device set on iPhone; push off; form change offline; VoiceOver | S57 [A]1, [A]4, [A]6, [F]17, [F]18; S55 [A]1; S56 [A]1 |
| Failure: push not delivered; form changes with phones offline; Apple slow or refuses | S41 [A]9; S55 [A]1; S56 [A]1; S57 failure table (D8) |
| Accepted: the sync failure suite passes on iPhone | S57 [A]1, [F]17 |
| Accepted: an announcement to one taluk reaches only it; with push off, at the next open | S55 [A]1, [F]14; S57 [A]4 |
| Accepted: a question added, approved, test group first, offline records shown "not asked" | S56 [A]1, [F]12 |
| Accepted: Apple approves the app | S57 [X]13 |
| Before moving on: the whole state opens; Android alone if Apple is late | S57 [F]21 (D8); gate G3 |

After the first release, the closure tools' acceptance (a full closing rehearsal) belongs to C01.

## 4. Part 8's failure cases and Part 16's tests

**The failure-case table of Part 8.** S17's completion conditions hold the same map with test names (`failure-table.yaml`); S16 [A]13, S17 [A]12, S53 [A]15 and S57 [A]1 check that every row has a test or an owning stage.

| Part 8 row | Stages | Criteria |
| --- | --- | --- |
| The app crashes during a form | S13 | S13 [A]1, [A]2, [F]15 |
| The app crashes during Save | S06, S07, S16 | S06 [A]4; S07 [A]3; S16 [A]11 |
| The network drops or switches during upload | S09, S16 | S09 [A]11; S16 [A]8 |
| The same batch is sent twice | S08, S09 | S08 [A]2; S09 [A]11 |
| The server is down | S09, S16, S51 | S16 [A]4, [A]5, [A]8; S51 [X]7 |
| The server commits but the reply is lost | S09, S16 | S09 [A]11; S16 [A]2 |
| The database is restored to an earlier point | S17, S43, S44 | S17 [A]7; S43 [A]11 |
| The phone restarts or the battery dies | S09, S16 | S09 [A]4; S16 [A]11 |
| The app is updated with records waiting | S06, S21, S53 | S06 [A]13; S21 [A]1 to [A]3; S53 [A]1 to [A]5 |
| The phone is full | S06, S07, S13, S16 | S06 [A]7; S07 [A]9, [A]10; S13 [A]12; S16 [A]12 |
| The phone's clock is wrong | S16, S17 | S16 [A]12; S17 [A]4 |
| The member signs out | S19, S21 | S19 [A]15; S21 [A]17 |
| The member is switched off with records waiting | S08, S09, S27 | S08 [A]5; S09 [A]16; S27 [A]1 |
| The app is uninstalled or its data cleared | Cannot be designed away: S19, S50 | S19 [A]15 (the warning); S50 [A]6 |
| The phone is lost, stolen or broken before sync | Cannot be designed away: S19, S26, S27; the paper tally (S50) | S19 [A]12; S26 [A]2; S27 [A]3; S32 [F]8 |

**The tests of Part 16.** Owning stages as in [test-strategy](architecture/test-strategy.md) section 7.

| # | Test | Stages | Criteria |
| --- | --- | --- | --- |
| 1, 2 | Unit and interface | Every stage; set up in S01, S02 | S01 [A]1, [A]18; S02 [A]11; each route's good, bad and repeat tests |
| 3 | Permission matrix | S22, S23 | S22 [A]1; S23 [A]2, [A]8 |
| 4 | Sync failure | S09, S16, S17, S21, S53, S57 | S09 [A]11; S16 [A]3; S21 [A]13; S53 [A]15; S57 [A]1, [F]17 |
| 5 | Soak | S21, S53 | S21 [A]11, [A]12, [F]25; S53 [A]12 to [A]14, [F]24 |
| 6 | Upgrade | S21, S29, S53 | S21 [A]1 to [A]3; S29 [A]6; S53 [A]1 to [A]8 |
| 7 | Device set | S21, S53, S57 | S21 [F]24; S53 [F]23; S57 [F]17 |
| 8 | Load | S08 (smoke), S48, S51 | S08 [A]11; S48 [X]2, [X]7; S51 [X]3 to [X]7, [X]16 |
| 9 | Security | S01, S23, S52; repeat in A10 | S01 [A]17; S23 [A]2; S52 [A]1 to [A]3, [F]20 |
| 10 | Accessibility | S04, S12, S21, S57 | S04 [A]4, [F]19; S12 [F]17; S21 [A]18, [F]28; S57 [A]7, [F]18 |
| 11 | Usability with real members | S21, S54 | S21 [F]26; S54 [F]18 |
| 12 | Duplicate matcher | S37 | S37 [A]1, [F]13 |
| 13 | Recovery (the plan puts the point-in-time restore in Stage 4; it is built in S44, Phase 5, with backups in full, PA-04) | S03, S43, S44 | S03 [A]7; S43 [A]7, [A]10; S44 [A]3, [A]8, [A]9 |
| 14 | Field pilot | S32 | S32 [F]1 |
| 15 | Low-cost phone speed | The stages with reference-phone timings, from S07 to S57 | S07 [F]15 to [F]17; S09 [F]20; S11 [F]15; S12 [F]15; S14 [F]16; S18 [F]18, [F]19; S21 [F]21; S28 [F]10; S34 [F]18; S36 [F]9; S50 [F]23; S53 [F]24; S57 [F]22; field trend S30 [A]15; pilot S32 [F]7 |

## 5. Plan amendments and the stages they affect

| Amendment | In short | Stages affected | Also in |
| --- | --- | --- | --- |
| PA-01 | TESTED moves work on; field checks gate releases | Every stage ([A], [F], [X] classes); S21, S31, S32 | [ROADMAP](ROADMAP.md) status words; FIELD-VERIFICATION |
| PA-02 | Accounts and credentials are inputs with stand-ins | Every stage ("Inputs and stand-ins"); S03 | OPEN-QUESTIONS, the rule |
| PA-03 | Inbox in Phase 3, push in Phase 4, composing in Phase 6 | S26, S41, S55 | [system-overview](architecture/system-overview.md) section 6 |
| PA-04 | Backup scripts in Phase 1, OP1 completed in Phase 5 | S03, S44 | [release-and-operations](architecture/release-and-operations.md) section 7 |
| PA-05 | Practice mode in Phase 2 | S20; S46, S50 | |
| PA-06 | Reconciliation in Phase 2; error reports, uptime, alerts, breach page before the pilot | S17, S30, S45 | |
| PA-07 | One release-pipeline stage before the pilot build (its update client and update channel are dropped by PA-46) | S01, S29 | release-and-operations sections 2 to 5 |
| PA-08 | Stores plus a direct APK and unlisted iPhone distribution | S29, S54, S57 | release-and-operations section 4 |
| PA-09 | The portable export, a script; release needs two owners | S49; S33, S41 | [data-export](architecture/data-export.md) |
| PA-10 | Firebase for Android, Apple's service for iPhone | S41, S55, S57 | system-overview section 6 |
| PA-11 | A member may discard their own unfinished draft | S13 | sync-protocol section 8 |
| PA-12 | Decline keeps the village; "who is answering" after members; head is member 1 | S12, S13 | |
| PA-13 | Live restores go to an isolated restore target | S03, S29, S31, S32, S39, S43, S44, S49 | release-and-operations section 7 |
| PA-14 | The viewing switch governs browsing; review tasks read their own records | S22, S28, S33, S37, S38, S40 | [security](architecture/security.md) section 6 |
| PA-15 | Engineering checks use synthetic pilot-shaped data | S31, S32, S37, S40, S43 | |
| PA-16 | One container image, no orchestrator | S03, S29 | release-and-operations section 6 |
| PA-17 | Kinds of two-person action (nine, now eight: PA-44); several confirmers | S27, S33, S37, S39, S49 | security section 8 |
| PA-18 | 57 stages | All; [ROADMAP](ROADMAP.md) | |
| PA-19 | The upload credential survives sign-out, switch-off, new phone, lost phone | S05, S08, S16, S22, S23, S26, S27 | security section 4 |
| PA-20 | Erasure: logged by a leader, two approvers, one an owner | S22, S33, S39 | |
| PA-21 | The matrix wins; derived rows for unlisted routes | S22, S23 | security section 6 |
| PA-22 | A database per member; an unreadable one is kept, never deleted | S06, S13, S16, S52, S53, S57 | security section 5; collection continues in a fresh file (PA-47, the owner's answer to OQ-28) |
| PA-23 | Gates: a row sits under the gate that first needs it; a gate opens when every row under it has passed; the pilot's results under G2; device set's Android phones at G1; a gate lets new people in, and later work reaches people already let in through the release gate; iPhones in the pilot only after S31's G1 row | S05, S06, S19, S21, S29, S31, S32, S39, S41, S44, S46, S54, S55, S56, S57 | [ROADMAP](ROADMAP.md) release gates; FIELD-VERIFICATION; OPEN-QUESTIONS Part D; ADR-0018 |
| PA-24 | 37 dependency edges added to the roadmap; no change to the order of work | S08, S14, S16, S17, S20, S22, S23, S25, S29, S30, S33, S34, S38 to S41, S45, S47, S49 to S51, S55, S56 | [ROADMAP](ROADMAP.md) Depends on |
| PA-25 | After a restore, receipts at or below the floor stay valid and can be secured; every resend instruction reaches the phone in order; the floor is the head the restore left and no epoch is reused; no record is trimmed without the server's signed confirmation that it holds it; a marker-only submission for an erased record, and erasure applied again after a restore | S17, S39, S44 | sync-protocol sections 3, 4, 5, 10 and 13; ADR-0022 |
| PA-26 | Architecture clarified to match the stages: practice file, onboarding before app lock, pilot variant and flags, error wording, Kannada sources, held records' word, screen protection by build | S04, S05, S10, S18, S19, S20, S24, S25, S29, S31, S41 | security s5; data-model s8; screen-map; system-overview s2; release-and-operations s2, s5; design-system s6, s10; test-strategy s2; ADR-0029 |
| PA-27 | Number field without stepper; age first instead of a date picker; stacked comparison instead of side by side | S04, S12, S37 | ADR-0033; design-system sections 4 and 7 |
| PA-28 | Stage 6's form-change acceptance runs on hosted test; on live only a question the committee decided | S56 | FIELD-VERIFICATION FV-S56-01 |
| PA-29 | A member's activity judged from the households the server holds; no last seen, phones not seen, quiet flag or phones alert; records waiting shown only as area totals; a fall in sync traffic raises the sync rule | S05, S08, S17, S26, S27, S28, S30, S32, S34, S42, S45, S46, S52, S54, S57 | ADR-0039; data-model, security, screen-map |
| PA-30 | Nothing about reading announcements travels back; Important stays on Home until opened; OQ-31 closed; X02 dropped | S26, S41, S55, S57 | ADR-0034; system-overview section 6; data-model |
| PA-31 | Announcements text only; voice (X01) dropped; no audio field | S26, S50, S55 | ADR-0034; after-first-release outline |
| PA-32 | The server keeps each phone's latest check-in report and its events, not a row per contact; the inbox is fetched only when something is new | S17, S26, S30, S51, S53, S56 | ADR-0039; sync-protocol section 4; data-model |
| PA-33 | A household is sent first; the check-in follows the batches at five moments, stores a report with a counter and no answer; roles travel in the answer | S09, S16, S17, S24, S51 | ADR-0040; ADR-0020 and ADR-0039 (changed lines); sync-protocol sections 4 and 6; system-overview |
| PA-34 | Access tokens of 12 hours or 1 hour by role; renewal before sending that survives lost replies; households never wait for a sign-in; held reads "Sent, with your leader"; notice before the version guard; the step-up secret needs a fresh OTP | S05, S08, S09, S16, S17, S18, S19, S26, S52 | ADR-0041; security.md sections 2 and 4; sync-protocol sections 7 and 9; design-system section 6; OQ-35 |
| PA-35 | OTP delivery by webhook; push in chunks; one retention function for by-products; lock order; first commit wins; load evidence, with a pre-pilot check | S02, S08, S15, S27, S30, S41, S45, S51 | data-model section 3; system-overview; release-and-operations; rules files server-api and database |
| PA-36 | No passcode to collect; the phone's own lock for saved families and leaders' work; a shorter step-up list | S18, S19, S20, S21, S22, S24, S25, S36 | ADR-0043; ADR-0023 (changed line); security.md section 3; screen-map |
| PA-37 | Any member adds a sanchalaka from Home, with no passcode or limit; the adder may undo for 30 days. "No approval" is replaced by PA-53 for a sanchalaka's own additions | S22, S23, S24, S28, S36, S52 | ADR-0042; ADR-0008 (changed line); security.md section 6; screen-map |
| PA-38 | Replaced by PA-44 and PA-45, except stepping down, the member's own number change and "ending a leader role leaves a sanchalaka". It said: two people to take access away, or the person's agreement; "This is a mistake" and the access panel; emergency suspension in place of the freeze; no bulk switch-off kind | S22, S23, S26, S27, S33, S38, S41, S46, S52 | ADR-0042; ADR-0010 and ADR-0027 (changed lines); security.md sections 6 and 8; data-model |
| PA-39 | The household visit: where the family is met asked first, people counted first, one row per person, three presets, larger text, a timed trial; OQ-29 answered with option A | S04, S06, S07, S11, S12, S13, S15, S18, S21, S25, S34, S38, S40, S50 | design-system sections 2, 6 and 7; screen-map; ADR-0032, ADR-0033 and ADR-0037 (changed lines); OQ-29 |
| PA-40 | The later application is a read-only Electron desktop application, Phases 7 to 10, gate G4; A01 to A10 become S58 to S70 except A05 and part of A09 | S58 to S70; S48, S57 (pointers) | ADR-0044 (replaces ADR-0012); ADR-0038 (changed line); desktop-application |
| PA-41 | Desktop exports: full and incremental by ledger window, chunks, local dataset, checks; export rights confirmed once by a second owner, on the grant | S58, S64, S65, S66, S69, S70 | ADR-0046, ADR-0047; desktop-exports; desktop-access-control |
| PA-42 | Nothing added to the phone form for the desktop; frozen lists usable for counting; analysis groups and regions in the desktop's own file | S06, S10 (list content only); S48, S63, S64, S66 | ADR-0045; OPEN-QUESTIONS Part A defaults |
| PA-43 | The only desktop foundations in first-release stages: the change-feed rule and its test, Q35 to Q38, six reserved report paths, the notice's desk purposes, the lists' content, the standby question | S03, S06, S10, S13, S48 | ADR-0045; `.claude/rules/database.md`; desktop-data-access section 2 |
| PA-44 | One administrator stops, changes and restores anyone below them in their own area, alone; no request, second leader, objection, panel or suspension; a stop loses nothing; restoring releases the held households together; eight approval kinds, all about data | S05, S08, S16, S19, S22, S23, S24, S26, S27, S28, S30, S33, S38, S41, S43, S46, S52, S57, S58, S60, S65 | ADR-0049; ADR-0042 (partly replaced); ADR-0010, ADR-0027, ADR-0041, ADR-0043 (changed lines); security.md sections 3, 6 and 8; data-model; screen-map; `.claude/rules/access-audit.md` |
| PA-45 | The owner lock: any owner locks another owner's account, another owner unlocks it; ending or replacing an owner is an operator command on the server | S05, S08, S16, S22, S26, S41, S46, S52, S60 | ADR-0050; ADR-0023 (changed line); security.md section 6; desktop-access-control |
| PA-46 | Every change to the phone app goes through the stores; no over-the-air updates, update client, channel, certificate, publish guard or rehearsal; forms and place lists still come from the server | S01, S03, S04, S17, S18, S20, S21, S25, S29, S30, S31, S32, S46, S50, S52, S53, S54, S56 | ADR-0051; ADR-0029 (over-the-air parts replaced); ADR-0021, ADR-0022, ADR-0028, ADR-0038, ADR-0039 (changed lines); release-and-operations section 5; `.claude/rules/mobile-app.md`, `offline-sync.md`, `ops.md`; OQ-27 closed |
| PA-47 | A member's file that cannot be opened is set aside and collection carries on in a fresh file; a kept file that opens again is sent; the leader above is told | S06, S07, S09, S16, S17, S27, S34, S52, S53, S57 | ADR-0052; ADR-0011, ADR-0024 (changed lines); security.md section 5; sync-protocol section 9; data-model; OQ-28 closed |
| PA-48 | The build runs unattended: one build branch, what "Proceed" means, the session routine, TESTED needs every workflow green, never stall and never pretend, no bent checks, a ledger with fixed parts | Every stage (the routine); S01 (test guard, results checker, CI use), S32, S37, S48, S51, S52, S57, S58, S63, S70 | ADR-0053; [ROADMAP](ROADMAP.md) "How work proceeds"; CLAUDE.md; `.claude/rules/tests-ci.md`, `planning-docs.md`; stages/README; PROGRESS; [PLANNING-SIGNOFF](PLANNING-SIGNOFF.md) |
| PA-49 | Criteria that could not pass unattended or with one person, each replaced by the nearest check a session can make, the full check kept under its gate | S08, S09, S14, S19, S20, S21, S24, S25, S29, S30, S31, S43, S46, S50, S51, S53, S54, S57, S59, S62, S70 | ADR-0053; ADR-0025 (changed line); test-strategy |
| PA-50 | One plain Linux server per environment, set up by script; certificate renewal by timer; alerts to an organisation contact; the handover package closed in S70 | S03, S44, S45, S46, S49, S54, S57, S58, S59, S60, S69, S70 | ADR-0054; ADR-0030 (changed line); release-and-operations section 6; `.claude/rules/ops.md` |
| PA-51 | Failure handling closed: rows lost in a restore, former member IDs, what sets a file aside, a busy server, grants after a restore, the backup floor, frozen migrations, lock order, corrected answers in the export, OTP limits, lost-phone sign-in, own number change, CSV cells, rollback readiness, a wrong phone date | S01, S02, S03, S05, S06, S08, S16, S17, S22, S24, S26, S27, S29, S39, S43, S44, S47, S49, S54, S61, S65, S69 | ADR-0024, ADR-0028, ADR-0048 (changed lines); security.md; sync-protocol sections 9 and 10; data-model; `.claude/rules/database.md`, `offline-sync.md` |
| PA-52 | One card per person; the session looks at each new screen; states captured; a contact sheet at the end; session-written Kannada awaiting review; "Pause access" and "Restore" | S04, S10, S11, S12, S18, S27, S28, S50, S57, S70 | design-system sections 4, 6 and 10; screen-map; test-strategy section 2; `.claude/rules/ui-i18n.md`, `forms-collection.md` |
| PA-53 | A leader approves a sanchalaka's helper before they join: the addition waits, the number cannot sign in, any one leader above over that area decides with one tap, nothing lapses; leaders' own additions are unchanged | S05, S22, S24, S26, S28, S41, S50, S52 | ADR-0055; ADR-0042 (changed line); security.md sections 1 and 6; screen-map; access-audit rule |
| PA-54 | Several agents build at the same time; stages are integrated, checked and recorded in roadmap order by the lead alone | Every stage (the way of working only) | [ROADMAP](ROADMAP.md), "How work proceeds", rule 4 |

## 6. Not in the first release

No first-release stage builds these. Those planned for the desktop application are in Phases 7 to 10 (S58 to S70, gate G4, PA-40); the rest are outline items in [the outline](stages/after-first-release-outline.md).

| Plan item | What | Outline item |
| --- | --- | --- |
| RP1, RP6 | Totals with filters; the small-number rule | Planned: S63 (PA-40) |
| RP2 | Named downloads | Planned: S64, S65, S66 (PA-41) |
| RP3 | Collector reports, record search, charts and comparisons | Planned: S62, S68 |
| RP4 | Detailed maps of progress and population; constituency links (Part 10) | Planned: S67 (district and taluk; hobli and village wait for D5) |
| RP5 | Desk tools; audit search; invitations from a list; system pages; requests register | Audit search planned: S69. Desk tools, invitations from a list, system pages, requests register: outline items A05, A09 |
| RP7 | Closure tools (Part 15 "Closing the census"; Part 18's closing rehearsal) | C01 |
| RP8 | Voice announcements; per-member delivery lists; tablet layouts; a wording editor | X03, X04; voice (X01) and per-member delivery lists (X02) dropped by the owner (PA-31, PA-30) |
| Part 2, Priority 2 | Dashboards and constituency views | Planned: S67, S68 |
| Part 4 | The reserved analytics permissions switched on | Planned: S58 |
| Part 9 | An authenticator code and short sessions for the analytics application | Planned: S60 |
| Part 12 | The "with the analytics application" column | S63, S64 to S66 planned; A05, A09 and X04 outline |
| Part 14 | Voice; lists of who read what | Dropped by the owner (PA-31, PA-30); X01 and X02 are not reused |
| Part 16, test 9 | The outside test repeated for the analytics application | Planned: S70 |
| Part 20 | A platform upgrade during the count | M01 |
| Part 21, failure 12 | A large export failing half-way | Planned: S64, S65 (resume from the first missing chunk) |
| Part 22 | Website or desktop; a read-only analyst role | Desktop chosen (PA-40); the analyst role is settled as a desk-only viewer (OQ-36, S58) |
| Part 2 | Designed for, not built: scheme eligibility, a members' own app, guidance, a second round | No item; not planned |

## 7. Inputs people supply, and the gate that needs each

The stand-in for each input is in [OPEN-QUESTIONS](OPEN-QUESTIONS.md) Part D, and each is a row of [FIELD-VERIFICATION](FIELD-VERIFICATION.md) under its gate. "Stages" lists the stages whose Open decisions table names the ID, or that name the input.

| Input or decision | ID | Gate | Stages |
| --- | --- | --- | --- |
| Approve the roadmap and amendments; one instruction to start | Part A, 1 | Before any implementation | All |
| Team and money; the contract between Avi and the committee | D1, D16 | Not an engineering gate (PA-02) | None |
| The registered body, D-U-N-S number and website; Google and Apple accounts | D2 | G1 for Google; Apple asked for before the pilot, required at G3 | S03, S05, S24, S29, S31, S32, S41, S46, S53, S54, S55, S57 |
| The permanent application ID; which account publishes first | OQ-22 (owner) | G1, before the first upload | S01, S09, S18, S21, S24, S29, S31, S32, S41, S54, S57 |
| SMS sender and OTP template registration | None | G1 | S05, S24, S31, S32, S46 |
| The organisation's build service account, if a build service is used (CI builds by the local path; no update service: PA-46) | IN-G1-13 | G1 | S01, S29 |
| CI minutes and a spending limit; the build branch made the default branch (PA-48) | Part A, 5 and 6 (IN-G1-15) | Before S01 | S01, S03 |
| The technical person for the pilot's morning check | IN-G1-16 | G1 | S32 |
| The organisation's contact for alerts; the SMS low-balance alert (PA-50) | IN-G2-12 | G2 | S03, S45 |
| What the owner's answer to OQ-28 needs built is TESTED (PA-47) | IN-G1-14 | G1 | S06, S16, S17 |
| Correcting a synced household's village or people | OQ-29 (answered by the owner on 2026-12-21 with option A, PA-39; IN-G2-11) | Answered; nothing new is built | S34, S38, S40, S50 |
| Hosting account and budget; the outside security tester | D14 | G1; outside test G2 | 27 stages, S02 to S54 (section 8) |
| The frozen form, the 26 names, ration card wording | D4 | G1 | S06, S07, S10, S11, S12, S21, S32, S38, S47, S50, S56 |
| Hobli, village and ward lists; Kannada place names checked | D5 | G1 | S07, S14, S21, S22, S32, S34 to S37, S40, S43, S48, S51 |
| The lawyer's review: one adult, children, notice, erasure, retention | D3 | G1 | S07, S10, S12, S13, S25, S30, S31, S32, S39, S40, S46, S54 |
| Named owners, super admins and data team; the signed rule | D6 | G1 | 26 stages, S03 to S56 (section 8) |
| A native reader for Kannada wording | OQ-16 | G1 collection flow; G2 the rest | 39 screen and wording stages (section 8) |
| A low-cost reference phone; the device set of at least eight | None | G1: the reference phone and the set's Android phones and tablet; G2: their Stage 5 run; G3: the set's iPhones and iPad (PA-23) | Reference phone: 22 stages; device set: S21, S53, S57 |
| Pilot taluks, leaders, trainers; slips or stickers | None | G1 | S31, S32; slips S12, S15, S54 |
| A place to sync named in each taluk (Part 8) | None | G1 for the pilot taluks; G2 for the first wave and each later taluk | S32, S50, S54 |
| Field dates clear of the national census, 9 to 28 February 2027 (Part 17) | None (OQ-17) | G1 pilot dates; G2 order of waves | S32, S54 |
| Boundary files: terms of use, who prepared them, a yes to 240 taluks | OQ-14 | G2 | S14, S35, S36, S43 |
| Name, logo and colours; store wording | D17 | G2 | S01, S04, S05, S24, S25, S29, S50, S54, S57 |
| A second technical person | None | G2 | S03, S44, S46, S48, S54 |
| Trainers and the committee's support people | None | G2 | S32, S46, S50, S54 |
| The order of opening; waves | D8 | G2 and G3 | S54, S57 |
| The announcement rule signed by senders | None | G3 | S55, S57 |
| Retention after closure and a closing date | D15 (owner) | A provisional closing date at G2 (Part 19's go-live checklist; IN-G2-08); the decision at G3, and C01 | S25, S30, S33, S39, S49, S54, S57 |
| Code-signing for the desktop; Windows and Mac test computers; constituency links; named desk users with grants; the lawyer's view of desk exports; the analyst role; the standby | OQ-36, OQ-37, OQ-38; Part D | G4 (the notice's desk purposes at G1) | S59, S67, S58, S60, S69, S70 |
| Four go or no-go sign-offs | Part A, 4 | G1, G2, G3, G4 | S32, S54, S57, S70 |
| Defaults adopted, changeable by the owner: Forms area, named data route, quality essentials, district level, three behaviours, location rule | D7, D9 to D13 | None | D7 S10, S56; D9 S47; D10 S15, S37, S40; D11 S22, S23, S24, S28, S36, S55; D12 S16, S17, S19, S27, S28; D13 S15, S21, S56 |

## 8. Decision and question IDs used in the stage files

| ID | Cited by (Open decisions tables) | In OPEN-QUESTIONS |
| --- | --- | --- |
| D2 | S03, S05, S24, S29, S31, S32, S41, S46, S53, S54, S55, S57 | Yes |
| D3 | S07, S10, S12, S13, S25, S30, S31, S32, S39, S40, S46, S54 | Yes |
| D4 | S06, S07, S10, S11, S12, S21, S32, S38, S47, S50, S56 | Yes |
| D5 | S07, S14, S21, S22, S32, S34, S35, S36, S37, S40, S43, S48, S51, S61, S62, S63, S67 | Yes |
| D6 | S03, S08, S09, S22, S23, S26, S27, S28, S30, S32, S33, S38, S39, S41, S42, S43, S44, S45, S46, S47, S48, S49, S52, S54, S55, S56, S58, S60, S69, S70 | Yes |
| D7 | S10, S56 | Yes |
| D8 | S54, S57 | Yes |
| D9 | S47 | Yes |
| D10 | S15, S37, S40 | Yes |
| D11 | S22, S23, S24, S28, S36, S55 | Yes |
| D12 | S16, S17, S19, S27, S28 | Yes |
| D13 | S15, S21, S56 | Yes |
| D14 | S02, S03, S08, S09, S16, S17, S21, S23, S26, S30, S31, S32, S34, S35, S39, S42, S43, S44, S45, S46, S47, S48, S49, S51, S52, S53, S54, S58, S59, S60, S61, S62, S63, S64, S65, S70 | Yes |
| D15 | S25, S30, S33, S39, S49, S54, S57, S64, S69 | Yes |
| D17 | S01, S04, S05, S24, S25, S29, S50, S54, S57 | Yes |
| OQ-08 | S02 | Yes |
| OQ-09 | S02 | Yes |
| OQ-11 | S07, S13, S17, S20, S34 | Yes |
| OQ-12 | S31 | Yes |
| OQ-14 | S14, S35, S36, S43, S67 | Yes |
| OQ-15 | S10, S15 | Yes |
| OQ-16 | S01, S04, S05, S06, S07, S09, S10, S11, S12, S13, S14, S15, S18, S19, S20, S21, S24, S25, S26, S27, S28, S31, S32, S33, S34, S36, S37, S38, S39, S40, S41, S42, S43, S47, S49, S50, S54, S55, S56, S59, S61, S66, S67, S68, S70 | Yes |
| OQ-18 | S08, S16, S27 | Yes |
| OQ-19 | S10, S17, S56 | Yes |
| OQ-21 | S13, S20, S50 | Yes |
| OQ-22 | S01, S09, S18, S21, S24, S29, S31, S32, S41, S54, S57 | Yes |
| OQ-23 | S33, S49 | Yes |
| OQ-24 | S57 | Yes |
| OQ-25 | S38, S50 | Yes |
| OQ-26 | S14, S50 | Yes |
| OQ-27 | S01, S18, S21, S29, S53 | Yes |
| OQ-28 | S06, S09, S16, S17, S52, S53, S57 | Yes |
| OQ-29 | S34, S38, S40, S50 | Yes |
| OQ-30 | S41, S55 | Yes |
| OQ-31 | S55 | Yes |
| OQ-32 | S33, S39 | Yes |
| OQ-34 | S39 | Yes |
| OQ-36 | S58, S60, S62, S63, S66, S68, S69, S70 | Yes |
| OQ-37 | S13, S64, S65, S66, S69, S70 | Yes |
| OQ-38 | S58, S62, S63, S64, S65, S70 | Yes |

In OPEN-QUESTIONS but cited by no stage's Open decisions table: D1, D16, OQ-01, OQ-02, OQ-03, OQ-04, OQ-05, OQ-06, OQ-07, OQ-10, OQ-13, OQ-17, OQ-20, OQ-33, OQ-35.

## 9. The second independent audit

Run on 2026-12-20 by five read-only reviewers given only the documents and the owner's criteria. Reports: [docs/audits/2026-12-20-second-audit/](audits/2026-12-20-second-audit/README.md). The per-finding record, with the commit of each fix, is [FIX-TRACKER](audits/2026-12-20-second-audit/FIX-TRACKER.md).

| Reviewer | Area | Severity 1 / 2 / 3 / 4 |
| --- | --- | --- |
| AUD-A | Coverage and traceability against the plan and amendments | 0 / 1 / 11 / 1 |
| AUD-B1 | Stage files S01 to S32 as an implementation guide | 0 / 4 / 14 / 8 |
| AUD-B2 | Stage files S33 to S57 as an implementation guide | 0 / 9 / 14 / 3 |
| AUD-C | The whole application as one system | 0 / 5 / 7 / 2 |
| AUD-D | The governing documents as one set | 0 / 3 / 10 / 3 |
| Stage writers | Points raised while writing (W-01 to W-14) | 14 points |

**How the findings were resolved.**

- **Gates** (PA-23): a row of FIELD-VERIFICATION sits under the gate that first needs it; a gate opens when every row under it has passed; the pilot's results are G2's; the device set's Android phones stay at G1, as the plan's Stage 2 requires.
- **Dependencies** (PA-24): 37 edges added to the roadmap, none forward, none to S32; the order of work is unchanged.
- **Sync after a restore** (PA-25): receipts at or below a restore's floor stay valid and can be secured.
- **Architecture texts aligned with their stages** (PA-26) and **three design departures recorded** (PA-27).
- **Two owner decisions documented, not taken**: OQ-28 (a member's file that cannot be opened) and OQ-29 (correcting a synced household's village or people), with options and consequences in [OPEN-QUESTIONS](OPEN-QUESTIONS.md) Part F. **Five defaults recorded for review**: OQ-30 to OQ-34.
- **Criteria**: new criteria were added at the end of each stage's list, so earlier citations keep their numbers. Full-size load and analytics rows of S51 and S48 became [X] at G2, as test-strategy section 2 says of the full load run; each passes against a stated stand-in for TESTED.
- The three rows that pointed to a "Gaps" section now point to real homes (inputs, OQ-28, PA-27).

The verification of these fixes by a third, independent audit is recorded in section 10.


## 10. The third independent audit

Run on 2026-12-20 and 2026-12-21 by four read-only reviewers given only the documents, the owner's five criteria and a brief, after the second audit's fixes; then a fifth read-only reviewer checked the fixes. Reports, the fix of each finding with its commit, and the verdict: [docs/audits/2026-12-21-third-audit/](audits/2026-12-21-third-audit/README.md).

| Reviewer | Area | Severity 1 / 2 / 3 / 4 |
| --- | --- | --- |
| AUD3-R1 | The second audit's 109 findings, checked in the documents | 0 / 0 / 6 / 7 |
| AUD3-R2 | The governing documents as one set | 0 / 2 / 12 / 1 |
| AUD3-R3 | The 57 stages as an executable sequence | 0 / 4 / 14 / 2 |
| AUD3-R4 | Fidelity to the master plan; the application as one system | 1 / 6 / 6 / 2 |
| AUD3-V | The fixes of the four reports | 2 / 3 / 4 / 6 |

**How the findings were resolved.**

- **Restores** (PA-25 corrected twice): the check-in sends every resend instruction newer than the phone's epoch, oldest first; the epoch raise is the first ledger write after a restore, with the floor from the restore's own record; no epoch is ever reused; a failover that drops commits is a restore; every member file on a phone checks in; the erasure list is applied again, as a status, after the raise; and no record is trimmed unless the server confirms, in a signed list in the same check-in, that it holds that revision. A model of these rules is kept with the audit ([restore_model.py](audits/2026-12-21-third-audit/tools/restore_model.py)).
- **Gates** (PA-23 corrected): a gate lets new people in; later work of TESTED stages reaches people already let in through the release gate, as G2's and G3's own rows need; the lawyer's whole review sits under G1; iPhones join the pilot only after an S31 row passes on a real iPhone; Android may open the state alone at G3 by a plan-amendments row.
- **Owner decisions stated, not taken**: OQ-28 and OQ-29 each name the stage that becomes BLOCKED without an answer and the way around it the owner may choose, with input rows IN-G1-14 and IN-G2-11. The defaults made on the owner's behalf are listed in OPEN-QUESTIONS Part A.
- **Consent** (Part 9): the respondent is a member aged 18 or over whenever the household has one, recorded as consenting for each child as parent or guardian; a household with no adult is recorded with Part 7's flag `head_under_18` until the lawyer's view (D3).
- **Stage corrections**: about thirty, each listed with its commit in the audit's README; **PA-28** records that Stage 6's form-change acceptance runs on hosted test.
- **The register**: 217 rows (124 [F], 93 [X]) and 29 inputs; rows keep their IDs when a criterion is reclassified; a row sits under the gate its criterion names, including "before Gn".

**Checks on the closing head**: the stage checker reports 57 of 57 and 0 problems (criteria 812 [A], 124 [F], 93 [X]); `build_codes.py` and `--ids` exit 0 and equal sections 1 and 8; 950 citations and 1,436 links resolve; no dependency points forward and none reaches S32; FIELD-VERIFICATION regenerates unchanged.

## 11. The owner's desktop requirements of 2026-12-21, and where each is planned

| Requirement (the owner's message) | Planned in | Design |
| --- | --- | --- |
| A separate, primarily read-only desktop application for a small group; no edits to collected records | S58 to S70; PA-40 | desktop-application sections 1 and 7 |
| View people and households; by village, taluk, district, state; without downloading everything | S61 | desktop-data-access section 3 |
| Search for a person or household | S62 | desktop-data-access section 3 |
| Combinable filters; totals, percentages, distributions; men and women, APL and BPL, education, income, place (district, taluk, region) | S63; PA-42 (frozen list content before G1; groups in the desktop's file) | desktop-data-access section 4 |
| Graphical charts; age and gender; comparisons | S68 | desktop-application section 6 |
| Karnataka, district and taluk maps of population and profiles; no household locations | S67 | desktop-access-control section 3 |
| Full and incremental exports; chunks; resume; progress; failure handling; verification; no missing or duplicated records; export history; local storage; pen drives; CSV and Excel | S64, S65, S66 | desktop-exports |
| Records arriving during an export; corrections during an export | S64 | desktop-exports section 5 |
| Backend that serves both apps without redesign | S03, S06, S10, S13, S48 (first release); S58 onward | ADR-0045; the review's readiness table |
| The phone app stays fast while desk users work | S48, S51, S58, S70 | desktop-data-access sections 5 and 6; ADR-0048 |
| Access by role, area, sensitive fields, export rights, audit, revocation, local storage, external drives | S58, S60, S66, S69 | desktop-access-control; ADR-0047 |
| Indian data-protection law evaluated | S69, S70; OQ-37 | desktop-access-control section 6 |
| Mobile first, desktop later, independently deployable | ROADMAP Phases 7 to 10, gate G4 | ADR-0044 |

