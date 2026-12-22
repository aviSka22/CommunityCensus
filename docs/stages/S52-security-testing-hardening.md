# S52. Security testing and hardening

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A scripted attack suite plays a deliberate attacker against the whole built system: OTP flooding, reading another area, deleting with the server's own database login, and the other routes in by which Part 9 says data could be lost or seen. It runs in CI on the compose stack and on every release candidate, and refuses to run against live. Every test gap the security audit listed (SEC-19) has a test, here or in its home stage, and this file says which. The scans of S01 run on the release candidate and its server image. A monthly routine keeps libraries patched. A brief, accounts and a test environment with synthetic data are ready for the outside security firm. Every finding, from the suite, the scans or the firm, is in one register, and none of severity 1 or 2 is open.

**Why.** Part 16, test 9: "Controls hold against a deliberate attacker", by automated scans of code and libraries, OTP flooding, attempts to read another area, an attempted delete with the server's own database login, and a test by an outside security firm. Part 18, Stage 5 lists the outside security test among the tests and accepts the stage only when "no serious finding from the outside test is open"; Part 19's go-live checklist repeats it. Part 20 budgets "security updates to libraries" monthly.

Requirement codes delivered here: none; Part 16 test 9 (the scans themselves were built in S01, the generated permission tests in S23).

## Scope

**In scope.**

- The attack harness `tools/security/attack` and its thirteen suites (table under Implementation activities), with a guard that refuses a live target.
- The SEC-19 test gaps: the five with no test in a written stage get one here; the other eight are re-run on the release candidate (table under Tests).
- The release candidate's phone checks: the protected-screen list made complete against the screen map, a string scan of the APK, a rooted emulator reported and not blocked.
- The scans of S01 run on the release candidate, with the server container image added to the library scan (engineering default: an image holds libraries too).
- The dependency update routine: `ops/runbooks/dependency-updates.md`, its line in S46's calendar, `tools/security/deps-report`, and one rehearsal.
- The findings register and the outside firm's brief, accounts and rules of engagement.
- Fixes for what the suite, the scans and the firm find, each re-tested.

**Out of scope.**

- Load, and whether alarms raise falsely under load: S51. Upgrades and the device set: S53.
- The release candidate's full gate record, the go-live checklist and its line "no serious security finding open": S54.
- Real iPhones and VoiceOver: S57. The repeat outside test for the desktop application: S70.
- The permission generator and the special callers (used, not changed): S23. A platform or SDK upgrade: M01.
- The yearly privacy review and repeat test if the system lives on (Part 20): the committee, after the first release.
- New features.

## Dependencies and inputs

**Earlier stages.**

- [S46](S46-procedures-operations-documents.md): `ops/scripts.yaml` (the operator surface to attack), `ops/access-policy.md`, the runbook page form and `check-runbooks`, `ops/routine-calendar.md`, the audit search, the breach page.
- [S47](S47-named-data-request-weekly-sheet.md): the eight named-request routes, the extract script, the ticket and freeze rules, and the fixture `extract-world`.
- [S49](S49-portable-export-data-dictionary.md): `POST /v1/export-releases` (409 `kind_off`), `ops/export/run --release` and its refusals, the source guard, the completed data dictionary (the table list for the database attack).
- [S50](S50-in-app-help-training.md): Help and Help topic, exempt from screenshot blocking; the stills and training documents for the string scan.

Reached through them (TESTED before this stage starts): the scans and their allow entries (S01); the two logins, append-only triggers and `erase_household` (S02); OTP, sessions, rotation and the live start-up checks (S05); the store and key handling (S06); the sync route and hold rules (S08); the fault switches and recorder, off on live (S09); the app lock, step-up `prove()` and the protected-screens list (S19); the matrix files and generated tests with the five special callers (S22, S23); OTP limits (S24); photo metadata stripping (S25); binding, pinning, inbox (S26); `assert-build` and the release candidate (S29); the canary and diagnostics (S30); approvals (S33); "already counted" (S15); check-in reports (S17); the reports module closed to every role (S48); alarms (the refusal alarm among them), the owner lock and push (S41), re-tested in S45.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| The outside security firm, its quote and booking (D14) | The scripted attacks of this stage | G2 |
| The hosted test environment (D14) | The compose stack; the hosted run is an [X] row | G2 |
| Live TLS key, spare and receipt keys (D6) | The CI key pairs of S03 and S08 | G1 |
| Synthetic accounts for the firm, one per role | Members of `attack-world` | G2 |
| A physical rooted phone | An emulator image with a planted `su` binary | None |
| Who accepts a severity 3 finding left unfixed (D6) | The owner, by written note in the register | G2 |

