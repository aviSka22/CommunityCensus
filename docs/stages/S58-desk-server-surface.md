# S58. Desk server surface: grants, the reading login, the desk process and the contract

Phase 7: Desktop foundation (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The server can serve a desktop without touching collection. The same server image runs in a fourth mode, `desk`, on its own host name and pool, mounting only routes declared `client: desk` in the route registry's new `client` field (`phone` by default), and the phone API mounts none and refuses to start if it would. A reading login, `census_reader`, reads with a 20-second limit and never sees submission bytes. Owners give desk grants: `stats` and `records` by one owner, export rights only after a second owner confirms on the grant itself with their authenticator code (S33's approvals are not used). Five desk actions are added to the matrix and the plan's reserved actions switched on, for the desk roles only. A desk-only role, `viewer` (OQ-36, answered 2026-12-21), lets an owner give other senior officials desk access to named districts, never the state; a viewer has no action in the phone app, and the phone's code request treats a number whose only role is `viewer` as not invited, the one change this stage makes to phone sign-in. An unused desk process holds no database connection. A concurrency limiter answers `try_later` past 4 heavy queries, 3 chunk streams or 2 requests per person. The reports contract gains a v1.1 section for desk paths. No desktop code exists yet; tests use desk sessions made by a fixture.

**Why.** Part 22 asks for the app's role-and-area rule, named-data rights and logs, and that heavy reading never slows a phone's sync ("Keeping it fast without touching the phones"). The owner decided a read-only Electron application (PA-40) whose exports need one second owner per right (PA-41), on a backend prepared before collection (PA-43). ADR-0047 sets the three locks on every desk request; ADR-0048 sets the reading login, the desk process and the limits.

Requirement codes delivered here: none; supports PA-40, PA-41, PA-43 and master plan Part 22.

## Scope

**In scope.**

- The route registry's `client` field (`phone` by default; `desk`; `both` only for the two health routes) and process mode `desk` of the one image (ADR-0048): host name, pools, mounting by `client`, the start-up check both ways.
- The reading login `census_reader` and its grants; the desk writing login `census_desk` and its grants; the standby connection where configured; the replay check helper.
- Tables `desk_grant` (with its own second-owner confirmation columns) and `desk_computer` (desktop-application section 8). No column is added to a phone table.
- The desk request resolver (the three locks of desktop-access-control section 1) and the grant-right dependency.
- The second-owner confirmation of an export right, recorded on `desk_grant` with the desk proof (below); S33's approvals tables and kinds are neither used nor changed.
- The five desk actions `export.records`, `export.named`, `export.contact`, `desk.grant`, `desk.audit` added to the matrix, and the plan's reserved actions switched on, for owners, super admins, admins and the data team; the `viewer` column switched on (OQ-36 answered): desk only, districts only, at most `stats`, `records` and profile-only `export`.
- Table `desk_viewer_area`; the one check's assignment loader adds viewer districts for desk sessions only; S24's code-request eligibility refuses a viewer-only number (`not_invited`, same body, timing and no SMS).
- Routes `GET /v1/desk/me`, `GET` and `POST /v1/desk/grants`, `GET /v1/desk/grants/candidates`, `POST /v1/desk/grants/{id}/renew`, `/end` and `/decisions`; `POST /v1/desk/viewers` and `POST /v1/desk/viewers/{member_id}/end`.
- Desk `config` rows; the concurrency limiter; audit actions; generated permission tests.
- `docs/contracts/reports-v1.md` extended with section "v1.1: desk paths".

**Out of scope.**

- Any desktop code, screen or build: S59. Desk sign-in, the authenticator, issuing desk sessions, binding computers, the key part: S60.
- Reading records, freshness: S61. Search: S62. Statistics and report indexes: S63. Export series, runs and chunks: S64.
- The owner screens for grants: S60. Audit search and the export register: S69. The hosted load run with desk traffic: S70.

## Dependencies and inputs

**Earlier stages.**

- [S33](S33-approvals-audit-trail.md): the audit catalogue and its coverage checks, and the fixture `approvals-world`. Its approvals tables, kinds and `decide` are not used.
- [S48](S48-analytics-proof-reports-contract.md): `docs/contracts/reports-v1.md` and `check-contract`; the reserved paths and actions in `routes.yaml`; `analytics-1l` and `analytics-30l` with their recipe; the interference tool; the compose `standby` profile.
- [S57](S57-iphone-complete-release-acceptance.md): S57 TESTED, so every first-release stage is TESTED and the phone routes are frozen behaviour; gate G3 need not be signed (PA-48).

