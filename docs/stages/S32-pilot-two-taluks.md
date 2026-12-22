# S32. Pilot in two taluks, and its fixes

Phase 3: People, roles and access, then the pilot (master plan Stage 3 and the pilot). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists. Field stage: people run the pilot; engineering does the fixes.

It starts when gate G1 opens (roadmap, "Release gates"), not when a session is free: it is never READY before the owner has signed G1, whatever the state of S31. Until G1 is signed a session changes nothing here, leaves S32 PLANNED and takes the next stage (PA-48). No later stage depends on it: Phase 4 proceeds while the pilot runs. Its own results are rows under gate G2 in `docs/FIELD-VERIFICATION.md`, because the Android opening needs the pilot accepted.

## Goal and why it is needed

**Goal.** Twenty to forty real members in two taluks, one with poor network and one urban, collect real households for one to two weeks on the pilot build, with a debrief every day. The technical team checks the system every morning, rates every problem by severity, fixes severity 1 and 2 problems during the pilot, and records the result of each acceptance check. The pilot ends with a written report, a list of the phones members really carry, and the form's last wording changes agreed.

**Why.** "Field problems are found before more is built on top" (Part 17). Part 16, test 14, asks for the whole system to be proven in villages: 500 to 1,500 households. This is the first time real family data enters the system, so everything gate G1 asks for must be true first.

Requirement codes delivered here: none; verifies in the field the codes of Phases 1 to 3 (Part 16, tests 14 and 15).

## Scope

**In scope: what people do.**

- The committee names two taluks (one with poor network, one urban), their leaders and 20 to 40 members, and the trainers.
- Trainers train the members as Part 19 sets out: 90 minutes, install, sign in, enrol two practice families in practice mode, sync, what to do if the phone is lost, and the three rules (sync every evening, keep the paper tally, never share your sign-in).
- Owners and leaders invite the pilot members through the app itself. Nobody is entered by script.
- Members collect for 7 to 14 days. Each keeps a paper tally and leaves a slip with each counted household.
- A debrief is held every day. Trainers keep a support log: who needed help, with what, and who gave it.
- The person families phone records any request for correction or erasure on the interim form (S30).

**In scope: what engineering does.**

- A check every morning of the pilot, with `ops/daily-check` and `ops/diagnostics/report` (S30).
- A severity for every problem, a fix for severity 1 and 2 problems, and a regression run for every fix.
- The measures behind each acceptance check, taken without reading any family's details.
- The agreed wording changes to the form, published as a new form version.
- The pilot report and the phone list.

**Out of scope.**

- New features, and anything the pilot did not find. Phase 4 work continues in its own stages.
- Duplicate review, held-record review, corrections, withdrawals and erasure in the app: S37, S38, S39. During the pilot a held record waits on the read-only held list (S27), and a family's request follows the interim page of S30.
- Reviewing the pilot data in the app by the committee's own people: an [F] row of S43, for gate G2.
- The engineering duplicate test: it uses a synthetic set shaped like pilot data (PA-15), never the pilot's records.
- The pilot build and its upload: [S31](S31-demo-sign-in-phase3-pilot-build.md).

## Dependencies and inputs

**Earlier stages.**

- [S31](S31-demo-sign-in-phase3-pilot-build.md): the archived pilot build, `ops/runbooks/pilot-build.md`, the Phase 3 acceptance record, the rehearsal tool.

Reached through S31 (not extra dependencies): `ops/daily-check`, `ops/diagnostics/report`, the breach page draft and the families' request page (S30); the release job and the release gate (S29); practice mode (S20); the read-only held list and the lifecycle actions (S27); reconciliation and check-ins (S17); the upgrade test (S21).

**Inputs and stand-ins.** Every input here is people's work. None has an engineering stand-in, because the pilot is the real thing; the rehearsal on synthetic data in S31 is what engineering can prove beforehand. All are input rows under gate G1 in `docs/FIELD-VERIFICATION.md`; this stage's own criteria are rows under G2.