## Read first

- [security.md](../architecture/security.md) all of it; [test-strategy.md](../architecture/test-strategy.md) sections 1, 2 and 7; [sync-protocol.md](../architecture/sync-protocol.md) sections 4 and 7; [release-and-operations.md](../architecture/release-and-operations.md) sections 1, 3, 5, 6 and 9.
- ADR-0022 to ADR-0027, ADR-0028 (the upgrade rule), ADR-0029, ADR-0031. What this stage needs from the security audit of 2026-12-19 is in this file (the SEC-19 table under Tests; the "already counted" probe of suite 2) and in security.md (the numbers of section 10, the exclusions of section 11).
- Master plan Part 9 (all), Part 16 test 9 and the severity table, Part 18 Stage 5, Part 19 (go-live checklist), Part 20 (upkeep).
- Rules: `.claude/rules/tests-ci.md`, `access-audit.md`, `privacy-and-data.md`, `server-api.md`, `database.md`, `ops.md`, `mobile-app.md`.

## Implementation activities

1. **Harness.** `tools/security/attack --target <name> --suite <name|all>`. Targets come from `tools/security/targets.yaml` (`compose`, `ci`, `hosted-test`); the harness refuses any host that `ops/env/` names as live, and refuses when the target's readiness answer says live. Each attack records what it sent, the answer, the expected answer and pass or fail, to `docs/test-records/security/runs/<date>-<target>.json` with IDs and counts only.
2. **Fixture `attack-world`**: S23's role fixtures (seven roles in two districts, the five special callers), S47's `extract-world`, a pending request of each enabled approval kind, households in every status, canary values from S30, an attacker member in district A with a valid session, step-up secret and upload credential.
3. **The thirteen suites**, in this order:

