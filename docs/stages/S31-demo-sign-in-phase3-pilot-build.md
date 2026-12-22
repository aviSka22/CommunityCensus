# S31. Demonstration sign-in, Phase 3 acceptance and the pilot build

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A store reviewer can sign in with a reserved demonstration number and reaches the test environment only, which holds synthetic data. The live server never sees that number and has no fixed-code path. The Stage 3 acceptance list of Part 18 has been run on one candidate build, item by item, with every item classed and its result recorded. A restore drill has passed on the stand-in. The pilot build has been cut by the S29 pipeline, checked and archived, and everything a person needs to upload it and to open gate G1 is written as runbook steps. No upload, deployment or invitation of real members happens in this stage.

**Why.** Reviewers cannot hold an invitation, so they need a way in that touches no real data (EN7; Part 19, "Reviewers get the demonstration sign-in"). The pilot must start from a build whose Stage 3 checks have all passed (Part 18). Part 18 delivers "the pilot build, in a closed test on Google Play, and on Apple's test channel if the Apple account is ready".

Requirement codes delivered here: EN7.

## Scope

**In scope.**

- Demonstration members on the test environment, the fixed code for them, and the guards that keep both off live.
- The app's two environment profiles in the production variant (live and demonstration), chosen by the number typed, with separate storage, keys and hosts.
- The smoke test's sign-in on test (release-and-operations section 6).
- The Phase 3 acceptance run: the Stage 3 list of Part 18, a pilot rehearsal on synthetic data, and a restore drill on the stand-in.
- The pilot build candidate: cut, checked, archived; the pilot preflight; the store links on the invitation page.
- `ops/runbooks/pilot-build.md` with the hosted and store steps, and the Phase 3 acceptance record.

**Out of scope.**

- Running the pilot, training, inviting real members, daily triage: [S32](S32-pilot-two-taluks.md).
- The pipeline, variants, signing and archive: S29 (used, not changed). Error reports and the canary: S30.
- The public store listing, its wording and the privacy-policy page: [S54](S54-android-release-readiness-go-live.md). The App Store submission and Apple's review of the demonstration sign-in: [S57](S57-iphone-complete-release-acceptance.md).
- Backups in full and the restore target tooling: S44. Here the S03 script is run on the Phase 3 data.
- The lawyer's review, the pilot taluks and the decision to start: inputs for gate G1, not conditions of this stage.

## Dependencies and inputs

**Earlier stages.**

- [S21](S21-upgrade-speed-phase2-acceptance.md): the Phase 2 acceptance record and its build in the archive; the upgrade test; the self-check screen in test builds; the speed definitions.
- [S28](S28-team-tab-organisations-viewing-switch.md): the Team tab, organisations and the viewing switch, and with it the whole of Phase 3 to be accepted.
- [S29](S29-release-build-pipeline.md): `tools/release/cut`, the release job and its checks, the archive, `tools/release/preflight`, `ops/release/app-versions`, `release-app.md`, and the variants table. S29 settled that the pilot build is the production variant: it talks to live, carries no test screens and keeps the permanent ID.
- [S30](S30-observability-pilot-readiness.md): the error reporter, the canary, `ops/daily-check`, the G1 checklist check.

Reached through those (not extra dependencies): S03 (restore-and-verify script, compose stack, `ops/smoke`, `first-deploy.md`); S05 (OTP routes, the stand-in OTP route and its live guard, the Mobile number screen, `member`); S06 (per-member database files and keys); S08 (receipt keys per environment); S09 (the headless harness); S17 (reconciliation); S20 (practice mode); S23 (generated permission tests, the response scan); S24 (invitations and the invitation page); S25 (onboarding, the about screen); S26 (phone binding, the pinning build plugin); S27 (lifecycle, the held list).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The permanent application ID and bundle ID (OQ-22) | S01's placeholder; the preflight refuses it | G1, before the first upload |
| Hosted test and live hosts, their TLS key hashes and receipt public keys (D14) | Two compose stacks in CI, called `live-standin` and `demo-standin`, each with its own keys | G1 |
| Google developer account and a closed track; Apple account for TestFlight (D2) | The release job's artefacts on the emulator and the simulator | G1 |
| Upload key | The run's key (S29) | G1 |
| The fixed demonstration code | A value made per CI run. The real value lives in the test host's secret store and in the store review notes, never in the repository. | G1 |
| SMS sender registration and the second OTP route | The stand-in OTP route on test | G1 |
| A native reader's check of the collection flow (OQ-16) | Kannada marked awaiting review; the preflight counts unreviewed keys | G1 |
| The lawyer's review (D3); pilot taluks and leaders; named owners (D6) | None needed for this stage | G1 |
| A reference phone | The CI emulator | G1 |

