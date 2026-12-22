# S70. Desktop security test, load with desk traffic, and the desktop release (gate G4)

Phase 10: Maps, charts, owner tools and the desktop release (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The desktop application and its server routes are proven against a deliberate attacker, under load, and in the hands of the people it is for. Scripted tests re-check the Electron baseline on the packaged builds and attack every desk route. An outside security firm tests the desktop and the desk routes, and no serious finding stays open. S51's full load runs on the hosted test environment with the desk loop added, with and without the standby: sync's 95th percentile stays within 10 percent of the run without desk load and under 1 second, with 0 errors, and a full statewide export finishes end to end in under 30 minutes. The answer to OQ-38 is recorded from that measurement. The G4 checklist is complete: signed installers for Windows and Mac, the lawyer's view of desk exports, named desk users with their grants, and the owner's sign-off. The desktop then reaches the named users only, through signed installers and the signed update channel. A desktop acceptance record links each promise to the stage and criterion that prove it, and one page, `docs/handover.md`, links the whole deployment and handover package (PA-50). The stage is TESTED when everything a session can run has passed and the briefs, protocols and runbooks for people's work are written; the outside test, the hosted runs, the walkthrough, the lawyer's view and the sign-off close gate G4, not the stage (PA-49).

**Why.** Part 16, test 9: the outside security test is "repeated when the analytics application is built" (the outline's A10, now this stage). Part 22 asks that a heavy report never slow a phone's sync; ADR-0048 sets the measure, and OQ-38 leaves the standby to this measurement. ROADMAP's gate G4 requires S58 to S70 TESTED, every G4 row passed, the outside test, the hosted load run with desk traffic, the lawyer's view and the owner's sign-off (PA-40).

Requirement codes delivered here: none; supports PA-40, PA-41 and master plan Part 22 and Part 16 test 9.

## Scope

**In scope.**

- The desktop security suite on packaged builds: renderer isolation, navigation and window blocking, CSP, permission requests, fuses, archive integrity, IPC fuzzing, tokens never in the renderer or logs, the local dataset unreadable without the server's key part and after revocation, pinning, update signatures.
- Desk suites added to S52's attack harness: every desk route against every role and the special callers, a phone session refused, field groups, the small-number rule, contact numbers, search terms, another person's series.
- A read-only proof: no desk route writes a census record table.
- The outside firm's brief for the desktop, the findings and their fixes.
- The desk loop under full load (it was S51's until 2026-12-21; S51 now carries phone traffic only): on the sized stack, then the hosted run, with and without the standby; the server's idle cost; the statewide export timing; OQ-38's answer.
- The desktop release candidate, the release runbook for named users, the desktop acceptance record, the G4 lines in FIELD-VERIFICATION.
- Proof of the owner's three conditions of 2026-12-21 18:44: separation from the phone app (`check-separation`), no added server load (measured requests from idle windows and downloads), and simple use (a walkthrough by people who are not technical, and the native Kannada review).
- The final regression on the last commit, the contact sheet of every desktop screen, and the deployment and handover package (PA-50, PA-52).

**Out of scope.**

- Building the shell, the baseline, signing and the update channel: S59. Building sign-in, grants and revocation: S58, S60. This stage proves them.
- The first-release outside test and S52's thirteen suites: unchanged. S51's phone scenarios: unchanged.
- Desk review tools, invitations from a list and any write to records: outline items, not part of G4.
- Linux builds and a web version: never (desktop-application section 7).

## Dependencies and inputs

**Earlier stages.**

- [S62](S62-desk-search.md): `POST /v1/reports/records/search`, its audit by kind, terms only in the body; the search screen.
- [S66](S66-desk-saved-files-export-register.md): the save routes, notices, file protection and watermark; the statewide save timing.
- [S67](S67-desk-maps-constituencies.md): the maps, the constituency dimensions of totals, the loader's live refusal of synthetic links.
- [S68](S68-desk-charts-trends-collector-reports.md): trends, collectors and their audited PDF summaries (S63's `save` mode; no route of its own); saved views encrypted.
- [S69](S69-desk-owner-tools-audit-procedures.md): audit search, the export register, the renewal check, the desk digest section, the four desk procedure pages.

Reached through them (TESTED before this stage starts): `desk_grant`, `desk_computer`, the reading login `census_reader`, the desk process with its limits, the desk actions (S58); the Electron shell, the baseline, the build, signing and update pipeline and the end-to-end harness (S59); desk sign-in with OTP and the authenticator code, computer binding, key parts and revocation (S60); browsing, freshness and `record.read_named` (S61); totals and the small-number rule (S63); export series, runs and chunks (S64); the download manager and local dataset (S65); S51's sized stack, pre-loaded `analytics-30l`, `tools/load/run` and the phone scenarios; S52's `tools/security/attack`, `attack-world`, the findings register and the outside brief; S48's compose profile `standby`, its interference tool and Q35 to Q38; S63's Q31 to Q34; the privacy canary (S30); the generated permission tests (S23).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The hosted test environment and its standby (D14) | S51's sized stack with S48's compose `standby`, results recorded as provisional |
| An outside security tester (Part D) | The scripted suites of this stage and S52 |
| A Windows code-signing certificate and the Apple Developer ID (Part D) | Unsigned development builds, on test computers only |
| Windows and Mac computers for testing (Part D) | CI's Windows and Mac runners |
| The lawyer's view of desk exports (OQ-37) | The design follows desktop-access-control section 6 |
| Named desk users and their grants (Part D; D6) | Synthetic members on the test environment |

## Read first

- [desktop-application.md](../architecture/desktop-application.md) sections 4, 5, 7, 8, 9, 10 and 11; [desktop-access-control.md](../architecture/desktop-access-control.md) (all); [desktop-data-access.md](../architecture/desktop-data-access.md) sections 5 and 6; [desktop-exports.md](../architecture/desktop-exports.md) sections 3 to 5.
- [test-strategy.md](../architecture/test-strategy.md) sections 2, 4, 5 and 6; [release-and-operations.md](../architecture/release-and-operations.md) sections 3, 5 and 10; [security.md](../architecture/security.md) sections 6, 7 and 9.
- [ADR-0029](../decisions/0029-builds-signing-distribution-and-over-the-air-updates.md), [ADR-0028](../decisions/0028-toolchain-versions-and-the-upgrade-rule.md), ADR-0044 to [ADR-0048](../decisions/0048-desktop-workload-isolation.md), [ADR-0018](../decisions/0018-verification-classes-statuses-and-release-gates.md).
- Master plan Part 16 (test 9, the severity table), Part 22 (all). ROADMAP, release gates (G4).
- Rules: `tests-ci.md`, `access-audit.md`, `privacy-and-data.md`, `server-api.md`, `ops.md`.

## Implementation activities

An unattended session writes the brief, protocol and runbook for each activity that is people's work (the hosted runs, the walkthrough by two administrators and the native reader, the outside firm, the lawyer, the sign-off), runs the stand-ins, enters the [F] and [X] rows, and counts those activities as done (PA-49).

1. **Desktop security suite**: S59's `apps/desktop/tests/security/` (Playwright's Electron driver, packaged build of each platform) re-run on the release candidate after every Phase 8 to 10 screen is in, and widened: probes for `require`, `process` and Node modules from the renderer; 20 navigation and new-window attempts (links, `window.open`, form posts, drag and drop of a URL); the CSP read from the page and an inline script and `eval` tried; camera, location, notifications and clipboard-read requests; the `webview` tag; developer tools closed in production.
2. **Packaged-build checks** `tools/desk/check-build`, on the release candidate: the six fuses read with `@electron/fuses`; archive integrity on; Windows signature (`signtool verify`) and Mac signature and notarisation (`codesign`, `spctl`) where certificates exist; an update signed with a wrong key, an unsigned update and a downgrade each refused.
3. **IPC fuzzing** `apps/desktop/tests/security/fuzz-ipc.ts`, beyond S59's 10 malformed messages: for every bridge operation that Phases 8 to 10 added, 10,000 generated messages (wrong types, extra fields, huge strings, paths outside the app's folder, another frame as sender).
4. **Secrets probes**: canary access and refresh tokens and a canary key part; searched in renderer storage, a renderer heap snapshot, the app's logs, crash dumps and the clipboard after each flow.
5. **Local data probes**: open a dataset with the local secret alone; after the computer is revoked; after the grant ends; after a 12-hour session ends.
6. **Pinning probe**: an intercepting proxy with another key, and one with the spare key; the update host's own checks.
7. **Desk attack suites** in `tools/security/attack`: suite 14 `desk-routes` (every desk route generated from `routes.yaml` × the seven roles and `viewer` in and out of area, own and not own, the five special callers, a phone session, a desk session on a revoked computer, an expired grant); suite 15 `desk-data` (profile-only holders asking for named or contact columns by every route; cells below taluk for `stats` only; contact numbers of households without consent; a `viewer` asking for named or contact exports or the audit by every route; a number whose only role is `viewer` at the phone's OTP route (answered as not invited); search terms looked for in access logs, audit, URLs and the proxy's log; saving, completing or pulling another person's series and run).
8. **Read-only proof** `tools/desk/check-read-only`: every route with `client: desk` is mapped to the tables it may write (desk tables and audit only); a database check that the desk process's logins (`census_reader`, `census_desk`; S58) hold no INSERT, UPDATE or DELETE on submission, ledger, register, version and history tables.
9. **Outside test brief** `docs/test-records/security/outside-test-brief-desktop.md`: scope (the packaged desktop on Windows and Mac, the desk routes on the hosted test environment, the update host), rules as S52's brief, one synthetic account per role with desk grants, the latest suite run as a starting map. Findings into S52's register; fixes with a test that fails first.
10. **Desk loop and hosted load run.** First, on S51's sized stack, the full `mixed` profile with `tools/analytics-proof/interference --desk` beside it (an option added here: Q31 to Q38 in a loop, and Q35 chunks of one statewide export run in a loop, 3 at once), its queries on the standby where the stack has one, else on the primary, compared with `mixed` alone. Then `tools/load/run --profile mixed-desk`, then `--profile mixed` for the baseline, each with and without the standby where the host gives one (OQ-38; without one, the primary only). The desk loop (engineering default, about 10 desk users at once): 4 users running totals with two dimensions and trends, one call each 10 seconds; 2 users searching, one each 20 seconds; 2 users each pulling a full statewide export, then incremental runs every 10 minutes; 2 users browsing pages and opening records. Beside the loop, 40 desktop clients left open, signed in and untouched, and 5 locked. Recorded: sync's 50th, 95th and 99th percentiles and errors, the desk routes' percentiles, `try_later` counts, the standby's lag, the reader's timeouts, and the requests per hour from the idle and locked clients and per full and incremental download (desktop-application section 10). **Server idle proof** on the hosted environment after the loop: every desktop closed for 25 hours (stand-in: an idle run on the sized stack on an injected clock moved through the same 25 hours: PA-49), with `pg_stat_activity` and `pg_stat_statements` sampled every minute: 0 desk-process database connections from 6 minutes after the last request, the summary refresh asleep (0 ledger reads, 0 cell writes) once 24 hours have passed with no desk request, and at most 3 desk queries a day from the owners' digest (S69).
11. **Statewide export timing** `tools/load/desk-export-timing`: a headless client using S65's download code creates a full series for the state, pulls about 300 chunks, applies them, sends the check value and waits for verified; measured from create to verified.
12. **OQ-38** written in OPEN-QUESTIONS from the measured result: no standby needed, or a standby is a G4 requirement.
12a. **Separation proof** `tools/desk/check-separation`, on the release candidate against the first-release tag of S57: 0 changed files under `apps/mobile/` and `server/app/modules/signin/`, apart from commits that cite a finding (S52's register), a defect ID or a dependency update, and S58's one viewer condition in the sign-in module (OQ-36), which the allow-list names; 0 changed phone entries in `routes.yaml` (the `client` field that S58 added defaults to `phone` and changes none); 0 migrations that alter a column of a table the phone's routes write; the phone's full test suite and S51's phone scenarios pass on the release candidate; the desk process stopped, the phone suite still passes. Any other exception must name its plan-amendments row.
12b. **Walkthrough** by two senior administrators who are not technical, on real Windows computers, with only the app and its Help pages: install, first sign-in with the authenticator, a download, a protected Excel save to a pen drive, opening it on another computer, the idle lock, an update. Every point where a person stops for more than a minute is fixed in its owning stage or recorded with the reason. Then a native Kannada reader reviews every desktop string and Help page (OQ-16).
13. **Release candidate and runbook**: S59's pipeline and publish guard make the desktop 1.0.0 installers; S59's `ops/runbooks/release-desktop.md` gains a part for G4: publish installers and the update feed only from CI after the guard passes and a second person's review (while only one technical person is named, that person may approve after the automated guard passes, and writes the reason: PA-49); hand the download link only to named users with a grant, with a one-page start guide in English and Kannada and the name of the owner who resets authenticators; confirm each user's first sign-in on a bound computer.
14. **Desktop acceptance record** `docs/release-records/desktop-acceptance.md` with the table below, and `tools/checks/desk-acceptance` (fails a row whose stage is not TESTED, or, where this stage delivers it, whose own criteria have not passed, or whose named [A] criterion lacks a recorded passing result, an item ROADMAP rule 5 allows being listed as OPEN and not failed; lists [F] and [X] rows with their FIELD-VERIFICATION state). The G4 lines in FIELD-VERIFICATION.
15. **Final regression and package**, on the last commit. Every CI workflow is run. From an empty stack, S03's `first-deploy.md` (its console steps against the stand-ins) and `provision` deploy every process, the desk process included; a backup is restored with the desk tables and the full regression passes on it. `docs/handover.md` (begun in S46) is completed with the links named in its criterion. The desktop screenshot matrix is re-run and one contact sheet (every screen and state, Kannada beside English) is attached to the release (PA-50, PA-52).

**Desktop acceptance.** One row per promise; each criterion is in the stage file named.

| Promise | Delivered by | Proved by |
| --- | --- | --- |
| Read-only for census records (PA-40) | S58, this stage | [A] `check-read-only`: 0 desk routes or logins able to write record tables |
| Three locks: desk session, role and area, grant (ADR-0047) | S58, S60 | [A] generated tests; suite 14 with 0 differences |
| OTP plus authenticator, 30-minute idle lock, 12-hour session (Part 22) | S60 | [A] lock and end at the boundaries |
| Export rights need a second owner; grants end after 180 days | S58, [S69](S69-desk-owner-tools-audit-procedures.md) | [A] one owner alone refused; renewal after review only |
| Electron baseline; signed installers and updates | S59, this stage | [A] activities 1 to 6; [X] real signatures |
| Records, search, every record opened logged; terms never in URLs | S61, [S62](S62-desk-search.md) | [A] `record.read_named` per opening; suite 15 finds 0 terms |
| Statistics with the small-number rule | S63, [S67](S67-desk-maps-constituencies.md), [S68](S68-desk-charts-trends-collector-reports.md) | [A] 0 cells under 5 below taluk for `stats` only |
| Exports: no record skipped or repeated; checked before the watermark moves | S64, S65 | [A] check value equality; resume after failure |
| Local data unopenable after revocation | S65, S60 | [A] activity 5, 4 of 4 |
| Saved files: purpose, watermark, server record first, erasure notices | [S66](S66-desk-saved-files-export-register.md) | [A] record before write; notices |
| Maps of areas only; constituency links | S67 | [A] 0 coordinates; [X] real links |
| Owners see runs, saves and alarms; audit search | S69 | [A] digest lines; audit timing [X] |
| Collection not slowed (ADR-0048) | This stage | [X] hosted load run |
| No added load from the desktop (owner, 18:44) | S59, S60, S65, S66 | [A] request counts in those stages; [X] idle and download traffic on the hosted run |
| Completely separate from the phone app (owner, 18:44) | S59, S60, this stage | [A] `app-boundary`; `check-separation` |
| Simple to use, in English and Kannada (owner, 18:44) | S59 to S69 | [F] walkthrough; native review |
| The `viewer` role (OQ-36) | S58, S60 | [A] suites 14 and 15 |
| Outside security test (Part 16 test 9) | This stage | [X] no serious finding open |
| The lawyer's view; named users; the owner's sign-off | This stage | [F] G4 rows |

## Files and modules

- `apps/desktop/tests/security/` (S59's suite widened, `fuzz-ipc.ts`, probes), `tools/desk/check-build`, `tools/desk/check-read-only`.
- `tools/security/attack` (suites 14 and 15), `tools/security/targets.yaml` (the desk host), `server/tests/security/`.
- `tools/load/scenarios/desk.py` (the desk loop's users), `tools/load/profiles.yaml` (`mixed-desk`), `tools/analytics-proof/interference` (option `--desk`), `tools/load/desk-export-timing`, `tools/load/server-idle`.
- `docs/test-records/security/outside-test-brief-desktop.md`, `docs/test-records/load/`, `docs/release-records/desktop-acceptance.md`, `tools/checks/desk-acceptance`, `ops/runbooks/release-desktop.md` (the G4 part), `docs/handover.md`, `ops/runbooks/first-deploy.md` (corrections only), `tools/desk/check-separation` with its allow-list.
- Any module a fix touches, named in its commit and in the findings register.

## Database changes

None. Fixes found here that need a table change are made by additive migration in the owning module, recorded with the finding.

## API changes

None. Fixes keep each route's contract unless a finding requires a change, which is recorded in the OpenAPI snapshot and the contract with the finding's ID.

## UI and UX

None new. Fixes to desktop screens keep their stage's screen checklist.

## Security and privacy

- All attacks run against test environments with synthetic data only; the harness refuses live hosts, as in S52.
- Results hold IDs, counts and pass or fail, never a name, number, token or password; the privacy canary scans them.
- Unsigned builds never leave the test computers; release installers are signed and published only from CI, by S59's reviewer rule (PA-49).
- The outside firm works under S52's rules: test environment only, no contact with real members, stop and report a severity 1 at once.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Baseline | S59's suite, Playwright's Electron driver, packaged Windows and Mac builds | Node reachable 0 times; navigation and windows 0 of 20 succeed; inline script and `eval` blocked; 4 of 4 permissions denied |
| Fuses and integrity | `check-build` | 6 of 6 fuses as section 4; integrity on; a modified archive refuses to start |
| Updates | `check-build` with a test key | Wrong key, unsigned and downgrade: 3 of 3 refused |
| IPC fuzz | `fuzz-ipc.ts` | 10,000 per channel: 0 accepted, 0 main-process crashes |
| Secrets | Probes | Canary tokens and key part found 0 times |
| Local data | Probes | 4 of 4 cases unopenable |
| Pinning | Probe | Another key: 0 requests succeed; the spare key: accepted |
| Desk routes | Suites 14 and 15 on `compose` nightly and `hosted-test` | 0 differences from the oracle; 0 leaked values |
| Read-only | `check-read-only` in CI | 0 write paths to record tables |
| Load | `tools/load/run` | The criteria below |
| Export timing | `desk-export-timing` | Under 30 minutes from create to verified |
| Acceptance | `desk-acceptance` | Every row's stage TESTED, or, where this stage delivers it, its own criteria passed; its [A] results recorded |
| Final regression | Every CI workflow on the final commit; the full regression on a restored backup | All green; 0 failed tests |
| Final package | S03's blank-machine job with every process; a link check of `docs/handover.md` | Smoke test passed on every process; 0 dead links |
| Contact sheet | Screenshot matrix (S59) on the final commit | 1 sheet attached to the release; 0 screens or states missing |
| Separation | `check-separation` in CI | 0 changes outside the allow-list; phone suites pass with and without the desk process |
| Desk loop, sized stack | `interference --desk` beside profile `mixed` | Sync's 95th percentile within 10 percent of `mixed` alone and under 1 second; 0 errors |
| Server idle | `tools/load/server-idle` over 25 hours with every desktop closed; in a session, the same 25 hours on an injected clock | 0 desk connections after 6 minutes; refresh asleep after 24 hours; at most 3 digest queries a day |
| Idle traffic | `tools/load/run`, request counts per client | Idle open client at most 1 request an hour, locked client 0, a full download at most its parts + 8 |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A serious finding | Fixed in its owning stage's module with a test that fails first; G4 waits; severity 1 stops desk access to test data until fixed |
| Sync slows past 10 percent with desk load and no standby | OQ-38 answered "standby required"; a standby becomes a G4 row; the desk limits are not loosened |
| Sync slows even with the standby | The desk limits are lowered by configuration and the run repeated; recorded for the owner |
| The statewide export takes over 30 minutes | Chunk size, streams or indexes tuned and re-measured; the criterion is not weakened |
| Certificates do not arrive | Builds stay on test computers; G4 waits on that row |
| The lawyer's view asks for changes | The owning stage's pages and wording change; the row is re-checked |

## Acceptance criteria

- [A] On packaged Windows and Mac builds, the renderer reaches Node 0 times, 0 of 20 navigation and window attempts succeed, inline script and `eval` are blocked by the CSP, and 4 of 4 permission requests are denied.
- [A] `check-build` reads 6 of 6 fuses as desktop-application section 4 sets them, a modified archive refuses to start, and 3 of 3 bad updates (wrong key, unsigned, downgrade) are refused.
- [A] IPC fuzzing sends 10,000 messages per bridge channel with 0 accepted and 0 main-process crashes.
- [A] Canary tokens and the canary key part are found 0 times in renderer storage, a renderer heap snapshot, logs, crash dumps and the clipboard.
- [A] A local dataset cannot be opened with the local secret alone, after the computer is revoked, after the grant ends or after the session ends (4 of 4).
- [A] With an intercepting proxy presenting another key, 0 requests succeed.
- [A] Suites 14 and 15 show 0 differences from the oracle on every desk route for every role, the five special callers and a phone session, 0 named or contact values to profile-only holders, 0 cells under 5 below taluk to `stats`-only holders, 0 numbers of households without contact consent, 0 search terms in URLs or logs, and 100 percent refusal of another person's series.
- [A] `check-read-only` finds 0 desk routes and 0 desk logins able to write submission, ledger, register, version or history tables.
- [A] `desk-acceptance` finds every row's delivering stage TESTED, or, where this stage delivers it, its own criteria passed, and every named [A] criterion with a recorded passing result.
- [X] The outside firm's test of the desktop and the desk routes ends with no serious finding open (severity 1 or 2, or high or critical). Stand-in: suites 14 and 15 and activities 1 to 6. Gate G4.
- [X] On the hosted test environment, S51's full load with this stage's desk loop has 0 errors and sync's 95th percentile within 10 percent of the run without desk load and under 1 second, both with and without the standby (with it only where the host gives one, OQ-38). Stand-in: S51's sized stack with compose `standby`, recorded as provisional. Gate G4.
- [X] A full statewide export of 30 lakh people finishes from create to verified in under 30 minutes on the hosted test environment. Stand-in: `analytics-1l` on the sized stack, scaled and recorded as provisional. Gate G4.
- [X] OQ-38 is answered in OPEN-QUESTIONS from the hosted measurement, and if a standby is required it is a G4 row that has passed. Stand-in: a provisional answer from the sized-stack run. Gate G4.
- [X] The Windows installer's signature and the Mac build's Developer ID signature and notarisation verify on the release candidate. Stand-in: unsigned builds on test computers only. Gate G4.
- [F] The lawyer's written view of desk exports (OQ-37) is recorded, and every change it asks for is made in the owning stage. Gate G4.
- [F] Each named desk user has a grant recorded by an owner, export rights confirmed by a second owner, and 0 grants go to anyone outside the roles OQ-36 allows. Gate G4.
- [F] On one real Windows and one real Mac computer, a named user installs the signed build, signs in, and walks every desktop area once; the results are recorded. Gate G4.
- [F] The release runbook's steps are recorded as done: installers and the update feed published only from CI after a second person's review (while only one technical person is named, that person may approve after the automated guard passes, and writes the reason: PA-49), and links given only to named users. Gate G4.
- [F] The owner signs the G4 checklist with the date. Gate G4.
- [A] `check-separation` finds 0 changed phone files, phone routes or phone-written table columns since the first-release tag outside its allow-list (commits citing a finding, a defect ID or a dependency update; S58's viewer condition in the sign-in module, OQ-36; named plan-amendments rows), and the phone's suites pass with the desk process running and stopped.
- [A] Suites 14 and 15 refuse a `viewer` every named or contact export and the audit on every route (0 successes), and the phone's OTP route answers a viewer-only number exactly as a number that is not invited.
- [X] On the hosted run, each idle open desktop client sends at most 1 request an hour, each locked client 0, and each full download without faults at most its number of parts plus 8. Stand-in: the sized stack, recorded as provisional. Gate G4.
- [F] Two senior administrators who are not technical complete the walkthrough of activity 12b on real Windows computers with only the Help pages, and every stop longer than a minute is fixed or recorded. Gate G4.
- [F] A native Kannada reader approves every desktop string and Help page, and the corrections are made (OQ-16). Gate G4.
- [X] On S51's sized stack, the full load run with `interference --desk` beside it (Q31 to Q38, and Q35 chunks of one statewide export run in a loop, 3 at once) keeps sync's 95th percentile within 10 percent of the run without it and under 1 second, with 0 errors. Stand-in: the local production-like stack with the compose standby. Gate G4.
- [X] On the hosted test environment, with every desktop closed: the desk process holds 0 database connections from 6 minutes after the last desk request, the summary refresh makes 0 ledger reads and 0 cell writes after 24 hours with no desk request, and the owners' digest makes at most 3 desk queries a day (25 hours sampled every minute). Stand-in: an idle run of the same 25 hours on an injected clock on the sized stack, recorded as provisional (PA-49). Gate G4.
- [A] Every CI workflow, including the restore drill, the register rebuild, attack suites 1 to 13 and the upgrade matrix, passes on the final commit, with a link to each run recorded (0 red, 0 skipped).
- [A] The final package (PA-50): from an empty stack, `first-deploy.md` and `provision` deploy every process and the smoke test passes; a backup is restored with the desk tables and the full regression passes; and `docs/handover.md` links the deployment procedure, the accounts and secrets and who holds them, the administrator and user guides, the known limitations, what still needs a technical person, every open FIELD-VERIFICATION row by gate and the start guide, with 0 dead links.
- [X] On live, the desk process runs, the summaries are switched on and the smoke test passed. Stand-in: the blank-machine deployment of the final-package criterion (PA-50). Gate G4.
- [A] The desktop screenshot matrix is re-run on the final commit, and one contact sheet with every screen and state, Kannada beside English, is attached to the release (0 missing; PA-52).
- [F] The owner looks through the desktop contact sheet and records what must change. Gate G4.

## Completion conditions

- The load summaries, hardware and the export timing are in `docs/test-records/load/`.
- The findings register lists every desktop finding with its state.

## Documentation updates

- `docs/OPEN-QUESTIONS.md`: OQ-38 answered; `docs/FIELD-VERIFICATION.md`: the G4 lines and this stage's [F] and [X] rows.
- `docs/architecture/desktop-data-access.md` section 6 and `desktop-application.md` section 4: the measured results and any change found.
- `.claude/rules/tests-ci.md`: the desktop security suite and `desk-acceptance`. `docs/release-records/desktop-acceptance.md` (new). `docs/handover.md`: completed.

## Handoff

- **The owners** receive the desktop for the named users, the signed checklist and the evidence. Later desk work (desk review tools, invitations from a list) needs its own amendment.
- Stand-ins left until G4: the hosted runs, certificates, the outside test, the lawyer's view and named users.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-38 | Default adopted; answered here from the hosted measurement |
| OQ-37 | Input with stand-in before G4: the lawyer's view of desk exports |
| D14 | Input with stand-in: the sized stack until the hosted test environment and its standby exist |
| OQ-36 | Resolved 2026-12-21: the desk-only `viewer` role; suites 14 and 15 attack it |
| OQ-16 | Input with stand-in: desktop Kannada wording until the native reader's review |
| D6 | Input with stand-in: named owners and desk users |

## Master plan sections implemented

- Part 16: test 9 (the outside security test repeated for the desktop application); the severity table.
- Part 22: keeping it fast without touching the phones; who gets in; downloads' controls as amended. ROADMAP gate G4. PA-40; PA-41; ADR-0044; ADR-0048.

## Progress notes

- [ ] 1 Desktop security suite
- [ ] 2 Packaged-build checks
- [ ] 3 IPC fuzzing
- [ ] 4 Secrets probes
- [ ] 5 Local data probes
- [ ] 6 Pinning probe
- [ ] 7 Desk attack suites
- [ ] 8 Read-only proof
- [ ] 9 Outside test brief and fixes
- [ ] 10 Hosted load run
- [ ] 11 Statewide export timing
- [ ] 12 OQ-38 recorded
- [ ] 12a Separation proof
- [ ] 12b Walkthrough and Kannada review
- [ ] 13 Release candidate and runbook
- [ ] 14 Desktop acceptance record and G4 lines
- [ ] 15 Final regression, contact sheet and handover package
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-50, PA-52): unattended wording, idle stand-in, allow-list, final package, contact sheet.
- 2026-12-21, planning session, no code: the desk loop that S51 carried (its `interference --desk` run of Q31 to Q38 and Q35 chunks) moved here with its limits, so S51 is again phone-only; the server's idle cost is proved on the hosted run (0 desk connections, refresh asleep, at most 3 digest queries a day). Two test rows and two criteria appended.
- 2026-12-21, planning revalidation (owner's message of 18:44). Added the separation proof, the idle and download traffic measures, the walkthrough by people who are not technical, the native Kannada review, the `viewer` attacks and the start guide, with tests and criteria. Corrected the acceptance table's local-data row to 4 of 4, matching its criterion. The load criterion's "with and without the standby" now adds "with it only where the host gives one": whether a standby exists is reserved to the owner (OQ-38), and a run on a standby that does not exist cannot be made. No code exists.