| # | Suite | What the attacker tries | Must hold |
| --- | --- | --- | --- |
| 1 | `otp` | Floods per number, phone and address from 50 parallel clients; spraying distinct numbers; 1,000 code guesses; telling unknown from switched off | Every limit of security.md section 10 holds under concurrency; one wording and answer time; 0 sign-ins |
| 2 | `area` | For each role, every route with a subject, with IDs from the other district; changed area parameters; task-bound reads with no task; browsing with the viewing switch off; the reports routes of S48; the "already counted" route of S15 used as a privacy oracle, 41 checks in a day on numbers held in the other district | Refused or `not_found` as S23's oracle says; 0 named values in any answer; "already counted" answers hold only the fields S15 lists, the 41st check is `limit_reached`, and every check is audited |
| 3 | `db-login` | As `census_app`, generated from every table at migration head: DELETE, TRUNCATE; UPDATE on append-only tables; DROP, ALTER, CREATE; disabling a trigger; SET ROLE to the other two logins; calling `erase_household` with a forged request; `COPY ... TO PROGRAM` | 100 percent refused; counts and `verify_chain` unchanged afterwards |
| 4 | `sessions` | A rotated refresh token replayed; old access tokens after sign-out, switch-off, owner lock, lost phone and replacement; refresh at the idle boundary; two and three renewal replies lost in a row; a step-up secret registered with a token alone | Refused on the next request; reuse ends the session with 1 notice; lost replies never end a session; the token-only secret is refused (PA-34) |
| 5 | `step-up` | For every action marked step-up in `actions.yaml`: no proof, a replayed proof, a challenge 121 seconds old, another member's challenge, a body changed after the proof | Refused and audited as a failed step-up |
| 6 | `credential` | The upload credential on every route; a forged credential; another device's credential | Accepted only by sync batch and check-in; what arrives is stored and held with its reason |
| 7 | `two-person` | For each enabled approval kind: confirming one's own request, one person confirming twice, confirming an action on one's own records, an expired request. The direct rule (PA-44): a leader stopping, restoring, moving or re-numbering themselves, a peer, someone above, a member with a role outside their area, or an owner. The owner lock (PA-45): by someone who is not an owner, on oneself, on someone who is not an owner; a locked owner unlocking themselves; two owners locking each other at the same moment. A peer cancelling a peer's invitation (PA-37). A helper's request (PA-53): decided by its own inviter, by a peer sanchalaka, by a leader outside the area; a code asked for a waiting or declined number | 0 effects; of two owners locking each other, one is refused `last_owner`, so an unlocked owner always remains |
| 8 | `named-data` | A second district; a forged ticket; another member's ticket; a passed-on link after 5 minutes; a download while extracts are frozen; an export release while `kind_off`; release and extract scripts with a forged approval | 0 files served to anyone but the requester; each refusal audited |
| 9 | `inputs` | Generated from the OpenAPI snapshot: each text field with SQL and script fragments, ten times its length, control characters, mixed scripts, Kannada digits | 0 answers 500; 0 stack traces in answers; 0 rows changed outside the request's subject |
| 10 | `files` | A photo with GPS metadata; a PNG named JPEG; 20 MB; a file that is two formats at once; path tricks in file routes | Stored photos hold 0 metadata segments; the rest refused |
| 11 | `operator` | Each command in `ops/scripts.yaml` without an operator, with a forged request reference, against the wrong environment; the audit search with no reference | Refused, with 1 audit entry each where S46 requires it |
| 12 | `live-config` | Start with the live setting and each of: stand-in OTP, push stand-in, fault switches, recorder, superuser login; then ask for `/v1/test/faults`, `/v1/step-up/probe` and the API documentation pages | 5 of 5 starts refused; 0 of those paths answer on live |
| 13 | `detection` | Runs after suites 1 to 11 | The refusal alarm raised for the attacker; the reading alarm for a scraping account; audit entries equal the harness's count of refusals, failed codes and failed proofs; canary 0 hits |

4. **SEC-19 tests** added here (Tests, second table): idle-token boundary, hall onboarding of 30 members, a member file that cannot be opened (PA-47), push title language, CI log scan.
5. **Release candidate checks.** `tools/security/apk-scan`: strings in the APK and bundle for keys, test hosts, stand-in markers and canary values. `tools/security/protected-screens`: every screen-map row whose screen shows a named record must be on S19's list (S28, S37 to S40 added such screens), and tier 2 finds the secure flag on each. The rooted emulator image: check-in reports `rooted: true`; Add household still saves.
6. **Scans on the candidate.** S01's `security-scans` on the candidate's tag, plus the server image's packages, with S01's thresholds and allow entries.
7. **Dependency update routine.** `ops/runbooks/dependency-updates.md` in S46's page form: monthly, read `deps-report` (outdated libraries and advisories, both lockfiles and the image); take patch and minor fixes inside the current Expo SDK; server updates go out as a normal release; an app library waits for a store release and S53's upgrade tests; an SDK change is M01 (ADR-0028); an advisory being used against the system is rated by the severity table at once. One line in `ops/routine-calendar.md`. Rehearse once on a branch: one patch update, all CI green.
8. **Findings register** `docs/test-records/security/findings.md`: ID, source (suite, scan, firm), what, severity (tests-ci.md scale), status, fix commit, re-test run. "Serious" means severity 1 or 2, or rated high or critical by the firm (engineering default).
9. **Outside firm's brief** `docs/test-records/security/outside-test-brief.md`: scope (the hosted test environment's API, the release-candidate APK, the operator surface by walk-through); rules (test environment only, synthetic data only, no contact with real members, no load test, stop and report a severity 1 at once); one synthetic account per role; the attack suite's latest run as a starting map; how findings come back.
10. **Fixes.** Each finding fixed in its owning module with a test that fails before the fix; severity 1 and 2 before this stage is TESTED; severity 3 fixed, or listed in the register for the owner's written acceptance (the [F] criterion, G2).
11. **CI** `.github/workflows/security-attacks.yml`: suites 3 and 12 on every server change; all suites nightly and on every release-candidate tag. A session reads the last nightly result at the start of work and repairs a red one first (ROADMAP, "How work proceeds"). Wording of rules files.