## Read first

- [security.md](../architecture/security.md) sections 1, 4, 5 and 7. [release-and-operations.md](../architecture/release-and-operations.md) sections 2 to 7.
- [test-strategy.md](../architecture/test-strategy.md) sections 1, 2, 5 and 6. [sync-protocol.md](../architecture/sync-protocol.md) sections 5 and 11.
- ADR-0023, ADR-0029, ADR-0018. PA-01, PA-13, PA-15. Rules: `.claude/rules/access-audit.md`, `ops.md`, `tests-ci.md`, `privacy-and-data.md`, `mobile-app.md`.
- Master plan Part 18 (Stage 3), Part 19 (store accounts), Part 16 (tests 3 and 13).

## Implementation activities

1. **Demonstration members.** A migration adds `member.is_demo`. `data/reference/demo/demo-members.json` lists three reserved numbers from the range the synthetic generator never treats as allocated, with a role each: a sanchalaka, a taluk leader and an admin, all in one taluk of the test data (engineering default: three, so a reviewer can see collection, the Team tab and later the map). `tools/synthetic/demo-seed` creates them. It refuses to run when the environment is live.
2. **Fixed code on the server.** When the environment is not live and `DEMO_ENABLED` is set, OTP request for an `is_demo` member sends no SMS and OTP verify accepts the code named by `DEMO_FIXED_CODE`. Tries, limits and audit entries are as for any member. The live server refuses to start when either name is set or when any member row has `is_demo`.
3. **Environment profiles in the app.** `services/environment/` holds two profiles for the production variant: `live` and `demonstration`. Each has its API address, its two TLS key hashes and its two receipt public keys, compiled in from build configuration by name. The pinning plugin (S26) lists the hashes of both hosts. Development and preview builds have one profile and treat a demonstration number as any other number on their own server.
4. **Choosing the profile.** `DEMO_NUMBERS` is compiled into the build from the reference file. When the number typed on Mobile number is in it, the app switches to `demonstration` before any request, so the live server never receives the number. The choice is kept in the secure store until sign-out.
5. **Separate storage.** The live profile keeps S06's file paths and key names unchanged. The demonstration profile uses a `demonstration/` folder and a `demo.` key prefix for its database, tokens, upload credential and step-up secret. No file is moved or deleted.
6. **Sender isolation.** The network client and the sync engine take the profile of the database they are sending from. A record is only ever sent to its own profile's host, and a receipt or secured marker is checked only against its own profile's keys.
7. **What the reviewer sees.** In the demonstration profile Home shows a banner, "Demonstration. Sample data only.", and the about screen shows the same line. Sign-out returns the app to the live profile. Records saved earlier under the other profile stay and keep uploading to their own host.
8. **Smoke test.** `ops/smoke --env test` signs in with the first demonstration number and the fixed code read by secret name, saves and syncs one synthetic household, and checks the receipt. `--env live` makes read-only checks.
9. **Candidate.** `tools/release/cut` makes `v0.9.0-b<N>`; the release job of S29 runs in full on it. Until the G1 inputs exist the candidate is archived as not publishable, and the acceptance run uses S29's stand-in build of the same commit (S29 activities 6 and 7, PA-49). When the inputs arrive, a new build is cut with them for the pilot (`pilot-build.md` part A).
10. **Acceptance run**, workflow `phase3-acceptance`, on the candidate: the suites and flows in the table under Tests, the pilot rehearsal, and the canary over all of it.
11. **Phone examined.** `tools/inspect-phone` runs on a preview build: it asks S09's self-check route, on the phone, for the member IDs each open database holds, then pulls the app's storage from the emulator and scans every file's bytes for marked values. No key leaves the key store.
12. **Restore drill.** S03's restore-and-verify on the stack as the rehearsal left it.
13. **Pilot preflight**, `tools/release/pilot-preflight`: refuses a placeholder application ID or host, a CI signing key, an empty demonstration list, a stand-in OTP route configured for live, a build not in the archive, and (with `--gate g1`) any unreviewed Kannada in the collection flow, from every source in `tools/i18n/sources.yaml`: the app's keys, the live form version's labels and the SMS text (PA-26).
14. **Store links.** `ops/release/app-versions set` takes the closed-track and TestFlight links; the invitation page (S24) shows the button for the visitor's platform from those values.
15. **Runbook and record.** `ops/runbooks/pilot-build.md` (parts A to H under Completion conditions) and `docs/release-records/phase3-acceptance.md`.

