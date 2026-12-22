# S57. iPhone verification, the complete release and first-release acceptance

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The iPhone app passes on the iPhone simulator the sync failure suite, the store and key checks, push in Apple's format and every screen of Phases 3 to 6; the protocols for real iPhones, the iPad, VoiceOver and TalkBack are ready for people. One complete release candidate (visible version 1.1.0) holding S55 and S56 passes the release gate for both platforms again, upgrades included. The App Store material is ready, with unlisted distribution prepared and the public listing as fallback. The Phase 6 acceptance list is classed item by item, and the first-release evidence table links each of the 67 requirement codes to the stage that delivers it and the criterion that proves it. The App Store submission, Apple's approval and the complete Android release on Play are runbook steps for gate G3.

**Why.** Part 18, Stage 6 implements "the iPhone release with a demonstration sign-in for Apple's review", delivers "the complete first release on both stores", and is accepted when the sync failure suite passes on iPhone, an announcement reaches only its taluk, a form change reaches the test group then all phones, and Apple approves the app. Part 16 tests 7 and 10 name the iPhones of the device set and VoiceOver. Audits: REL-11 and REL-13 (simulator verification here, submission at G3), TRB-09(d) (the Android build holding S55 and S56), TRB-23 (TalkBack in this phase), REL-15 (an evidence link per code). Part 19: waves 2 and 3 open with the complete release; if Apple is late, Android opens the state on its date.

Requirement codes delivered here: none new; completes the first release and proves all 67 codes (table under Tests).

## Scope

**In scope.**