## Files and modules

- `tools/security/` (`attack/` with `targets.yaml` and one module per suite, `apk-scan`, `protected-screens`, `deps-report`), `tools/canary/` (the CI-log sink).
- `server/tests/security/` (pytest wrappers and `attack-world`), `apps/mobile/e2e/` (`rooted-checkin`, protected-screen tier-2 flow).
- `.github/workflows/security-attacks.yml`, `.github/workflows/` (the canary job gains the log step).
- `ops/runbooks/dependency-updates.md`, `ops/routine-calendar.md` (one line).
- `docs/test-records/security/` (`findings.md`, `outside-test-brief.md`, `runs/`). Fixes: wherever a finding lies.

## Database changes

None. The suites run as `census_app` against the compose database. A fix that changes a table follows `.claude/rules/database.md` and updates the data dictionary.

## API changes

None planned. A fix that changes a route keeps its contract, or goes through S01's breaking-change check and the replay of every archived build's requests.

## UI and UX

None. Existing screens are checked (protected list, rooted phone); no screen is added or changed.

## Security and privacy

- Never attack live. The harness and the firm's brief both name the test environment only, and real family data never reaches a test server (tests-ci.md).
- Run records, the register and the firm's report hold IDs, codes and counts, never a token, credential, code or canary value. The canary scans them.
- A severity 1 finding follows the severity table: release stopped or fixed the same day, owners told. A finding that real data may have been seen follows the breach page.
- The firm's accounts are synthetic, have no live access and are switched off when the test ends.
- What this stage does not do, on purpose: security.md section 11 (no row-level security, request signing, remote wipe, key escrow or store attestation), and no blocking of rooted phones.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| The thirteen suites | `tools/security/attack --target compose --suite all`, nightly CI | Every attack passes its "must hold" column |
| Harness guard | Unit | A live host or a live readiness answer: refused, nothing sent |
| APK scan | CI on the candidate | 0 keys, test hosts, stand-in markers or canary values |
| Protected screens | CI and tier 2 | Every named-record screen listed; the flag present on each, absent on Help and Home |
| Rooted emulator | Maestro `rooted-checkin` | Check-in carries `rooted: true`; one household saves and syncs |
| Scans | `security-scans` on the tag and the image | S01's thresholds; every allow entry has a reason and an unexpired date |
| Routine rehearsal | A branch | One patch update merged with all CI green; `check-runbooks` passes the page |

**SEC-19 gaps and where each is tested.** The thirteen test gaps the security audit of 2026-12-19 listed (SEC-19), in full.

| Gap | Home stage and its test | Here |
| --- | --- | --- |
| Stand-in OTP refused on live | S05 criterion (start refused, `otp-peek` refuses) | Re-run in suite 12 |
| Refresh rotation and reuse | S05 rotation criterion; S26 reuse notice | Re-run in suite 4 |
| 30 quiet days | S26 tests the idle rule at 31 days (PA-29 dropped the quiet flag and its nightly check); S05 names the idle rule but has no boundary case | New: refresh at 29 days 23 hours works; at 30 days and 1 minute `session_expired` |
| Shared address onboarding 30 members | S05 and S24 test 30 OTP sends from one address | New: 30 members from one address each finish sign-in, binding, step-up secret and profile in one hour; 0 refused; the 31st number refused |
| Second member on one phone | S06 (file and key untouched), S16 `shared-phone`, S18 count only | Re-run on the candidate in tier 2 |
| Missing database key | S06 tests the set-aside file and the fresh file; S16 the sending of a re-opened file (PA-47) | New: the whole path on the candidate (below) |
| Android backup exclusion | S06 manifest criterion; S29 `assert-build` | Re-run on the candidate |
| Screenshot blocking, screens defined | S19 (10 screens); S28, S37, S39, S40 add theirs | Completed list checked here (activity 5) |
| PIN waits surviving a clock change | S19 criterion | Re-run on the candidate in tier 2 |
| Push token removal | S41 criterion (5 of 5 endings) | Re-run in suite 4 |
| Notification language | S41 has a test but only an [X] criterion | New [A]: title in the registration's language for `kn` and `en`, and the new language after a change |
| CI log scan | S30 canary covers seven runtime sinks, not CI's own job logs | New: the canary scans every CI step log and text artefact; a planted value in a step log is caught |
| S01 dependency scan criterion | S01 scans criterion | Re-run on the candidate (activity 6) |

