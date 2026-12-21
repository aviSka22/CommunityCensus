# S33. Approvals mechanism and the audit trail in full

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** One approvals mechanism serves every two-person action: one request table, one decision row per confirmer, one policy per kind, one screen, one log and one expiry rule. Nine kinds are registered; two are switched on here (new owner, and the access case of PA-38, which replaces bulk switch-off) and the rest by the stages that own them. The audit trail covers every action the plan lists, and a catalogue with a test per action proves it.

**Why.** The most dangerous actions need two people, and all of them run through one mechanism (Part 9, "Actions that need two people"; PA-17, PA-20). Every sensitive action must leave a trace the owners can read (Part 9, "The audit trail"). S37, S38, S39, S47, S49 and S56 all call this mechanism instead of building their own.

Requirement codes delivered here: QL9 (the audit trail in full; alerts and the digest are S41). It also provides the two-person rule that QL2, QL3 and QL4 need; those codes are delivered in S37 and S39.

## Scope

**In scope.**

- Tables `approval_request` and `approval_decision`; the policy file with one entry per kind; the nine kinds of security.md section 8.
- The rules: a confirmer is a different eligible person; nobody confirms their own request or an action on their own records; a request can need more than one confirmer and named roles among them; every decision carries a step-up proof.
- Expiry after 7 days with a reminder at 48 hours. An erasure request never closes by time: it returns to waiting.
- The functions other stages call: `create_request`, `register_kind` (policy, effect, description), `decide`.
- Routes to list, open and decide requests; the Approvals screen with "Waiting for you" and "Asked by me".
- Two kinds switched on: `new_owner` (through S24's invite route) and `access_case` (PA-38, [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md)): opened by S27's objection ("This is a mistake") or automatically by a suspension (S41), decided when two panel votes agree, never closed by time, the owner the final appeal. The bulk switch-off kind is dropped.
- The panel duty: `member.panel_duty` (`member` or `reserve`), set by `tools/people/panel-duty` on the committee's written list (engineering default). It grants no read of family records. Selection advice is in ADR-0042.
- System notices: approval waiting, approval reminder, approval result.
- The audit catalogue: every audited action of Part 9 with its writer and its test; a coverage check over the route registry; the check that risky routes ask for a step-up proof.
- Audit checkpoints verified at volume; `tools/audit/verify` and `tools/audit/search` for the technical team (Part 12: a search is run on an owner's written request).

**Out of scope.**

- Each workflow and its screens: duplicates [S37](S37-duplicate-finding-review.md); corrections and held records [S38](S38-held-records-corrections.md); withdrawal and erasure [S39](S39-withdrawals-erasure-family-requests.md); named data request [S47](S47-named-data-request-weekly-sheet.md); full export release [S49](S49-portable-export-data-dictionary.md); form change [S56](S56-forms-area-data-team.md). Closing the census: closure tools (C01).
- Owner alerts, the daily digest, push and emergency suspension: [S41](S41-owner-alerts-digest-push-freeze.md). Audit search for owners: the desktop application (S69).

## Dependencies and inputs

**Earlier stages.**

- [S28](S28-team-tab-organisations-viewing-switch.md): the Team landing with its "Waiting for you" group, where the Approvals row and its count go; team lists and the member profile, used to show who a people request names; the `task_bound` hook.
- [S31](S31-demo-sign-in-phase3-pilot-build.md): the Phase 3 acceptance record and the pilot build. Through it everything before the pilot is an ancestor, including S30's privacy canary and `send_alert`, which this stage's criteria use.

Reached through it: the audit writer, `audit_event`, the 5-minute audit checkpoint, `job`, `job_schedule`, `config` and the repeat-key helper (S02); `require_step_up` and the phone's `prove()` (S19); the one check, `second_person`, `with_owner`, `assert_not_own`, `routes.yaml` (S22) and the generated tests (S23); the invite route and invitation table (S24); system notices as kind and parameters, and the inbox (S26); the access request, `access_objection` and reactivation with reason `stop_reversed` (S27); the privacy canary (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named owners and super admins (D6) | Synthetic members of the permission world (S22) |
| Kannada wording of the screen and notices (OQ-16) | Written in the session, marked awaiting review |
| Who may release a full export (OQ-23) | The kind is registered and switched off; no route can create one |

## Read first

- `docs/architecture/security.md` sections 3, 6, 8, 9 and 10; `data-model.md` sections 2, 3 and 10; `system-overview.md` sections 4 and 6; `screen-map.md` (Team; "What a notice opens"); `design-system.md` sections 4, 5 and 10.
- `docs/decisions/0027-approvals-with-several-confirmers.md`, `0010`, `0023`, `0025`, `0026`. `docs/plan-amendments.md`: PA-14, PA-17, PA-20, PA-36, PA-38. ADR-0042.
- Master plan Part 4 (rules for every role; delegation and approvals), Part 9 (administrative actions; two people; alerts; audit trail), Part 12 (guard rails).
- Rules: `access-audit.md`, `server-api.md`, `database.md`, `ui-i18n.md`, `privacy-and-data.md`, `tests-ci.md`.

## Implementation activities

1. Migration: `approval_request`, `approval_decision`, `invitation.approval_request_id`, `member.panel_duty`, the `config` rows; append-only trigger on `approval_decision`; data dictionary in the same commit.
2. `data/reference/approvals/policy.yaml` with its JSON Schema and loader (checked at start and in CI): the nine entries of the policy table below. An entry whose actions do not exist yet names none: `full_export_release` names its actions only when S49 adds them, so the loader's unknown-action rule (S22) never stops the server. `reasons.yaml`: coded reasons per kind and the common decline reasons.
3. `server/app/core/approvals/`: `register_kind`, `create_request`, `decide`, eligibility (below), `list_for`. The last confirmation's transaction does, in this order: lock the request row; insert the decision; set the request's state to `approved`; run the kind's effect. If the effect raises, all three are rolled back and the answer is `effect_failed`. An effect may therefore check that its request is `approved` with its confirmations. Each kind sets `area_id` when the request is made: the subject's own area for a one-subject kind; the State row for state-wide kinds and for `access_case`.
4. Routes `GET /v1/approvals`, `GET /v1/approvals/summary`, `GET /v1/approvals/{id}`, `POST /v1/approvals/{id}/decisions`: registry, `routes.yaml`, OpenAPI snapshot, interface tests.
5. Worker jobs `approvals.remind` and `approvals.expire` (every 15 minutes, in `job_schedule`), with the erasure rule.
6. Kind `new_owner`: S24's invite route with role owner creates the invitation held back and a request; the effect makes the invitation live. Kind `access_case`: S27's objection creates a case for its `access_objection` row (open objections are moved over once), and S41's suspension will create one. Two `confirm` votes uphold the objection and the effect reverses it (S27's reactivation with reason `stop_reversed`; for a suspension, S41's lift); two `decline` votes dismiss it. A single vote decides nothing. Excluded: the asker, the confirmer and the person. A reserve votes only on a case where one of the five is excluded.
7. System notice kinds `approval_waiting`, `approval_reminder`, `approval_result` (S26 model), worded on the phone.
8. The Approvals screen and the Approval request view; the Approvals row with its count on the Team landing, registered through S28's `register_waiting` with the same query as `GET /v1/approvals/summary`; the "reviews waiting" line on Home reads the same count.
9. `data/reference/audit/actions.yaml`: the audit catalogue. Enter every action written by S02 to S33; enter the actions of later stages as `pending` with their stage.
10. Coverage checks in CI: every route that writes or reads a named record names a catalogued action; every catalogued action that is not `pending` has a test that performs it and finds exactly one entry; every route marked risky has `step_up: true`.
11. `tools/audit/verify` (recompute every checkpoint) and `tools/audit/search` (by actor, subject, action and time; prints IDs only; audited as a named technical person). It is the one audit search tool: S46 adds the owner's written request reference and paging to it, and adds no second tool or catalogue entry. The volume test.
12. Wording keys, screenshot and Maestro flows, documentation updates.

## Files and modules

- `server/app/core/approvals/` (`policy.py`, `service.py`, `eligibility.py`, `routes.py`, `jobs.py`); `server/app/core/audit/` (`catalogue.py`, `coverage.py`); `server/migrations/`; `server/tests/approvals/`, `server/tests/audit/`.
- `server/app/modules/people/` (the two wired kinds); `tools/people/panel-duty`. `data/reference/approvals/`, `data/reference/audit/`.
- `apps/mobile/src/screens/team/approvals/`; `apps/mobile/src/services/approvals/` (in memory only); `apps/mobile/src/i18n/en.json`, `kn.json`.
- `tools/audit/`; `tools/synthetic/` (fixture `approvals-world`, built on the permission world).

## Database changes

**`approval_request`** (new). Only `state`, `expires_at`, `reminded_at`, `expiry_count`, `closed_at` may change after insert; nothing is deleted.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `kind` | text | One of the nine codes below |
| `subject_kind`, `subject_id` | text, uuid | The owning module's row or the record acted on |
| `area_id` | uuid | The area the subject lies in; the State row for state-wide kinds |
| `requested_by`, `requested_role`, `requested_at` | uuid, text, timestamp with zone | Not null |
| `reason_code`, `note` | text, text | Code from `reasons.yaml`, not null. The note is optional and stays in this row only. |
| `params` | jsonb | IDs, codes, dates and numbers only, checked against the kind's schema. Never a name, number or answer. |
| `excluded_member_ids` | uuid array | Members who may not confirm besides the requester: the collector, the person who logged a family's request, members a request names |
| `confirmations_needed`, `must_include_roles` | smallint, text array | Copied from the policy when the request is made |
| `state` | text | `waiting`, `approved`, `declined`, `expired` |
| `expires_at`, `reminded_at`, `expiry_count` | timestamp, timestamp, integer | Count starts at 0 |
| `closed_at` | timestamp with zone | Null while waiting |

Indexes: `state, kind, area_id`; `requested_by, state`; `subject_kind, subject_id`; `expires_at` where waiting. Unique: one waiting request per `kind`, `subject_id` and `params ->> 'operation'`.

**`approval_decision`** (new, append-only by privileges and trigger): `id` uuid; `request_id` uuid, references the request; `decider_id` uuid; `decider_role` text (the role whose cell allowed it); `decision` text, `confirm` or `decline`; `decline_reason_code` text, null on confirm; `step_up_challenge_id` uuid, unique, null, references `step_up_challenge`; `device_id` uuid, null (both set for every decision in the first release, by a check; S58 adds a desk proof as the other allowed kind, PA-43); `decided_at` timestamp with zone. Unique on `request_id, decider_id`.

**`invitation`** gains `approval_request_id` (uuid, null). An invitation whose request is not approved is not live: no OTP is sent for it.

**`config`**: `approval_expiry_days` 7; `approval_reminder_hours` 48 (security.md section 10).

Phone database: none. Lists are held in memory with their fetch time.

**The policy, per kind** (`policy.yaml`). "Ask" and "Confirm" are actions of `actions.yaml` (S22); scope and area come from the one check.

| Kind code | Ask (who) | Confirm (who) | Confirmations; must include | Also excluded | Closes by time | Switched on in |
| --- | --- | --- | --- | --- | --- | --- |
| `named_data_request` | `named_request.raise`: owner, super admin | `named_request.approve`: a different one | 1 | none | Yes | S47 |
| `erasure` | `family_request.log`: taluk leader or above, in area | `erasure.approve`: owner or super admin | 2; one owner | Who logged it; the collector | No | S39 |
| `duplicate_mark` (operation `mark` or `reverse`) | `duplicate.propose`, `duplicate.reverse_propose`: taluk leader or above, in area | `duplicate.confirm`, `duplicate.reverse_confirm`: a second leader in the area or above | 1 | Collectors of both records | Yes | S37 |
| `withdrawal` | `withdrawal.propose`: owner, super admin, admin in area | `withdrawal.confirm`: a different owner or super admin | 1 | The collector | Yes | S39 |
| `form_change` | `form.draft`: data team | `form.publish`: a second data team member; an owner as well for a core question | 1; data team. Core: 2; data team and owner | none | Yes | S56 |
| `new_owner` | `owner.add`: owner | `owner.add`: a second owner | 1; owner | The person proposed | Yes | Here |
| `access_case` | None: opened by an objection (S27) or a suspension (S41) | `access_case.decide`: panel duty | 2 agreeing votes | The asker, the confirmer, the person | No | Here |
| `full_export_release` | Owner (action added by S49) | A different owner | 1; owner | none | Yes | S49, after OQ-23 |
| `census_close` | `census.close`: owner | `census.close`: a second owner | 1; owner | none | Yes | Closure tools |

Each entry also holds `enabled`, `subject_kind`, the `params` schema, `reason_codes` and `notify` (who gets the waiting notice). A kind that is not enabled cannot be created or decided.

## API changes

All four are class `role`; the action is taken from the request's kind through the policy (`action_by` in `routes.yaml`). Requests are created by the owning module's own route, never by a generic route.

| Route | Request | Answer | Errors | Repeat key and audit |
| --- | --- | --- | --- | --- |
| `GET /v1/approvals` | `list`: `waiting_for_me`, `asked_by_me` or `decided_by_me`; `cursor`; `limit` 1 to 50 | `items[]`: `id`, `kind`, `operation`, `area` (ID and two names), `requested_at`, `expires_at`, `state`, `confirmations_given`, `confirmations_needed`, `requested_by` (ID, name, role; never a number); `next_cursor`; `fetched_at` | 422 `bad_list`, `bad_cursor` | A read. No audit: no named record is returned. |
| `GET /v1/approvals/summary` | none | `waiting_for_me`, `asked_by_me_waiting` | session codes | A read |
| `GET /v1/approvals/{id}` | none | The item fields; `reason_code`; `note`; `summary` (built by the kind's description function: codes, counts, area names, member names for people kinds; never a family's name or number); `decisions[]` (decider ID, name, role, decision, time); `task` (`kind`, `id`) when a record must be read on the owning stage's screen; `can_decide` and, if not, why | 404 `not_found` (also when out of scope) | Audit `approval.viewed` |
| `POST /v1/approvals/{id}/decisions` | `decision`: `confirm` or `decline`; `decline_reason_code` (required on decline); the two step-up headers | `state`, `confirmations_given`, `confirmations_needed`, `effect` (`applied` or `none`) | 403 `own_request`, `own_records`, `step_up_required`, `step_up_invalid`, `step_up_expired`, `step_up_replayed`; 404 `not_found`; 409 `already_decided`, `request_closed`, `role_needed` (the last place must go to a role still missing), `kind_off`, `effect_failed` | `Idempotency-Key`; a repeat returns the first answer. Audit `approval.confirmed` or `approval.declined`, and `approval.completed` with the effect's own action. |

**Eligibility**, checked in this order inside `decide`: the kind is enabled; the request is waiting and not past `expires_at`; the caller's live assignments give the kind's confirm action over `area_id` (otherwise `not_found`), and for `access_case` the panel duty; the caller is not the requester and not in `excluded_member_ids`; the caller has not decided this request; the caller's role can still fill a place (`must_include_roles`); the step-up proof is good. A decline by one eligible person closes the request, except `access_case`, which closes only when two votes agree. `waiting_for_me` lists exactly the requests that pass the first five tests, with the area limit inside the query.

**Changed routes.** S24's invite route with role `owner` now answers 202 with `approval_request_id` instead of `needs_second_person`. S27's objection now opens an access case, and the owners are told of the case instead of deciding it (PA-38).

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Approvals, with "Asked by me" | Team landing, "Waiting for you"; the approval notices | Shape of rows | "Nothing is waiting for you" | Needs network and says so; shows no stale list | "Could not load. Nothing was changed." with Try again |
| + Approval request (new row in the screen map) | Approvals | Shape | Not applicable | Needs network | As above; a refused decision shows its sentence |

- Two segments: "Waiting for you" and "Asked by me". Each row: what is asked in words, the area, who asked, days left, "1 of 2 confirmed".
- The request view shows the reason, exactly what will change, who has decided, and one main action. Confirm and Decline open the risky-action sheet of S04 (reason on decline, what will change, "Confirm it is you"). For an access case the two buttons read "Reverse it" and "Keep it", and the view shows no family's details. Success: a tick and "Confirmed. One more person is needed" or "Done".
- Where a record must be read first (a duplicate pair, an erasure), a button opens the owning stage's screen; this stage shows no family's details.
- A requester sees their own request with no decision buttons. Kinds the role cannot confirm never appear.
- Wording keys under `approvals.*` and `notices.approval*`; a label per kind, reason code and error code.

## Security and privacy

- Enforce every rule on the server; the app's buttons are a convenience. A decision without a fresh step-up proof is refused, and a proof is used once.
- The effect runs in the same transaction as the last confirmation: either both are stored or neither.
- A policy change never alters a waiting request: the numbers are copied onto the request.
- Log and audit IDs and codes only. The note is never copied to the audit trail, a notice, a digest or a push (security.md section 9).
- Notices carry the kind and the request ID; the push title names no person, area or family.
- `tools/audit/search` prints IDs only, runs with a named personal account and writes `audit.searched`.
- Never store: a family's name, number or answer in `params`, `summary` or any audit entry. The privacy canary of S30 runs over this stage's tests.

## Tests

All against a real PostgreSQL with fixture `approvals-world`: the permission world of S22 plus 3 owners, 3 super admins, 3 data team members, and a test kind with a recording effect and a plain and a "core" variant (the shape of `form_change`). The generated rule tests run against a test policy that switches on every kind with a recording effect; the real policy file is checked separately.

| Test | Level | Expected |
| --- | --- | --- |
| Policy loader | Unit | Nine kinds load; each of 6 bad files is refused; the server does not start on one |
| Generated rule tests, per kind | Interface | For each of 9 kinds: requester refused; excluded member refused; role without the action gets `not_found`; out of area gets `not_found`; eligible person accepted; no proof refused; replayed proof refused; second decision by the same person refused |
| Several confirmers | Interface | Erasure: super admin then super admin answers `role_needed`; super admin then owner completes. The test kind's core variant: two confirmers of its role answer `role_needed`; one of them and an owner complete. The real `form_change` is proved in S56, which builds `core_questions_only`. |
| Atomic effect | Interface | An effect that raises leaves no decision row and the request waiting; an effect that reads its request sees it `approved` with its confirmations |
| Expiry | Interface, injected clock | Reminder once at 48 hours; expired at 7 days and then refused; an erasure request stays waiting with `expiry_count` 1 and a new date |
| New owner; access case | Interface | One owner alone cannot add an owner; a second can. An objection opens 1 case; one vote decides nothing; two "Reverse it" votes reactivate the member; two "Keep it" votes dismiss; the asker, the confirmer, the person and a member without panel duty are refused; the case is still open after 30 days |
| Lists | Interface | `waiting_for_me` equals the set that `decide` would accept, for every member of the fixture |
| Audit catalogue | Generated | One passing test per catalogued action; 0 routes without an action; 0 risky routes without step-up |
| Proof columns | Database, application login | A decision row with a null `step_up_challenge_id` or a null `device_id` is refused by the check (2 of 2); the columns themselves are nullable, ready for S58's desk proof (PA-43) |
| Audit at volume | Database | 1,000,000 synthetic audit rows: checkpoints verify; one altered row is found |
| Screens | Component, screenshot matrix, Maestro `approval-two-phones` | Five states; a request made on one emulator session is confirmed on a second |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A leader's unlocked phone is picked up | No decision passes without "Confirm it is you" |
| An approver is away | Any other eligible person decides; a reminder goes at 48 hours; the request expires at 7 days and the requester is told |
| An erasure request passes 7 days | It stays waiting, the eligible confirmers are reminded, and the event is catalogued for the owners' digest (S41) |
| Two people confirm at the same moment | A row lock on the request serialises them; the second sees the new state |
| The subject changed before the last confirmation (member already switched off, record already withdrawn) | The effect raises, nothing is stored, the answer is `effect_failed` with a sentence |
| Only one owner is active | A new-owner request cannot complete; the committee's written set-up route of S22 remains |
| The reply to a decision is lost | The repeat with the same key returns the first answer; nothing is applied twice |

## Acceptance criteria

- [A] The nine kinds load from `policy.yaml` and the server starts; at this stage only `new_owner` and `access_case` are on, `full_export_release` names no action, and no route can create or decide a kind that is off (7 refusals).
- [A] Against the test policy that switches on all 9 kinds with a recording effect, the 8 generated rule tests pass for each kind (72 tests).
- [A] An erasure request needs 2 confirmers with at least 1 owner, and neither the logger nor the collector can confirm (4 cases).
- [A] The test kind's core variant needs a confirmer of its role and an owner, and its plain variant needs 1 confirmer of its role (3 cases); the real core form change is proved in S56.
- [A] A decision without a step-up proof, with a replayed proof and with a proof over a different body is refused (3 refusals), and each failure writes 1 audit entry.
- [A] An effect that fails leaves 0 decision rows and the request waiting.
- [A] With the clock moved: 1 reminder at 48 hours, expiry at 7 days, and an erasure request still waiting after 8 days.
- [A] One owner cannot complete `new_owner`; with a second owner the invitation becomes live. An access case is decided only by two agreeing panel votes (1 vote: still open; 2 "Reverse it": member reactivated; 2 "Keep it": dismissed), and is still open after 30 days (PA-38).
- [A] `waiting_for_me` returns exactly the decidable set for all members of the fixture, with 0 requests from outside their area.
- [A] The coverage check reports 0 state-changing or record-reading routes without a catalogued audit action, and 0 non-pending catalogue actions without a passing test.
- [A] Every route whose action is on the step-up list of security.md section 3 (PA-36) has `step_up: true` (0 exceptions).
- [A] No audit row, notice, log line or push payload produced by this stage's tests holds a canary name, number or note text.
- [A] With 1,000,000 audit rows, `tools/audit/verify` passes in under 10 minutes on the CI runner and fails after one row is altered.
- [A] The four routes are in the registry, `routes.yaml` and the OpenAPI snapshot, with tests for good input, bad input and a repeat.
- [A] Screen checklist for Approvals and Approval request: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; every control named for screen readers; every target at least 48 by 48; both say they need network when offline.
- [F] On two physical phones, an owner raises a new-owner request and a second owner confirms it with a fingerprint or PIN.
- [A] `tools/audit/search` by actor, subject, action and time on the 1,000,000-row set prints IDs only, refuses to run without a named personal account, and writes exactly 1 `audit.searched` entry per run.
- [A] On an access case the asker, the confirmer, the person and a member without panel duty are each refused (4 refusals); a reserve is refused unless one of the five is excluded; a panel member's session reads 0 named household records.
- [A] The database refuses an `approval_decision` row with no step-up challenge or no device (2 of 2), by its check rather than by not-null columns (PA-43).

## Completion conditions

- The list of audited actions in `.claude/rules/access-audit.md` equals the catalogue; the count of actions is recorded in Progress notes.
- Every row of the Part 9 audit list (sign-ins, invitations, role and area changes, reads of a named record, record versions, decisions, downloads, form changes, messages, settings) maps to catalogue actions, written to `audit_event` or, for record versions, to the ledger. The mapping is in the catalogue file.
- Every S27 objection, open or new, has exactly one access case, and no `bulk_switch_off` kind or cap remains (PA-38).

## Documentation updates

- `docs/data-dictionary.md`: the two tables, the invitation column, the two `config` rows.
- `docs/architecture/data-model.md` section 2: the two new tables.
- The OpenAPI snapshot: four routes and the two changed answers. `routes.yaml`.
- `docs/architecture/screen-map.md`: the Approvals row; add "+ Approval request"; add the approval result notice under "What a notice opens".
- `docs/architecture/security.md` section 8: the policy file, `must_include_roles`, the eligibility order, if a detail changes while building.
- `.claude/rules/access-audit.md`: how a stage registers a kind and catalogues an audit action; the commands of the coverage checks.
- `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S37** switches on `duplicate_mark` (both operations); **S39** switches on `withdrawal` and `erasure`; **S47** `named_data_request`; **S49** `full_export_release` (after OQ-23, adding its derived action); **S56** `form_change` with the core variant, and builds `core_questions_only`. Each calls `register_kind` with its effect and description, adds its reason codes, and adds no table or screen for approving.
- **S38** uses `assert_not_own` and the risky-action pattern; its correction approval has one approver and is not one of the nine kinds.
- **S41** reads the audit catalogue's `owner_alert` and `digest` marks to build alerts and the digest, and adds push to the three notice kinds. **S42** reads nothing new. **S43** checks the audit checkpoints in its recovery tests.
- Every later stage enters its audit actions in the catalogue (replacing `pending`) with a test; the coverage check fails otherwise.
- Stand-ins left: two kinds switched off (S49 and the closure tools); Kannada awaiting review (G2).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-23 | Owner decision before gate G2: full export release stays off until confirmed; default two owners |
| D6 | Input with stand-in: synthetic owners and super admins |
| D15 | Owner decision before gate G3: `census_close` is registered only, for the closure tools |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |
| OQ-32 | Default adopted: taluk leaders and above, in their area, log a family's request and so ask for an erasure (`family_request.log`); the owner may widen it to hobli leaders |

## Master plan sections implemented

- Part 9: actions that need two people (one mechanism, one screen, one log, one expiry rule); the administrative actions layer (proof again, for the PA-36 list); the audit trail. Part 4: nobody approves their own request or records; add an owner; delegation and approvals.
- Part 12: guard rails (reason, what will change, proof again; the bulk rule dropped by PA-38, every stop needing two people); the audit search by the technical team. Part 10: the `approval_request` sketch, as amended by PA-17.
- Part 3: QL9. Part 18, Stage 4: "the approvals mechanism", "the audit trail in full", "approval rules" tests.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Policy and reasons files, loader
- [ ] 3 Core functions and eligibility
- [ ] 4 Four routes
- [ ] 5 Reminder and expiry jobs
- [ ] 6 `new_owner` and `access_case` wired
- [ ] 7 Notice kinds
- [ ] 8 Approvals screen, request view, counts
- [ ] 9 Audit catalogue
- [ ] 10 Coverage checks
- [ ] 11 `tools/audit/verify`, `search`, volume test
- [ ] 12 Wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): a database test for the proof-columns check; one criterion appended.
- 2026-12-21: updated for PA-36, PA-38 (owner's decisions of 2026-12-21): access case replaces bulk switch-off; panel duty; step-up list.