- The complete release candidate `v1.1.0-b<N>`, its gate record (S54's tool), the upgrade matrix again from every archived build including 1.0.0 (S53), and S52's candidate checks.
- The sync failure suite on the iPhone simulator; the case of a file that cannot be opened (PA-47).
- iPhone store checks: backup exclusion from iCloud, the key store's accessibility, reinstall; push in Apple's format through the stand-in.
- Phase 4 to 6 screens on the iPhone simulator: the screenshot matrix, the accessibility script, the iPad profile in portrait and full screen.
- App Store material in `store/ios/`, `check-listing --platform ios`, and `ops/runbooks/store-release-iphone.md` with unlisted distribution (OQ-24).
- The iPhone and iPad rows of the device protocol, the listening protocol (VoiceOver and TalkBack), the Phase 6 record, the first-release record with the evidence table, the G3 lines of the go-live checklist. Fixes.

**Out of scope.**

- New features; tablet-specific layouts (X03); the desktop application (S58 to S70; S58 may start when S57 is TESTED, G3 need not be signed); closure tools (C01).
- Announcements and the Forms area themselves: S55, S56 (used and re-run here, not changed). Load and security tests: S51, S52 (the server is shared).
- Uploading, Apple's review and the Play roll-out: people at G3 ([X] rows).

## Dependencies and inputs

**Earlier stages.**

- [S54](S54-android-release-readiness-go-live.md): the 1.0.0 tag and gate record, `gate-record`, `check-listing`, `GET /privacy`, the runbook form, `golive-check` and the go-live checklist.
- [S55](S55-announcements.md): Compose, Sent, muting, `announce-world` and the flows `announce-taluk-push-off`, `announce-important-open`, `announce-mute`.
- [S56](S56-forms-area-data-team.md): the five Forms screens, `forms-world`, `form-change-two-phones`, `form-change-offline`.

Reached through those (TESTED before this stage starts): S53 (the matrix, `device-protocol.md`, the simulator matrix); S52 (`apk-scan`, the attack suites); S41 (push, the stand-in, Apple's payload); S31 (demonstration sign-in, `demo-standin`); S29 (release job, simulator build, unsigned archive, IPA when credentials exist, `release-app.md` part B); S21 and S16 (fault flows, accessibility script); S19 and S06 (key store, first-run marker, `reinstall-ios`); S43 (`tools/checks/phase-codes`); S30 (`check-field-verification`).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| Apple developer account in the organisation's name, certificates, App Store Connect key (D2) | Simulator build and the unsigned device archive (S29) | G3 |
| Apple push key (D2) | S41's push stand-in in Apple's payload format | G3 |
| The iPhones and iPad of the device set; a VoiceOver user; a TalkBack user | The simulator and emulator; protocols written | G3 |
| App name and store wording (D17) | S04's placeholders; `--gate g3` refuses them | G3 |
| Apple's answer on unlisted distribution (OQ-24) | The public listing as fallback, written in the runbook | G3 |
| A closing date (D15) | The checklist line left open | G3 |
| The reference phone (a G1 input) and a person to time the 1.1.0 build on it | S21's nightly emulator timings | G3 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 2 to 5. [test-strategy.md](../architecture/test-strategy.md) sections 1, 2, 5 to 7. [security.md](../architecture/security.md) sections 5 and 7.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 8 to 13 (the failure table). [design-system.md](../architecture/design-system.md) section 10. [screen-map.md](../architecture/screen-map.md) (every row of Phases 3 to 6).
- ADR-0024, ADR-0029, ADR-0034, ADR-0018. PA-08, PA-10. Rules: `.claude/rules/mobile-app.md`, `offline-sync.md`, `ui-i18n.md`, `tests-ci.md`, `ops.md`.
- Master plan Part 18 (Stage 6), Part 3 (all codes), Part 11 (the speed limits), Part 16 (tests 4, 7, 10, 15), Part 19 (store accounts, waves), Part 21 (Apple's account or review).

## Implementation activities

1. **Candidate.** `tools/release/cut` makes `v1.1.0-b<N>`; S29's release job, S53's matrix and chain from every archived build (1.0.0 included), S52's candidate checks, then `gate-record` writes `docs/release-records/v1.1.0.md`. If G1 is still open, `ops/runbooks/pilot-build.md` (S31) is refreshed here to the newest build (PA-48).
2. **Sync failure suite on the simulator.** Run S16's and S21's tier 2 fault flows on the macOS runner: kills during Save and upload, network cut, server error after commit, the same batch twice, clock changes, storage full (test-only adapter switch), a newer schema, a failed migration. `failure-table` reports each Part 8 row as simulator-tested or real-iPhone-only.
3. **Missing database key** (PA-47, [ADR-0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md)). The simulator test asserts: the file is set aside, never deleted or overwritten; a fresh file opens and collection carries on; the event reaches the server at the next check-in; when the key returns, every record reads and the unsent ones are sent.
4. **Store checks.** A simulator test reads the file attributes of the database folder, migration copies and any file kept because it could not be opened: each is excluded from iCloud backup (security.md section 5). The key adapter call is asserted ("after first unlock, this device only"); `reinstall-ios` runs on the candidate.
5. **Push and announcements on the simulator.** S41's stand-in receives Apple-format payloads; `announce-taluk-push-off`, `announce-mute` and `announce-important-open` run on the simulator, and `announce-important-open` on the emulator too.
6. **Forms and screens.** `form-change-two-phones` with a flagged simulator; every screen of Phases 3 to 6 in the simulator's screenshot matrix and S21's accessibility script; the iPad profile in portrait and full screen. On the final commit the full screenshot matrix runs again, and `tools/release/contact-sheet` (engineering default) lays every screen and state on one sheet, Kannada beside English, attached to the release as an asset (PA-52).
7. **App Store material** in `store/ios/`: listing text in both languages (name, subtitle, keywords, description), App Privacy answers, age rating, review notes (the reserved numbers; the code by its secret name only), the privacy address of S54, pictures from the simulator's matrix with synthetic fixtures. `check-listing --platform ios` uses Apple's published limits (engineering default: name and subtitle 30 characters, keywords 100, description 4,000; re-checked at upload).
8. **Runbook** `ops/runbooks/store-release-iphone.md`: A inputs (D2; the bundle ID of OQ-22; the push key); B signed IPA and upload (S29 part B); C listing, App Privacy, review notes with the demonstration sign-in (S31 part D); D the unlisted-distribution request (OQ-24), with the public listing as fallback; E submission and review; F rejection or delay: record, fix, resubmit; Android opens on its date (D8); G pilot iPhones move from TestFlight to the store build before the 90-day end (S31); H `app-versions set` for iPhone; I the complete Android release on Play by S54's part E.
9. **Protocols for people.** `docs/test-records/phase-6/device-protocol-iphone.md` (S53's protocol plus Face ID or fingerprint, push, reinstall, background sync measured and never relied on) and `listening-protocol.md` (VoiceOver on iPhone and TalkBack on Android over the collection flow, Help, Compose, Sent and the Forms screens, both languages, the largest text).
10. **Phase 6 record** `docs/test-records/phase-6/acceptance.md` from the first table under Tests; `tools/checks/phase-codes --phase 6`.
11. **First-release record** `docs/release-records/first-release-acceptance.md`: the evidence table below with, per code, the recorded result of each named criterion. `phase-codes --all` checks [A] criteria only: it fails a code with no delivering stage, a stage not TESTED, or a named [A] criterion without a recorded passing result (an item ROADMAP rule 5 allows is listed as OPEN with its PROGRESS line and does not fail). It lists each named [F] and [X] criterion with its FIELD-VERIFICATION row and state, and does not fail on them: their results arrive at G3, and the last criterion of this stage checks them there.
12. **G3 lines** in `docs/go-live-checklist.md`: Stage 6 accepted; Apple's approval, or the owners' plan-amendments row that Android opens alone and the iPhone rows move to a later iPhone release (ROADMAP, "If the whole state must open sooner"); the closing date decided (D15); `wave-check` met for waves 2 and 3. Then fixes, each rated and re-run on a new candidate.

## Files and modules

- `apps/mobile/e2e/` (simulator fault flows, `icloud-exclusion`, iPad profile), `tools/fault-injection/` (the failure-table report by platform), `tools/checks/phase-codes` (`--all`), `tools/store/check-listing` (`--platform ios`).
- `tools/release/contact-sheet`, `store/ios/`, `ops/runbooks/store-release-iphone.md`, `.github/workflows/` (macOS jobs on the candidate).
- `docs/test-records/phase-6/`, `docs/release-records/v1.1.0.md`, `first-release-acceptance.md`, `docs/go-live-checklist.md`. Any module a fix touches.

## Database changes

None, on the server and on the phone; the phone schema version is unchanged. A fix that needs one goes through the migration runner and S53's matrix.

## API changes

None. The server is shared by both platforms; the push sender built in S41 speaks Apple's format.

## UI and UX

No screen is added. Existing screens are checked on the iPhone simulator, on the iPad profile and by ear. A fix that touches a screen passes design-system section 10's checklist again on both platforms.

## Security and privacy

- Synthetic data only, on test or the stand-ins; the device set uses preview builds against test, as S53.
- The demonstration code appears only in App Store Connect's review field, by secret name in the repository; reviewers reach test only.
- No database, copy or kept unopenable file is in iCloud backup; nothing deletes a database on reinstall; screens showing a named record block screenshots where the iPhone allows (security.md section 5).
- iPhone push carries the fixed title and the item ID only (S41, PA-10); no relay but Apple's service.
- Listing text names the organisation and no government body; the canary runs over every iPhone job.

## Tests

**Phase 6 acceptance list (Part 18, Stage 6).**

| Item | Class | Proven by |
| --- | --- | --- |
| Depends on: Stage 5; an Apple account in the organisation's name; the announcement rule signed by senders | [F], [X] | S54 at G2; D2; S55's rule row |
| Implements: announcements with inbox, push, targeting, Important, counts (the number addressed: PA-30), muting | [A], [X], [F] | S55; activity 5 here |
| Implements: the Forms area, two-person publishing, a test group, a start date | [A], [F] | S56; activity 6 here |
| Implements: the iPhone release with a demonstration sign-in for Apple's review | [A], [X] | This stage; S31 |
| Delivers: the complete first release on both stores | [X] | Runbook parts B to I |
| Tests: the sync failure suite on iPhone | [A], [F] | Activity 2; device protocol |
| Tests: the device set with iPhones | [F] | `device-protocol-iphone.md` |
| Tests: push switched off | [A] | S55; activity 5 on the simulator |
| Tests: a form change with phones offline | [A] | S56 `form-change-offline` |
| Tests: VoiceOver | [F] | `listening-protocol.md` |
| Failure: push not delivered | [A] | S41, S55; activity 5 |
| Failure: the form changes while thousands of phones are offline | [A] | S56 |
| Failure: Apple's review is slow or refuses | [X] | Runbook part F; D8 |
| Accepted when: the sync failure suite passes on iPhone | [A], [F] | Activity 2; device protocol |
| Accepted when: an announcement to one taluk reaches only it, and with push off at the next open | [A], [F] | S55; activity 5 |
| Accepted when: a question added, approved, to the test group then all phones; offline records "not asked" | [A], [F] | S56; activity 6 |
| Accepted when: Apple approves the app | [X] | Runbook part E |
| Before moving on: the whole state opens; if Apple is late, Android opens it on its date | [F] | G3 sign-off; D8 |

**Evidence table, first release.** One row per code of Part 3; each criterion is in the linked stage file.

| Code | Delivered by | Proved by |
| --- | --- | --- |
| EN1 | [S05](S05-welcome-otp-sessions.md) | [A] screen checklist for Welcome and language; S09 [A] P1-1 |
| EN2 | [S05](S05-welcome-otp-sessions.md) | [A] unknown, switched-off and frozen numbers get `not_invited` and 0 provider calls |
| EN3 | [S24](S24-invitations-otp-protection.md) | [A] refused 7 days and 1 second after creation; revoked number gets `not_invited` |
| EN4 | [S25](S25-onboarding-profile-photo-settings.md), S19 | [A] `onboarding-clean` reaches Home; resumes at each of 6 steps |
| EN5 | [S19](S19-app-lock-step-up-sign-out-nudges.md) | [A] offline unlock by PIN and by fingerprint, 10 of 10 each |
| EN6 | [S26](S26-phone-binding-sessions-pinning-inbox.md) | [A] a second-phone sign-in ends the first session and notifies the level above |
| EN7 | [S31](S31-demo-sign-in-phase3-pilot-build.md) | [A] 3 reserved numbers sign in on test, live gets 0 requests; [X] Apple's review here |
| EN8 | [S25](S25-onboarding-profile-photo-settings.md), S18, S28 | [A] Home profile row shows photo, name, role and area |
| CO1 | [S23](S23-permission-retrofit-generated-tests.md), S12 | [A] 7 roles upload in and out of area: 14 Active rows; Add household for 7 of 7 |
| CO2 | [S28](S28-team-tab-organisations-viewing-switch.md) | [A] an out-of-area household is Active, counted, flagged and listed for its leader |
| CO3 | [S12](S12-household-member-entry-review.md), S07, S11, S13, S14 | [A] `enrol-five` offline, both languages, both platforms (4 of 4) |
| CO4 | [S12](S12-household-member-entry-review.md) | [A] members added, edited, removed before Save (1, 5, 16 members) |
| CO5 | [S13](S13-drafts-consent-resume.md) | [A] 20 kills at each of 5 steps lose only the answer being typed (100 of 100) |
| CO6 | [S11](S11-form-engine-conditions-checks.md), S10 | [A] member questions at the Part 7 ages, 40 of 40 |
| CO7 | [S11](S11-form-engine-conditions-checks.md), S12 | [A] five hard checks block Next with their wording; Review lists every asked question |
| CO8 | [S15](S15-location-duplicate-warnings.md) | [A] Off, Try, Required store as stated and every household saves (3 of 3) |
| CO9 | [S15](S15-location-duplicate-warnings.md), S37 | [A] Possible duplicate on a matching mobile or name; S37 [A] matcher 9 in 10 |
| CO10 | [S12](S12-household-member-entry-review.md) | [A] Saved shows the reference; the next household keeps the place |
| CO11 | [S38](S38-held-records-corrections.md), S18 | [A] a correction ends with exactly 1 new version; S18 [A] Change only before Sent |
| SY1 | [S07](S07-core-form-save.md) | [A] 20 households saved in aeroplane mode survive a force-stop and restart; S09 [A] P1-1: 20 households offline arrive once each after restart |
| SY2 | [S06](S06-encrypted-store-record-bytes.md) | [A] the pulled database file cannot be opened without the key |
| SY3 | [S16](S16-full-sync-engine.md), S06, S17 | [A] `random-faults-edits` 500 of 500; S17 [A] no trim before marker and 7 days |
| SY4 | [S16](S16-full-sync-engine.md), S09 | [A] runs at 30, 120, 600, 3,600 seconds; Sync now and network change start one |
| SY5 | [S09](S09-sender-fault-harness-phase1.md), S08 | [A] each of 5 bad receipts marks 0 records sent |
| SY6 | [S08](S08-sync-route-receipts-projector.md), S16 | [A] the same batch twice: 20 identical receipts, 0 new rows |
| SY7 | [S18](S18-home-my-entries-settings-shell.md) | [A] Home's waiting count equals the store at 4 of 4 points |
| SY8 | [S21](S21-upgrade-speed-phase2-acceptance.md), S16, S17, S53, S29 | [A] C4: the Phase 1 fixtures replay with 0 failures; S53 [A] upgrade from every archived build; replay of every build, 0 failures |
| SY9 | [S19](S19-app-lock-step-up-sign-out-nudges.md) | [A] alerts at 24 and 48 hours, cancelled after a sync |
| PE1 | [S22](S22-assignments-permission-matrix-check.md) | [A] 238 of 238 matrix cells equal `actions.yaml` |
| PE2 | [S22](S22-assignments-permission-matrix-check.md) | [A] two assignments give the union and nothing more |
| PE3 | [S24](S24-invitations-otp-protection.md), S27 | [A] roles offered equal the matrix for 7 roles; S27 [A] 14 routes, 0 differences |
| PE4 | [S28](S28-team-tab-organisations-viewing-switch.md) | [A] an organisation under its own name, its lead one of its admins |
| PE5 | [S27](S27-member-lifecycle-held-list.md) | [A] lost phone refused but uploads held; number change ends old number |
| PE6 | [S28](S28-team-tab-organisations-viewing-switch.md) | [A] viewing off: 0 of 20 reads; on: 20 with 20 audit entries |
| PE7 | [S23](S23-permission-retrofit-generated-tests.md), S22 | [A] every route's generated cases, 0 differences from the oracle |
| PE8 | [S23](S23-permission-retrofit-generated-tests.md) | [A] the scan finds 0 protected numbers; the leaky probe is caught |
| PE9 | [S27](S27-member-lifecycle-held-list.md), S25, S28 | [A] each lifecycle action appears once in the member's activity |
| MA1 | [S36](S36-map-screen-assignment.md), S35 | [A] 31 districts and 240 taluks selectable, 240 of 240 cards |
| MA2 | [S36](S36-map-screen-assignment.md), S35 | [A] a super admin assigns a taluk leader from the card in one flow |
| MA3 | [S34](S34-daily-totals-basic-overview.md) | [A] figures equal manual SQL for state, 2 districts, 6 taluks, 18 hoblis |
| MA4 | [S34](S34-daily-totals-basic-overview.md), S17 | [A] 500 reported waiting kept apart from the count; members' activity from households only, with no list of phones not seen (PA-29) |
| MA5 | [S34](S34-daily-totals-basic-overview.md) | [A] expected households set and replaced with history; coverage right |
| QL1 | [S43](S43-register-rebuild-phase4-acceptance.md), S02, S08 | [A] 0 deletes succeed as `census_app`; gap-free version counts |
| QL2 | [S37](S37-duplicate-finding-review.md) | [A] a mark and its reversal each need two different people |
| QL3 | [S39](S39-withdrawals-erasure-family-requests.md) | [A] withdrawal needs two different eligible people (3 refusals) |
| QL4 | [S39](S39-withdrawals-erasure-family-requests.md) | [A] after erasure 0 canary strings; the chain verifies |
| QL5 | [S38](S38-held-records-corrections.md) | [A] request, approval, application, notice: 4 audit entries, 1 version |
| QL6 | [S37](S37-duplicate-finding-review.md) | [A] 54 of 60 planted pairs suggested, under 1 in 10 false |
| QL7 | [S40](S40-quality-marker-verification-calls.md) | [A] 7 checks flag their trip cases and not near misses, owners included |
| QL8 | [S40](S40-quality-marker-verification-calls.md) | [A] 1,000 households give 30 to 50 calls, none to their own collector |
| QL9 | [S33](S33-approvals-audit-trail.md), S41 | [A] 0 routes without an audit action; S41 [A] 14 alert kinds reach every owner |
| AN1 | [S55](S55-announcements.md) | [A] one taluk only (0 rows elsewhere); the audience suite, 0 mismatches |
| AN2 | [S55](S55-announcements.md), S26, S41 | [A] with alerts refused the item appears at the next open; here on iPhone |
| AN3 | [S55](S55-announcements.md), S26 | [A] nothing about reading travels back; here [A] Important stays until opened (PA-30) |
| AN4 | [S55](S55-announcements.md) | [A] muted: 0 pushes for Ordinary, 1 each for Important and security |
| FM1 | [S56](S56-forms-area-data-team.md) | [A] a question added in the app and approved by a second member |
| FM2 | [S56](S56-forms-area-data-team.md) | [A] one person refused; test group first; start 48 hours or more ahead |
| FM3 | [S10](S10-versioned-form-definitions.md) | [A] version 1 and withdrawn-version records `received`; S56 [A] 200 offline (a re-test) |
| FM4 | [S56](S56-forms-area-data-team.md), S15 | [A] a district rule reaches the phone and governs the next Place step |
| OP1 | [S44](S44-backups-restore-drills-migration-rehearsal.md), S03 | [A] every step of the monthly drill passes; locked copies refuse delete |
| OP2 | [S42](S42-status-card-ledger-checksum.md), S17, S43 | [A] five items with time and state word; owners and the named super admin only |
| OP3 | [S47](S47-named-data-request-weekly-sheet.md) | [A] rehearsal: watermarked, logged file; a second district refused |
| OP4 | [S54](S54-android-release-readiness-go-live.md), S03, S30, S45, S46 | S45 [A] 15 of 15 rules reach their recipients; S54 [A] gate record; [X] live in India |
| LA1 | [S04](S04-design-system-gallery.md), S18 | [A] identical key sets, 0 raw keys; S18 [A] language changes without restart |
| LA2 | [S04](S04-design-system-gallery.md), S18 | [A] 38 components in 12 cells; S18 [A] theme and size change at once |
| LA3 | [S21](S21-upgrade-speed-phase2-acceptance.md), S04 | [A] C10 at three window sizes, 0 clipped; here [A] the iPad profile |
| LA4 | [S21](S21-upgrade-speed-phase2-acceptance.md) | [A] C7 download size; [F] C21 timings on the reference phone; here [F] the four timings on the 1.1.0 build |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| Apple's review is slow or refuses | Record the reason; fix and resubmit; Android opens the state on its date (Part 19, D8) |
| Unlisted distribution is refused | The public listing, same wording; recorded under OQ-24 |
| A TestFlight build nears 90 days | Pilot iPhones sync, then take the store build; nothing is uninstalled |
| Push does not reach iPhones | The inbox delivers at the next open; S41's retries |
| A simulator cannot produce a fault | That row is marked real-iPhone-only and is in the device protocol; never skipped silently |
| A code's criterion has no recorded result | An [A] criterion: `phase-codes --all` fails. An [F] or [X] criterion: its FIELD-VERIFICATION row stays open and G3 waits |

## Acceptance criteria

- [A] The sync failure suite on the iPhone simulator: 100 of 100 kills during Save and during upload, and every other fault flow, with 0 records lost and 0 doubled; every row of the Part 8 failure table is simulator-tested or listed real-iPhone-only (0 unassigned).
- [A] Missing database key on the simulator: the file checksum is unchanged, a household is saved in the fresh file, the event reaches the server at the next check-in, and 0 records are lost when the key returns (PA-47).
- [A] Every database file, copy and kept unopenable file is excluded from iCloud backup (0 without the flag); the key is stored "after first unlock, this device only"; `reinstall-ios` asks for an OTP.
- [A] On the simulator, Apple-format pushes carry the title only in the registration's language; with alerts refused an announcement to one taluk appears at the next open; with ordinary alerts muted only Important and security alert (3 of 3 flows).
- [A] On the emulator and the simulator, an Important item stays in Home's Important slot across 2 restarts until it is opened, and then leaves (2 of 2; PA-30).
- [A] `form-change-two-phones` passes with a flagged simulator: the testing version reaches it first, all phones after the start date.
- [A] Every screen of Phases 3 to 6 passes the screen checklist on the simulator (2 languages, 2 themes, 3 text sizes and 200 percent, 0 clipped) and S21's accessibility script on both platforms; the iPad profile shows the form column centred and at most 600 wide, portrait and full screen.
- [A] The 1.1.0 candidate passes S29's release job, or fails only on the three G1 inputs (receipt keys, API pins, the place list) and is archived as not publishable (PA-49); `gate-record` finds 0 automated lines without evidence (people's lines read OPEN, PA-49); S53's matrix and chain from every archived build, 1.0.0 included, show 0 differences.
- [A] `check-listing --platform ios` passes the App Store listing in both languages and, with `--gate g3`, refuses the placeholder name, icon and contacts (3 of 3).
- [A] The Phase 6 record places every Part 18, Stage 6 item with class and criterion (0 unplaced); `phase-codes --phase 6` finds AN1 to AN4, FM1, FM2 and FM4 TESTED.
- [A] `phase-codes --all` finds 67 of 67 codes, each with a delivering stage TESTED and every [A] criterion named in the evidence table with a recorded passing result.
- [A] The go-live checklist holds the G3 lines, and `golive-check --gate g3` exits non-zero while any is open; the canary finds 0 marked values over the iPhone jobs.
- [X] A signed IPA is uploaded under the organisation's Apple account and Apple approves the app, with the reviewer signing in by a reserved number on test and 0 requests for it on live. Stand-in: the simulator build. Runbook parts B to E. Gate G3.
- [X] Unlisted distribution is granted, or the public listing is used and recorded (OQ-24). Runbook part D. Gate G3.
- [X] Through Apple's service, an Ordinary and an Important announcement and a security notice reach a real iPhone with ordinary alerts muted: only Important and security alert, all three in the inbox. Stand-in: S41's stand-in. Gate G3.
- [X] The 1.1.0 Android build reaches production on Play by staged roll-out and installs over 1.0.0 with waiting records and drafts intact. Stand-in: S53's matrix. Gate G3.
- [F] The device protocol passes on the iPhones and the iPad of the device set, each step recorded with model and system version, with 0 records lost or doubled; background sync measured and recorded.
- [F] By ear, VoiceOver on a real iPhone and TalkBack on a real Android phone read the collection flow, Help, Compose, Sent and the Forms screens in order, in Kannada and English, at the largest text size.
- [F] Every row an earlier stage placed under G3 for an iPhone (S04 VoiceOver, S05 autofill, S06 reinstall, S29 signed IPA, S41 push) has a recorded passing result; Face ID or fingerprint unlock is a step of the iPhone device protocol above.
- [F] A pilot iPhone holding the TestFlight build with waiting records installs the store build over it and sends them all (if iPhones took part in the pilot).
- [F] The owners sign gate G3: the whole state opens, or Android opens it alone, recorded as a plan-amendments row that moves the iPhone rows to a later iPhone release (D8; ROADMAP).
- [F] On the reference phone, the 1.1.0 release build in the preview variant (the production variant holds no self-check screen), with 500 records stored, meets the four timings of Part 11, each the median of 10 runs on the self-check screen: the app opens in under 3 seconds, Add household in under 1 second, a step changes in under a third of a second, Save in under 1 second (4 of 4). Stand-in: S21's nightly emulator timings (C6). Gate G3.
- [F] Every [F] and [X] criterion named in the evidence table under Tests (among them EN7's Apple review, OP4's live deployment in India and LA4's timings on the reference phone) has a recorded passing result in FIELD-VERIFICATION (0 without one). Stand-in: the list `phase-codes --all` prints, with each row's state. Gate G3.
- [A] The full screenshot matrix passes on the final commit, and one contact sheet attached to the release as an asset shows every screen and state in the matrix's page list, Kannada beside English (0 missing; PA-52).
- [F] The owner looks through the contact sheet and records what he finds (PA-52). Gate G3.

## Completion conditions

- `first-release-acceptance.md` holds all 67 rows, each with the results of its [A] criteria; no code is open on its [A] side. The results of its [F] and [X] criteria are added as FIELD-VERIFICATION records them, before G3. Every [F] and [X] row here is in FIELD-VERIFICATION under G3.
- No severity 1 or 2 finding is open on the 1.1.0 candidate. No document says Apple approved or the release is public until a person records it.

## Documentation updates

- `docs/test-records/phase-6/`, `docs/release-records/` (two records), `docs/go-live-checklist.md` (G3 lines), `docs/FIELD-VERIFICATION.md` (G3 rows). `docs/handover.md`: this stage adds its links (the first-release record, the iPhone runbook, the contact sheet; PA-50). `ops/runbooks/pilot-build.md` if G1 is still open.
- `ops/runbooks/store-release-iphone.md` (new); `release-app.md` links to it. ADR-0029: the unlisted-distribution outcome.
- `.claude/rules/tests-ci.md`: the simulator fault flows and `phase-codes --all`. `docs/TRACEABILITY.md`: the delivered column from the evidence table.

## Handoff

- **The committee** receives the complete first release, the signed checklist and the evidence. **C01** builds on the 1.1.0 tag; **M01** reruns this stage's iPhone suite; **S58** starts from S48's contract once S57 is TESTED; it does not wait for G3.
- Stand-ins left: none in the build. Real accounts, Apple's answers and the device set are recorded at G3.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-24 | Default adopted: unlisted distribution by link; public listing as fallback; owner decision before gate G3 |
| D2 | Input with stand-in: the Apple account and push key; simulator and stand-in until G3 |
| D8 | Default adopted: if Apple is late, Android opens the whole state on its date |
| D15 | Owner decision before gate G3: the closing date and retention |
| D17 | Input with stand-in: name and store wording; placeholders until G3 |
| OQ-22 | Owner decision before gate G1: the bundle ID, used for TestFlight from the pilot build of S31 on |
| OQ-28 | Answered with option B (PA-47): the simulator test covers the kept file, the fresh file and the return of the key |

## Master plan sections implemented

- Part 18, Stage 6: the iPhone release with a demonstration sign-in; Delivers; Tests; Failure scenarios; Accepted when; Before moving on. Part 3: all 67 codes proven.
- Part 16: tests 4 and 7 on iPhone, 10 (VoiceOver, TalkBack), 15 (the Part 11 timings on the reference phone, on the complete release). Part 19: store accounts, unlisted distribution, waves 2 and 3. Part 21: Apple's account or review.

## Progress notes

- [ ] 1 Candidate; 2 simulator fault suite; 3 missing key; 4 store checks; 5 push and announcements; 6 forms and screens
- [ ] 7 App Store material; 8 runbook; 9 protocols; 10 Phase 6 record; 11 first-release record; 12 G3 lines and fixes
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48, PA-49, PA-50, PA-52): contact sheet for the owner; S58 does not wait for G3. Criterion 8 rewritten in place; two appended.
- 2026-12-22, planning session, no code: updated for PA-44, PA-47 (owner's decisions of 2026-12-22): the missing-key test follows the set-aside rule; S27's route count. Criterion 2 rewritten in place.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: MA4 and AN3 rows follow PA-29 and PA-30; Important stays until opened. Criterion 5 rewritten in place.
