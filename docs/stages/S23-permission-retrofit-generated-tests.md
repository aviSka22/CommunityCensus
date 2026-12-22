# S23. Permission retrofit, generated tests and response scans

Phase 3: People, roles and access, then the pilot (master plan Stage 3). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every route that exists is entered in `routes.yaml` and passes the one check of S22. A test suite generated from the two matrix files proves every route against every role, inside and outside the area, on own and not-own subjects, and for five special callers, by comparing what comes back. A recorder scans every response of the whole server suite for an owner's or super admin's number. Every role can enrol a household. The automatic API pages are off on live.

**Why.** The routes of Phases 1 and 2 are built before roles exist (audit TRA-05). Part 9 (server rules layer) requires that "every route is tested against every role", Part 16 names it as test 3, and Part 18 accepts Stage 3 only when "the generated permission tests pass for every route" and "no response to a lower role ever contains an owner's or super admin's number".

Requirement codes delivered here: PE7, PE8, CO1.

## Scope

**In scope.**

- A route inventory, and an entry in `routes.yaml` for every route of S01 to S22.
- One derived action, `own_data.use`, for the rule "a route serving only the caller's own data" (security.md section 6).
- The generator: cases built from `routes.yaml` and `actions.yaml`; an oracle written apart from the check; one request builder per route; assertions on result sets.
- Probe routes, in the test application only, that exercise each of the 13 cell kinds and a list.
- The five special callers: anonymous, switched off, a locked owner (the `frozen` mark, PA-45), a replaced phone, the upload credential.
- The contact view: the one piece of code through which a member's mobile number leaves the server.
- The response recorder and the PE8 scan, run over the whole server test suite from now on.
- CO1: a member of each of the seven roles enrols a household, and it is accepted.
- The automatic API documentation pages switched off on live.
- Guards: no route names `record.delete` or `record.change_own_unsent`.

**Out of scope.**

- New routes for people and teams: [S24](S24-invitations-otp-protection.md) to [S28](S28-team-tab-organisations-viewing-switch.md). Each adds its own entries and request builders.
- The `viewing_on` and `task_bound` conditions: [S28](S28-team-tab-organisations-viewing-switch.md). Two-person rules in use: [S33](S33-approvals-audit-trail.md).
- The refusal alarm (10 in 10 minutes): [S41](S41-owner-alerts-digest-push-freeze.md). Scripted attacks and the outside firm's test: [S52](S52-security-testing-hardening.md).
- The out-of-area flag on a household: [S28](S28-team-tab-organisations-viewing-switch.md). Here an out-of-area upload only has to be accepted.

## Dependencies and inputs

**Earlier stages.**

- [S22](S22-assignments-permission-matrix-check.md): `actions.yaml`, `routes.yaml`, their schemas and loader; class `role`; caller resolution; `authorize` and `scope_filter`; the refusal codes and the `access.refused` audit entry; the condition hooks; the two-way route check; the permission-world fixture; the generated action table for the app.
- [S15](S15-location-duplicate-warnings.md): its routes (the already-counted check and the location rule in the forms answer), retrofitted here.
- [S18](S18-home-my-entries-settings-shell.md): the `me/*` routes, retrofitted here.
- [S19](S19-app-lock-step-up-sign-out-nudges.md): the step-up routes, retrofitted here.

Reached through S22 (TESTED before this stage starts): every route of S01, S05, S08, S10, S14 and S17, the route registry of S02, the OpenAPI snapshot, the recorded requests of the Phase 1 build (S09), and the synthetic generator.

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The hosted live environment, to confirm the API pages are off | The local production-like stack of S03 started with the live configuration |
| Named owners and super admins (D6) | The synthetic owners and super admins of the permission world |

## Read first

- [security.md](../architecture/security.md): section 6 in full; sections 2, 4 and 9.
- [test-strategy.md](../architecture/test-strategy.md): sections 2, 3 and 7 (plan test 3). [system-overview.md](../architecture/system-overview.md): section 4.
- `docs/plan-amendments.md`: PA-19, PA-21. ADR-0023, ADR-0026.
- Master plan Part 4 (matrix), Part 9 (server rules), Part 16 (test 3).
- Rules: `access-audit.md`, `server-api.md`, `tests-ci.md`, `privacy-and-data.md`.

