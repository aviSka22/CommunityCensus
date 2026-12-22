# S46. Written procedures and operations documents

Phase 5: Hardening and launch readiness (master plan Stage 5). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The technical team, a second technical person and the owners can run and recover the system from documents alone. Twelve one-page procedures exist in one fixed form. A routine and renewals calendar, a completed secrets inventory with rotation steps, the technical team's access policy, the support process, the final breach page and a hand-over index exist. A checker proves that every command a page names is real, and a scripted walk-through runs each page's steps against the local production-like stack. No page claims that a hosted step was done.

**Why.** Part 15 asks for ten written procedures, one page each, and names a second technical person as the fix for a project with one developer (Part 21, failure 15). Part 12 lists the jobs only the technical team can do. Part 19 defines three support lines. Part 20 lists upkeep with owners and the documents handed over with the system. `release-and-operations.md` section 9 adds two procedures: changing a key or certificate, and updating place lists.

Requirement codes delivered here: OP4 (the documents part; monitoring is S45, production deployment readiness is S54).

## Scope

**In scope.**

- The twelve procedure pages in the table below, each with the same six headings.
- Short pages for alerts that have no procedure of their own, and an index from every alert kind to its page.
- `ops/routine-calendar.md`: every nightly, daily, weekly, monthly, yearly and as-it-happens job of Parts 15 and 20, renewals included.
- `ops/secrets-inventory.md` completed, with a rotation step for every secret and a rehearsal of each on the stand-in.
- `ops/access-policy.md`: how the technical team reaches live, and what it may run.
- The audit search on an owner's written request (Part 12): one standard script and its page.
- One short page for the two owner commands of S41: the break-glass unlock and ending or replacing an owner (PA-45).
- `docs/support-process.md` (Part 19) and `ops/roles-and-duties.md` (Part 15, "Who is responsible").
- The breach page made final. `docs/handover.md`, the index of documents handed over.
- A review of `docs/architecture/` against what was built, since that folder is the architecture note.
- `tools/docs/check-runbooks` and `tools/docs/walk`, and the walk-through suite.

**Out of scope.**

- The scripts behind the restore pages, and their Steps: S44. The alert rules: S45.
- The release checklist and the two release runbooks: S29. The first-deploy runbook: S03.
- The page for the named data request and the extract freeze line of the breach page: [S47](S47-named-data-request-weekly-sheet.md). The export-release page and the completed data dictionary: [S49](S49-portable-export-data-dictionary.md).
- The administrators' guide in Kannada, help and training: [S50](S50-in-app-help-training.md). The dependency update routine and the outside security test: [S52](S52-security-testing-hardening.md).
- The go-live checklist and the waves: [S54](S54-android-release-readiness-go-live.md). Closing the census: C01. A platform upgrade: M01.

## Dependencies and inputs

**Earlier stages.**

- [S44](S44-backups-restore-drills-migration-rehearsal.md): the Steps and "How recovery is confirmed" parts of five pages (`restore-drill.md`, `restore-point-in-time.md`, `full-rebuild-from-off-site-copy.md`, `monthly-offline-copy.md`, `migration-rehearsal.md`); the restore, reopen, fall-back and offline-copy commands; the recovery suite; `ops/timers/`.
- [S45](S45-monitoring-alerts.md): the rule registry, where each rule names a runbook page; `ops/monitor/test-fire`; the spend check; the list of rules still waiting for a page.

Reached through them (TESTED before this stage starts): `first-deploy.md`, `ops/secrets-inventory.md`, `ops/provider-checklist.md`, `ops/smoke` (S03); the receipt key and its spare (S08); `tools/load-places` and the place bundle (S14); the second OTP route (S24); pinning with a spare key (S26); `release-app.md` and `ops/release/app-versions` (S29); `data-breach.md` in draft, `monitoring-setup.md`, `ops/daily-check`, `tools/monitoring-standin/` (S30); `pilot-build.md` part C, TestFlight (S31); the audit catalogue (S33); the owner lock, `ops/people/unfreeze` and `ops/people/owner-change` (S41); the register rebuild (S43).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives | Needed at |
| --- | --- | --- |
| Names of owners, the named super admin, key holders, the technical lead and the second technical person (D6) | Role words in every page; real names go in the owners' private copy | G1 for the breach page; G2 for the rest |
| The lawyer's view of the breach page and the reporting duties (D3) | The page follows Part 9 and is marked "awaiting legal review" | G1 |
| The committee's two or three support people, and a support phone number | Role words; a placeholder number | G2 |
| Renewal dates: domain, certificates, Apple membership, SMS sender registration, the build service plan (D2, D14) | Placeholder dates in `config`, flagged as placeholders | G1 |
| A second technical person to read and walk the pages | The scripted walk-through | G2 |
| Store consoles and provider consoles | Steps marked "console step", listed as [X] rows | G1, G2 |

