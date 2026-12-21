# Field verification

The register of every check that a development session and CI cannot make: those that need a person, a physical phone, real members or an outside firm ([F]), and those that need a real account, credential or hosted service ([X]). It also holds the checklists for the three release gates. Why this exists: plan amendment PA-01 and `docs/decisions/0018`. The gate rules are in [ROADMAP](ROADMAP.md), "Release gates" (PA-23).

**How it is used**

- Each row sits under the gate that first needs it: the gate its criterion names ("Gate Gn", "(... Gn)" or "before Gn"), otherwise the gate of its stage's phase (G1 for S01 to S31, G2 for S32 to S54, G3 for S55 to S57). So a stage's iPhone check can sit under G3 while its other rows sit under G1.
- A stage is TESTED without these rows. It is ACCEPTED when every one of its rows here has a recorded passing result, which for a stage with a row under a later gate is at that gate.
- A gate opens only when every row under it has passed, the stages it covers are TESTED, the gate before it is signed, and the owner has signed it off.
- The person who makes a check fills in Result (pass or fail, with the measured value), Who and Date. Nobody records a result for a check they did not make.
- A failed check opens a fix, rated by the severity table in `.claude/rules/tests-ci.md`. Severity 1 and 2 fixes come before any new stage.
- A session that changes a stage's [F] or [X] criteria changes its rows here in the same commit. A new criterion is added at the end of its stage's list, so it takes the next free row number. Row IDs are never reused: where a criterion was reclassified to [F] or [X] after its stage's rows were numbered, the earlier rows keep their numbers and the new row takes the next free one.
- Test builds carry a self-check screen (from S09) that runs the timings and scripted flows and shows the numbers, so most [F] rows take minutes.

**State of this register:** no check has been made. Every Result below is empty. Nothing has been deployed, uploaded to a store or run on a real phone.

Rows were first drawn from the stage files on 2026-12-20 and placed again by the rule above after the second and third audits, before any result existed. [F] rows: 124. [X] rows: 93.

## Gate G1. The pilot: real members in two taluks

### Inputs people supply