## Implementation activities

1. **Inventory.** `tools/permissions/list-routes` prints every route of the running program (method, path, module, registry class, the `test_only` flag). Compare it with the OpenAPI snapshot, which leaves out S09's two test-only routes. Record the count in Progress notes.
2. **`own_data.use`.** Add it to `actions.yaml`: `source: derived`, the rule's words from security.md section 6, all seven roles `{scope: own}`. Extend the `routes.yaml` schema so that `action` is required for every class except `public`; for `member` and `device-upload` it names the row the route rests on and does not change how the class is checked. Add an optional `test_only` flag, as S09's registry flag: such an entry must match a route wherever the test routes are mounted (development and test), and S22's "every entry is a route" check skips it where they are absent (live).
3. **Enter every route** as the table under API changes says. Remove any list of "not yet mapped" routes that S22 left; from now on a route with no entry fails CI with no exception.
4. **Move handlers onto the check.** Any handler that still limits rows by its own code (the own-entries list of S18 is one) calls `scope_filter` instead. Its interface tests must pass unchanged.
5. **Contact view.** `server/app/core/contact/`: `contact_view(caller, target, purpose)` returns `name`, `mobile` and `mobile_last4`. Both number fields are null when the target holds a live owner or super admin assignment and the caller holds neither, unless the caller is the target. `mobile` is filled only for a purpose on a short coded list (`call`), otherwise only the last four digits. A CI search fails any other code that puts a member's `mobile` column into an answer.
6. **Test application.** A factory in `server/tests/permissions/` that mounts the real program plus probe routes under `/_probe`: one per cell kind of S22's table (13), one list route, and one "leaky" route used only by the scan's self-test. Probes are never importable from `server/app`.
7. **Oracle.** `server/tests/permissions/oracle.py` reads the two files with its own small parser and works out, from the permission world in plain Python, the expected outcome of each case: allowed with a set of IDs, `not_found`, `not_allowed`, `condition_not_met`, `needs_second_person`, or a session answer. It imports nothing from `server/app/core/permissions`.
8. **Request builders.** `server/tests/permissions/requests/`: one function per route that makes a valid request for a given caller and subject. A route in `routes.yaml` with no builder fails the suite.
9. **Generator.** For a `member` or `device-upload` route: 7 roles and 5 special callers (12 cases). For a `role` route: 7 roles, each inside and outside the area, each on an own and a not-own subject (28), plus the 5 special callers (33). Each case sends the builder's request and compares status, code and the IDs in the body with the oracle. A list case compares the whole set of returned IDs.
10. **Special callers.** Fixtures set the state directly in the database: no session; a member with `state` switched off; an owner with the frozen mark (the owner lock, PA-45); a session on a device whose binding is `replaced`; the upload credential with no session.
11. **Recorder and PE8 scan.** A test-only middleware writes, for every answer in the whole server suite, the caller's kind, the route, the status and the body. A final step searches the bodies sent to any caller who is not an owner or super admin for every protected number (below). The leaky probe must be caught.
12. **CO1.** Server: a member of each role uploads one household in their own area and one outside it; all 14 are stored, receipted and Active. App: a component test renders Home with the generated action table for each role and finds Add household enabled.
13. **API pages off on live.** The interactive documentation pages and the schema route are mounted only when the environment is not live.
14. **Guards.** A test fails if any `routes.yaml` entry names `record.delete` or `record.change_own_unsent`, or if a reserved action becomes enabled.
15. **CI.** A `permissions` job runs the generated suite and the scan on every change and prints the case totals. Documentation updates.

## Files and modules