## Files and modules

- `server/app/modules/signin/` (fixed-code path, guards), `server/app/core/config/` (live guards), `server/migrations/`, `server/tests/`.
- `apps/mobile/src/services/environment/`, `network/`, `storage/` (profile prefix), `services/sync/` (profile per database), `screens/` (Home banner, about line), `i18n/`, build configuration and the pinning plugin's inputs.
- `tools/synthetic/demo-seed`, `tools/inspect-phone`, `tools/release/pilot-preflight`, `tools/rehearsal/pilot/`, `data/reference/demo/demo-members.json`.
- `.github/workflows/phase3-acceptance.yml`, Maestro flows, `ops/smoke/`, `ops/runbooks/pilot-build.md`, `docs/release-records/phase3-acceptance.md`.

## Database changes

**Server.** `member.is_demo` boolean, not null, default false, with a partial index where it is true. No other change. Typed configuration gains `DEMO_ENABLED` and `DEMO_FIXED_CODE` (names only in `ops/env/`). The data dictionary is updated in the same commit.

**Phone.** No table change; the phone schema version is unchanged. One new secure-store value, `environment_profile`. The demonstration profile's files live under `demonstration/`.

## API changes

No new route.

| Change | Detail |
| --- | --- |
| OTP request, for an `is_demo` member on a server that is not live | No SMS is sent. The answer is the same as for any invited number. |
| OTP verify, same case | Accepts the fixed code, compared in constant time. Five tries, then the usual wait. Audit entry as for any sign-in. |
| The same routes on live | Unchanged. A demonstration number is unknown there and gets the one "not invited" answer. |
| `ops/release/app-versions set` (a command, S29) | Now also feeds the invitation page's store buttons |

## UI and UX

- **Mobile number** (screen map, Entry; S05): no visible change.
- **Home** (S18): one added state, the demonstration banner, using the banner component of S04 above the profile row. It is not the practice banner and does not use the practice slot. The five states of Home are unchanged.
- **Privacy notice and about** (S25): one added line in the demonstration profile.
- Wording keys `demo.banner` and `demo.about`, Kannada marked awaiting review. Offline behaviour is unchanged: both screens work offline.

## Security and privacy

- The live server holds no demonstration member and has no fixed-code path. Three guards enforce it: the start-up refusals, the seed tool's refusal, and the interface test on a live configuration.
- A demonstration session's tokens and upload credential are issued by the test server and mean nothing to live. A test-signed receipt can never mark a live record sent.
- The fixed code is a secret by name. It is never committed, logged or shown in the app. If it leaks it reaches synthetic data only; it is changed in the test host's secret store, or `DEMO_ENABLED` is switched off.
- The test environment holds synthetic data only (PA-15). What a reviewer types there is sample data and is never copied to live.
- The rehearsal and every check here use the synthetic generator. No real member is invited and no real number is used.
- The reserved numbers are synthetic and are the only numbers in the repository.
- The pilot members' Google account addresses for the closed track are personal data: they are kept only as `pilot-build.md` part B says.

## Tests

The Stage 3 list of Part 18, classed and traced. Every [A] line runs in `phase3-acceptance` on the candidate.

