# S54. Android release readiness and the go-live checklist

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One Android release candidate, visible version 1.0.0, has been taken through the whole release gate on the stand-in, and its gate record shows every line with its evidence. Everything Google Play needs is ready in the repository under a placeholder name: listing text in Kannada and English, pictures made from the screenshot matrix with synthetic families, the content-rating and data-safety answers, the reviewer's access note, and a privacy-policy page served by the census server. The minimum-version setting has been used on the candidate end to end. A smoke test runs after every live deployment. The go-live checklist of Part 19 is a document in which every line is classed and points to its evidence, and a check says which lines are still open. The Phase 5 acceptance record is complete. The wave plan, the wave check and the protocol for the second usability round are written. The store submission, the signing of the checklist and the opening of wave 1 are steps for people at gate G2.

**Why.** Part 18, Stage 5 implements "the store listing and public release on Google Play" and delivers "the production release for Android, and a signed go-live checklist". Part 19 sets the listing rules (the organisation named, its privacy policy, the community's own count for invited members, no government emblem or wording), the go-live checklist and the waves. Part 16 test 11 runs usability with real members twice; the second round comes before opening (UX-13, TRB-23). Part 21 failure 18: an honest listing, the demonstration sign-in, a privacy policy and early submission prevent a rejection. REL-11 split engineering readiness (this stage) from the submission (gate G2); TRB-09(e) asks for the privacy-policy page and a smoke test after each deployment.

Requirement codes delivered here: OP4 (production deployment readiness; monitoring is S45, the documents S46).

## Scope

**In scope.**

- The release candidate `v1.0.0-b<N>` cut by S29's pipeline with every feature of Phases 1 to 5, and the full release gate run on it on the stand-in, recorded by `tools/release/gate-record`.
- The minimum-version setting used on the candidate through `ops/release/app-versions` (S29), with old builds still uploading.
- The Play listing material in `store/android/`, its pictures from the screenshot matrix, and `tools/store/check-listing`.
- The privacy-policy page `GET /privacy` (class `public`), in both languages, from the member privacy notice of S25 and the family consent notice.
- The reviewer's access note, using S31's demonstration sign-in.
- The smoke test after every live deployment: release checks added to `ops/smoke`, run by the deploy script.
- `docs/go-live-checklist.md` and `tools/release/golive-check`. The Phase 5 acceptance record completed.
- `docs/launch/waves.md` and `ops/launch/wave-check`. The second usability round's protocol.
- `ops/runbooks/store-release-android.md`. Fixes found by this stage's runs.

**Out of scope.**

- Uploading to Play, the production track and its staged roll-out, signing the checklist, opening wave 1: people at G2 ([X] and [F] rows here).
- The pipeline, signing and archive: S29. The demonstration sign-in itself: S31. The upgrade matrix and the way back from a bad build: S53. Load: S51. Security tests: S52. Procedures and the support process: S46. Training material: S50.
- The App Store listing and submission, iPhone verification, and the complete release holding S55 and S56: [S57](S57-iphone-complete-release-acceptance.md).
- A closing date and retention: D15 and C01. Any server switch that opens an area: not in the plan; a wave opens through invitations made by leaders.

## Dependencies and inputs

**Earlier stages.**

- [S51](S51-load-performance-testing.md): the load results, `ops/sizing.md` and `load-test-hosted.md`; the go-live lines "load targets met" and "a full rebuild within 4 hours".
- [S52](S52-security-testing-hardening.md): the findings register and the outside firm's row; the APK scan on the candidate; the go-live line "no serious security finding open".
- [S53](S53-update-rehearsal-upgrade-device-protocol.md): the candidate that passed the upgrade matrix (the matrix as a gate step), the record of the way back from a bad build, the device results, and `docs/test-records/phase-5/acceptance.md` begun.

Reached through those (TESTED before this stage starts): S29 (`cut`, the release job, `assert-build`, the archive, `preflight`, `app-versions`, `docs/release-checklist.md`, `release-app.md`, the Update screen's available mode); S31 (demonstration members, `ops/smoke`, `pilot-preflight`, `pilot-build.md`); S46 (the procedures, the support process, roles and duties, `docs/handover.md`, `check-runbooks`); S50 (training material and the trial protocol); S44 (`migration_rehearsal`, `restore_point`, the drills); S45 (monitoring); S47 (the request-route rehearsal); S49 (the export in the offline copy); S43 (the Phase 4 record, `tools/checks/phase-codes`); S30 (`check-field-verification`); S25 (the privacy notice text); S24 (the pattern of `GET /join`); S21 (`usability-trial.md`, the screenshot matrix at three window sizes); S17 and S18 (the minimum build in the check-in; Update required).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| Google Play organisation account, the app created under the permanent ID (D2, OQ-22) | The release job's artefacts; the listing proven by `check-listing` | G2 |
| The app's name, icon and store wording (D17) | S04's placeholder name and icon; `--gate g2` refuses them | G2 |
| The lawyer's review and the final notice (D3) | The privacy page built from S25's placeholder notice, marked "awaiting legal review" | G2 (D3 is also a G1 input) |
| The organisation's website, contact address and support number | Placeholders flagged in `store/android/contact.json` | G2 |
| Hosted live environment (D14) | The compose stack `live-standin` of S31 | G2 |
| Five to eight older members and a facilitator for the second round | The protocol, ready to run | G2 |
| Owners to sign; the committee's choice of first districts and the order of taluks (D6, D8) | The checklist and wave plan with those lines open | G2 |
| A provisional closing date (D15) | The checklist line left open | G2 (provisional); G3 (decided) |
| A place to sync named for each taluk of the first wave (committee; IN-G2-10) | The checklist line left open | G2 |
| The pilot's lessons: its support log and wave 0 (S32, a field stage that is not a dependency) | The second round follows S21's protocol alone; the wave plan starts from Part 19 | G2 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 2 to 6. [test-strategy.md](../architecture/test-strategy.md) sections 2, 5 and 6. [security.md](../architecture/security.md) sections 5 and 7.
- [screen-map.md](../architecture/screen-map.md): Update available or required. [design-system.md](../architecture/design-system.md) section 10 (the matrix the pictures come from).
- ADR-0029, ADR-0030, ADR-0018. Rules: `.claude/rules/ops.md`, `tests-ci.md`, `privacy-and-data.md`, `server-api.md`, `planning-docs.md`.
- Master plan Part 18 (Stage 5), Part 19 (all), Part 16 (test 11, the release gate), Part 20 (documents handed over), Part 21 (failure 18; the store-account risks).

## Implementation activities

1. **Candidate.** `tools/release/cut` makes `v1.0.0-b<N>` in the production variant; S29's release job runs in full on it, then S53's matrix and S52's candidate checks. The session checks the stores' current minimum target level here too; if the pinned SDK no longer meets it, the SDK upgrade is done here with S21's upgrade test ([ADR-0028](../decisions/0028-toolchain-versions-and-the-upgrade-rule.md); PA-51).
2. **Gate record.** `tools/release/gate-record --tag <tag>` reads the lines of `docs/release-checklist.md` and finds, for each automated line, the passing CI run that proves it: the release job, the upgrade matrix and chain (S53), the replay of every archived build, a `migration_rehearsal` row for every migration added since the pilot build (S44), a `restore_point` row, the build checks and sizes, the smoke test. It writes `docs/release-records/v1.0.0-android.md` and fails when an automated line has no passing run. A person's unfilled line (roll-out plan with its watchers, the way back and who decides, timing, the reviewer) prints "OPEN, person" and passes at candidate level; only `--gate g2` fails on it (PA-49). People fill their lines by role. The reviewer line: while only one technical person is named, that person may approve after the automated guard passes, and writes the reason (PA-49).
3. **Minimum version in use.** `tools/release/minimum-rehearsal` on the stand-in: `app-versions set` gives Android production a latest and a minimum equal to the candidate; an emulator holding the pilot build with 5 waiting records and 1 draft checks in; then the minimum returns to the pilot build. The release checklist gains the line: raising the minimum is recorded with its reason, and it never blocks upload (Part 8).
4. **Privacy page.** `GET /privacy` renders `data/reference/legal/privacy-policy.kn.md` and `.en.md`, Kannada first, with S24's page rules: no script, form, cookie or outside resource. Content: who runs the count (placeholder organisation), what is kept about families and members and why, that data stays in India, who sees it by role, how a family asks to correct or erase (S39), how a member asks to leave (S27), how long data is kept (left to D15, said plainly), a contact. Version and date shown; the "awaiting legal review" line stays until the D3 row is recorded.
5. **Listing material** in `store/android/`: `listing.kn.json` and `listing.en.json` (title, short description, full description); `content-rating.md`; `data-safety.md` (what is collected and why, encrypted in transit, nothing sold or shared for advertising, how deletion is asked); `app-access.md` (the three reserved numbers from `data/reference/demo/demo-members.json` and the code named only by its secret name `DEMO_FIXED_CODE`, given to the reviewer in the console); `contact.json`; `target-audience.md` (adults only). The full description says that this is the community's own count, for invited members, names the organisation, and names no government body.
6. **Pictures.** `tools/store/screenshots` takes images from the screenshot matrix (Light theme, Normal size, both languages, the phone and tablet window sizes of S21) of Home, Add household, Review, Saved, My entries, Inbox and the taluk card, all from synthetic fixtures, and writes `store/android/pictures.json` with source screen, size, language and fixture. The feature graphic and icon come from S04's placeholders.
7. **Listing check.** `tools/store/check-listing`: Play's length limits (engineering default from Play's published limits: title 30, short description 80, full description 4,000 characters; the runbook re-checks them at upload); both languages present; the organisation named; the invited-members sentence present; none of the refused words in `store/refused-words.txt` (government, govt, official, Census of India, ಸರ್ಕಾರ, ಅಧಿಕೃತ and like words); no picture outside `pictures.json` or S04's placeholders; no run of ten digits. With `--gate g2` it also refuses the placeholder name and icon, placeholder contacts and the legal-review mark.
8. **Smoke after deployment.** `ops/smoke --env live` gains read-only release checks: the readiness answer names the deployed image digest; `GET /privacy` and `GET /join` answer with no script; the Android production latest and minimum equal the values `app-versions` set. S03's deploy script runs the smoke test after every live deployment and restores the previous digest when it fails. On test it signs in with the demonstration number as S31 built.
9. **Go-live checklist.** `docs/go-live-checklist.md` holds the table under Tests, one row per line, each with its class, its evidence (a stage criterion or a FIELD-VERIFICATION row ID) and the role that signs, then a signature block for at least two owners. `tools/release/golive-check` reads it with `docs/FIELD-VERIFICATION.md`, prints each line as met or open, fails in CI when a pointer leads nowhere, and with `--gate g2` exits non-zero while any line is open.
10. **Phase 5 record.** Complete `docs/test-records/phase-5/acceptance.md`: every Part 18, Stage 5 item in S46's carried-by table, now with its class and the criterion that proves it; then `tools/checks/phase-codes --phase 5` for OP1, OP3 and OP4.
11. **Waves.** `docs/launch/waves.md`: waves 0 to 3 of Part 19, what opens each, who decides, and where the committee records the districts and the order of taluks (D8). The plan sets no field work from 9 to 28 February 2027, while the national census counts (Part 17), and names each taluk's place to sync beside its line (Part 8). `ops/launch/wave-check --since <date> --backlog-days <n>` reads 14 nights of reconciliation and chain results (S17), as Part 19's wave rule asks (there is no phones-not-seen count: PA-29); the support backlog comes from the support log as the argument; it prints met or not met with the failing night, numbers only, and writes 1 audit entry `launch.wave_checked`.
12. **Second usability round.** `docs/test-records/phase-5/usability-round-2.md` from S21's `usability-trial.md`: five to eight older members not in round one, the candidate as a preview build against test, in Kannada, synthetic family cards; tasks: sign in, enrol a family of five, find unsent records, sync, open Help, discard a draft; times, mistakes and problems with a severity; compared with round one and with the pilot's support log (S32).
13. **Runbook** `ops/runbooks/store-release-android.md`, parts: A inputs present (D2, D17, D3; OQ-22 settled at G1); B listing, pictures and privacy address entered; C content rating, data safety, target audience; D the access note for the reviewer; E production release in the order of Part 19, by Play's staged roll-out at 10, 50 and 100 percent with S29's stop conditions and halt; F after 100 percent, `app-versions set` raises the latest build, and the direct APK route is checked (S29 part D); G rejection or removal: record the reason, fix and resubmit or appeal. Submit as soon as the listing is ready (Part 21).
14. **Fixes and documents.** Each finding rated by severity and fixed on a new candidate; the documents under Documentation updates.

## Files and modules

- `tools/release/` (`gate-record`, `minimum-rehearsal`, `golive-check`), `tools/store/` (`screenshots`, `check-listing`), `ops/launch/wave-check`, `ops/smoke/` (release checks), the deploy script of S03.
- `server/app/modules/legal/` (the page route and renderer), `data/reference/legal/privacy-policy.kn.md`, `.en.md`, `data/reference/permissions/routes.yaml`, `data/reference/audit/actions.yaml`, `server/tests/legal/`.
- `store/android/` (listing files, `pictures.json`, `contact.json`), `store/refused-words.txt`.
- `docs/release-checklist.md`, `docs/release-records/v1.0.0-android.md`, `docs/go-live-checklist.md`, `docs/launch/waves.md`, `docs/test-records/phase-5/` (`acceptance.md`, `usability-round-2.md`), `ops/runbooks/store-release-android.md`, `.github/workflows/release.yml` (gate record step).

## Database changes

None. No table or column changes; the `config` keys of S29 hold the latest and minimum builds. The audit catalogue gains `launch.wave_checked` (actor type "named technical person"; counts only). Phone: none; the phone schema version is unchanged.

## API changes

| Route | Class | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `GET /privacy` | `public` | none; any query string is ignored | HTML page, Kannada then English, with version and date; short cache time | none | A read; no audit |

In the route registry, `routes.yaml` and the OpenAPI snapshot; the generated permission cases give every caller and special caller the same page. `ops/launch/wave-check`, `gate-record`, `golive-check` and `minimum-rehearsal` are commands, not routes.

## UI and UX

No app screen is added or changed. Update required (S18) and the Update screen's available mode (S29) are used on the candidate, not changed. Store pictures come from the screenshot matrix. A fix that touches a screen runs that screen's checklist of design-system section 10 again.

## Security and privacy

- Listing text, pictures, the access note and the usability round use synthetic data only. The demonstration code is named by its secret, never written in the repository or a picture, and reaches the reviewer only through the console.
- The privacy page holds no script, cookie, form, outside resource or person's number. It says data is kept in India and never sold.
- No government emblem, name or wording in any store material (Part 19); `check-listing` enforces it.
- `--gate g2` refuses a placeholder name, contact, legal mark, or a CI signing key, so a stand-in cannot reach the store.
- The gate record, the checklist and the wave check hold role words, IDs and counts, never a credential or a real name. Usability notes carry participant numbers only.
- The smoke test on live is read-only and changes no row.

## Tests

**The go-live checklist.**

| # | Line | Class | Evidence |
| --- | --- | --- | --- |
| 1 | Stage 5 accepted, with no serious security finding open (Part 19) | [A], [F] | Phase 5 record (activity 10); S52's register and the firm's row |
| 2 | The lawyer's review received and the notice final | [F] | S46's lawyer row; D3; privacy page without the review mark |
| 3 | At least two owners, the super admins and the data team named, trained and signed to the no-misuse rule | [F] | D6; S46's owners' row |
| 4 | Backups running, a restore drill passed, the second technical person proven | [A], [X], [F] | S44 drill criteria and hosted rows; S44's second-person row; S49's export in the offline copy |
| 5 | The store listing live in the agreed account | [X] | This stage's Play rows |
| 6 | The second OTP route working | [X] | S24; S31 part H |
| 7 | Support lines staffed, trainers ready, slips and notices printed | [F] | S46's support row; S50's trial and videos; printing |
| 17 | A place to sync named for each taluk of the first wave (Part 8) | [F] | FIELD-VERIFICATION IN-G2-10; S50's picture guide and sanchalaka outline carry it |
| 8 | The order of waves agreed, and a provisional closing date set | [F] | `waves.md`; D8; D15 |
| 9 | Load targets met; a full rebuild within 4 hours; live sized from the pilot's peak | [A], [X], [F] | S51 |
| 10 | Monitoring and alerts on for live | [A], [X] | S45 |
| 11 | The request route rehearsed | [A] | S47 |
| 12 | A fixed build with a higher number installed over a bad one with nothing lost (PA-46 replaces the staged update rolled back); upgrades from every build | [A], [F] | S53 |
| 13 | Phase 4 accepted, and the committee's own people reviewed the pilot data | [A], [F] | S43 |
| 14 | The candidate's release-gate record complete | [A] | Activity 2 |
| 15 | The second usability round done; its severity 1 and 2 problems fixed | [F] | This stage |
| 16 | Gate G1 signed and the pilot accepted | [F] | S32 |

| Test | Level and tool | Expected |
| --- | --- | --- |
| Release job and candidate checks | CI on the tag | Every artefact; checks pass; sizes recorded |
| Gate record | Script tests, CI | Complete on the candidate; 3 planted gaps caught; a blank person's line reads OPEN and fails only with `--gate g2` |
| Minimum version | Emulator, stand-in | As the criterion |
| Privacy page | Interface, generated permission cases | 200, no script, both languages, same for every caller |
| Listing | `check-listing`, 6 planted bad listings | Each caught; the real listing passes |
| Pictures | Script over `pictures.json` | Every picture listed, synthetic, both languages, two sizes |
| Smoke after deploy | Deploy on `live-standin` | Runs by itself; a broken page restores the previous digest |
| Checklists | `golive-check`, `phase-codes` | 0 dangling pointers; open lines named |
| Wave check | Interface, fixture `waves-14` (14 synthetic nights) | Met, then not met for each planted fault |
| Canary | S30's canary over every output here | 0 hits |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| Play rejects or later removes the app | Record the reason in the runbook's part G; fix and resubmit, or appeal. Members who have the app keep working and uploading (Part 21, failure 18). |
| A gate line fails on the candidate | No release. The fix is rated, a new candidate is cut, and the whole gate runs again. |
| A bad build reaches a share of members | Halt the staged roll-out; release a fixed build with a higher number (S29). Records are never rolled back. |
| The minimum is raised by mistake | Collection stops on older builds but upload goes on; `app-versions set` lowers it again with an audit entry. |
| The privacy page is down after a deployment | The smoke test fails and the previous image returns. |
| A checklist line cannot be met by the planned date | The line stays open; only the owners move the date. A line is never ticked without its evidence. |
| The support backlog exceeds a day | `wave-check` says not met; the next wave waits (Part 19). |
| The Apple account is not ready | Android opens on its date; iPhone follows in S57 (Part 19, D8). |
| The second round finds a severity 1 or 2 problem | Fixed and checked again before G2. |

## Acceptance criteria

- [A] The candidate passes S29's release job, or fails only on the three G1 inputs (receipt keys, API pins, the place list) and is archived as not publishable (PA-49): every artefact, `assert-build`, a download size of at most 40 MB for each ARM target, install and smoke on the emulator and the iPhone simulator.
- [A] `gate-record` writes the candidate's record with every automated line of the release checklist backed by a passing run (0 automated lines without evidence), each person's unfilled line reading "OPEN, person" (PA-49), naming the count of builds in the upgrade matrix and a `migration_rehearsal` row for each migration added since the pilot build.
- [A] `gate-record` fails on each of 3 planted gaps: a missing run, a failed run, a migration without a rehearsal row (3 of 3). A blank person's line passes at candidate level and fails with `--gate g2` (2 of 2; PA-49).
- [A] With the minimum raised to the candidate, the pilot-build emulator shows Update required with Add household disabled, uploads 5 of 5 waiting records as Received, and resumes and saves its draft; with the minimum lowered Add household returns; `app-versions` wrote 2 audit entries.
- [A] `GET /privacy` answers 200 with both languages, Kannada first, 0 scripts, forms, cookies or ten-digit runs, byte-identical for any query string and for every caller; it is in the registry, `routes.yaml` and the OpenAPI snapshot.
- [A] `check-listing` passes the listing in both languages and fails each of 6 planted bad listings (over-long title, missing language, government word, unlisted picture, ten-digit number, missing invited-members sentence).
- [A] With `--gate g2`, the checks refuse the placeholder name, the placeholder icon, a placeholder contact, the legal-review mark and a CI signing key (5 of 5), and pass a complete fixture.
- [A] Every store picture is in `pictures.json` with a synthetic fixture; at least 4 per language for the phone size and 4 for the tablet size.
- [A] A deployment on `live-standin` runs the smoke test by itself and passes the release checks; with the privacy page broken the deploy restores the previous digest (1 of 1); the live smoke leaves every table's row count unchanged.
- [A] `docs/go-live-checklist.md` holds all 8 lines of Part 19 and the 9 added lines of the table under Tests (17 of 17), with every go-live line promised by S43 to S53 placed in one of them, each with a class, an evidence pointer and a signer role; `golive-check` finds 0 dangling pointers and, with `--gate g2`, exits non-zero while any line is open and zero on an all-met fixture.
- [A] The Phase 5 record places every Part 18, Stage 5 item with its class and criterion (0 unplaced), and `phase-codes --phase 5` finds OP1, OP3 and OP4 each with a delivering stage TESTED or, where this stage delivers it (OP4), its own criteria have passed (PA-49).
- [A] `wave-check` on `waves-14` says met; it says not met for one unbalanced night (naming it), a broken chain, and a backlog over 1 day (3 of 3); each run writes 1 audit entry with 0 names.
- [A] `store-release-android.md` and the usability protocol pass `check-runbooks`' link and command checks, and the canary finds 0 marked values in every output of this stage.
- [X] The listing, pictures, content rating, data safety, target audience and access note are entered under the organisation's Play account and the app passes Play's review for production. Stand-in: `check-listing`. Runbook parts B to D. Gate G2.
- [X] The candidate goes to production by staged roll-out at 10, 50 and 100 percent with the stop conditions watched, and the latest build is raised only at 100. Stand-in: S29's and S53's rehearsals. Runbook part E. Gate G2.
- [X] A person already let in whose Google account is not on the closed track's tester list (a committee reviewer) installs the app from the production listing on Google Play in India and signs in by their invitation. Stand-in: the emulator install. Gate G2.
- [X] On the hosted live environment in India the release deployment passes the smoke test after deployment, and the listing's privacy address opens the page. Stand-in: `live-standin`. Gate G2.
- [F] The second usability round: five to eight older members, after one demonstration, enrol a family of five with a median under 10 minutes; every problem is rated, and those rated 1 or 2 are fixed and checked again before G2.
- [F] A native reader checks the listing and the privacy page in Kannada, and an owner confirms that the listing names the organisation and carries no government wording (D17).
- [F] The committee decides to open the first districts and records the order of taluks in `waves.md` (D8).
- [F] At least two owners sign the go-live checklist with every line met and dated. Gate G2.

## Completion conditions

- The Phase 5 record and the go-live checklist are complete in the repository; every [F] and [X] row of this stage is in FIELD-VERIFICATION with its gate.
- No severity 1 or 2 finding is open on the candidate; the candidate's tag is the one S57 starts from.
- Nothing in any document says that the app is on Play or that the checklist is signed until a person records it.

## Documentation updates

- `docs/release-checklist.md` (the minimum-version line; the gate record step). `docs/release-records/v1.0.0-android.md`. `docs/go-live-checklist.md`, `docs/launch/waves.md` (new).
- OpenAPI snapshot and `routes.yaml` (`GET /privacy`). [security.md](../architecture/security.md) section 6: the privacy page joins the examples of the `public` class. `docs/data-dictionary.md`: no table change; the audit action listed. `ops/runbooks/store-release-android.md` (new); `release-app.md` links to it.
- `docs/handover.md`: this stage adds its links (the release checklist, the go-live checklist, the wave plan, the privacy page and `store-release-android.md`; PA-50). `.claude/rules/ops.md`: the gate record, the listing check and the smoke after deployment.
- `docs/FIELD-VERIFICATION.md`: this stage's [X] and [F] rows and the G2 checklist lines. `docs/test-records/phase-5/`.

## Handoff

- **S57** receives the candidate's tag and gate record, `gate-record`, the listing check and the privacy page for the App Store, the runbook's form for the iPhone runbook, and the go-live checklist, to which it adds the G3 lines.
- **C01** reads `waves.md` and the closing-date line. **M01** reuses the gate record.
- People receive: the runbook to upload, the protocol to run, the checklist to sign, the wave plan to fill.
- Stand-ins left: placeholder name, icon and contacts (D17, G2); the privacy page awaiting legal review (D3); `live-standin` (D14, G2); the Play account (D2, G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D17 | Input with stand-in: placeholder name, icon and store wording; owner decision before gate G2 |
| D2 | Input with stand-in: the Play organisation account; the release job's artefacts until then |
| D3 | Input with stand-in: the privacy page marked awaiting legal review; needed for G2's checklist line 2 |
| D6 | Input with stand-in: owners who sign; role words until then |
| D8 | Default adopted: first districts on Android at G2, the whole state with the complete release at G3 |
| D14 | Input with stand-in: hosted live; `live-standin` until G2 |
| D15 | Owner decision before gate G3; a provisional closing date is a checklist line at G2 |
| OQ-22 | Owner decision before gate G1: the permanent application ID, used from the pilot build of S31 on |
| OQ-16 | Input with stand-in: Kannada listing and page awaiting a native reader before G2 |

## Master plan sections implemented

- Part 18, Stage 5: Implements "the store listing and public release on Google Play" and OP4; Delivers "the production release for Android, and a signed go-live checklist"; Before moving on (the committee's decision and the order of taluks).
- Part 19: store accounts and listing rules; reviewers get the demonstration sign-in; releases; support (via S46); opening in waves; the go-live checklist. Part 16: test 11 (the second round) and the release gate.
- Part 3: OP4 (production deployment in India). Part 20: documents handed over. Part 21: failure 18; the store-account risk. Part 8: a minimum version for new collection only; "a sync point" named for each taluk of the first wave (checklist line 17). Part 17: no field work from 9 to 28 February 2027.

## Progress notes

- [ ] 1 Candidate; 2 gate record; 3 minimum version in use; 4 privacy page
- [ ] 5 listing material; 6 pictures; 7 listing check; 8 smoke after deployment
- [ ] 9 go-live checklist; 10 Phase 5 record; 11 waves; 12 second usability round; 13 runbook; 14 fixes and documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49, PA-50, PA-51): people's lines read OPEN until gate G2; store target level checked. Criteria 1, 2, 3 and 11 rewritten in place.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): no update rehearsal or publish guard; fixed build is the way back.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: `wave-check` no longer reads a phones-not-seen count, which PA-29 drops; Part 19's wave rule never needed it.