- `data/reference/permissions/actions.yaml`, `routes.yaml`, `schema/routes.schema.json`.
- `server/app/core/contact/` (new). `server/app/core/config/` (the API-pages switch). Handlers in `server/app/modules/sync/`, `signin/`, `forms/`, `people/` that move onto `scope_filter`.
- `server/tests/permissions/`: `app_factory.py`, `probes.py`, `oracle.py`, `cases.py`, `requests/`, `special_callers.py`, `recorder.py`, `test_generated.py`, `test_pe8_scan.py`, `test_guards.py`.
- `tools/permissions/list-routes`. `tools/synthetic/` (protected-number registry).
- `apps/mobile/src/screens/home/__tests__/add-household-by-role.test.tsx`.
- `.github/workflows/` (the `permissions` job).

## Database changes

None. No migration. The special-caller fixtures use the state columns that S22 confirmed on `member` and `device`.

Phone database: none.

## API changes

No route is added, removed or changed in shape. The OpenAPI snapshot must show no difference in paths or fields.

**Entries added to `routes.yaml`.** Paths not written here are read from the OpenAPI snapshot; the stage that builds the route fixes them.

| Route | From | Class | Rests on | Subject | Note |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/health/live`, `GET /v1/health/ready` | S01 | `public` | none | none | |
| OTP request, OTP verify | S05 | `public` | none | none | Limits are security.md section 10 |
| Session refresh, session end | S05 | as S05 declared it | `own_data.use` | none | |
| `POST /v1/sync/batch` | S08 | `device-upload` | `household.enrol` | none | Completes S22's entry |
| `PUT /v1/test/faults`, `DELETE /v1/test/faults` | S09 | `public`, `test_only: true` | none | none | Present only in development and test with `FAULT_SWITCHES_ENABLED`, where the "exactly 1 entry" check covers them; absent on live and from the OpenAPI snapshot |
| `POST /v1/sync/checkin` | S17 | `device-upload` | `own_data.use` | none | |
| `GET /v1/reference/forms` | S10 | `member` | `household.enrol` | none | Reference data needed to enrol |
| Place-list changes | S14, S17 | `member` | `household.enrol` | none | |
| `POST /v1/households/already-counted` | S15 | `member` | `household.enrol` | none | 40 a day and the log stay as S15 defines them. The location rules have no route of their own: they travel in the forms answer |
| `GET /v1/me/entries` | S18 | `member` | `entries.read_own` | list, own | Moves onto `scope_filter` |
| `PUT /v1/me/language` | S18 | `member` | `own_data.use` | none | |
| `PUT /v1/me/step-up-secret`, `POST /v1/step-up/challenge`, `POST /v1/step-up/probe` | S19 | `member` | `own_data.use` | none | The probe is absent on live |
| `GET /v1/me/assignments` | S22 | `member` | `own_data.use` | none | |

Reference routes rest on `household.enrol` because every role holds that row for the whole state (engineering default).

**Expected answers for the special callers** (codes are S05's and S22's; the oracle holds this table).

| Caller | `member` or `role` route | `device-upload` route |
| --- | --- | --- |
| Anonymous | 401 `sign_in_required` (S02) | 401 `sign_in_required` |
| Switched off | `member_switched_off` | The session is refused; the upload credential is accepted and the record is held |
| A locked owner (`frozen`) | `frozen` | The session is refused with `frozen`; the upload credential is accepted and the record is held. The phone sends on the credential after `frozen` as after `session_expired` (PA-34, security.md section 4), so a locked owner's phone keeps collecting and its households wait on the server (S41) |
| Replaced phone | `phone_replaced` | The session is refused; the upload credential is accepted and the record is held |
| Upload credential alone | `credential_not_allowed` | Accepted; the record is held |

**Configuration.** `api_pages_enabled`: true on development and test, forced false when the environment is live. The server refuses to start on live with it set true.

## UI and UX

None. No screen is added or changed. The Home component test only proves that Add household does not depend on role.

## Security and privacy

- Enforce: every route is in `routes.yaml`; closed by default stays true for anything new.
- The contact view is the only path for a member's number. An owner's or super admin's number, and its last four digits, are sent only to that person, to owners and to super admins (PE8).
- The recorder exists only in the test application. It can never be loaded by the program itself; a test asserts that.
- Protected numbers in the scan: the synthetic number of every member who holds an owner or super admin assignment in any fixture, searched as ten digits, with and without spaces, hyphens and the `+91` or `0` prefix.
- Log and audit as S22: one `access.refused` entry per refusal, IDs only. The generated suite checks the entry exists for each refused case.
- Never store: recorded response bodies outside the CI run's working folder. They hold synthetic data only.

## Tests

All server tests run against a real PostgreSQL with the permission world of S22.

| Test | Level | Expected |
| --- | --- | --- |
| Generated cases, real routes | Interface, generated | Every case equals the oracle; totals printed |
| Generated cases, 13 probes | Interface, generated | 13 x 33 cases equal the oracle |
| List probe | Interface | For each role, the returned ID set equals the expected set, inside and outside the area |
| Special callers | Interface, generated | The table above, on every route that is not `public` |
| Oracle independence | Unit | The oracle imports nothing from `core/permissions`; a deliberately wrong cell in a copy of the file makes cases fail |
| Completeness | CI | A probe with no builder fails; a route with no entry fails |
| Contact view | Unit | A 7 by 7 table of caller role against target role; own number always visible to its holder |
| PE8 scan | Whole server suite | 0 hits; the leaky probe gives exactly 1 hit and fails the step |
| CO1, server | Interface | 14 uploads by 7 roles are Active |
| CO1, app | Component (Jest) | Add household enabled for 7 of 7 roles |
| API pages | Start-up, interface | Absent with the live configuration; present on development |
| Old versions | Replay of S09's recorded requests | All pass after the retrofit |
| Guards | Unit | Naming `record.delete` in a route entry fails |

Fixtures: the permission world; `special-callers`; `protected-numbers`; the Phase 1 request recordings.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A later stage adds a route and forgets its entry or its builder | CI fails and names the route |
| The check and the oracle are both wrong in the same way | Less likely because they share no code; the probes pin each cell kind to a hand-written expectation |
| A handler adds a number to an answer without the contact view | The CI search fails; the scan fails if the number is a protected one |
| The retrofit changes what an old app version receives | The replay of recorded requests fails; the change is undone |
| A member is switched off between two requests | The next request is refused; nothing is cached across requests |
| The live configuration is started with the API pages on | The server refuses to start |
| The generated suite grows too slow | The job prints the slowest routes; cases are run in parallel workers, never thinned out |

## Acceptance criteria

- [A] Every route of the running program has exactly 1 entry in `routes.yaml`, and every entry is a route; no "not yet mapped" list remains. The count is recorded.
- [A] Each `member` and `device-upload` route has 12 generated cases and each `role` route 33; 0 cases differ from the oracle. The totals are recorded.
- [A] The 13 probe routes give 429 cases (13 x 33) with 0 differences.
- [A] The list probe returns, for each of the 7 roles, exactly the expected IDs and 0 IDs from outside the caller's scope.
- [A] Each of the 5 special callers receives the stated answer on every route that is not `public`; the upload credential is accepted by exactly 2 routes.
- [A] Every refused generated case has exactly 1 `access.refused` audit row, holding IDs only.
- [A] The oracle imports nothing from `server/app/core/permissions`, and a wrong cell planted in a copy of `actions.yaml` makes at least 1 case fail.
- [A] A route without an entry and a route without a request builder each fail CI (shown once each).
- [A] The PE8 scan finds 0 protected numbers in answers to callers who are neither owner nor super admin, across the whole server suite; the leaky probe is caught (1 of 1).
- [A] The contact view passes all 49 cells of its caller-by-target table.
- [A] One household uploaded inside and one outside the area by a member of each of the 7 roles gives 14 Active rows; the Home component test finds Add household enabled for 7 of 7 roles.
- [A] With the live configuration the documentation pages and the schema route answer "not found", and the server refuses to start with them enabled.
- [A] The recorded requests of the Phase 1 build replay with 0 failures, and the OpenAPI contract check reports no change.
- [A] No entry names `record.delete` or `record.change_own_unsent`; the guard test fails when one is added.
- [A] The `permissions` job finishes in under 5 minutes (engineering default).
- [X] On the hosted live environment the documentation pages answer "not found" (stand-in now: the local stack with the live configuration).
- [A] The oracle reads cells marked amended (PA-37) exactly as other cells: for `invite.sanchalaka` it expects a sanchalaka inside the area allowed and outside `not_found`, and a planted reversal of that cell to No makes at least 1 case fail.

## Completion conditions

- Progress notes hold a table of all 34 rows of the Part 4 matrix with the stage that gives each its route: S23 (enrol, own entries); the phone only (change own record before sync, S18); S24 (the five invite rows); S27 (deactivate, replace or move; the held list); S28 (organisations, the viewing switch, named records, team lists); S33 (add an owner); S34 (basic counts); S36 (the map, assign from the map); S37 (duplicates); S38 (corrections, held review); S39 (withdrawals, erasure); S40 (verification calls, the quality marker); S42 (the status card); S47 (named data requests); S55 (announcements); S56 (form changes); the closure tools C01 (close the census); none ever (delete a record).
- No handler outside `core/permissions` decides access by its own comparison (the search added in S22 still passes).
- The case totals and the job's run time are recorded.

## Documentation updates

- `docs/architecture/security.md` section 6: `own_data.use`; the `action` field on `member` and `device-upload` entries; the special-caller answers.
- `.claude/rules/access-audit.md` and `server-api.md`: how to add a route (registry, `routes.yaml`, request builder, interface tests); numbers only through the contact view.
- `.claude/rules/tests-ci.md`: the real command for the `permissions` job and the scan.
- OpenAPI snapshot: confirmed unchanged. `docs/data-dictionary.md`: no change.
- `docs/FIELD-VERIFICATION.md`: the [X] row.

## Handoff

- **S24 to S28** and every later route stage receive: the generator, the oracle, the request-builder pattern and the recorder. A new route needs an entry and a builder; its 33 cases then exist without more work.
- **S24, S25, S27, S28** use `contact_view` for every name and number they return. **S25** uses `leaders_above.read` with it.
- **S26, S27, S41** make the special-caller states real (replaced phone, switched off, frozen); the fixtures here then also run through the real routes.
- **S28** builds the `viewing_on` and `task_bound` hooks; the probes for those two cells move from "not met" to both outcomes.
- **S31** quotes the suite's totals in the Phase 3 acceptance list. **S52** adds the scripted attacks.
- Stand-ins left: probe routes and the recorder (they stay, in the test application only); the local stack in place of live for the API-pages check (gate G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D6 | Input with stand-in: synthetic owners and super admins supply the protected numbers |
| D11 | Default adopted: the admin role over a district is the district level in every generated case |
| D14 | Input with stand-in: the local production-like stack stands for the hosted live environment |

## Master plan sections implemented

- Part 9: server rules layer ("every route is tested against every role"). Part 16: test 3 (the permission matrix test).
- Part 4: the permission matrix, as tests; the rows "Enrol households" and "See own entries and their sync state" as routes.
- Part 3: PE7, PE8, CO1. Part 18, Stage 3: "the permission check on every route, with its generated tests"; the two acceptance lines quoted under Why.

## Progress notes

- [ ] 1 Route inventory and count
- [ ] 2 `own_data.use` and the schema change
- [ ] 3 Every route entered; no unmapped list
- [ ] 4 Handlers moved onto `scope_filter`
- [ ] 5 Contact view and its CI search
- [ ] 6 Test application and probes
- [ ] 7 Oracle
- [ ] 8 Request builders and the completeness check
- [ ] 9 Generator
- [ ] 10 Special callers
- [ ] 11 Recorder and PE8 scan
- [ ] 12 CO1, server and app
- [ ] 13 API pages off on live
- [ ] 14 Guards
- [ ] 15 CI job and documentation updates
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

- 2026-12-21: updated for PA-34, PA-37, PA-38 (owner's decisions of 2026-12-21): suspended caller uploads held; oracle follows amended cells.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): the suspended test caller becomes a locked owner; one amended cell.

Session log (newest first): none yet.