| Plan item (Part 18, Stage 3) | Class | Proven by |
| --- | --- | --- |
| The generated permission tests pass for every route | [A] | S23's suite; routes tested equal routes in the registry |
| A sanchalaka's phone, examined directly, holds only their own records | [A], [F] | `tools/inspect-phone` after the rehearsal; a real phone by a person |
| A forwarded link does not admit another number; an expired or revoked invitation is refused | [A] | S24's flows on the emulator |
| A switched-off member's waiting records arrive in the held list | [A] | S27's flow: 5 waiting records, upload credential |
| Replacing a taluk leader changes nothing for the members below | [A] | S27 and S28's flow: 10 members below |
| No response to a lower role ever contains an owner's or super admin's number | [A] | S23's response scan over every route |
| The restore drill passes | [A], [X] | S03's script on the stand-in; the hosted run by runbook |
| Tests: lifecycle cases; invitation expiry and revoking; OTP limits | [A] | S27, S24 and S05 suites; each limit of security.md section 10 trips at its number |
| Failure scenarios: a member leaves; someone tries to read another area; a phone is lost; a link is forwarded | [A] | One named flow each |
| Delivers: the pilot build on a closed track and on Apple's test channel; the invitation page | [X] | `pilot-build.md` parts B, C and E |
| Before moving on: the lawyer's review; members invited through the app; agreement to start | People | G1 inputs and sign-off; S32 |

- **Pilot rehearsal** (`tools/rehearsal/pilot/`, headless harness of S09, PA-15): 30 synthetic members in two taluks, one of them on the poor-connection profile; 20 households each over three simulated days with restarts; nightly jobs run each night.
- **Demonstration**: unit (profile choice, storage prefix), interface (fixed code on test, refusals on a live configuration), emulator with both stand-in hosts and their network logs.
- **Screenshot matrix and Maestro** for Home with the banner and the about line.
- Fixtures: `demo-members`, `phase3-seed` (owners down to sanchalakas in two taluks), `rehearsal-pilot`, the canary seed of S30.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The demonstration code leaks | It reaches synthetic data on test only. The code is changed or the path switched off at once. Live is unaffected. |
| The test environment is down during a store review | S30's uptime check alerts. The reviewer sees the ordinary "no connection" state. |
| A phone holds unsent live records and a demonstration number is typed | The live records stay in their own file and keep uploading to live. Nothing is mixed. |
| The preflight finds a placeholder or a CI key | The upload is refused and the missing input is named |
| The store rejects the closed test | The reason is recorded in the acceptance record; a fixed build with a higher number follows |
| The Apple account is not ready | The pilot runs on Android only. This is recorded, and iPhone members join at G3. |
| The iPhone checks for the pilot have not passed | The pilot starts on Android only. iPhones join later only when the row's iPhone checks pass and are recorded as a further result of that row, or at G3 |
| A TestFlight build nears its 90 days | The runbook sets a date by which every pilot iPhone has synced and a newer build is on the channel (release-and-operations section 4) |
| The hosted restore does not verify | Gate G1 does not open. It is treated as an incident. |
| A Stage 3 item fails | A fix is rated by severity; the item is run again on a new candidate. The test is never weakened. |

## Acceptance criteria