| Input | Who | Until it arrives |
| --- | --- | --- |
| Gate G1 open: S01 to S31 TESTED, and every row under G1 in FIELD-VERIFICATION passed (rows an earlier stage placed under G2 or G3, such as iPhone checks, wait for those gates) | A person, with the technical team | The pilot does not start |
| Hosted test and live environments provisioned by `first-deploy.md` (D14) | Avi | The pilot does not start |
| The body that owns the data and the store account; the closed track (D2); the permanent application ID (OQ-22) | Committee, the owner | The pilot does not start |
| The lawyer's written view on consent, children and the notice (D3) | Committee | The pilot does not start |
| The final form content, the 26 names, the ration card wording (D4) | Committee | Form version 1 with placeholder names is not used with real families |
| Real hobli, village and ward lists for the two taluks at least, loaded by `tools/load-places` (D5) | Avi, then the committee | The pilot does not start |
| A native reader's check of the Kannada collection flow and the place names (OQ-16) | Not yet named | The pilot does not start |
| Named owners, super admins and data team; the no-misuse rule signed (D6) | Committee | The pilot does not start |
| SMS sender registered; the second OTP route working | Avi | The pilot does not start |
| Pilot taluks, leaders, members and trainers; slips or stickers; paper tallies; a named place to sync in each pilot taluk, such as a taluk meeting or a sangha office with Wi-Fi (Part 8, "a sync point") | Committee | The pilot does not start |
| Pilot dates clear of the national census field period: no field work from 9 to 28 February 2027 (Part 17; Part 21, "confusion with the national census") | Committee, the owner | The pilot is not held in those weeks |
| The technical person who runs the morning check, named for the pilot | Committee, with the owner | The pilot does not start |
| A reference phone | Avi | Timings are taken from members' phones only |
| The owner's sign-off of gate G1 | The owner | The pilot does not start |

## Read first

- Master plan Part 18 (the pilot), Part 16 (test 14, test 15, severity), Part 19 (training, support, wave 0), Part 9 (notice, consent, breach plan).
- [test-strategy.md](../architecture/test-strategy.md) sections 4 and 5. [release-and-operations.md](../architecture/release-and-operations.md) sections 4, 5 and 8.
- [sync-protocol.md](../architecture/sync-protocol.md) sections 9 to 11. PA-01, PA-13, PA-15.
- `ops/runbooks/pilot-build.md`, `data-breach.md`, `pilot-family-requests.md`, `release-app.md`. Rules: `.claude/rules/tests-ci.md` (severity), `privacy-and-data.md`, `ops.md`.

## Implementation activities

Engineering's part, in order. Each numbered item leaves a dated entry in `docs/pilot/`, with IDs and numbers only.

1. **Before day 1.** Confirm from FIELD-VERIFICATION that every row under G1 has passed and the owner has signed G1. The pilot uses the newest TESTED production build and the finished tools at the time G1 is signed (PA-48), cut with the real G1 inputs. Run the last part of `pilot-build.md`: the first owners exist on live, the pilot members are flagged as the form test group, and the TestFlight date is set if iPhones take part. While pilot iPhones use TestFlight, a fresh build is uploaded to it no more than 80 days after the previous one, until S57's store build replaces it (a TestFlight build stops after 90 days; release-and-operations section 4). Run `ops/smoke --env live`. Confirm that the first nightly copy and its heartbeat arrived.
2. **Every morning.** The technical person named for the pilot runs `ops/daily-check` and writes its eight numbers into `docs/pilot/daily-YYYY-MM-DD.md`: reconciliation and chain results, heartbeats, the age of the off-site copy, sync success, waiting records reported, errors by code and build, phone models with their slowest timings. Add the sign-in numbers for the day: codes requested, codes verified, onboarding completed (counts from audit entries).
3. **Every debrief.** Take the trainers' problems, give each a line in `docs/pilot/problems.md` with a severity (1, 2 or 3), an owner and a state. A family, a member or a village is never named there; a record is given by its ID or household reference.
4. **Severity 1** (a record lost, or data seen by someone who should not see it): stop the release or fix it the same day; tell the owners the same day; start `data-breach.md` if data was seen. **Severity 2** (collection or sync blocked for many members): fix and submit a build within a day; the store's own checking time comes on top. **Severity 3**: the next weekly release.
5. **Each fix.** Every fix to the app, wording included, is a new build with a higher number, through the full release gate with the upgrade test from the pilot build, onto the store's testing track (PA-46, [ADR-0051](../decisions/0051-app-changes-go-through-the-stores.md)). Members are told by the app's own notice and at the debrief. A wrong question, option or place name is corrected from the server as data, with no new build. A server fix goes out by the server's release. After every fix the full automated suite, the fixture replay and the canary run, and the result is recorded against the problem.
6. **A reconciliation that does not balance** is investigated the same day by the technical team (Part 12). The cause, the records concerned (by ID) and the outcome are written down. It is severity 1 until shown otherwise.
7. **Measures.** Take each number under Tests at the end of the first week and at the end of the pilot.
8. **Form wording.** Changes the committee agrees are written into a reviewed file in `data/reference/forms/` and published by the technical team as a new form version (S10), to the test group first. They are the last changes before the freeze is final.
9. **Pilot report**, `docs/pilot/report.md`: each acceptance check with its result and how it was measured; the problem list; the phone list (model, system version, count); the slowest timings; what the pilot changes in later stages.
10. **After the pilot.** The pilot's households are real register rows (wave 0, Part 19) and stay. Record any stage file changed because of a finding, with the finding's number.