| ID | Input | Result | Who | Date |
| --- | --- | --- | --- | --- |
| IN-G1-01 | The registered body confirmed; its Google Play developer account exists (D2). The Apple account is asked for too (Part 17), but the pilot needs it only for iPhones, through TestFlight |  |  |  |
| IN-G1-02 | The lawyer's written view on the notice, consent and one adult answering for the family, children, erasure by blanking and who may ask for a family, retention, and the hosting contract (D3; Part 9, Part 17 and the plan's Stage 3) |  |  |  |
| IN-G1-03 | The final form content, the 26 names and the ration card wording (D4) |  |  |  |
| IN-G1-04 | Official hobli, village and ward lists loaded (D5) |  |  |  |
| IN-G1-05 | A native reader has checked the Kannada wording of the collection flow and the place names (OQ-16, D5) |  |  |  |
| IN-G1-06 | Named owners, super admins and data team; the no-misuse rule signed (D6) |  |  |  |
| IN-G1-07 | Hosting chosen; test and live environments provisioned by `ops/runbooks/first-deploy.md` (D14) |  |  |  |
| IN-G1-08 | SMS sender and OTP template registered; the second OTP route working |  |  |  |
| IN-G1-09 | The permanent application ID decided (OQ-22) |  |  |  |
| IN-G1-10 | A reference phone in hand, and the Android phones and Android tablet of the device set (master plan Part 16, test 7; the plan's Stage 2) |  |  |  |
| IN-G1-11 | Pilot taluks, leaders and trainers named; slips or stickers printed; a place to sync named in each pilot taluk, such as a taluk meeting or a sangha office with Wi-Fi (Part 8, "a sync point") |  |  |  |
| IN-G1-12 | The pilot's dates are clear of the national census field period: no field work from 9 to 28 February 2027 (Part 17) |  |  |  |
| IN-G1-13 | The build and update service account in the organisation's name, with two named holders; whether the paid tier for signed updates is taken is recorded (OQ-27) |  |  |  |
| IN-G1-14 | OQ-28 answered by the owner (a member's database file that cannot be opened); if S06 took the placeholder route, the answer is built and TESTED (OPEN-QUESTIONS Part F) |  |  |  |

### Checks from the stage files

| ID | Stage | Class | Check | Result | Who | Date |
| --- | --- | --- | --- | --- | --- | --- |
| FV-S01-01 | [S01](stages/S01-repo-toolchain-ci.md) | F | The preview APK built by CI installs on a real phone running Android 7 or later and shows all five toolchain lines "ok". Gate G1. |  |  |  |
| FV-S03-01 | [S03](stages/S03-deployable-package-backup-scripts.md) | X | Test and live are provisioned by `ops/runbooks/first-deploy.md` against the provider checklist, all in Indian regions, and both answer the health routes over TLS from a phone on mobile data. Proven now by the deploy and smoke tests on the stack. Gate G1. |  |  |  |
| FV-S03-02 | [S03](stages/S03-deployable-package-backup-scripts.md) | X | On the hosted test environment the nightly copy has run on 2 consecutive nights with `verified` rows, and one copy has been restored and verified there. Proven now on the stack. Gate G1. |  |  |  |
| FV-S03-03 | [S03](stages/S03-deployable-package-backup-scripts.md) | X | Every line of `ops/access-policy.md` and the custody rows of `ops/secrets-inventory.md` is ticked with a named person. Stand-in: placeholder roles. Gate G1. |  |  |  |
| FV-S03-04 | [S03](stages/S03-deployable-package-backup-scripts.md) | X | From outside the private network the database port cannot be reached. Stand-in: the checklist line. Gate G1. |  |  |  |
| FV-S04-01 | [S04](stages/S04-design-system-gallery.md) | F | A person looks through the saved matrix images and confirms every component shows correctly in both languages, both themes and three text sizes (Part 18, Stage 1, "Accepted when"). Gate G1. |  |  |  |
| FV-S04-02 | [S04](stages/S04-design-system-gallery.md) | F | A native reader checks the conjunct card, the glossary and the gallery's Kannada, and the results are recorded with `mark-reviewed`. Gate G1. |  |  |  |
| FV-S04-03 | [S04](stages/S04-design-system-gallery.md) | F | The gallery is walked with TalkBack on a real Android phone at the largest text size, in both languages. Gate G1. |  |  |  |
| FV-S05-01 | [S05](stages/S05-welcome-otp-sessions.md) | X | A real code arrives by SMS through MSG91 on a registered sender and template (stand-in proven now; hosted test environment at G1). |  |  |  |
| FV-S05-02 | [S05](stages/S05-welcome-otp-sessions.md) | F | On a physical Android phone, the code is offered by the keyboard's autofill. Gate G1. |  |  |  |
| FV-S06-01 | [S06](stages/S06-encrypted-store-record-bytes.md) | F | On a physical Android phone, a database file copied off the phone cannot be opened without the key. |  |  |  |
| FV-S06-02 | [S06](stages/S06-encrypted-store-record-bytes.md) | F | On a physical Android phone, adding and then removing a fingerprint leaves 20 saved records readable. |  |  |  |
| FV-S07-01 | [S07](stages/S07-core-form-save.md) | F | On the reference phone, release build: Add household opens in under 1 second (median of 10). |  |  |  |
| FV-S07-02 | [S07](stages/S07-core-form-save.md) | F | On the reference phone, release build: a step changes in under a third of a second (median of 10). |  |  |  |
| FV-S07-03 | [S07](stages/S07-core-form-save.md) | F | On the reference phone, release build: Save completes in under 1 second (median of 10). |  |  |  |
| FV-S08-01 | [S08](stages/S08-sync-route-receipts-projector.md) | X | The live receipt key pair is made, its private half is in the host's secret store, and the spare's private half is held offline by two named people (CI keys stand in now; G1). |  |  |  |
| FV-S09-01 | [S09](stages/S09-sender-fault-harness-phase1.md) | F | P1-1. A tester does the same on the reference phone against the stand-in server on Wi-Fi, using the self-check screen's counts. |  |  |  |
| FV-S09-02 | [S09](stages/S09-sender-fault-harness-phase1.md) | X | P1-1. The same with a real SMS code on the hosted test environment (with S05's [X] row; G1). |  |  |  |
| FV-S09-03 | [S09](stages/S09-sender-fault-harness-phase1.md) | F | P1-2. On the reference phone, 10 kills during upload lose nothing (self-check counts and the server count agree). |  |  |  |
| FV-S09-04 | [S09](stages/S09-sender-fault-harness-phase1.md) | X | P1-5. A backup of the hosted test environment is restored by the runbook (S03's [X] row; G1). |  |  |  |
| FV-S09-05 | [S09](stages/S09-sender-fault-harness-phase1.md) | F | On the reference phone, release configuration: the app opens in under 3 seconds (median of 10, self-check), and the Ed25519 verification time is recorded. The other three timings are S07's [F] rows, measured on the same screen. |  |  |  |
| FV-S09-06 | [S09](stages/S09-sender-fault-harness-phase1.md) | F | The technical lead (D6) reads `receipt-review.md` and signs it before G1. |  |  |  |
| FV-S10-01 | [S10](stages/S10-versioned-form-definitions.md) | F | On a physical test phone in the test group, a new version arrives at the next app open, and a record saved before it on the old version is accepted (plan Stage 2 acceptance; run again in S21). |  |  |  |
| FV-S10-02 | [S10](stages/S10-versioned-form-definitions.md) | X | The same flow on the hosted test environment, by runbook. Proven now on the local production-like stack. |  |  |  |
| FV-S11-01 | [S11](stages/S11-form-engine-conditions-checks.md) | F | On the reference phone, a step change on the Form preview screen with a 12-member household takes under a third of a second (self-check screen, median of 10). |  |  |  |
| FV-S12-01 | [S12](stages/S12-household-member-entry-review.md) | F | On the reference phone, release build: Add household opens in under 1 second, a step changes in under a third of a second, and Save completes in under 1 second (self-check screen, median of 10 each). |  |  |  |
| FV-S12-02 | [S12](stages/S12-household-member-entry-review.md) | F | A trained tester enrols `family-of-five` in 6 minutes or less on the reference phone, in Kannada, with the network off. |  |  |  |
| FV-S12-03 | [S12](stages/S12-household-member-entry-review.md) | F | With TalkBack on and Extra large text, a tester completes a five-member household in Kannada and in English; every control and every problem is spoken. |  |  |  |
| FV-S13-01 | [S13](stages/S13-drafts-consent-resume.md) | F | On a physical phone, power is cut (battery removed or a forced power-off) 5 times during a form; each time the draft reopens with every answer but the one being typed. |  |  |  |
| FV-S14-01 | [S14](stages/S14-place-lists-pickers.md) | F | On the reference phone with 30,000 places, a village search shows results in under 1 second, and memory after 100 searches is within 10 MB of the start (self-check screen). |  |  |  |
| FV-S14-02 | [S14](stages/S14-place-lists-pickers.md) | X | The real lists (D5) are checked, stamped, loaded on the hosted environments and bundled, by runbook. Proven now with `synthetic-1` on the local production-like stack. |  |  |  |
| FV-S15-01 | [S15](stages/S15-location-duplicate-warnings.md) | F | On a physical phone, outdoors under Try a reading and its accuracy are stored; indoors under Required with location off the reason is asked and the record saves (S21 C30). |  |  |  |
| FV-S15-02 | [S15](stages/S15-location-duplicate-warnings.md) | F | On a physical phone left 30 minutes on Home between households, the phone's location indicator never shows the app. |  |  |  |
| FV-S15-03 | [S15](stages/S15-location-duplicate-warnings.md) | X | The "already counted" check answers within 3 seconds over mobile data against the hosted test environment, by runbook. Proven now on the local production-like stack. |  |  |  |
| FV-S17-01 | [S17](stages/S17-checkins-secured-trim-reconciliation.md) | X | On live, the marker moves only after the hosted off-site copy is verified (G1, with S03's [X] row). |  |  |  |
| FV-S17-02 | [S17](stages/S17-checkins-secured-trim-reconciliation.md) | F | On the reference phone, a record secured with the server's time offset trims 7 days later and its summary shows. |  |  |  |
| FV-S18-01 | [S18](stages/S18-home-my-entries-settings-shell.md) | F | On the reference phone with 500 records stored, the release build opens to Home in under 3 seconds (median of 10 cold starts). |  |  |  |
| FV-S18-02 | [S18](stages/S18-home-my-entries-settings-shell.md) | F | On the reference phone with 500 records stored, the self-check screen times the opening of My entries and of a Record view at under 1 second each (engineering default, matching the plan's limit for Add household). |  |  |  |
| FV-S19-01 | [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) | F | On at least 3 Android phones of the device set, a real fingerprint or face unlocks the app offline, and after the sensor's enrolment changes the PIN still unlocks. Gate G1 (the plan's Stage 2 tests the device set). |  |  |  |
| FV-S19-02 | [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) | F | On the reference phone, left unopened in aeroplane mode with records waiting, the 24-hour and 48-hour alerts arrive; for any phone that drops them, the Home banner is seen instead and the phone model is recorded. |  |  |  |
| FV-S19-03 | [S19](stages/S19-app-lock-step-up-sign-out-nudges.md) | F | On a real Android phone with a production-variant build (the pilot build), a screenshot of Review is refused or comes out blank. |  |  |  |
| FV-S20-01 | [S20](stages/S20-practice-mode.md) | F | On the reference phone in aeroplane mode, a person enrols 2 practice families; after reconnecting, the server shows 0 new households and Home says "All sent". |  |  |  |
| FV-S20-02 | [S20](stages/S20-practice-mode.md) | F | On a real Android phone with a production-variant build, a screenshot taken during practice succeeds and shows the banner, and a screenshot of a real Review screen taken straight after is refused or blank. |  |  |  |
| FV-S21-01 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C21. On the reference phone, a release build of the preview variant (the production variant has no self-check screen, S29), 500 records stored: the app opens in under 3 seconds, Add household in under 1 second, a step changes in under a third of a second, Save completes in under 1 second (each a median of 10 on the self-check screen). |  |  |  |
| FV-S21-02 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C22. On the reference phone the long sitting shows memory after 200 households within 10 percent of memory after 20, and the battery drop over 50 households is written down. |  |  |  |
| FV-S21-03 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C23. On the reference phone, an upgrade from the Phase 1 build with 3 drafts and 12 waiting records keeps all 15; the 12 upload and the server's hashes equal the manifest's. |  |  |  |
| FV-S21-04 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C24. The device protocol passes on every Android phone and the Android tablet of the device set, each step recorded with model and system version, with no record lost or doubled; the tablet shows the form in a centred column. The iPhones and the iPad follow in S57. Gate G1 (the plan's Stage 2 is accepted only when the sync failure suite passes on every phone in the device set). |  |  |  |
| FV-S21-05 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C25. On the reference phone, 2,000 households seeded offline across 3 restarts all arrive over a throttled link, none twice. |  |  |  |
| FV-S21-06 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C26. Five to eight older members who rarely use apps, in Kannada, after one demonstration: sign in, enrol a family of five, find unsent records, sync. Times and mistakes are recorded; the median time for the family of five is under 10 minutes. |  |  |  |
| FV-S21-07 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C27. Every problem found in the trial is listed with a severity and a decision; those rated 1 or 2 are fixed and checked again before gate G1. |  |  |  |
| FV-S21-08 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C28. By ear, TalkBack reads every control of the collection flow in order, with the phone set to Kannada and again set to English; on the iPhone simulator, Accessibility Inspector lists the same controls in the same order with their labels in both languages. VoiceOver, which the simulator does not run, is checked by ear on a real iPhone in S57. |  |  |  |
| FV-S21-09 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C29. In direct sunlight, Light theme, on the reference phone, the consent notice, a choice list, the members list, Review and the Saved reference are read without shading the screen (5 of 5). |  |  |  |
| FV-S21-10 | [S21](stages/S21-upgrade-speed-phase2-acceptance.md) | F | C30. On a physical phone in the test group a new form version arrives at the next open and a record saved before it is accepted; outdoors under Try a reading and its accuracy are stored; indoors under Required with location off the reason is asked and the record saves. |  |  |  |
| FV-S22-01 | [S22](stages/S22-assignments-permission-matrix-check.md) | X | The first-owners runbook is run on live with the committee's written list (stand-in now: the local stack with synthetic owners). |  |  |  |
| FV-S23-01 | [S23](stages/S23-permission-retrofit-generated-tests.md) | X | On the hosted live environment the documentation pages answer "not found" (stand-in now: the local stack with the live configuration). |  |  |  |
| FV-S24-01 | [S24](stages/S24-invitations-otp-protection.md) | F | On two real phones: a leader shares an invitation to WhatsApp, the second phone opens the link, sees the page in Kannada and English, and signs in with the invited number. |  |  |  |
| FV-S24-02 | [S24](stages/S24-invitations-otp-protection.md) | X | A real code is delivered through each of the two SMS providers on the test environment (stand-in now: the two stand-in adapters). |  |  |  |
| FV-S24-03 | [S24](stages/S24-invitations-otp-protection.md) | X | The page is served at the organisation's address with the real store links (stand-in now: the local stack and placeholder links). |  |  |  |
| FV-S25-01 | [S25](stages/S25-onboarding-profile-photo-settings.md) | F | An invited tester with a clean low-cost phone reaches Home through onboarding without help in under 5 minutes, in Kannada. |  |  |  |
| FV-S25-02 | [S25](stages/S25-onboarding-profile-photo-settings.md) | F | On a real phone, a photo taken with the camera shows on Home and on the Profile screen within one minute of being taken. |  |  |  |
| FV-S25-03 | [S25](stages/S25-onboarding-profile-photo-settings.md) | X | Photos are stored and linked in the hosted file store in India, by runbook. Proven now on the S03 compose stack. |  |  |  |
| FV-S26-01 | [S26](stages/S26-phone-binding-sessions-pinning-inbox.md) | X | The production build pins the live key and spare made by the key holders (G1). |  |  |  |
| FV-S26-02 | [S26](stages/S26-phone-binding-sessions-pinning-inbox.md) | F | With two physical phones, a new-phone sign-in reaches the leader's inbox and the old phone's waiting records arrive held. |  |  |  |
| FV-S27-01 | [S27](stages/S27-member-lifecycle-held-list.md) | F | With two physical phones, a member switched off with waiting records sees the banner, and the records reach the leader's held list. |  |  |  |
| FV-S28-01 | [S28](stages/S28-team-tab-organisations-viewing-switch.md) | F | A list of 500 members scrolls smoothly on the reference phone. |  |  |  |
| FV-S29-01 | [S29](stages/S29-release-build-pipeline.md) | X | The Android build is signed with the organisation's upload key and the app is enrolled in Play App Signing (`release-app.md`, part A). Stand-in: the run's key. |  |  |  |
| FV-S29-03 | [S29](stages/S29-release-build-pipeline.md) | X | The same tag builds on the build service (`release-app.md`, part C). Stand-in: the local path. |  |  |  |
| FV-S29-04 | [S29](stages/S29-release-build-pipeline.md) | X | Publish, share, halt and roll-back work on the hosted update service with the real signing key (`ota-update.md`), or it is recorded that the plan tier is not taken and code updates are switched off (OQ-27). Stand-in: the stand-in server. |  |  |  |
| FV-S29-05 | [S29](stages/S29-release-build-pipeline.md) | X | The production update channel is a protected CI environment whose reviewer is not the requester (`ota-update.md`, step 1), or it is recorded that code updates are switched off (OQ-27). Stand-in: the guard's check. |  |  |  |
| FV-S29-06 | [S29](stages/S29-release-build-pipeline.md) | X | The Play-signed universal APK can be downloaded, and installs over a Play install with no uninstall (`release-app.md`, part D). Not verified until the first upload; if Play does not offer it, the direct route is recorded as unavailable. |  |  |  |
| FV-S29-07 | [S29](stages/S29-release-build-pipeline.md) | X | A second copy of the archive is kept in the hosted file store (`release-app.md`, part E). Stand-in: the compose store. |  |  |  |
| FV-S29-08 | [S29](stages/S29-release-build-pipeline.md) | F | Two named people hold each signing key, the update key and each store account from the moment it is created; `ops/secrets-inventory.md` names them. |  |  |  |
| FV-S29-09 | [S29](stages/S29-release-build-pipeline.md) | F | The tagged ARM builds install and pass the self-check on the reference phone and on one 32-bit ARM phone. |  |  |  |
| FV-S30-01 | [S30](stages/S30-observability-pilot-readiness.md) | X | The outside uptime check watches the hosted test and live hosts, and stopping the test API raises a phone call to two people within 5 minutes. Stand-in: the receiver. Runbook: `monitoring-setup.md`, part A. |  |  |  |
| FV-S30-02 | [S30](stages/S30-observability-pilot-readiness.md) | X | Each nightly job on the hosted hosts has a heartbeat monitor, and a job skipped on test raises an alert. Stand-in: the receiver. Runbook part B. |  |  |  |
| FV-S30-03 | [S30](stages/S30-observability-pilot-readiness.md) | X | The expiry check reads the real certificate, and the domain's renewal date is entered. Stand-in: test certificates. Runbook part C. |  |  |  |
| FV-S30-04 | [S30](stages/S30-observability-pilot-readiness.md) | X | Native crash rates for the pilot build can be read in the Play console, and in TestFlight if the Apple account exists. Stand-in: none; JavaScript errors arrive through the diagnostics route. |  |  |  |
| FV-S30-05 | [S30](stages/S30-observability-pilot-readiness.md) | F | The lawyer and one owner have read the breach page draft, and the owners' private copy names who decides, with the 6-hour and 72-hour reports. |  |  |  |
| FV-S30-06 | [S30](stages/S30-observability-pilot-readiness.md) | F | The person families phone holds the request form, and a test call to the number on the notice reaches them. |  |  |  |
| FV-S31-01 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | The pilot build is on a Google Play closed track under the permanent ID, and a named tester installs it from the track. Stand-in: the release job's artefacts on the emulator. Runbook: `pilot-build.md`, part B. |  |  |  |
| FV-S31-02 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | The pilot build is on TestFlight, or it is recorded that the Apple account is not ready. Stand-in: the simulator build. Runbook part C. |  |  |  |
| FV-S31-03 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | Demonstration members exist on the hosted test environment, a store-installed build signs in with a reserved number, and the live host's log shows no request for it. Stand-in: the two compose stacks. Runbook part D. |  |  |  |
| FV-S31-04 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | The invitation page is live with the real store links. Stand-in: placeholder links. Runbook part E. |  |  |  |
| FV-S31-05 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | One nightly copy of the hosted live database is restored into a restore target and verified, before any real family data exists. Stand-in: the compose drill. Runbook part F. |  |  |  |
| FV-S31-06 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | The smoke test passes on the hosted test and live environments. Stand-in: the compose stack. Runbook part G. |  |  |  |
| FV-S31-07 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | X | A real OTP arrives by SMS on the first route and, on the second resend, by the second route. Stand-in: the stand-in OTP route. Runbook part H. |  |  |  |
| FV-S31-08 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | F | On a real Android phone, a person examines a sanchalaka's app storage with developer tools and finds one encrypted database and no readable name or number. |  |  |  |
| FV-S31-09 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | F | On the reference phone, a person walks the Phase 3 script: invite by the share sheet into WhatsApp, onboarding, 5 households offline, sync, and a lost-phone report by the leader. |  |  |  |
| FV-S31-10 | [S31](stages/S31-demo-sign-in-phase3-pilot-build.md) | F | Only if iPhones join the pilot: before any pilot iPhone holds a real family, S21's device protocol passes on a physical iPhone with a preview build of the same commit against hosted test (the protocol needs the self-check screen and fault switches, which the pilot build does not carry; S57 runs S53's protocol the same way), with 0 records lost or doubled; and on that iPhone the pilot build installs from TestFlight, a reinstall starts as a first run, and the code is offered by autofill. Otherwise it is recorded that the pilot runs on Android only (Part 16, test 4: the sync failure tests on real phones at every release). Gate G1. |  |  |  |
| FV-S39-02 | [S39](stages/S39-withdrawals-erasure-family-requests.md) | F | The lawyer's view on erasure by blanking and on who may ask for a family (D3) is recorded before G1. |  |  |  |

### Sign-off

| Signed by the owner | Date | Notes |
| --- | --- | --- |
|  |  |  |

## Gate G2. The Android opening: first districts

### Inputs people supply

| ID | Input | Result | Who | Date |
| --- | --- | --- | --- | --- |
| IN-G2-01 | The outside security test done, with no serious finding open (D14) |  |  |  |
| IN-G2-02 | The app's name, logo, colours and store wording (D17) |  |  |  |
| IN-G2-03 | Boundary files: terms of use, who prepared them, and a yes to 240 taluks (OQ-14) |  |  |  |
| IN-G2-04 | A native reader has checked all Kannada wording |  |  |  |
| IN-G2-05 | The Android phones and Android tablet of the device set in hand for the Stage 5 run (S53) |  |  |  |
| IN-G2-06 | A second technical person has run a restore alone |  |  |  |
| IN-G2-07 | Trainers and support lines ready |  |  |  |
| IN-G2-08 | The order of waves agreed, with no field work from 9 to 28 February 2027 (Part 17); a provisional closing date set (D15) |  |  |  |
| IN-G2-09 | The go-live checklist of master plan Part 19 signed |  |  |  |
| IN-G2-10 | A place to sync named for each taluk of the first wave, and for each later taluk as it is brought in (Part 8; Part 19) |  |  |  |
| IN-G2-11 | OQ-29 answered by the owner (correcting a synced household's village or people), and what the answer needs built is TESTED (OPEN-QUESTIONS Part F) |  |  |  |

### The pilot's results (S32)

Recorded during and after the pilot, which starts only when G1 is signed. G2 needs every one passed.

| ID | Stage | Class | Check | Result | Who | Date |
| --- | --- | --- | --- | --- | --- | --- |
| FV-S32-01 | [S32](stages/S32-pilot-two-taluks.md) | F | The pilot ran in two taluks, one with poor network and one urban, with 20 to 40 members, for 7 to 14 days, and 500 to 1,500 households were received. The four counts are recorded. |  |  |  |
| FV-S32-02 | [S32](stages/S32-pilot-two-taluks.md) | F | Every pilot member was invited through the app itself; 0 were entered by script. |  |  |  |
| FV-S32-03 | [S32](stages/S32-pilot-two-taluks.md) | F | The nightly reconciliation balanced and the ledger chain verified on every night of the pilot (N of N nights, with N recorded). |  |  |  |
| FV-S32-04 | [S32](stages/S32-pilot-two-taluks.md) | F | The off-site copy was made and its heartbeat arrived on every night of the pilot (N of N). |  |  |  |
| FV-S32-05 | [S32](stages/S32-pilot-two-taluks.md) | F | Nine in ten members, or more, completed their first sign-in without the technical team. |  |  |  |
| FV-S32-06 | [S32](stages/S32-pilot-two-taluks.md) | F | The typical time to enrol a family of five was 8 minutes or less by the end of the first week, in each taluk. |  |  |  |
| FV-S32-07 | [S32](stages/S32-pilot-two-taluks.md) | F | No member's phone failed a speed limit of Part 11 by a wide margin (more than double); phone models, system versions and the slowest timings are recorded. |  |  |  |
| FV-S32-08 | [S32](stages/S32-pilot-two-taluks.md) | F | For every member, the paper tally equals the households received, held or still on the phone, or each difference is explained in the report. |  |  |  |
| FV-S32-09 | [S32](stages/S32-pilot-two-taluks.md) | F | A debrief was held on every day of the pilot, and its entry holds no name, number or answer. |  |  |  |
| FV-S32-10 | [S32](stages/S32-pilot-two-taluks.md) | F | No severity 1 problem is open, and every severity 1 and 2 problem found is fixed with its regression run recorded. |  |  |  |
| FV-S32-11 | [S32](stages/S32-pilot-two-taluks.md) | F | Every request from a family for correction or erasure during the pilot is on the interim form with a due date (the count is recorded, 0 included). |  |  |  |
| FV-S32-12 | [S32](stages/S32-pilot-two-taluks.md) | F | The wording changes to the form are agreed and published as the last changes before the freeze, and the committee has signed the form as frozen. |  |  |  |
| FV-S32-13 | [S32](stages/S32-pilot-two-taluks.md) | F | The pilot report is written, holds no personal data, and has been read by the owner. |  |  |  |

### Checks from the stage files

| ID | Stage | Class | Check | Result | Who | Date |
| --- | --- | --- | --- | --- | --- | --- |
| FV-S33-01 | [S33](stages/S33-approvals-audit-trail.md) | F | On two physical phones, an owner raises a new-owner request and a second owner confirms it with a fingerprint or PIN. |  |  |  |
| FV-S34-01 | [S34](stages/S34-daily-totals-basic-overview.md) | F | On the reference phone, with a good connection, the Area overview shows its figures in under 1 second from the tap (median of 10; engineering default). |  |  |  |
| FV-S35-01 | [S35](stages/S35-map-data-area-figures.md) | X | The loader and `check` are run on the hosted test and live databases by the runbook, and the result is recorded (stand-in now: the local stack). |  |  |  |
| FV-S35-02 | [S35](stages/S35-map-data-area-figures.md) | F | The owner records the files' terms of use, who prepared them and a yes to 240 taluks in PROVENANCE (gate G2). |  |  |  |
| FV-S36-01 | [S36](stages/S36-map-screen-assignment.md) | F | On the reference phone the first draw takes under 1 second, district to taluks under 0.33 seconds, and a taluk card under 1 second. |  |  |  |
| FV-S36-02 | [S36](stages/S36-map-screen-assignment.md) | F | A super admin assigns a taluk leader from the map on the reference phone, and the map responds within those limits. |  |  |  |
| FV-S36-03 | [S36](stages/S36-map-screen-assignment.md) | F | A native reader checks the district and taluk names as they appear on the map and the card (before G2). |  |  |  |
| FV-S37-01 | [S37](stages/S37-duplicate-finding-review.md) | F | A native Kannada reader confirms the name pairs are realistic, or corrects them, and the rates are measured again. |  |  |  |
| FV-S37-02 | [S37](stages/S37-duplicate-finding-review.md) | F | On live, leaders review duplicates found in the real pilot records through this screen (gate G2; part of plan line "the committee's own people review the pilot data"). |  |  |  |
| FV-S38-01 | [S38](stages/S38-held-records-corrections.md) | F | A trained tester raises a correction on a physical phone for a record older than 8 days, and a second and third person approve and apply it. |  |  |  |
| FV-S39-01 | [S39](stages/S39-withdrawals-erasure-family-requests.md) | X | On the hosted live environment, the erasure list is written to the provider's write-once storage and survives an attempted delete (runbook step; proven now on the stand-in). |  |  |  |
| FV-S40-01 | [S40](stages/S40-quality-marker-verification-calls.md) | F | On live, a taluk leader makes one real verification call from a physical phone and records the result (gate G2). |  |  |  |
| FV-S40-02 | [S40](stages/S40-quality-marker-verification-calls.md) | F | After the pilot, the owner confirms or raises each threshold and the agreement target (Part 1: "set after the pilot"). |  |  |  |
| FV-S41-01 | [S41](stages/S41-owner-alerts-digest-push-freeze.md) | X | A push sent through the real Firebase project reaches a real Android phone, title only, in the phone's language. Stand-in: the push stand-in. Runbook: `ops/runbooks/push-setup.md`. Gate G2. |  |  |  |
| FV-S41-02 | [S41](stages/S41-owner-alerts-digest-push-freeze.md) | F | On two physical phones, an owner freezes another owner's test account and the second phone is signed out at its next action; the third owner's phone shows the alert. |  |  |  |
| FV-S42-01 | [S42](stages/S42-status-card-ledger-checksum.md) | X | On the hosted live environment the card shows the real nightly copy, restore check and drill times. Stand-in: compose stack rows. Runbook: `ops/runbooks/restore-drill.md` (S44). Gate G2. |  |  |  |
| FV-S42-02 | [S42](stages/S42-status-card-ledger-checksum.md) | F | The named super admin opens the card on their own phone on five days in a row and reads each item correctly to an owner. |  |  |  |
| FV-S43-01 | [S43](stages/S43-register-rebuild-phase4-acceptance.md) | X | On live, the monthly rebuild compare on a restore target gives 0 differences. Stand-in: nightly CI. Runbook: `register-rebuild.md`. Gate G2. |  |  |  |
| FV-S43-02 | [S43](stages/S43-register-rebuild-phase4-acceptance.md) | X | The Phase 4 build reaches the pilot leaders on the closed track. Stand-in: the release job's artefacts on the emulator. Runbook: `pilot-build.md` part B. Gate G2. |  |  |  |
| FV-S43-03 | [S43](stages/S43-register-rebuild-phase4-acceptance.md) | F | On live, a taluk leader counts the households of one pilot hobli from the collectors' own lists, and the count equals the Area overview's figure with waiting shown apart (gate G2). |  |  |  |
| FV-S43-04 | [S43](stages/S43-register-rebuild-phase4-acceptance.md) | F | The committee's own people, not the developer, review the pilot data in the app on live (overview, map, held records, duplicates, a record in their area) and their findings are recorded (gate G2). |  |  |  |
| FV-S44-01 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | X | The 90-day lock holds in the real second storage account: a delete by an account administrator is refused. Stand-in: the S3-compatible store. Runbook: `first-deploy.md`, backup section. The master plan completes backups (OP1) in its Stage 5; before the pilot, S03's verified nightly copy and S31's restore of a live copy into a restore target are what exists. Gate G2. |  |  |  |
| FV-S44-02 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | X | The hosted monthly drill passes all eleven steps on live with a key holder present, and the time shows on the status card. Stand-in: nightly CI. Runbook: `restore-drill.md`. Before the pilot, S31's restore of a live copy into a restore target is the restore drill the plan's Stage 3 asks for. Gate G2, then monthly. |  |  |  |
| FV-S44-03 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | X | The provider's restore to a chosen minute into a restore target in the live account loses 5 minutes or less. Stand-in: profile `pitr`. Runbook: `restore-point-in-time.md`. Gate G2. |  |  |  |
| FV-S44-04 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | X | A forced failover of the hosted database: the API answers readiness again within 10 minutes (engineering default) and 0 receipted records are missing. Stand-in: the connection-drop test. Gate G2. |  |  |  |
| FV-S44-05 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | X | A migration rehearsal on a live restore target passes before the first release that changes tables. Stand-in: the release workflow. Gate G2. |  |  |  |
| FV-S44-06 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | F | The second technical person completes a restore alone from the runbook, with the time recorded (Part 18, Stage 5). Gate G2. |  |  |  |
| FV-S44-07 | [S44](stages/S44-backups-restore-drills-migration-rehearsal.md) | F | The first monthly offline copy is on a real encrypted drive, held by an owner who holds no key; the hand-over is recorded. Gate G2. |  |  |  |
| FV-S45-01 | [S45](stages/S45-monitoring-alerts.md) | X | Each rule is test-fired on the hosted test environment and reaches a real phone of the technical team by call or message. Stand-in: `tools/monitoring-standin/`. Runbook: `monitoring-setup.md`, a new part C. Gate G2. |  |  |  |
| FV-S45-02 | [S45](stages/S45-monitoring-alerts.md) | X | The outside service probes the live health route every minute from outside the hosting provider, and a 2-minute outage in a rehearsal is reported. Gate G2. |  |  |  |
| FV-S45-03 | [S45](stages/S45-monitoring-alerts.md) | X | The SMS providers' real delivery reports feed `otp.delivery`. Stand-in: scripted statuses. Gate G2. |  |  |  |
| FV-S45-04 | [S45](stages/S45-monitoring-alerts.md) | X | The stores' consoles show the crash figure for the released build, and the daily glance compares it with the app's own count. Gate G2. |  |  |  |
| FV-S45-05 | [S45](stages/S45-monitoring-alerts.md) | F | The named super admin and one taluk leader read the phones notice in Kannada on a real phone and say what they would do next. Gate G2. |  |  |  |
| FV-S46-01 | [S46](stages/S46-procedures-operations-documents.md) | X | On every provider account two-step sign-in is on and the live database is not reachable from the public internet. Stand-in: the policy and `ops/provider-checklist.md`. Runbook: `first-deploy.md`. Checked again for every account added since the pilot; before the pilot the same two checks are S03's access-policy and database-port rows. Gate G2. |  |  |  |
| FV-S46-02 | [S46](stages/S46-procedures-operations-documents.md) | X | The console steps of pages 2, 8 and 10 are walked on the real hosting, store and build-service accounts. Stand-in: the scripted parts. Gate G2. |  |  |  |
| FV-S46-03 | [S46](stages/S46-procedures-operations-documents.md) | F | The second technical person reads all twelve pages and talks through pages 1, 5, 7 and 10 as a table-top exercise; every unclear step is fixed. Gate G2. |  |  |  |
| FV-S46-04 | [S46](stages/S46-procedures-operations-documents.md) | F | The owners confirm "Who decides" and "Who is told" on every page and fill their private copy with names. The breach page's draft was confirmed before the pilot (S30). Gate G2. |  |  |  |
| FV-S46-05 | [S46](stages/S46-procedures-operations-documents.md) | F | The lawyer has read the final breach page (D3). The draft was read before the pilot (S30). Gate G2. |  |  |  |
| FV-S46-06 | [S46](stages/S46-procedures-operations-documents.md) | F | The committee's support people are named and have read the support process in Kannada. Gate G2. |  |  |  |
| FV-S47-01 | [S47](stages/S47-named-data-request-weekly-sheet.md) | X | On the hosted test environment the technical team runs the route end to end from the runbook. Stand-in: the compose stack. Runbook: `named-extract.md`. Gate G2. |  |  |  |
| FV-S47-02 | [S47](stages/S47-named-data-request-weekly-sheet.md) | F | A real super admin and a second approver rehearse the route on the test environment, and the requester opens the file in a spreadsheet app with Kannada shown correctly. |  |  |  |
| FV-S48-01 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | The full proof is repeated on the hosted test environment with the host's readable standby, and meets the same limits. Stand-in: the local stack and profile `standby`. Gate G2. |  |  |  |
| FV-S48-02 | [S48](stages/S48-analytics-proof-reports-contract.md) | F | The contract is read line by line and agreed by the second technical person and one owner, named in the record with the date (D6). Gate G2. |  |  |  |
| FV-S48-03 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | `analytics-30l` holds 30,00,000 people (±1 percent), 6,00,000 households, 31 districts, 240 taluks, 10,000 members and at least 3,00,00,000 audit rows; the ledger chain verifies and reconciliation shows 0 differences. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-04 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | Each of Q01 to Q21 answers in under 5 seconds on each of 5 runs on the primary, with the hardware recorded, and returns exactly the brute-force result. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-05 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | Each record search Q22 to Q25 answers in under 2 seconds on each of 5 runs and returns exactly the brute-force rows. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-06 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | Q26: the largest district is read in keyset pages of 1,000, each page in under 1 second; and the resumable named list, killed after part 2 and restarted, gives the same row count and checksum as a clean pass. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-07 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | Each audit search Q27 to Q30 over at least 3 crore rows returns its first page in under 5 seconds. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-08 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | Sync interference: with the query loop running on the primary, the smoke-load level has 0 errors and its 95th percentile is within 10 percent of the run without queries and under 1 second; the same with the loop on the standby. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S48-09 | [S48](stages/S48-analytics-proof-reports-contract.md) | X | `reports.rebuild_all` on `analytics-30l` finishes within 30 minutes (engineering default) and a following run repairs 0 cells. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment. Gate G2. |  |  |  |
| FV-S49-01 | [S49](stages/S49-portable-export-data-dictionary.md) | X | A custody run on live: the first hosted monthly offline copy carries the encrypted package and verify passes on the restore target. Stand-in: the nightly recovery suite. Runbook: `monthly-offline-copy.md`. Gate G2. |  |  |  |
| FV-S49-02 | [S49](stages/S49-portable-export-data-dictionary.md) | X | `tools/datadict/check` runs against the hosted live schema (structure only, through the logged route) with 0 differences. Stand-in: the CI schema. Gate G2. |  |  |  |
| FV-S49-03 | [S49](stages/S49-portable-export-data-dictionary.md) | F | A person not on the technical team opens a synthetic package in a spreadsheet program with only `data-dictionary.md` beside it and answers 5 written questions about it correctly. Gate G2. |  |  |  |
| FV-S49-04 | [S49](stages/S49-portable-export-data-dictionary.md) | X | On `analytics-30l`, export and verify each finish within 2 hours on S48's recorded hardware, and verify reproduces the counts and head hash. Stand-in: `analytics-1l` on the standard CI runner, with the same limits; full size on a machine of the stated hardware or the hosted test environment, as S48. Gate G2. |  |  |  |
| FV-S50-01 | [S50](stages/S50-in-app-help-training.md) | F | The training is tried on one group of at least 10 real members in one 90-minute session, led by a taluk leader or trainer and not by the developer; at least 9 in 10 enrol two practice families and open Help unaided; every problem is listed with a severity. |  |  |  |
| FV-S50-02 | [S50](stages/S50-in-app-help-training.md) | F | A native reader has checked every Help key, the six narrations, the picture guide and the session outlines; `tools/i18n` shows 0 Help keys awaiting review. |  |  |  |
| FV-S50-03 | [S50](stages/S50-in-app-help-training.md) | F | The six videos are recorded from the scripts, each 2 to 3 minutes long, with the practice banner in every collection shot and no real family on screen. |  |  |  |
| FV-S50-04 | [S50](stages/S50-in-app-help-training.md) | F | The picture guide prints on one A4 page in each language, and a trainer confirms every caption can be read at arm's length. |  |  |  |
| FV-S50-05 | [S50](stages/S50-in-app-help-training.md) | F | The administrators' guide chapters present at this stage exist in Kannada, written by a native writer from the English. |  |  |  |
| FV-S50-06 | [S50](stages/S50-in-app-help-training.md) | F | By ear, TalkBack reads a Help topic's steps and still descriptions in order, in Kannada. |  |  |  |
| FV-S50-07 | [S50](stages/S50-in-app-help-training.md) | F | On the reference phone, Help and a topic with stills each open in under 1 second (engineering default). |  |  |  |
| FV-S51-01 | [S51](stages/S51-load-performance-testing.md) | X | On the hosted test environment, the sustained upload, check-in hour, readers under load, mixed busy hour and outage return meet the same limits. Stand-in: the sized compose stack. Runbook: `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-02 | [S51](stages/S51-load-performance-testing.md) | X | A full rebuild from the hosted test environment's own off-site copy of the pre-loaded database completes within 4 hours. Stand-in: the local run above. Gate G2. |  |  |  |
| FV-S51-03 | [S51](stages/S51-load-performance-testing.md) | X | `ops/smoke/run` passes the sizing check against the real connection limits of the test and live databases. Stand-in: the sized stack. Gate G2. |  |  |  |
| FV-S51-04 | [S51](stages/S51-load-performance-testing.md) | F | A named technical person compares the pilot's measured peak with `ops/sizing.md` and records the live size chosen, with the date (Part 20). Gate G2. |  |  |  |
| FV-S51-05 | [S51](stages/S51-load-performance-testing.md) | X | The pre-loaded database holds 30,00,000 people (±1 percent) and 6,00,000 households; after a restore from the cached dump the ledger head hash equals the recorded one and the chain verifies. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-06 | [S51](stages/S51-load-performance-testing.md) | X | Sustained upload on the pre-loaded database with the stated limits: 100 records a second for 10 minutes (60,000 records); 0 server errors, 0 `try_later` answers, p95 under 1 second; afterwards 0 records lost, 0 doubled, reconciliation 0 differences. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-07 | [S51](stages/S51-load-performance-testing.md) | X | Check-in hour: 10,000 of 10,000 phones check in within 60 minutes, with the evening burst; 0 server errors; p95 under 1 second; 10,000 `checkin` rows. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-08 | [S51](stages/S51-load-performance-testing.md) | X | While the sustained upload runs, `GET /v1/overview` for state, district and taluk callers, `GET /v1/map/figures` and the taluk card each answer with p95 under 2 seconds. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-09 | [S51](stages/S51-load-performance-testing.md) | X | Mixed busy hour (upload, check-ins and readers together): every limit above holds; `queue.oldest_due` stays under 10 minutes; each `totals.refresh` run finishes within 5 minutes; the overview equals the brute-force count within 10 minutes of the upload stopping. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-10 | [S51](stages/S51-load-performance-testing.md) | X | Outage return: after 30 minutes down, 10,000 phones holding 50,000 waiting records deliver all within 75 minutes of readiness; 0 lost, 0 doubled; 0 server errors after readiness; p95 under 1 second; the 50 headless engines end with every record Received. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-11 | [S51](stages/S51-load-performance-testing.md) | X | Pools: the sizing check passes with the recorded settings; peak open connections in the mixed run stay at or under 80 percent of the limit; with the pool exhausted on purpose, 100 of 100 waiting requests answer 503 `try_later` within 6 seconds and none waits 30 seconds. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-12 | [S51](stages/S51-load-performance-testing.md) | X | The step-up run's breaking rate and its first failing limit are in `ops/sizing.md`, with the hardware, settings and the margin over 100 records a second. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-13 | [S51](stages/S51-load-performance-testing.md) | X | S44's full rebuild from the off-site copy of the pre-loaded database completes, verifies and reopens within 4 hours on the stated limits, with each step's time recorded. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-14 | [S51](stages/S51-load-performance-testing.md) | X | S43's register rebuild from submissions on the pre-loaded database finishes within 4 hours (engineering default, the recovery target of section 7) and equals the live register with 0 differences. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-15 | [S51](stages/S51-load-performance-testing.md) | X | At full size the nightly copy finishes within 2 hours, and reconciliation, the chain check, `totals.recompute_all` and `tools/audit/verify` each within 1 hour (engineering defaults). Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S51-16 | [S51](stages/S51-load-performance-testing.md) | X | S47's extract script on the largest district finishes within 15 minutes (engineering default) and its row count equals that district's Active households; S49's export and verify times are recorded beside it. Stand-in: profile `scaled` (see Tests); full size on a machine of the stated size or the hosted test environment by `load-test-hosted.md`. Gate G2. |  |  |  |
| FV-S52-01 | [S52](stages/S52-security-testing-hardening.md) | X | The thirteen suites pass against the hosted test environment by `tools/security/attack --target hosted-test`. Stand-in: the compose stack. Gate G2. |  |  |  |
| FV-S52-02 | [S52](stages/S52-security-testing-hardening.md) | F | The outside firm tests the hosted test environment and the release-candidate APK under the brief; every finding is in the register; 0 serious findings are open, and the firm has re-tested each serious one that was fixed. Gate G2. |  |  |  |
| FV-S52-03 | [S52](stages/S52-security-testing-hardening.md) | F | The owner accepts in writing, in the register, each severity 3 finding left unfixed, with its reason. Gate G2. |  |  |  |
| FV-S53-01 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | X | The rehearsal passes on the hosted update service with the real signing key, on the preview pilot channel, with publish, share, halt and roll-back; or, if the plan tier is not taken (OQ-27), the same rehearsal passes for wording served from the census server. Stand-in: the stand-in server. Runbook: `ota-update.md`. |  |  |  |
| FV-S53-02 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | X | The candidate, uploaded to a Play internal track, updates a phone that holds the pilot build from the closed track, with its waiting records and drafts intact. Stand-in: the upgrade job with one signing key. Runbook: `release-app.md`, part A. |  |  |  |
| FV-S53-03 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | F | A staged update reaches at least 5 real phones of the pilot group, is rolled back, and the report shows equal state counts before and after for every one of them. |  |  |  |
| FV-S53-04 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | F | The device protocol passes on every Android phone and the Android tablet of the device set, each step recorded with model and system version, with no record lost or doubled. The iPhones and the iPad follow in S57. |  |  |  |
| FV-S53-05 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | F | On the reference phone, the soak script enters 2,000 households offline across restarts and all 2,000 arrive over a poor connection; with 2,000 records stored the four timings of Part 11 are within their limits. |  |  |  |
| FV-S53-06 | [S53](stages/S53-update-rehearsal-upgrade-device-protocol.md) | F | On a real phone holding the pilot build with at least 10 waiting records and 2 drafts, the candidate installs over it; all are present and the 10 are sent. |  |  |  |
| FV-S54-01 | [S54](stages/S54-android-release-readiness-go-live.md) | X | The listing, pictures, content rating, data safety, target audience and access note are entered under the organisation's Play account and the app passes Play's review for production. Stand-in: `check-listing`. Runbook parts B to D. Gate G2. |  |  |  |
| FV-S54-02 | [S54](stages/S54-android-release-readiness-go-live.md) | X | The candidate goes to production by staged roll-out at 10, 50 and 100 percent with the stop conditions watched, and the latest build is raised only at 100. Stand-in: S29's and S53's rehearsals. Runbook part E. Gate G2. |  |  |  |
| FV-S54-03 | [S54](stages/S54-android-release-readiness-go-live.md) | X | A person already let in whose Google account is not on the closed track's tester list (a committee reviewer) installs the app from the production listing on Google Play in India and signs in by their invitation. Stand-in: the emulator install. Gate G2. |  |  |  |
| FV-S54-04 | [S54](stages/S54-android-release-readiness-go-live.md) | X | On the hosted live environment in India the release deployment passes the smoke test after deployment, and the listing's privacy address opens the page. Stand-in: `live-standin`. Gate G2. |  |  |  |
| FV-S54-05 | [S54](stages/S54-android-release-readiness-go-live.md) | F | The second usability round: five to eight older members, after one demonstration, enrol a family of five with a median under 10 minutes; every problem is rated, and those rated 1 or 2 are fixed and checked again before G2. |  |  |  |
| FV-S54-06 | [S54](stages/S54-android-release-readiness-go-live.md) | F | A native reader checks the listing and the privacy page in Kannada, and an owner confirms that the listing names the organisation and carries no government wording (D17). |  |  |  |
| FV-S54-07 | [S54](stages/S54-android-release-readiness-go-live.md) | F | The committee decides to open the first districts and records the order of taluks in `waves.md` (D8). |  |  |  |
| FV-S54-08 | [S54](stages/S54-android-release-readiness-go-live.md) | F | At least two owners sign the go-live checklist with every line met and dated. Gate G2. |  |  |  |

### Sign-off

| Signed by the owner | Date | Notes |
| --- | --- | --- |
|  |  |  |

## Gate G3. The complete first release: the whole state, Android and iPhone

### Inputs people supply

| ID | Input | Result | Who | Date |
| --- | --- | --- | --- | --- |
| IN-G3-01 | An Apple developer account in the organisation's name; unlisted or public listing chosen (OQ-24) |  |  |  |
| IN-G3-02 | The announcement rule signed by senders |  |  |  |
| IN-G3-03 | Retention and the closing date decided (D15) |  |  |  |
| IN-G3-04 | The iPhones and the iPad of the device set in hand (Part 16, test 7; the plan's Stage 6) |  |  |  |

### Checks from the stage files

| ID | Stage | Class | Check | Result | Who | Date |
| --- | --- | --- | --- | --- | --- | --- |
| FV-S04-04 | [S04](stages/S04-design-system-gallery.md) | F | The gallery is walked with VoiceOver on a real iPhone. Gate G3. |  |  |  |
| FV-S05-03 | [S05](stages/S05-welcome-otp-sessions.md) | F | On a physical iPhone, the code is offered by the keyboard's autofill. Checked with S57's iPhone rows. Gate G3. |  |  |  |
| FV-S06-03 | [S06](stages/S06-encrypted-store-record-bytes.md) | F | On a physical iPhone, after delete and reinstall the app starts as a first run. Checked with S57's iPhone rows. Gate G3. |  |  |  |
| FV-S29-02 | [S29](stages/S29-release-build-pipeline.md) | X | A signed IPA is built with the organisation's Apple credentials (`release-app.md`, part B). Stand-in: the simulator build and the unsigned archive. Needed for an iPhone pilot only if the Apple account is ready (S31); required at Gate G3. |  |  |  |
| FV-S41-03 | [S41](stages/S41-owner-alerts-digest-push-freeze.md) | X | A push sent through Apple's service reaches a real iPhone, title only, in the phone's language. Stand-in: the push stand-in. Runbook: `ops/runbooks/push-setup.md`. Gate G3. |  |  |  |
| FV-S55-01 | [S55](stages/S55-announcements.md) | X | Through the real Firebase project, an Ordinary and an Important announcement reach a real Android phone with ordinary alerts muted: only the Important one alerts, both are in the inbox. Stand-in: the push stand-in. Gate G3 (iPhone in S57). |  |  |  |
| FV-S55-02 | [S55](stages/S55-announcements.md) | F | On live, in an area opened at G2, a taluk leader sends to their taluk from a physical phone; it reaches only that taluk's members; a phone with alerts refused shows it at the next open; an Important item stays on Home until "I have read this". |  |  |  |
| FV-S55-03 | [S55](stages/S55-announcements.md) | F | The senders' announcement rule is agreed by the committee and recorded before the whole state opens. |  |  |  |
| FV-S56-01 | [S56](stages/S56-forms-area-data-team.md) | F | On the hosted test environment, so no trial question is asked of real families (PA-28), a real data team member adds a question on their own phone, a second approves it, it reaches the test group and then every phone there, a test-group phone collects one synthetic household on it, a record from a phone that was offline is accepted and shown as "not asked", and an owner confirms a core change. |  |  |  |
| FV-S57-01 | [S57](stages/S57-iphone-complete-release-acceptance.md) | X | A signed IPA is uploaded under the organisation's Apple account and Apple approves the app, with the reviewer signing in by a reserved number on test and 0 requests for it on live. Stand-in: the simulator build. Runbook parts B to E. Gate G3. |  |  |  |
| FV-S57-02 | [S57](stages/S57-iphone-complete-release-acceptance.md) | X | Unlisted distribution is granted, or the public listing is used and recorded (OQ-24). Runbook part D. Gate G3. |  |  |  |
| FV-S57-03 | [S57](stages/S57-iphone-complete-release-acceptance.md) | X | Through Apple's service, an Ordinary and an Important announcement and a security notice reach a real iPhone with ordinary alerts muted: only Important and security alert, all three in the inbox. Stand-in: S41's stand-in. Gate G3. |  |  |  |
| FV-S57-04 | [S57](stages/S57-iphone-complete-release-acceptance.md) | X | The 1.1.0 Android build reaches production on Play by staged roll-out and installs over 1.0.0 with waiting records and drafts intact. Stand-in: S53's matrix. Gate G3. |  |  |  |
| FV-S57-05 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | The device protocol passes on the iPhones and the iPad of the device set, each step recorded with model and system version, with 0 records lost or doubled; background sync measured and recorded. |  |  |  |
| FV-S57-06 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | By ear, VoiceOver on a real iPhone and TalkBack on a real Android phone read the collection flow, Help, Compose, Sent and the Forms screens in order, in Kannada and English, at the largest text size. |  |  |  |
| FV-S57-07 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | Every row an earlier stage placed under G3 for an iPhone (S04 VoiceOver, S05 autofill, S06 reinstall, S29 signed IPA, S41 push) has a recorded passing result; Face ID or fingerprint unlock is a step of the iPhone device protocol above. |  |  |  |
| FV-S57-08 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | A pilot iPhone holding the TestFlight build with waiting records installs the store build over it and sends them all (if iPhones took part in the pilot). |  |  |  |
| FV-S57-09 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | The owners sign gate G3: the whole state opens, or Android opens it alone, recorded as a plan-amendments row that moves the iPhone rows to a later iPhone release (D8; ROADMAP). |  |  |  |
| FV-S57-10 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | On the reference phone, the 1.1.0 release build in the preview variant (the production variant holds no self-check screen), with 500 records stored, meets the four timings of Part 11, each the median of 10 runs on the self-check screen: the app opens in under 3 seconds, Add household in under 1 second, a step changes in under a third of a second, Save in under 1 second (4 of 4). Stand-in: S21's nightly emulator timings (C6). Gate G3. |  |  |  |
| FV-S57-11 | [S57](stages/S57-iphone-complete-release-acceptance.md) | F | Every [F] and [X] criterion named in the evidence table under Tests (among them EN7's Apple review, OP4's live deployment in India and LA4's timings on the reference phone) has a recorded passing result in FIELD-VERIFICATION (0 without one). Stand-in: the list `phase-codes --all` prints, with each row's state. Gate G3. |  |  |  |

### Sign-off

| Signed by the owner | Date | Notes |
| --- | --- | --- |
|  |  |  |