- [A] In the production variant on the emulator, each of the 3 reserved numbers signs in on `demo-standin` with the fixed code, and `live-standin` receives 0 requests during those sign-ins (3 of 3).
- [A] On a live configuration the fixed code is refused for a reserved number and the answer equals the "not invited" answer; the server refuses to start with `DEMO_ENABLED`, with `DEMO_FIXED_CODE`, and with a planted `is_demo` member (4 of 4); the seed tool refuses to run (1 of 1).
- [A] Demonstration tokens and the demonstration upload credential are refused by every route in the registry on `live-standin` (0 accepted).
- [A] A receipt signed with the demonstration keys does not mark a live-profile record sent, and the reverse (2 of 2).
- [A] 5 households saved under the demonstration profile are all in the `demo-standin` register and 0 are in `live-standin`; 5 saved under live are all in `live-standin` and 0 in `demo-standin`; both database files keep identical hashes across a sign-out and a second sign-in.
- [A] `ops/smoke --env test` passes on the compose stack; `--env live` leaves every table's row count unchanged.
- [A] Generated permission tests: the number of routes tested equals the number in the registry, with 0 failures.
- [A] `tools/inspect-phone` after the rehearsal finds exactly 1 member ID in the sanchalaka's database and 0 marked values of any other member in app storage.
- [A] A forwarded link, an expired invitation and a revoked invitation are each refused with the one "not invited" wording (3 of 3).
- [A] A switched-off member's 5 waiting records all arrive, all 5 show on the held list, and 0 are counted.
- [A] After a taluk leader is replaced, the 10 members below keep their assignments and sessions and their next sync succeeds (10 of 10).
- [A] The response scan finds 0 owner or super admin numbers in any response to a lower role, over every route in the registry.
- [A] The four lifecycle flows pass (lost phone, new phone, switch-off with waiting records, replaced leader), and each OTP limit trips at its configured number.
- [A] Restore drill on the stand-in: household count, every table's row count, the last ledger number and its hash are equal, and the whole chain verifies.
- [A] Pilot rehearsal: 600 of 600 households are in the register, 0 twice; reconciliation balances on 3 of 3 nights; `ops/daily-check` exits clean each day.
- [A] The canary of S30 finds 0 marked values over the whole acceptance run.
- [A] The candidate passes every check of the S29 release job, or fails only on the three G1 inputs (receipt keys, API pins, the place list) and is archived as not publishable (PA-49): every artefact, the build checks, both download sizes at most 40 MB, install and smoke on the emulator and the simulator, and upgrade from the Phase 1 and Phase 2 builds with 0 differences.
- [A] The build checks confirm on the production artefact: the error reporter is present; no update client, update address or channel is present (PA-46); the key hashes of both hosts in the Android network configuration and the iPhone setting (checked on S29's stand-in build until the G1 inputs exist; PA-49).
- [A] `pilot-preflight` refuses each of its 7 bad fixtures (one per refusal of activity 13) and passes the complete one (8 of 8).
- [A] The invitation page shows the store button for each platform from the configured links (2 of 2), and carries no secret.
- [A] Each of the 14 codes of Stage 3 (EN3, EN4, EN6, EN7, CO2, PE1 to PE9) has a delivering stage other than S31 that is TESTED in the roadmap, or, where S31 delivers it alone (EN7), its own criteria here have passed (script check).
- [A] Screen checklist for Home with the demonstration banner and for the about line: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; controls named for screen readers; targets at least 48 by 48; works offline.
- [X] The pilot build is on a Google Play closed track under the permanent ID, and a named tester installs it from the track. Stand-in: the release job's artefacts on the emulator. Runbook: `pilot-build.md`, part B.
- [X] The pilot build is on TestFlight, or it is recorded that the Apple account is not ready. Stand-in: the simulator build. Runbook part C.
- [X] Demonstration members exist on the hosted test environment, a store-installed build signs in with a reserved number, and the live host's log shows no request for it. Stand-in: the two compose stacks. Runbook part D.
- [X] The invitation page is live with the real store links. Stand-in: placeholder links. Runbook part E.
- [X] One nightly copy of the hosted live database is restored into a restore target and verified, before any real family data exists. Stand-in: the compose drill. Runbook part F.
- [X] The smoke test passes on the hosted test and live environments. Stand-in: the compose stack. Runbook part G.
- [X] A real OTP arrives by SMS on the first route and, on the second resend, by the second route. Stand-in: the stand-in OTP route. Runbook part H.
- [F] On a real Android phone, a person examines a sanchalaka's app storage with developer tools and finds one encrypted database and no readable name or number.
- [F] On the reference phone, a person walks the Phase 3 script: invite by the share sheet into WhatsApp, onboarding, 5 households offline, sync, and a lost-phone report by the leader.
- [F] Only if iPhones join the pilot: before any pilot iPhone holds a real family, S21's device protocol passes on a physical iPhone with a preview build of the same commit against hosted test (the protocol needs the self-check screen and fault switches, which the pilot build does not carry; S57 runs S53's protocol the same way), with 0 records lost or doubled; and on that iPhone the pilot build installs from TestFlight, a reinstall starts as a first run, and the code is offered by autofill. Otherwise it is recorded that the pilot runs on Android only (Part 16, test 4: the sync failure tests on real phones at every release). Gate G1.