Reached through them (TESTED before this stage starts): the route registry, its gate and start-up walk (S02); the one check, `actions.yaml`, `assert_not_own` and the five special callers (S22) with the generated tests (S23); the audit writer and `config` (S02); assignments and roles (S22); the code-request eligibility function and invitations (S24); switch-off state and the owner lock (S27, S41); `send_alert` (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named viewers, the other senior officials an owner chooses (OQ-36 answered: role `viewer`) | Synthetic viewers in `desk-world` |
| A readable standby on the host (D14, OQ-38) | The compose `standby` profile of S48; where a session cannot run it, the primary, recorded |
| The desk host name and its TLS certificate (D14) | `desk.test.invalid` on the local stack with its own key; the desk host's two pins are in the desktop's own pin file (S59), never the phone's |
| The authenticator proof (S60) | `TestDeskProof`, loadable only when `APP_ENV=test`; the server refuses to start with it anywhere else |
| Named owners (D6) | Synthetic owners of the permission world (S22) and `approvals-world` (S33) |

## Read first

- `docs/architecture/desktop-application.md` sections 1, 2, 4 and 8; `desktop-access-control.md` sections 1 to 3 and 5; `desktop-data-access.md` sections 1, 2 and 5; `desktop-exports.md` section 3 (for the 7-day run rule).
- `security.md` sections 2, 3, 6, 8, 9 and 10; `data-model.md` sections 2 and 9; `release-and-operations.md` section 6; `system-overview.md` section 4.
- Decisions: ADR-0044, 0045, 0047, 0048, 0026. Plan amendments PA-40 to PA-43.
- Rules: `access-audit.md`, `server-api.md`, `database.md`, `tests-ci.md`, `ops.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration** (additive): `desk_grant`, `desk_computer`, `desk_viewer_area`, the grants of the logins `census_reader` and `census_desk` (S02's bootstrap script makes the logins: activity 14), the `config` rows; data dictionary in the same commit.
2. **Registry field and process mode `desk`**: S02's `declare` gains `client` (`phone` by default, `desk`, `both`); the registry's CI test fails for `both` on any route but the two health routes, and no phone route's declaration changes. `python -m app desk` builds the FastAPI app from registry entries whose `client` is `desk` or `both`. The `api` mode mounts `phone` and `both`. Start-up walk: `api` refuses to start if any `desk` route is mounted; `desk` refuses if any `phone` route is mounted (error `client_mount_mismatch`, exit code 3). Every reserved report path of S48 is re-declared `client: desk`, and S01's two health routes are re-declared `client: both`, so the desk host answers `GET /v1/health` (S59) and the API host keeps answering it.
3. **Pools and the standby**: `DESK_READ_DATABASE_URL` (the standby, or the primary when unset) with at most 10 connections as `census_reader`; `DESK_WRITE_DATABASE_URL` (primary) with at most 2 as `census_desk` (never `census_app`, so no desk code can write a record table; S70 proves it). Both pools open connections on demand (minimum 0) and close each after 300 idle seconds, so a desk process nobody uses holds 0 database connections and runs no query (engineering default; no background task, no health query to the database). Helper `reader.replayed_to(h, wait_s=5) -> bool`: true once the reader's `ledger_head` is at or above `h`; on the primary it is true at once.
4. **Desk resolver** in `server/app/modules/desk/resolver.py`, one indexed read on the primary through the writing pool (never the standby, so an ended grant, a stopped member, a locked owner or a revoked computer is refused from the moment it commits): the desk session by access-token hash, read through the port `DeskSessionSource` (here only a test source fed by `desk_session_factory`; S60 adds the table `desk_session` and the real source), not ended, not past `absolute_expires_at`; member state (switched off, or a locked owner, `frozen`: PA-45); `desk_computer` named by the session, not revoked; the member's live grant; the member's live assignments and, for this desk session only, live `desk_viewer_area` rows as assignments of role `viewer` (activity 15). An owner (a live owner assignment) with no live grant passes the third lock on routes that declare no `desk_right` (`desk.me` and the grant, viewer and computer routes of this stage and S60), so the first owners can sign in and give grants; every route with a `desk_right` still needs a live grant holding it (engineering default). Answers in this order: `sign_in_required`, `member_switched_off`, `frozen`, `computer_revoked`, `grant_required`. Gives the handler `(member_id, session_id, computer_id, grant)`. A phone token is not in `desk_session`, so it answers `sign_in_required`; the phone's member resolver never reads desk sessions, so a desk token answers the same there.
5. **Grant-right dependency** `require_right("stats" | "records" | "export" | "export_named" | "export_contact" | "audit")`, declared per route in `routes.yaml` as `desk_right`; the generated tests read it.
6. **Desk proof** in `server/app/modules/desk/proof.py`: interface `verify(member_id, computer_id, proof) -> DeskProofResult(step)`; `TestDeskProof` for tests; S60 supplies `TotpDeskProof`. Every grant write, confirmation and decline carries header `X-Desk-Proof`.
7. **Second-owner confirmation** on `desk_grant` (rules below): `confirm_grant` and `decline_grant`; no approval request is made.
8. **Grant service** in `server/app/modules/desk/grants.py`: give, ask, confirm, decline, renew (also within 30 days after expiry), end, list, the holder checks (below).
9. **Routes** of the API section: registry, `routes.yaml` (`client: desk`, action, `desk_right`, `desk_load`), OpenAPI snapshot, interface tests.
10. **Actions**: add the five desk actions to `actions.yaml` and set their cells and those of the plan's reserved actions for the four desk roles and `viewer` (below); add `desk.me` as a derived own row; the prepared role column is named `viewer` and switched on (OQ-36 answered), with every phone action's cell `none` and the loader refusing any other value in it.
11. **Limiter** `server/app/modules/desk/limiter.py`, in the desk process's memory (the desk process runs as one instance, engineering default): counters for `heavy` and `chunk` routes and per member; over a limit, 429 `try_later` with `retry_after_seconds` 5.
12. **Audit catalogue** entries and their tests; the coverage check covers desk routes.
13. **Contract v1.1** in `docs/contracts/reports-v1.md`; `check-contract` compares desk paths too.
14. **Ops**: `ops/env/desk.example` (names only), the compose service `desk`, the reverse-proxy rule by host name, `ops/secrets-inventory.md` names for the two desk logins' passwords and `DESK_KEY_WRAP_KEY` (used from S60). **Desk part** of S03's live deployment (PA-50): `ops/deploy/provision` and `ops/compose/live.yaml` also bring up the desk process on the app server, with its own host name and certificate (renewed by S03's timer on the same key), and the smoke test covers it; `ops/runbooks/first-deploy.md` gains a "Desk part" with what a person does: the DNS record, the two database logins (S02's bootstrap script, run once with the provider's admin account), their passwords and the wrapping keys. S59 (the update host), S60 (its own wrapping key) and S63 (the summary switch) extend it.
15. **Viewer role** `server/app/modules/desk/viewers.py`: the two viewer routes; S22's assignment loader takes the caller's client kind and, for a desk session only, adds each live `desk_viewer_area` row as an assignment `(viewer, district)`. A phone session never reads the table, so every phone answer is unchanged (S23's generated phone tests rerun: 0 differences).
16. **Phone code request rule**: S24's eligibility function gains one condition, for the phone sign-in routes only: an active, unfrozen member with at least one live `desk_viewer_area` row, no live assignment and no pending invitation answers `not_invited`, with S05's identical body, timing floor and 0 provider calls. Nothing else in S05 or S24 changes; S60's desk sign-in uses its own eligibility.

## Files and modules

- `server/app/modules/desk/` (`resolver.py`, `proof.py`, `grants.py`, `viewers.py`, `routes.py`, `limiter.py`, `me.py`); `server/app/core/permissions/` (the assignment loader's desk source); `server/app/modules/signin/` (the one eligibility condition); `server/app/core/routes/` (the `client` field, mounting by mode); `server/app/__main__.py` (mode `desk`); `server/migrations/`.
- `data/reference/permissions/actions.yaml`, `routes.yaml`; `data/reference/desk/reasons.yaml`; `data/reference/audit/actions.yaml`.
- `server/tests/desk/` (fixture `desk-world`: `approvals-world` plus 4 owners, 2 super admins, 3 admins (two districts and the state), 2 data team members, 3 viewers (one district, two districts, and one who is also a sanchalaka), desk computers and desk sessions made by `desk_session_factory`, test only).
- `docs/contracts/reports-v1.md`; `ops/env/desk.example`; the compose files; `ops/deploy/provision`; `ops/runbooks/first-deploy.md`; `server/migrations/bootstrap/`; `ops/secrets-inventory.md`.

## Database changes

**`desk_grant`** (new). No row is deleted; UPDATE on `starts_at`, `expires_at`, `confirmed_by`, `confirmed_at`, `confirm_totp_step`, `ended_at`, `ended_by`, `end_reason`, `renewed_at`, `renewed_by`, `version` only.

| Column | Type | Rule |
| --- | --- | --- |
| `id` | uuid | Primary key |
| `member_id` | uuid, references `member` | The holder |
| `rights` | text array | Subset of `stats`, `records`, `export`, `export_named`, `export_contact`, `audit`; check constraint |
| `reason_code` | text | From `data/reference/desk/reasons.yaml` (`desk_grant`) |
| `given_by`, `created_at` | uuid, timestamp with zone | The owner who gave or asked |
| `confirmed_by`, `confirmed_at`, `confirm_totp_step` | uuid, timestamp with zone, big integer, null | The second owner's confirmation of an export right; check: a grant holding an export right with `starts_at` set has `confirmed_by` set and different from `given_by` and `member_id` |
| `starts_at`, `expires_at` | timestamp with zone, null | Null while waiting; `expires_at` = start + `desk_grant_days` |
| `renewed_at`, `renewed_by` | timestamp, uuid, null | Last renewal |
| `ended_at`, `ended_by`, `end_reason` | timestamp, uuid, text, null | `ended`, `replaced`, `declined`, `not_confirmed`, `role_ended` |
| `version` | integer | First commit wins (PA-35) |

Partial unique indexes: one live grant per member (`ended_at` null and `starts_at` not null); one waiting grant per member (`ended_at` null and `starts_at` null). A grant is live while `starts_at` is set, `ended_at` is null and `expires_at` is in the future; nothing is written when it expires.

**`desk_computer`** (new; filled by S60). `id` uuid; `member_id` uuid; `label` text (at most 40 characters); `platform` text (`windows`, `mac`); `app_version` text; `secret_hash` text (the SHA-256 of the computer secret, S60); `wrapped_key_part` bytes (the server's part of the local dataset key, wrapped with AES-256-GCM by a key from the host's secret store); `key_wrap_id` text; `bound_at`, `last_seen_at`, `revoked_at` timestamps; `revoked_by` uuid; `revoke_reason` text. Index on (`member_id`) where not revoked. `census_reader` may not read `secret_hash` or `wrapped_key_part`.

**`desk_viewer_area`** (new). `id` uuid; `member_id` uuid, references `member`; `district_id` uuid, references `area` (check: the area's level is `district`, so never the state); `reason_code` text; `given_by` uuid; `created_at`; `ended_at`, `ended_by`, `end_reason` null; `version`. Partial unique index (`member_id`, `district_id`) where `ended_at` is null. No row is deleted. A viewer is an ordinary `member` row with no `assignment` row: phone lists by area never show one; an owner who lists every member in the phone app sees them with no phone role, as today for a member whose roles ended, and a switch-off there also stops desk access.

No column is added to `session`, `approval_request`, `approval_decision` or any other phone table; desk sessions live in S60's `desk_session`.

**`census_reader`**: login role, SELECT only, `statement_timeout` 20 s, `idle_in_transaction_session_timeout` 30 s, `default_transaction_read_only` on. Grants: `household` and `person` (every column except `location`, `location_accuracy`, `device_id`, `flags`), `household_version`, `person_version`, `ledger_entry`, `ledger_head`, `submission` (every column except `payload`), `area`, `area_alias`, `sub_community`, `form_version`, `question`, `option`, `daily_total`, the three report summaries, `member` (`id`, `name`, `state`, `frozen`), `assignment`, `desk_viewer_area`, `desk_grant`, `audit_event` (S61's alarm counts and S69's audit search read it here, from the standby where there is one). Nothing else. `census_app` keeps its grants.

**`census_desk`** (the desk process's writing login): SELECT, INSERT and UPDATE only on `desk_grant`, `desk_computer`, `desk_viewer_area`, the idempotency rows and `audit_event` (INSERT only); INSERT on `member` (a new viewer's row, nothing else); SELECT on `member`, `assignment`, `erasure_list` (IDs and positions; it holds no area, so S65 filters by area through `census_reader`), `ledger_head`, `config`. No grant of any kind on `session`, `device`, `otp_code`, `approval_request`, `approval_decision`, `submission`, `ledger_entry`, `household`, `person`, `household_version`, `person_version` or any history table. Each later desk stage that adds a desk table grants `census_desk` its writes (and `census_reader` its reads, where a route reads it from the standby) in the same migration, and updates the grant-list test; two later grants are on shared tables: INSERT on `job` (S61, for the owner alert) and SELECT on four columns of `audit_event` (S69, for the renewal check).

**`config`** (engineering defaults, desktop-data-access section 5): `desk_heavy_queries_max` 4; `desk_chunk_streams_max` 3; `desk_requests_per_person_max` 2; `desk_try_later_seconds` 5; `desk_grant_days` 180; `desk_export_confirm_days` 7; `desk_grant_renew_after_days` 30; `desk_export_run_open_days` 7; `desk_replay_wait_seconds` 5.

Phone database: none.

## API changes

All routes are `client: desk`, mounted only in the desk process, checked by the one check and the three locks. Writes carry `Idempotency-Key`; a repeat returns the first answer. Errors use S01's shape. `desk_load` is `light` for all nine.

| Route | Action; right | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/desk/me` | `desk.me` (own); any live grant, or an owner without one | none | `member` (id, name, roles, areas with names), `grant` (id, rights, starts_at, expires_at), `computer` (id, label), `limits`, `server_time` | session and lock answers | none (no named record) |
| `GET /v1/desk/grants` | `desk.grant` (owner) | `state`: `live`, `waiting`, `ended`, `expiring` (within 30 days); `cursor`; `limit` 1 to 50 | `items[]`: id, member (id, name, roles, area names; never a number), rights, given_by, confirmed_by, starts_at, expires_at, ended_at, end_reason, version, `can_decide` (for a waiting grant); `next_cursor` | 422 `bad_state`, `bad_cursor` | none |
| `GET /v1/desk/grants/candidates` | `desk.grant` (owner) | `cursor`; `limit` 1 to 50 | `items[]`: members with a live owner, super admin, admin or data team assignment or a live viewer district: id, name, roles, area names, live or waiting grant ID; never a number | 422 `bad_cursor` | none |
| `POST /v1/desk/grants` | `desk.grant` | `member_id`, `rights`, `reason_code`; `X-Desk-Proof` | 201 the grant (live) or 202 the grant (waiting for a second owner) | 403 `own_records`, `proof_required`, `proof_invalid`; 422 `role_not_eligible`, `right_not_allowed`, `export_needed`, `statewide_named_not_allowed`, `bad_reason`; 409 `grant_waiting` | `desk_grant.given` or `desk_grant.asked` |
| `POST /v1/desk/grants/{id}/renew` | `desk.grant` | `version`; `X-Desk-Proof` | the grant, same rights, new `expires_at` | 403 `own_records`; 404 `not_found`; 409 `renew_too_late`, `version_conflict`; 422 `role_not_eligible` | `desk_grant.renewed` |
| `POST /v1/desk/grants/{id}/end` | `desk.grant` | `version`, `reason_code`; `X-Desk-Proof` | the grant, ended | 404; 409 `already_ended`, `version_conflict` | `desk_grant.ended` |
| `POST /v1/desk/grants/{id}/decisions` | `desk.grant` (a second owner) | `decision` (`confirm`, `decline`), `decline_reason_code`, `version`; `X-Desk-Proof` | the grant, live or ended `declined` | 403 `own_records` (holder or asker), `proof_required`, `proof_invalid`; 409 `not_waiting` (confirmed, ended, or older than 7 days), `version_conflict` | `desk_grant.confirmed` or `desk_grant.declined` |
| `POST /v1/desk/viewers` | `desk.grant` | `mobile` (ten digits, normalised as S05), `name` (used only when the number is new), `district_ids` (1 to 31 districts), `reason_code`; `X-Desk-Proof` | `member` (id, name), `districts`; a new number makes a member row; a known active member keeps their name and gains the districts not already live | 403 `own_records`, `proof_required`, `proof_invalid`; 409 `member_not_active` (switched off, or a locked owner), `invitation_pending` (a phone invitation not yet used: add the districts after that person's first sign-in); 422 `not_a_district`, `bad_mobile`, `bad_reason` | `desk_viewer.added` |
| `POST /v1/desk/viewers/{member_id}/end` | `desk.grant` | `district_ids` (optional; all when absent), `reason_code`; `X-Desk-Proof` | remaining districts; the live grant ended `role_ended` in the same transaction when no eligible role is left | 403 `own_records`; 404; 409 `already_ended` | `desk_viewer.ended` |

**Grant rules** (engineering defaults from desktop-access-control section 2): the holder has a live assignment as owner, super admin, admin or data team, or a live viewer district (else `role_not_eligible`); a holder whose only role is `viewer` may hold only `stats`, `records` and `export` (else `right_not_allowed`); nobody gives, renews or confirms their own grant (`own_records`); `audit` only for owners and super admins; `export_named` and `export_contact` need `export`; for a holder with the State among their areas they are refused unless the holder is an owner or super admin (`statewide_named_not_allowed`), so the data team never holds them. Rights without an export right make a live grant at once and end the member's previous grant, live or expired (`replaced`). Any export right makes a waiting grant; a decline ends it `declined`, and one not confirmed within `desk_export_confirm_days` (7) can no longer be confirmed and is ended `not_confirmed` when a new one is asked (nothing is written at 7 days). **Renewal**: one owner, never the holder, renews a live grant or one that expired at most `desk_grant_renew_after_days` (30) ago and was not ended, with the same rights and their original confirmation, after checking the grant rules again (`role_not_eligible`); later, or with other rights, it is a new grant. Two owners giving one member a grant at the same moment: the partial unique indexes let one commit; the other answers 409 `grant_changed` with the current grant, never a server error.

**Second-owner confirmation** (engineering default, so S33's tables stay as approved): the confirmer is an owner other than the asker (`given_by`) and the holder, signed in on a bound computer, and proves with their own authenticator code; the grant row records `confirmed_by`, `confirmed_at` and `confirm_totp_step`. In the same transaction the grant rules are checked again against the holder's roles at that moment (a holder who lost an eligible role meanwhile gets the grant ended `not_confirmed`, and the confirmer is told); else `starts_at` is set now, `expires_at` follows, and the holder's previous grant is ended `replaced`.

**The desk proof** (engineering default, because a phone's step-up cannot reach the desktop): the asker and the confirming owner each type their current authenticator code in the desktop, signed in through S60 on a bound computer; `X-Desk-Proof` carries it and the server checks it as S60's sign-in does, refusing a reused step. A confirmation records the step on the grant; every other grant write records the step and computer in its audit entry. Until S60, `TestDeskProof` accepts a value set by the test, and exists only on test databases.

**Desk actions added and reserved actions switched on** (four desk roles and `viewer`; taluk leaders, hobli leaders and sanchalakas stay `none`): `reports.filtered`: owner, super admin, data team `state`, admin `area`. `records.search`: the cells of `record.read_named` for those four roles. `export.records`: owner, super admin, data team `state`, admin `area`. `export.named`, `export.contact`: owner, super admin `state`, admin `area`, data team `none`. `audit.search`: owner, super admin `state`. `desk.grant`, `desk.audit`: owner `state`. `viewer` (districts only): `reports.filtered`, `records.search` and `export.records` `area`; every other action, phone and desk, `none`. `download.named` stays off; the named request route (S47) is unchanged.

**Contract v1.1** adds: the `client` field and the desk host; the nine routes above; the `viewer` role; the lock answers; `try_later` with `retry_after_seconds`; the `desk_load` classes and the limits; the desk proof header; the grant rights per route; that every reserved report path is now `client: desk`.

## UI and UX

None. The owner screens for grants are S60's.

## Security and privacy

- A desk route is reachable only on the desk host; the phone API cannot mount one, and the reverse. A phone token is unknown to the desk resolver and a desk token to the phone's (`sign_in_required` on both), since they live in different tables.
- Three locks on every request; the desktop decides nothing. Hiding a button is never security.
- `census_reader` cannot read submission bytes, the location, device and flag columns, tokens, OTP rows, the computer secret hash or the wrapped key part. Version rows (`household_version.data`) still hold every column as written, so no desk route returns a version's data except through the field-group allow-list that S61 builds. A heavy query can use only desk connections and is cut at 20 seconds.
- Grants list no mobile number. Audit holds IDs and codes only (security.md section 9); the note on a grant does not exist.
- `TestDeskProof` and `desk_session_factory` refuse to load unless `APP_ENV=test`; a CI check fails if either is importable from the live image's entry points.
- Never log a token, a proof value or the reader's password.
- A viewer reaches no phone route: no phone cell, no code on the phone, and the desk source of viewer districts is read only for desk sessions. A viewer's mobile number is never in an answer; owners type it once to add them.

## Tests

All against a real PostgreSQL with fixture `desk-world`.

| Test | Level | Expected |
| --- | --- | --- |
| Mount check | Unit | `api` mode with one `desk` route and `desk` mode with one `phone` route each exit with code 3; correct modes start |
| Client refusal | Generated | Every desk route with a phone session's token: `sign_in_required`; every phone route with a desk session's token: `sign_in_required` |
| Registry field | Unit | A route declared without `client` is `phone`; `both` on any route but the two health routes fails the registry test; the phone's registry entries and OpenAPI snapshot unchanged (0 differences) |
| Generated permission tests (S23 pattern) | Generated | Every desk route × 8 roles (with `viewer`) × in and out of area × own and not own × the five special callers × grant present, missing, expired, ended, lacking the route's right |
| Desk writing login | Database | As `census_desk`: INSERT, UPDATE and DELETE on `submission`, `ledger_entry`, `household`, `person`, `household_version` and `person_version` each refused; a grant written and read back |
| Bootstrap owner | Interface | An owner with no grant signs in (fixture), reaches `GET /v1/desk/me` and the grant routes, gives a grant, and is refused `grant_required` on every route that declares a `desk_right` |
| Reader grants | Database | As `census_reader`: SELECT on `submission.payload`, `household.location`, `desk_computer.wrapped_key_part`, `otp_code`, `session` each refused; INSERT, UPDATE, DELETE on every table refused; `pg_sleep(25)` cancelled at 20 s; an idle open transaction ended at 30 s |
| Replay helper | Integration, compose `standby` | `replayed_to(head + 1)` false until a new commit is replayed, then true |
| Grants | Interface | Each grant rule above: 1 accepting and 1 refusing case; two owners renewing at once: one `version_conflict` |
| Confirmation | Interface, database | Ask, confirm by a different owner: grant live with `confirmed_by`, `confirmed_at`, step; holder or asker confirming: `own_records`; decline: ended `declined`; after 7 days: `not_waiting`, next ask ends it `not_confirmed`; an export grant started without a different confirmer: refused by the check |
| Renewal | Interface, injected clock | Live, and expired 29 days: renewed with the same rights; expired 31 days or ended: `renew_too_late` |
| Proof | Interface | Missing, wrong and reused proof each refused with an audit entry; production settings refuse `TestDeskProof` at start |
| Limiter | Interface | 5 heavy requests at once: 4 served, 1 `try_later`; 3 from one member: 1 `try_later`; counters return to 0 after errors and timeouts |
| Interference smoke | Integration, `analytics-1l` | S48's smoke level with a loop of `GET /v1/desk/me` and grant lists through the desk process: sync 95th percentile within 10 percent of the run without it |
| Contract | Script | `check-contract`: 0 differences across contract, `routes.yaml`, OpenAPI |
| Migration lint | CI | No ALTER or DROP of an existing column; only added columns, tables, indexes, constraints |
| Viewer routes | Interface | Add a new number, a known member, a switched-off member (refused), a number with a pending invitation (refused), the state (refused `not_a_district`); end one district, then all: the grant ends `role_ended`; a viewer asking `audit`, `export_named` or `export_contact` refused |
| Phone code request | Interface, real PostgreSQL | A viewer-only number: 403 `not_invited`, 0 provider calls, body identical and time within 50 ms of an unknown number over 50 runs; a viewer who is also a sanchalaka, and a viewer with a pending invitation, each get a code; S05's and S24's eligibility cases unchanged |
| Phone tables | CI | This stage's migrations change 0 phone tables; `census_desk` holds 0 grants on `session`, `device`, `otp_code`, `approval_request`, `approval_decision` |
| Phone unchanged | Generated | S23's generated phone tests and every phone route's answer for the fixture's admins: 0 differences with `desk_viewer_area` filled and empty |
| Idle process | Integration | After 6 idle minutes the desk process holds 0 database connections (`pg_stat_activity`), and with no desk request it sends 0 queries in 30 minutes |
| Grant race | Interface | Two owners give one member a grant at once, 20 runs: one commits, the other 409 `grant_changed`, 0 server errors; a confirmation after the holder's role ended leaves the grant `not_confirmed` |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A desk route is declared without `client` | Default `phone`; the start-up walk of `desk` does not mount it; the contract check fails CI |
| The standby lags behind | `replayed_to` is false; routes that need H answer `try_later`; nothing reads behind H |
| No standby on the host | The reader points at the primary with the same limits; recorded for S70 (OQ-38) |
| The desk process is flooded | The limiter answers `try_later`; the phone API's pool is untouched |
| Only one owner is active | No export right can be confirmed; `stats` and `records` can still be given by that owner to others, never to themselves |
| A holder is switched off, or is an owner whose account is locked (PA-45) | The resolver refuses the next request; the grant is not changed, so it works again after a restore or an unlock |
| Two owners act on one grant at once | First commit wins; the second gets `version_conflict` and the current state |
| Two owners give one member a grant at once | One commits; the other gets `grant_changed` with the current grant |
| A holder loses their role while an export right waits | The confirmation re-checks the rules; the grant ends `not_confirmed` |
| A viewer's last district is ended | The live grant ends `role_ended` in the same transaction; the next desk request is refused |
| A viewer is later invited to collect | S24's invitation makes the number eligible on the phone; the viewer districts stay desk only |

## Acceptance criteria

- [A] The `api` mode mounts 0 `desk` routes and the `desk` mode mounts 0 `phone` routes; each mismatch case exits with code 3 (2 of 2).
- [A] Every desk route refuses a phone session's token, and every phone route a desk session's token, with `sign_in_required` (100 percent of routes in the generated run).
- [A] The generated permission tests pass for all 9 desk routes and every reserved path, with 0 differences from `actions.yaml`, and a desk session without a live grant, or lacking the route's right, is refused on every route.
- [A] As `census_reader`, the 5 forbidden reads and every write are refused, a 25-second query is cancelled at 20 seconds, and an idle transaction ends at 30 seconds.
- [A] As `census_desk`, writes to the 6 record tables are refused (6 of 6), and the desk process's writing pool connects as `census_desk`.
- [A] An owner with no grant reaches `GET /v1/desk/me` and the grant routes and gives a grant, and is refused `grant_required` on 100 percent of routes that declare a `desk_right`.
- [A] An export right is live only after a different owner confirms with a desk proof, recorded on the grant; the holder and the asker are refused as confirmers (2 refusals); a decline or 7 days leaves the grant not live.
- [A] The 5 grant rules each refuse their bad case with the stated code, and the data team cannot hold `export_named` or `export_contact` (2 refusals).
- [A] Missing, wrong and reused desk proofs are refused (3 of 3) and each writes 1 audit entry; a server started with live settings and `TestDeskProof` exits.
- [A] The limiter serves 4 of 5 simultaneous heavy requests and 2 of 3 from one person, answering `try_later` to the rest, and its counters are 0 after a run that ends in errors.
- [A] The `viewer` column is switched on: the generated tests show a viewer reaches only `desk.me`, `reports.filtered`, `records.search` and `export.records` in their districts, and 0 phone routes.
- [A] `check-contract` finds 0 differences, and the contract's v1.1 section lists every desk route, error code and limit of this stage.
- [A] Every write route has `Idempotency-Key` tests (good, bad, repeat), and every catalogued desk action has a passing test (coverage check 0 gaps).
- [A] No migration of this stage alters or drops an existing column (lint passes), and the privacy canary finds 0 marked values in this stage's audit rows and logs.
- [X] With S48's smoke load running, a desk loop through the desk process leaves sync's 95th percentile within 10 percent of the run without it and under 1 second, with 0 errors. Stand-in: `analytics-1l` on the local stack with the compose standby; the hosted run is S70's. Gate G4.
- [X] On the hosted test environment the desk host serves only desk routes and the API host only phone routes, and the desk host's key matches one of the two pins in the desktop's own pin file. Stand-in: the local stack's host rule. Gate G4.
- [F] Two named owners read the grant rules and the desk proof in the contract and agree them in writing (D6, OQ-36). Gate G4.
- [A] A viewer-only number gets `not_invited` with 0 provider calls and a body and timing identical to an unknown number, a viewer who also holds a phone role or a pending invitation gets a code, and S23's generated phone tests show 0 differences with viewers present.
- [A] The two viewer routes refuse the state, a switched-off member and a number with a pending invitation (3 of 3), a viewer cannot hold `audit`, `export_named` or `export_contact` (3 refusals), and ending a viewer's last district ends their grant in the same transaction.
- [A] A desk process with no desk request for 6 minutes holds 0 database connections and sends 0 queries in the next 30 minutes.
- [A] Two owners giving one member a grant at once produce exactly one live grant and one `grant_changed` answer in 20 of 20 runs, with 0 server errors, and an export right confirmed after its holder lost their eligible role is left `not_confirmed`.
- [A] A route declared without `client` is `phone`, `both` is refused on any route but the two health routes, and the phone's registry entries and OpenAPI snapshot show 0 differences.
- [A] A confirmed export grant holds `confirmed_by`, `confirmed_at` and `confirm_totp_step`, the database check refuses an export grant started without a confirmer other than the asker and the holder, this stage's migrations change 0 phone tables, and `census_desk` holds 0 grants on `session`, `device`, `otp_code`, `approval_request` and `approval_decision`.
- [A] One owner renews a live grant and one expired 29 days with the same rights (2 of 2), and a grant expired 31 days or ended answers `renew_too_late` (2 of 2).
- [A] The blank-machine deployment of S03 also brings up the desk process: from an empty Linux machine in CI, `provision` ends with the desk host's smoke test passed, with 0 manual steps, and a second run changes nothing (PA-50).

## Completion conditions

- The grant lists of `census_reader` and `census_desk` in this file equal the migration (a CI test lists both).
- `security.md` section 6 holds the desk cells and the grant rules; ADR-0047 links them.
- `docs/data-dictionary.md` holds the three tables and the `config` rows.

## Documentation updates

- `docs/data-dictionary.md`; `docs/architecture/data-model.md` section 2 (new tables, the reader login); OpenAPI snapshot, `routes.yaml`, `actions.yaml`; `docs/contracts/reports-v1.md` v1.1.
- `security.md` sections 1 (the viewer-only code rule), 6 and 10 (desk numbers); `release-and-operations.md` section 6 (the fourth mode).
- `.claude/rules/server-api.md` (desk routes, `client`, the limiter), `access-audit.md` (desk proof, grant rights), `ops.md` (desk host). FIELD-VERIFICATION: the [X] and [F] rows.

## Handoff

- **S59** reaches `GET /v1/health` on the desk host. **S60** builds sign-in, TOTP, the table `desk_session` and the real `DeskSessionSource`, fills `desk_computer`, supplies `TotpDeskProof`, and builds the owner screens on these routes.
- **S61 to S69** use the resolver, `require_right`, the reader pool, `replayed_to` and the limiter; each replaces a reserved handler.
- **S60** gives owners an "Add a viewer" step on the grant screen (the two viewer routes) and desk sign-in for viewer-only members, whom the phone refuses.
- Stand-ins left: `TestDeskProof` (S60); the compose standby and local host name (S70; D14); synthetic viewers.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-36 | Answered 2026-12-21: the desk-only role `viewer` (districts only; `stats`, `records`, profile-only `export`), built here |
| OQ-38 | Default adopted: the reader uses the standby where configured, else the primary |
| D14 | Input with stand-in: the local stack, the compose standby, a local desk host name |
| D6 | Input with stand-in: synthetic owners |

## Master plan sections implemented

- Part 22: who gets in (assigned by an owner, the same role-and-area rule, nobody reaches statewide named data by default; the read-only role for other senior people, answered as `viewer`, OQ-36); keeping it fast (a read-only copy, counting on the server).
- Part 9: two people for the dangerous actions (one confirmation per export right, PA-41); the audit trail. Part 10: "Built now, so the analytics application needs no restructuring". Part 11: interface rules.
- PA-40, PA-41, PA-43; ADR-0047, ADR-0048.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Process mode and mount check
- [ ] 3 Pools and replay helper
- [ ] 4 Desk resolver
- [ ] 5 Grant-right dependency
- [ ] 6 Desk proof interface and test proof
- [ ] 7 Second-owner confirmation
- [ ] 8 Grant service
- [ ] 9 Routes
- [ ] 10 Action cells and the viewer column
- [ ] 11 Limiter
- [ ] 12 Audit catalogue
- [ ] 13 Contract v1.1
- [ ] 14 Ops files
- [ ] 15 Viewer role, table and routes
- [ ] 16 Phone code request rule
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-48, PA-50, PA-51): desk part of the deployment, corrected grants and route count, G3 not awaited.
- 2026-12-22: updated for PA-44, PA-45 (owner's decisions of 2026-12-22): suspension removed; the resolver refuses a stopped member or a locked owner.
- 2026-12-21, planning session, no code: desktop kept separate (owner's message of 2026-12-21 18:44). Moved here from first-release stages: the registry's `client` field (S02), the five desk actions (S22). Changed: the export confirmation is recorded on `desk_grant` (`confirmed_by`, `confirmed_at`, `confirm_totp_step`) instead of an approval kind with proof columns on `approval_decision` (S33 untouched); `census_desk` loses every grant on phone tables; desk sessions are read through a port, the table being S60's `desk_session`, so a token of the other kind answers `sign_in_required` (criterion 2 reworded, no `wrong_client`); renewal within 30 days of expiry; the desk host's pins in the desktop's own pin file. Three criteria appended.
- 2026-12-21, planning revalidation (no code): OQ-36 answered, so the analyst criterion (a role kept off) is replaced by the `viewer` criterion, as the decision removed the off state; added `desk_viewer_area`, two viewer routes, the phone code-request rule, idle pools, the grant race and the confirm-time re-check; tests and four criteria added.