## Files and modules

- `docs/pilot/` (daily entries, `problems.md`, `report.md`): numbers, IDs and severities only.
- Any module a pilot fix touches, with its tests. `data/reference/forms/` for agreed wording.
- `docs/FIELD-VERIFICATION.md` (results), `docs/release-records/` (one record per fix release).

## Database changes

None planned. A fix that needs one follows data-model section 9: additive only, rehearsed on a restore target by the steps of `pilot-build.md` part F (S31; S44 automates them later), through the release gate.

## API changes

None planned. A fix may add to a route and never breaks one; the contract check holds.

## UI and UX

None planned. Wording fixes in the app reach the pilot group in a new build on the testing track (PA-46). A screen changed by a fix passes the screen checklist of design-system section 10 again before it is released.

## Security and privacy

- Real family data exists only on live. Nothing from the pilot is copied to a test or development machine, a stage file, an issue or a prompt. The report and the daily entries hold counts and IDs.
- The technical team reads live only through the logged route, with named accounts. A measure is taken by a query that returns a number, never rows.
- The notice is read aloud before the first question and the slip carries the phone number (Part 9). A family that declines has nothing stored.
- Practice families are entered only in practice mode, so no make-believe household reaches the register.
- A lost phone is reported to the leader, who marks it lost (S27); the houses on the paper tally are visited again.
- A breach, or a suspicion of one, follows the breach page from its first fifteen minutes. Owners are told the same day.

## Tests

What is measured, and how. Every measure is a number.

| Measure | How it is taken |
| --- | --- |
| Members, days, households received | Counts from the register and `ops/daily-check` |
| Reconciliation balanced, chain verified, off-site copy made | `reconciliation_run`, `backup_run` and the heartbeats, each night |
| First sign-in without the technical team | The trainers' support log against the count of members who completed onboarding |
| Typical time for a family of five | A trainer times at least 10 enrolments of five-person families in each taluk in the last two days of the first week and takes the middle value. Cross-check: the middle value of save time minus consent time, by a query that returns one number. |
| Phones against the speed limits | S30's daily `timing` events by phone model, against the limits of Part 11. "By a wide margin" is more than double a limit (test-strategy section 4). |
| Nothing lost | Each member's paper tally against the households received and held, and the count still on the phone as its own Home screen shows it at the last debrief (no per-member figure comes from the server: PA-29) |
| Regression after a fix | The full automated suite, the upgrade test from the pilot build with drafts and waiting records, the fixture replay, the canary |

## Failure scenarios

| What goes wrong | What is done |
| --- | --- |
| A record is lost, or data is seen by the wrong person | Severity 1. Release stopped or fixed the same day; owners told; breach page if data was seen. |
| Reconciliation does not balance on a night | Investigated the same day. The check "every night" has failed and is recorded as failed; the pilot's verdict is the owner's. |
| Many members cannot sign in on the first day | The second OTP route; the support lines of Part 19; counted against the nine-in-ten check |
| A member's phone is far too slow or below Android 7 | Recorded by model. The member uses another phone or does not collect. The list feeds S53's device set. |
| A bad build reaches the pilot group | Halt the roll-out and release a fixed build with a higher number (S29). Records, drafts and receipts are untouched. |
| A fix to the app is needed | Released through the full gate; pilot phones update over the existing install. No member is ever asked to uninstall. |
| A member's phone is lost with unsent records | Marked lost; the tally's houses are visited again; the count of such houses is in the report |
| A family asks for correction or erasure | Written on the interim form with its due date and handled as S30's families' request page says, inside the 90-day limit |
| The pilot shows the form is wrong | The committee agrees the change; a new form version is published; older records stay valid (FM3) |
| An input for G1 is missing | The pilot does not start. Engineering continues with Phase 4. |

## Acceptance criteria