**A member file that cannot be opened** (PA-47, [ADR-0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md)). Run twice, with the key missing and with the file damaged. The test asserts: the file is set aside and never deleted or overwritten (checksum equal); a fresh file opens and a household is saved in it at once; the event reaches the server at the next check-in. When the key is supplied again, or the undamaged bytes are put back by the test, every record in the kept file reads, its hash checks, and its unsent records arrive (0 lost, 0 doubled).

Fixtures: `attack-world`; S47's `extract-world`; S30's `canary-seed`; S29's release candidate; the CI key pairs.

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| An attack succeeds | A register entry with severity; severity 1: release stopped or fixed the same day, owners told |
| An attack succeeds on the hosted test environment only | Treated as a configuration finding; the first-deploy and access pages are corrected |
| A serious advisory has no fix | An allow entry with a reason and an expiry date, a mitigation noted, and the owner told |
| The firm cannot test before G2 | G2 waits: its [F] row stays open; engineering goes on |
| A fix breaks an archived build | The replay of archived requests fails CI; the fix is redone |
| The harness is pointed at live | It refuses and sends nothing |
| The root detector does not flag the emulator image | Recorded in Progress notes; that one check moves to a rooted physical phone as test-strategy section 1 says |

## Acceptance criteria

- [A] Suite 1: under 50 parallel clients every OTP limit of security.md section 10 holds (0 sends over a limit); 1,000 guesses give 0 sign-ins; unknown, expired, revoked and switched-off numbers get the same body within 50 ms.
- [A] Suite 2: for every role and special caller, every route with a subject answers as S23's oracle says for IDs of the other district, and the canary finds 0 named values in the answers; the reports routes refuse every role; the 41st "already counted" check in a day answers `limit_reached`, and 41 of 41 checks are audited.
- [A] Suite 3: 100 percent of the generated attempts as `census_app` are refused on every table at migration head; row counts and `verify_chain` are unchanged.
- [A] Suites 4 to 6: 0 accepted requests with a rotated, ended or replayed token or proof; the upload credential is accepted by exactly 2 routes, and what it brings is held with its reason.
- [A] Suites 7 and 8: 0 effects from any self-confirmation, double confirmation or expired request; 0 named files served to anyone but the requester; every refusal audited.
- [A] Suites 9 and 10: 0 answers 500, 0 stack traces in answers, 0 rows changed outside the subject; stored photos hold 0 metadata segments.
- [A] Suites 11 and 12: every operator command refuses without an operator or with a forged reference; live refuses to start in 5 of 5 cases, and the test and documentation paths answer on live 0 times.
- [A] Suite 13: the refusal alarm and the reading alarm each raise once for their account during the run, and audit entries equal the harness's count of refusals, failed codes and failed proofs (0 difference).
- [A] The harness refuses a live target and sends 0 requests.
- [A] Idle boundary: a refresh at 29 days 23 hours succeeds and at 30 days 1 minute answers `session_expired`.
- [A] 30 members from one address complete onboarding within an hour with 0 refusals; the 31st distinct number is refused.
- [A] A member file that cannot be opened, key missing and file damaged (2 of 2): the kept file's checksum is unchanged, a household is saved in the fresh file at once, the event is reported at the next check-in, and when the file opens again its unsent records arrive with 0 lost and 0 doubled (PA-47).
- [A] Push titles come in the registration's language for `kn` and `en` (2 of 2), and in the new language after a change.
- [A] The canary scans every CI step log and text artefact of a full run with 0 hits and catches a planted value in a step log.
- [A] On the release candidate: the APK scan finds 0 hits; every named-record screen is on the protected list with its flag set (0 missing); the rooted emulator is reported and still saves.
- [A] The scans on the candidate and its server image report 0 secrets, 0 high or critical advisories with a fix and 0 high-severity code findings; 0 allow entries are past their date.
- [A] `dependency-updates.md` passes `check-runbooks`; the calendar has its monthly line; the rehearsal merged one patch update with all CI green.
- [A] The register lists every finding with a severity and a status, and 0 findings of severity 1 or 2 are open.
- [X] The thirteen suites pass against the hosted test environment by `tools/security/attack --target hosted-test`. Stand-in: the compose stack. Gate G2.
- [F] The outside firm tests the hosted test environment and the release-candidate APK under the brief; every finding is in the register; 0 serious findings are open, and the firm has re-tested each serious one that was fixed. Gate G2.
- [F] The owner accepts in writing, in the register, each severity 3 finding left unfixed, with its reason. Gate G2.
- [A] Suite 4: with two and with three renewal replies lost in a row the session still works (2 of 2); a step-up secret sent with a token alone is refused (PA-34).
- [A] Suite 7: one leader alone stops, restores, moves and re-numbers a member below them in their own area (4 of 4 work); the same four on themselves, a peer, someone above, a member outside their area and an owner have 0 effects; the owner lock is refused in its four wrong cases, and two owners locking each other at once leave one unlocked; a peer cannot cancel a peer's invitation (PA-37, PA-44, PA-45). A helper's request is decided by 0 of its inviter, a peer sanchalaka and a leader outside the area, and a waiting or declined number receives 0 codes (PA-53).