## Completion conditions

- `docs/release-records/phase3-acceptance.md` lists every row of the table under Tests with its result, command and CI run.
- `pilot-build.md` has parts A (inputs present: OQ-22, hosts, keys by secret name), B (closed track; its tester list holds the pilot members' Google account addresses, collected with each member's consent by a named committee person, kept only in the Play console's tester list or a Google Group the committee holds, never in the repository, and removed after G2), C (TestFlight), D (demonstration members on hosted test), E (store links), F (hosted restore: a restore target made by hand inside the live account under PA-13's rules, S03's restore-and-verify run into it, the target destroyed and the destruction logged; the same steps, with the migration run against the target, rehearse any table change released to live before S44 automates both; and if live itself must be restored before S44 exists: stop the API and the worker, restore, record the restore with S17's `record-restore` from the copy's manifest, run S17's `raise-epoch` first, then `tools/erasure/reapply` once S39 is on live, reconciliation and the smoke test, and only then start the API and the worker), G (smoke), H (real OTP, both routes), and a last part: seed the first owners on live, flag the form test group, and set the TestFlight date.
- The plan's "Before moving on" steps (the lawyer's review, pilot members invited through the app, Avi and the committee agreeing to start) are inputs and the sign-off of gate G1. They are not conditions of this stage.

## Documentation updates

- `docs/data-dictionary.md` (`member.is_demo`). The OpenAPI snapshot (no change expected; the contract check confirms it).
- `docs/architecture/screen-map.md` (Home: the demonstration banner; about: the line). `ops/runbooks/pilot-build.md` (new); `first-deploy.md` (link to part F); `ops/secrets-inventory.md` (the fixed code, with holders and how it is changed).
- `.claude/rules/access-audit.md`: the demonstration guards. `.claude/rules/ops.md`: the acceptance and preflight commands.
- `docs/FIELD-VERIFICATION.md`: the seven [X] and three [F] rows. ADR-0029: the two profiles of the production variant.

## Handoff

- **S32** receives the archived pilot build, `pilot-build.md`, the rehearsal tool and the acceptance record.
- **S53** receives the pilot build in the archive for its upgrade matrix. **S54** and **S57** give the reserved numbers and the fixed code to store reviewers and extend the smoke test.
- **S36** and later screen stages check that the demonstration admin can reach their screens on test.
- Stand-ins left in place: placeholder application ID (OQ-22, G1); the two compose stacks (hosted test and live, G1); CI keys (real keys, G1); placeholder store links (real links, G1); a fixed code made per CI run (the real code in the secret store, G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-22 | Owner decision before gate G1: the permanent application ID, needed before the first upload |
| D2 | Input with stand-in: the store accounts; the release job's artefacts until then |
| D14 | Input with stand-in: hosted test and live; two compose stacks until then |
| D3 | Input with stand-in: the lawyer's review is a G1 input, not a condition here |
| OQ-16 | Input with stand-in: a native reader's check of the collection flow before G1 |
| OQ-12 | Default adopted: demonstration numbers reach the test environment only |

## Master plan sections implemented

- Part 3: EN7. Part 19: "Reviewers get the demonstration sign-in"; environments (real family data only on live).
- Part 18, Stage 3: Delivers, Tests, Failure scenarios, Accepted when, and Before moving on (as G1 inputs).
- Part 16: tests 3 (permission matrix) and 13 (a restore drill); the release gate. Part 21: failure 18 (a store rejects the app).

## Progress notes

- [ ] 1 Demonstration members
- [ ] 2 Fixed code and guards
- [ ] 3 Environment profiles
- [ ] 4 Choosing the profile
- [ ] 5 Separate storage
- [ ] 6 Sender isolation
- [ ] 7 Banner and about line
- [ ] 8 Smoke test
- [ ] 9 Candidate
- [ ] 10 Acceptance run
- [ ] 11 Phone examined
- [ ] 12 Restore drill
- [ ] 13 Pilot preflight
- [ ] 14 Store links
- [ ] 15 Runbook and record
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): candidate may fail only on the G1 inputs; one tick per activity.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): update channels, update key and pilot flag removed; two criteria rewritten.