## Read first

- [release-and-operations.md](../architecture/release-and-operations.md) sections 3, 5, 6, 7, 9 and 11. [security.md](../architecture/security.md) sections 7 and 9.
- [system-overview.md](../architecture/system-overview.md) (the note handed over). [data-model.md](../architecture/data-model.md) section 6 (areas).
- Master plan Part 15 (procedures, who is responsible, routine), Part 12 (what needs the technical team), Part 19 (support), Part 20 (upkeep, documents handed over), Part 9 (breach plan, insiders: the technical team), Part 21.
- Rules: `.claude/rules/ops.md`, `planning-docs.md`, `privacy-and-data.md`, `access-audit.md`.

## Implementation activities

1. **Page form and checker.** `ops/runbooks/TEMPLATE.md` with six headings in this order: Trigger; The first fifteen minutes; Steps; Who decides; Who is told; How recovery is confirmed. `tools/docs/check-runbooks` fails a page that lacks a heading, has an empty one, runs over one page (engineering default: 70 lines), names a command or file that does not exist, or holds a credential. It runs in CI.
2. **Walker.** `tools/docs/walk <page>` runs, in order, the commands a page marks as scripted, against the compose stack with that page's fault planted first, and then runs the page's own recovery check. Steps a person or a console must do are marked as such and are skipped with a printed note.
3. **The twelve pages**, in the table below. Finish the five S44 pages; write the others.
4. **Alert pages and index.** `ops/runbooks/alerts-index.md`: every alert kind of S30 and S45, its first action and its page. New short pages: `reconciliation-or-chain-alert.md`, `database-near-limits.md`, `scheduled-job-missed.md`.
5. **Routine calendar.** One table per rhythm. Each line: what, who (a role), time needed, the evidence that it was done (a table row, a command's output or a record), and the page. Automatic lines are checked against `job_schedule` and `ops/timers/` in CI. Among the lines: weekly, S44's restore-and-verify inside the nightly copy; monthly, S44's drill with its register rebuild from the restored copy's submissions (step 11; Part 16, test 13), evidence the `drill` row of `backup_run`; and, while any member uses a TestFlight build, a fresh TestFlight build uploaded at most every 80 days until S57's store build (the rule of S32 activity 1; who: the technical lead; evidence: the upload date recorded by S31's `pilot-build.md` part C; Apple stops a build after 90 days, release-and-operations section 4).
6. **Renewals.** The expiry check of S30 reads a list of dated renewals from `config` (`ops.renewal.<name>.expires_on`) and alerts at 30, 14 and 7 days, as it does for the domain. Names: domain, TLS certificate, Apple membership, SMS sender registration, build service plan, monitoring service.
7. **Secrets inventory and rotation.** For every secret: what it is, the two holders (roles), where the value lives, how often it is rotated, the rotation steps, and what stops if it is lost. `tools/docs/check-secrets` compares the names with `ops/env/` and the CI workflow files. Rotation is rehearsed on the stand-in (Tests).
8. **Access policy.** Named personal accounts; two-step sign-in on every provider; the database reached only through the logged route; every operator command names its operator and writes an audit entry; no live data on a laptop; a restore only into a restore target; the provider's own access log read monthly; joining and leaving steps. `ops/scripts.yaml` lists every command under `tools/` and `ops/` that can run against live, the owner commands included, with: changes state, reads named data, audited.
9. **Audit search.** Extend S33's `tools/audit/search`, the one audit search tool: it now requires the reference of the owner's written request and pages its output, 500 rows a page; it still prints IDs, action codes, times and devices only and writes S33's one `audit.searched` entry. No second tool. Page: `audit-search-on-request.md`. **Owner commands** (PA-45, [ADR-0050](../decisions/0050-the-owner-lock-and-owner-changes-on-the-server.md)). Page `owner-commands.md` (engineering default) covers `ops/people/unfreeze`, for when no other owner can unlock, and `ops/people/owner-change`, which ends or replaces an owner. Each is run only on the committee's written request, by a named technical person, with its reference; both are in `ops/scripts.yaml`.
10. **Support process.** The three lines of Part 19, what each handles, when a case moves up, what a helper may never ask for (an OTP, a PIN), the fault note a second-line person sends the technical team (device code, app version, time, screen, what happened; a record's reference only), the severity scale, and how the support backlog is counted for the wave rule of Part 19.
11. **Roles and duties.** Owners, the named super admin, the technical lead, the second technical person: duties, and which pages each must have read.
12. **Breach page, final.** Who decides; the 6-hour and 72-hour reports; how families are told; stopping a member (S27, PA-44) and locking an owner (S41, PA-45); a line reserved for the extract freeze, which S47 fills; what evidence to keep.
13. **Architecture review and hand-over index.** Read each file in `docs/architecture/` against the code, correct drift, and list in `docs/handover.md` each document of Part 20 with its path and the stage that completes it. The page also holds (PA-50, [ADR-0054](../decisions/0054-one-plain-server-per-environment-and-the-handover-package.md)): (a) a table of every account and secret, the repository and the CI secrets included: who holds it now and which two named holders in the organisation receive it (role words here, names in the owners' private copy); (b) "What still needs a technical person": app releases, library and security updates, new place lists, store rule changes (target level), restore drills, and closing the census (no tool is planned yet: C01); (c) the other sections, each a list of links that S49, S54, S57, S69 and S70 extend: the deployment procedure (`first-deploy.md`), the administrator and user guides (S50, S55, S56, S69), the known limitations, the open FIELD-VERIFICATION rows by gate, and the start guide (S70).
14. **Walk-through suite** in `server/tests/runbooks/` and a weekly CI workflow; FIELD-VERIFICATION rows.

**The twelve procedures.**

| # | Procedure (Part 15, then the two added) | File in `ops/runbooks/` | Scripted walk-through on the stand-in |
| --- | --- | --- | --- |
| 1 | Server down | `server-down.md` | API stopped; the outside check raises; restart; smoke passes |
| 2 | Database failover | `database-failover.md` | Connection dropped and restored; readiness returns; 0 receipted records missing |
| 3 | Restore to a point in time | `restore-point-in-time.md` | S44's profile `pitr`, then reopen |
| 4 | Full rebuild from the off-site copy | `full-rebuild-from-off-site-copy.md` | S44's full rebuild |
| 5 | Both primary and latest backup unusable | `primary-and-latest-backup-unusable.md` | Latest copy corrupted; previous copy used; phones resend above the floor |
| 6 | Admin account taken over | `admin-account-taken-over.md` | An admin: stopped by one leader above (PA-44). An owner: locked by another owner (S41, PA-45). Sessions end; the account's actions listed by the audit search |
| 7 | Data breach | `data-breach.md` | A member stopped and an owner locked; reports and telling families are steps for people |
| 8 | Lost signing key or store account | `lost-signing-key-or-store-account.md` | S31's `pilot-preflight` refuses a build signed with a key that is not the real one; store steps are console steps |
| 9 | OTP provider down | `otp-provider-down.md` | First route failing; second route switched on; a sign-in completes |
| 10 | A bad app release | `bad-app-release.md` | A fixed build with a higher number installed over the bad one on the emulator (S29); latest and minimum build set; halting the roll-out is a console step |
| 11 | Changing a key or certificate | `change-key-or-certificate.md` | Receipts signed with the spare verify on every archived build; a renewed certificate on the same key passes the pin |
| 12 | Updating place lists | `update-place-lists.md` | A changed synthetic list loaded: one rename, one new village; IDs unchanged; a phone fetches only the changes |

## Files and modules

- `ops/runbooks/` (the pages above, `TEMPLATE.md`, `alerts-index.md`, three alert pages, `audit-search-on-request.md`, `owner-commands.md`), `ops/routine-calendar.md`, `ops/secrets-inventory.md`, `ops/access-policy.md`, `ops/roles-and-duties.md`, `ops/scripts.yaml`; `tools/audit/search` (extended).
- `docs/support-process.md`, `docs/handover.md`, `docs/architecture/` (corrections only).
- `tools/docs/` (`check-runbooks`, `check-secrets`, `walk`), `server/tests/runbooks/`, `server/app/worker/jobs/` (the expiry check's renewals list), `server/migrations/` (config rows), `.github/workflows/runbooks-weekly.yml`.

## Database changes

No table. New `config` rows `ops.renewal.<name>.expires_on` (date) and `ops.renewal.<name>.placeholder` (true or false) for the six names in activity 6; S30's `ops.domain_expires_on` stays and is read as the domain's date. The audit catalogue (S33) gains `renewal.date_set`; `audit.searched` is S33's. Data dictionary updated. No phone change.

## API changes

None. The audit search, the walker and the checkers are commands, not routes. No route reads the audit trail (the reserved `audit.search` action stays off until the desktop application).

## UI and UX

None. Members reach support through their leaders: Profile's "Your leaders" shows the name and role of each leader directly above, with a Call button where a number is returned (S25).

## Security and privacy

- No page, calendar or inventory holds a credential, a real name or a real number. Role words only; the owners keep the copy with names outside the repository. The secret scan and `check-runbooks` enforce it.
- The audit search prints IDs only. It refuses to run without a request reference, and its own run is audited with actor type "named technical person". It is never run for anyone but an owner (Part 12).
- Every operator command that changes state or reads named data is audited. `ops/scripts.yaml` and a test keep the list complete.
- The support process forbids asking for an OTP or a PIN, and forbids sending a family's details in a fault note.
- The breach page says what is stopped first and what is kept as evidence; it never says to delete anything.
- This is detection and contract, not prevention: a person with server access can read the data (Part 9). The policy says so plainly.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Page form | `check-runbooks`, CI | Every page: six headings, none empty, 70 lines or fewer, every named command and file exists, no credential |
| Planted bad pages | Unit, five fixtures | A missing heading, an empty heading, an over-long page, a dead command and a planted key are each caught |
| Walk-through | `tools/docs/walk` on the compose stack, weekly CI | The scripted steps of each of the 12 pages run to the end and the page's recovery check passes |
| Alert index | CI | Every rule in S45's registry and every S30 alert kind has a page that exists |
| Calendar | CI | Every `job_schedule` row and every host timer has a calendar line, and every automatic calendar line has a job |
| Renewals | Interface | A date 29 days ahead raises one alert; a placeholder date is reported as a placeholder by `ops/daily-check` |
| Secrets | `check-secrets` | Every secret name used in `ops/env/` and the workflows is in the inventory with two holder roles and rotation steps; none has a value |
| Rotation rehearsal | Recovery and interface suites | Eight: (1) receipt key to the spare; (2) TLS certificate renewed on the same key; (3) a new backup key pair while older copies still decrypt with the old key; (4) both database passwords; (5) file-store keys; (6) SMS credentials; (7) push credentials; (8) the alert-channel credential. Each rotates with 0 failed smoke checks |
| Operator commands | Interface | Every command in `ops/scripts.yaml` marked "changes state" or "reads named data" writes one audit entry and refuses without an operator |
| Audit search | Interface | Refused without a reference; output has IDs only; one audit entry; a page of 500 from the 10,000-household set's audit rows |
| Privacy | The canary of S30 over the output of every command here | 0 hits |

Fixtures: the 10,000-household set of S43; the fault switches of S09 and the fault scripts in `tools/fault-injection/recovery/` (S43, S44); the CI key pairs.

## Failure scenarios

| What goes wrong | What the system must do |
| --- | --- |
| The developer is unavailable (Part 21, failure 15) | The second technical person follows the pages; nothing needed is in one person's head |
| A page has drifted from the commands | `check-runbooks` fails the build; the weekly walk-through fails |
| An incident fits no page | `alerts-index.md` gives the nearest page and the rule: protect stored submissions first, tell the owners, write the new page afterwards |
| A renewal is missed | The alert at 30, 14 and 7 days; the calendar names who pays |
| A key holder leaves | The monthly check finds it; the rotation steps for that secret are followed the same week |
| A bad release, a wrong database change, an unusable backup (Part 18, Stage 5) | Pages 10, 3 and 5; the mechanisms are those of S29 and S44 |

## Acceptance criteria

- [A] 12 of 12 procedure pages exist and pass `check-runbooks`: six headings, 70 lines or fewer, 0 dead commands, 0 credentials.
- [A] 5 of 5 planted bad pages fail the checker.
- [A] The scripted walk-through of each of the 12 pages passes on the compose stack, and the weekly workflow passes when started by hand twice in a row; the stage does not wait for the calendar (PA-49).
- [A] Every alert kind of S30 and S45 maps to an existing page (0 unmapped).
- [A] The calendar and the scheduled jobs agree both ways (0 differences), and it has a line for each item of Part 15's routine table (as PA-29 leaves it: no chasing of phones not seen) and Part 20's upkeep table, plus the monthly register rebuild of S44's drill and the 80-day TestFlight upload line of activity 5.
- [A] A renewal date 29 days ahead raises exactly 1 alert; all 6 renewals are in `config`.
- [A] Every secret name in use is in the inventory with two holder roles, a rotation interval and steps (0 missing), and the secret scan finds 0 values.
- [A] 8 of 8 rotation rehearsals finish with 0 failed smoke checks, and receipts signed with the spare key verify on every archived build.
- [A] Every operator command marked in `ops/scripts.yaml` writes exactly 1 audit entry per run and refuses without an operator (0 exceptions).
- [A] The audit search is refused without a request reference (1 of 1), returns 0 names or numbers, and writes 1 audit entry.
- [A] `docs/handover.md` lists the six documents of Part 20 and every path in it exists or names the stage that completes it.
- [A] Every relative link in `ops/` and `docs/` written here resolves (0 broken).
- [X] On every provider account two-step sign-in is on and the live database is not reachable from the public internet. Stand-in: the policy and `ops/provider-checklist.md`. Runbook: `first-deploy.md`. Checked again for every account added since the pilot; before the pilot the same two checks are S03's access-policy and database-port rows. Gate G2.
- [X] The console steps of pages 2, 8 and 10 are walked on the real hosting, store and build-service accounts. Stand-in: the scripted parts. Gate G2.
- [F] The second technical person reads all twelve pages and talks through pages 1, 5, 7 and 10 as a table-top exercise; every unclear step is fixed. Gate G2.
- [F] The owners confirm "Who decides" and "Who is told" on every page and fill their private copy with names. The breach page's draft was confirmed before the pilot (S30). Gate G2.
- [F] The lawyer has read the final breach page (D3). The draft was read before the pilot (S30). Gate G2.
- [F] The committee's support people are named and have read the support process in Kannada. Gate G2.
- [A] `owner-commands.md` passes `check-runbooks`, and its walk-through on the compose stack ends one synthetic owner with a reference, is refused where fewer than two owners would remain, and writes 1 audit entry (PA-45).
- [A] `docs/handover.md` holds the table of accounts and secrets, which lists every name in `ops/secrets-inventory.md` with its present holder and two receiving holders, and the list of what still needs a technical person (6 items), with 0 empty rows; and the sections deployment procedure, administrator and user guides, known limitations, open FIELD-VERIFICATION rows by gate, and start guide, each with its link or the stage that completes it (7 of 7 sections; PA-50).

## Completion conditions

- The list S45 left of rules without a page is empty.
- The breach page no longer says "draft"; it says "awaiting legal review" until the [F] row is recorded.
- Every [F] and [X] row above is in FIELD-VERIFICATION with its page.

## Documentation updates

- `ops/runbooks/` and the other documents named above. `docs/data-dictionary.md`: the `config` rows and the two audit actions.
- `docs/architecture/` where the review found drift, with a line in Progress notes for each correction. [release-and-operations.md](../architecture/release-and-operations.md) sections 9 and 11: the file names as built.
- `.claude/rules/ops.md`: the page form, the checker and walker commands. `docs/FIELD-VERIFICATION.md`.

## Handoff

- **S47** adds its page for producing a named extract and fills the extract-freeze line of the breach page. **S49** adds the export-release page and completes the data dictionary named in the hand-over index.
- **S50** links the support process from Help and the administrators' guide. **S52** adds the dependency update routine to the calendar and attacks the operator surface. **S53** proves page 10's way back, a fixed build over a bad one. **S54** takes the go-live lines "the second technical person proven" and "support lines staffed".
- **C01** adds the closing procedure. **M01** uses the calendar's upgrade line.
- Stand-ins left in place: role words for names, placeholder renewal dates and the placeholder support number, replaced by the owners at G1 and G2.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: named owners, key holders, the named super admin, support people |
| D3 | Input with stand-in: the lawyer's view of the breach page |
| D14 | Input with stand-in: provider consoles and renewal dates |
| D2 | Input with stand-in: who owns the store accounts named in pages 8 and 10 |

## Master plan sections implemented

- Part 15: written procedures; also backed up (the custody list); who is responsible; routine. Part 12: what needs the technical team; the audit search. Part 19: support. Part 20: upkeep; documents handed over. Part 9: the breach plan; the technical-team row of "Insiders". Part 21: failure 15.
- Part 18, Stage 5, item by item, and the stage that carries each:

| Stage 5 item | Carried by |
| --- | --- |
| Fixes from testing | S51, S52, S53, each for what it finds |
| Speed work | S51 (server); S53 (phones, by the device protocol) |
| The proof for later analytics; the written interface for reports and downloads | S48 |
| The request route for named data, with its script; the weekly totals sheet | S47 |
| Training material in Kannada; help inside the app | S50. Practice mode: S20 (PA-05) |
| The written procedures of Part 15; the support process | This stage, on S44's steps |
| The store listing and public release on Google Play | S54; the submission is an [X] step at G2 |
| Full monitoring and alerts | S45, on S30 |
| OP1; OP3; OP4 | S03 and S44; S47; S03, S30, S45, this stage, S54 |
| The whole of Part 16 | `test-strategy.md` section 7; in this phase tests 4 to 7 in S53, 8 in S48 and S51, 9 in S52, 11 in S54, 13 in S44 |
| Tests: load; outside security test; upgrades from every build; the device set | S51; S52; S53; S53 |
| Tests: timed full rebuild from the off-site copy; report queries on 30 lakh people | S44 and S51; S48 |
| Failure scenarios: server unavailable | S45 (noticed), this stage (page 1), S51 (the return under load) |
| Failure scenarios: database corrupted; backup unusable; database change goes wrong; bad release | S44; S44; S44; S29, S53 and page 10 |
| Accepted when (eight conditions) | Load targets S51; no serious finding S52; rebuild within 4 hours S51; restore alone S44; the staged-update line, replaced by PA-46: a fixed build over a bad one, S53; report queries S48; request route rehearsal S47; training tried S50 |
| Delivers; before moving on | The Android release and the signed go-live checklist, and the committee's decision and order of taluks: S54 |

## Progress notes

- [ ] 1 Page form and checker
- [ ] 2 Walker
- [ ] 3 The twelve pages
- [ ] 4 Alert pages and index
- [ ] 5 Routine calendar
- [ ] 6 Renewals
- [ ] 7 Secrets inventory and rotation
- [ ] 8 Access policy
- [ ] 9 Audit search and owner commands
- [ ] 10 Support process
- [ ] 11 Roles and duties
- [ ] 12 Breach page
- [ ] 13 Architecture review and hand-over page
- [ ] 14 Walk-through suite
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-50): the handover page's seven sections named as S70 checks them.
- 2026-12-22: sign-off review (PA-49, PA-50): handover tables, workflow run by hand, eight rotations.
- 2026-12-22: updated for PA-44, PA-45, PA-46 (owner's decisions of 2026-12-22): stop and owner lock, owner commands page, no update runbook.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: the weekly routine has no chasing of phones not seen (PA-29); the calendar criterion says so in place.
- 2026-12-21: updated for PA-38 (owner's decisions of 2026-12-21): the breach and takeover pages say suspension, not freeze.