- [F] The pilot ran in two taluks, one with poor network and one urban, with 20 to 40 members, for 7 to 14 days, and 500 to 1,500 households were received. The four counts are recorded.
- [F] Every pilot member was invited through the app itself; 0 were entered by script.
- [F] The nightly reconciliation balanced and the ledger chain verified on every night of the pilot (N of N nights, with N recorded).
- [F] The off-site copy was made and its heartbeat arrived on every night of the pilot (N of N).
- [F] Nine in ten members, or more, completed their first sign-in without the technical team.
- [F] The typical time to enrol a family of five was 8 minutes or less by the end of the first week, in each taluk.
- [F] No member's phone failed a speed limit of Part 11 by a wide margin (more than double); phone models, system versions and the slowest timings are recorded.
- [F] For every member, the paper tally equals the households received, held or still on the phone, or each difference is explained in the report.
- [F] A debrief was held on every day of the pilot, and its entry holds no name, number or answer.
- [F] No severity 1 problem is open, and every severity 1 and 2 problem found is fixed with its regression run recorded.
- [F] Every request from a family for correction or erasure during the pilot is on the interim form with a due date (the count is recorded, 0 included).
- [F] The wording changes to the form are agreed and published as the last changes before the freeze, and the committee has signed the form as frozen.
- [F] The pilot report is written, holds no personal data, and has been read by the owner.

## Completion conditions

- This stage has no [A] or [X] criteria. It is IN PROGRESS from the day gate G1 opens and ACCEPTED when every row above has a recorded passing result in FIELD-VERIFICATION, where the rows sit under gate G2. TESTED is not claimed for it on its own.
- The plan's "Before moving on" for the pilot holds: severity 1 and 2 problems are fixed, and the form's wording changes are agreed.
- Every fix released during the pilot has a release record that shows the release gate passed.
- A failed check is recorded as failed, with its number. Whether the pilot is repeated or extended is the owner's decision.

## Documentation updates

- `docs/FIELD-VERIFICATION.md`: a result, a person and a date for each of the 13 rows.
- `docs/pilot/report.md` and the daily entries. `docs/release-records/` for each fix.
- The stage file of any stage a finding changes, in its Progress notes. `docs/data-dictionary.md`, the OpenAPI snapshot or `docs/architecture/screen-map.md` only if a fix changed a table, a route or a screen.
- `.claude/rules/` files, when the pilot shows a convention is needed. `docs/OPEN-QUESTIONS.md`, Part E: the share of iPhones and of phones below Android 7 or with less than 2 GB, which the plan says the pilot records.

## Handoff

- **S53** receives the phone list for the device set and the pilot build's place in the upgrade matrix. **S54** receives the support log's lessons for the second usability round and the wave plan. **S50** receives the training lessons.
- **S37** receives nothing from live: its matcher test uses the synthetic pilot-shaped set. **S43** carries the row "the committee's own people review the pilot data in the app".
- **S51** receives the real load seen in the pilot, for server sizing (Part 20).
- Stand-ins left in place: none are created here. The interim families' request page stays in use until S39 is on live. The 80-day TestFlight uploads of activity 1 go on after the pilot and end with S57's store build.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D2 | Input with stand-in: the store account and data owner; needed at G1, no stand-in in the field |
| D3 | Input with stand-in: the lawyer's view; needed at G1 before real family data |
| D4 | Default adopted for engineering (form version 1). The final content is an input needed at G1, and the freeze becomes final at the end of the pilot. |
| D5 | Input with stand-in: real place lists for the pilot taluks; the synthetic lists are never used with real families |
| D6 | Input with stand-in: named owners, super admins and data team; needed at G1 |
| D14 | Input with stand-in: hosted test and live; needed at G1 |
| OQ-16 | Input with stand-in: a native reader's check of the collection flow; needed at G1 |
| OQ-22 | Owner decision before gate G1: the permanent application ID |

## Master plan sections implemented

- Part 18: "Pilot in two taluks, and its fixes" (what happens; accepted when; before moving on). Part 17: the pilot row.
- Part 16: test 14 (field pilot), test 15 (phone models and slowest timings), the severity table.
- Part 19: training of sanchalakas, the three rules, support lines, wave 0. Part 9: notice, consent, people's requests.
- Part 21: failures 1 to 3, and the risk "members' phones too slow or too old".

## Progress notes

- [ ] 1 Before day 1
- [ ] 2 Morning check, every day (entries in `docs/pilot/`)
- [ ] 3 Debrief problems rated
- [ ] 4 Severity responses
- [ ] 5 Each fix with its regression run
- [ ] 6 Any unbalanced night investigated
- [ ] 7 Measures taken at the end of week 1 and at the end
- [ ] 8 Form wording published
- [ ] 9 Pilot report
- [ ] 10 After the pilot
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded (none in this stage)
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48): sessions pass over S32 until G1; newest tested build; morning check named.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): every pilot fix is a new build on the store's testing track.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the morning record holds the daily check's eight numbers, without phones not seen; the "nothing lost" check reads the still-on-phone count from each member's own phone (PA-29).