## Completion conditions

- Every SEC-19 row has a passing test named above or in its home stage.
- The firm's brief and accounts are ready to hand over; every [F] and [X] row is in FIELD-VERIFICATION.
- No test was weakened to pass; any test found wrong is explained in Progress notes.

## Documentation updates

- `.claude/rules/tests-ci.md`: the attack command and when each suite runs; "never attack live". `.claude/rules/access-audit.md`: a new route needs its attack cases, generated or written.
- `ops/runbooks/dependency-updates.md`, `ops/routine-calendar.md`. `docs/test-records/security/`.
- [security.md](../architecture/security.md): only where a fix changes a rule, with a line in Progress notes. `docs/data-dictionary.md` and the OpenAPI snapshot only if a fix touches a table or route.
- `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.

## Handoff

- **S54** takes the go-live line "no serious security finding open" from the register and the firm's row.
- **S55** and **S56** add their routes to the generated suites; each new route gets its attack cases. **S70** repeats the outside test for the desktop application.
- Stand-ins left: the compose stack for the hosted run (G2); the CI key pairs (G1); the outside firm not yet booked (D14, G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: the hosting account, the hosted test environment and the outside security test; the scripted suites until G2 |
| D6 | Input with stand-in: key holders and the owner who accepts severity 3 findings |
| OQ-28 | Answered with option B (PA-47): the file is set aside and collection carries on in a fresh file. Tested here for a missing key and a damaged file |

## Master plan sections implemented

- Part 16, test 9: scans of code and libraries; OTP flooding; attempts to read another area; an attempted delete with the server's own database login; the outside firm's test. The severity table.
- Part 9: the nine layers and the insiders table, attacked layer by layer. Part 18, Stage 5: "Fixes from testing"; "The outside security test"; accepted when "No serious finding from the outside test is open". Part 19: the go-live line. Part 20: monthly security updates to libraries.

## Progress notes

- [ ] 1 Harness; 2 `attack-world`; 3 the thirteen suites
- [ ] 4 SEC-19 tests; 5 release-candidate checks; 6 scans on the candidate
- [ ] 7 dependency routine; 8 findings register; 9 outside firm's brief; 10 fixes; 11 CI and rules
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: updated for PA-53 (owner's decision of 2026-12-22, after the sign-off): suite 7 attacks the helper approval. Criterion for suite 7 extended in place.
- 2026-12-22: sign-off review (PA-48): each session reads the last nightly attack result before new work.
- 2026-12-22: updated for PA-44, PA-45, PA-46, PA-47 (owner's decisions of 2026-12-22): direct rule and owner lock attacked; set-aside file tested whole.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the 30 quiet days case tests the idle rule only (PA-29).
- 2026-12-21: updated for PA-34, PA-37, PA-38 (owner's decisions of 2026-12-21): lost renewals, token-only step-up, two-person stops, invitation cancel.
