# S41. Owner alerts, the daily digest, push and account freeze

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every owner is told, in the inbox and by a push, of each event in the Part 9 alert list, and every morning receives one digest of the day's sensitive actions, every owner's own actions included. Push reaches Android phones through Firebase and iPhones through Apple's service directly, carries a fixed title in the recipient's language and an opaque item ID, and nothing else. A push to many members is sent in chunks, and a phone registers for push only on a token or language change and once a month (PA-35). A security class of notice exists that the app never mutes. Emergency suspension replaces the freeze (PA-38, [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md)): any owner or super admin may suspend someone below them at once, for a compromised account or an immediate threat, with a reason and a note; the member's next request is refused while their phone keeps collecting and its uploads are held (PA-34); it ends by itself after 72 hours, worked out when the account is read, unless it is made an ordinary two-person stop; a panel case opens automatically; every owner is told; a different owner or super admin, or the panel, may lift it early. Engineering default: the column `member.frozen`, the table `member_freeze`, the answer `frozen`, the actions `account.freeze` and `account.unfreeze` and the `/freeze` routes keep their names; in words it is "suspension".

**Why.** Most leaks come from people with permission, so owners must see sensitive actions the same day, and each owner's actions must reach the others (Part 9, insiders and "Alerts to owners"). A taken-over account must be stopped within a minute (Part 18, Stage 4), without letting one person stop a rival for good (PA-38). The inbox is the delivery and push only the bell (Part 14; [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md)); push per platform is PA-10. This stage adds push and the security class to the one inbox model of S26, with no second inbox (PA-03, TRB-08).

Requirement codes delivered here: QL9 (alerts and the daily digest; the audit trail itself is S33); AN2 (push as the bell; the inbox is S26).

## Scope

**In scope.**
- Push registration on the phone and the server; delivery through Firebase (Android) and Apple's service (iPhone); a stand-in receiver for CI; token lifecycle (SEC-13).
- Push for every notice kind marked for it, including the kinds registered by S26, S33, S38, S39 and S40; fixed push titles per kind in both languages.
- The security class: never muted by the app; its own Android channel.
- Owner alerts: the alert kinds of Part 9 plus suspension, lifting, the refusal alarm and the S39 limit alert, raised from audit catalogue marks or from their own sources.
- The reading alarm and the refusal alarm (security.md section 10); the "more than 20 switched off in an hour" count.
- The daily digest to every owner, built from the append-only audit trail.
- Suspend and lift routes (the freeze routes), the "+ Freeze an account" screen worded as "Suspend this account", the 72-hour end, the automatic panel case, and a break-glass lift command on the committee's written word (SEC-18).
- Push in chunks, and push registration on change and monthly (PA-35).

**Out of scope.**
- Composing, audiences, Important sending, the number each announcement was addressed to, and muting: [S55](S55-announcements.md). S41 leaves a mute check that S55 fills.
- The ledger checksum and the status card: [S42](S42-status-card-ledger-checksum.md) (it adds a digest section). Monitoring rules beyond the sources named here: [S45](S45-monitoring-alerts.md).
- Raising the named data request alerts: [S47](S47-named-data-request-weekly-sheet.md); export release alerts: [S49](S49-portable-export-data-dictionary.md); form change alerts from the Forms area: [S56](S56-forms-area-data-team.md); failed drill alerts: [S44](S44-backups-restore-drills-migration-rehearsal.md). This stage registers their kinds and wording.
- The extract freeze switch: S47. Audit search for owners: the desktop application (S69).

## Dependencies and inputs

**Earlier stages.**
- [S26](S26-phone-binding-sessions-pinning-inbox.md): `announcement`, `announcement_recipient`, `send_notice`, the kind registries on both sides, `inbox_item`, Inbox and Announcement or notice, `leaders_directly_above` (all active owners), `end_sessions`, `replace_device`, `mark_device_lost`, the `frozen` (suspended) banner and the phone's sending on the credential, the general-notice fallback.
- [S33](S33-approvals-audit-trail.md): `create_request` for kind `access_case` and its upheld effect; the audit catalogue `data/reference/audit/actions.yaml` with its `owner_alert` and `digest` marks and coverage checks; the three approval notice kinds; the risky-action pattern with step-up.
- [S40](S40-quality-marker-verification-calls.md): through it S37 to S39 are ancestors. This stage marks S39's catalogue entries `household.erased` and `family_request.past_limit`, gives push to the notice kinds registered by S38, S39 and S40, and calls S38's `release_member_holds`.

Reached through them, or earlier in the roadmap and TESTED before this stage starts: the audit writer and `job`, `job_schedule`, `config` (S02); `backup_run` (S03); `member.frozen` and the session read (S05); `form.version_published` (S10); `reconciliation_run` and `on_reconciliation_result` (S17); the alerts permission, "Why we ask for alerts", sign-out and `prove()` (S19); `account.freeze`, `account.unfreeze` and `assignment.granted` (S22); `access.refused` and the special callers (S23); the onboarding alerts step (S25); switch-off and the confirmed stop request (S27); Member profile and the browsing read `record.read_named` without a task (S28); `send_alert` and the privacy canary (S30).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Firebase project and its service account, owned by the body of D2 | `tools/push-standin/` in the compose stack records every send; preview builds use a fake token source; real project before G2 |
| Apple push key (token auth) in the organisation's developer account (D2) | The same stand-in; real key before G3 (S57) |
| Permanent application and bundle IDs (OQ-22) | The placeholder IDs of S01 |
| Named owners (D6) | Three synthetic owners in fixture `owners-world` |
| Physical Android and iPhone phones | Emulator and simulator for [A]; [X] and [F] rows for delivery |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [system-overview.md](../architecture/system-overview.md) section 6. [security.md](../architecture/security.md) sections 2, 4, 6 (emergency suspension), 9 and 10. [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md). [data-model.md](../architecture/data-model.md) sections 2, 3 and 10. [screen-map.md](../architecture/screen-map.md): Team, Announcements, "What a notice opens".
- [ADR-0034](../decisions/0034-one-inbox-model-and-push-per-platform.md), [ADR-0015](../decisions/0015-data-in-india-push-and-otp.md), [ADR-0031](../decisions/0031-observability-without-personal-data.md). PA-03, PA-10.
- `.claude/rules/access-audit.md`, `privacy-and-data.md`, `server-api.md`, `mobile-app.md`, `ui-i18n.md`, `tests-ci.md`. Master plan Part 9, Part 14, Part 15 (routine).

## Implementation activities

1. **Server migration**: `push_registration`, `push_send`, `member_freeze`, `member.frozen_until`, the `config` and `job_schedule` rows (Database changes); grants; data dictionary.
2. **Push titles** `data/reference/notices/push-titles.yaml` with schema and loader: for each notice kind, `push` (true or false), `channel` (`security` or `general`), and a fixed title in Kannada and English with no parameters. The loader refuses a registered kind with no entry, a title with a placeholder, or a run of six or more digits.
3. **Security class**: in S26's server registry set class `security` on `new_phone_signin`, `token_reuse`, `otp_number_locked` and every kind added here; the push sender never calls the mute check for class `security` or kind `important`. The mute check `is_muted(member, kind)` returns false until S55.
4. **Push sender** `server/app/modules/announcements/push/`: `send_notice` (S26) enqueues one `push.fanout` job per announcement in the caller's transaction when the kind has `push: true`. The job sends to at most `push.chunk_size` recipients' live registrations, then enqueues the next chunk as a new job, so the one worker is never held (PA-35); each with the title in the registration's language, writes `push_send`, retries a transient failure 3 times (1, 5, 15 minutes), and ends a registration the provider reports as unregistered. Providers: `fcm.py` (HTTP v1, service account), `apns.py` (HTTP/2, token auth), `standin.py`. Live refuses to start with the stand-in configured.
5. **Payload**: Android: notification title, channel, high priority for `security`, data `a` = announcement ID. iPhone: `aps.alert.title`, push type `alert`, data `a`. No body, no name, no area, no family data. Connect the canary's push sink (S30) to the stand-in's record.
6. **Registration routes** (API changes) and the end rule: `end_push_registrations(member_id or device_id, reason)` called from `end_sessions` for switch-off, suspension, `replace_device` and `mark_device_lost`, and by the delete route at sign-out.
7. **Phone push service** `apps/mobile/src/services/push/`: after S19's permission is granted and a session exists, take the device token (`getDevicePushTokenAsync`: Firebase on Android, Apple on iPhone), register with platform, language and build; register again on a token change, a language change and once a month (PA-35), never daily; at sign-out call delete, then unregister locally (offline: locally only; the server replaces the device's registration at the next sign-in). On `phone_replaced`, `phone_lost`, `member_switched_off`, `frozen`: unregister locally. Android channels `security` and `general`, named in the app language.
8. **Tap and arrival**: a push received with the app open fetches the inbox (S26); a tap opens the app, fetches, and opens the item named by `a`, or Inbox if it has not arrived.
9. **Owner alert function** `server/app/modules/owners/alerts.py`: `raise_owner_alert(kind, params, source_key)` = `send_notice` to every active owner, class `security`. Register the alert kinds (table below) with parameter schemas, wording on the phone and push titles.
10. **Catalogue hook**: S33's catalogue gains fields `alert_kind`, `when` (a named predicate) and `alarm` (`reading`, `refusal` or `switch_off`). The audit writer, after writing an entry whose action has `owner_alert: true`, calls `raise_owner_alert` in the same transaction when `when` passes. Set marks: `assignment.granted` with `when: senior_role`; `form.version_published` (source key `form:<version>:published`, so a publish alerts once); S39's `household.erased` and `family_request.past_limit`; this stage's `account.frozen` and `account.unfrozen`. Alarm marks: `alarm: reading` on S28's `record.read_named`, `alarm: switch_off` on S27's `member.switched_off`, `alarm: refusal` on `access.refused`.
11. **Source hooks**: `on_reconciliation_result` (S17) raises `ledger_check_failed` when `chain_ok`, `submissions_ok` or `checkpoints_ok` is false or `result` is `failed` (S43 adds its nightly anchor check to `sync.reconcile`: `anchors_ok` false raises it with cause `anchor_mismatch`); a `backup_run` row with `result` `failed` raises `backup_failed` with the run's kind as cause.
12. **Alarms** job `owners.alarms` every 5 minutes over `audit_event`: reading (entries marked `alarm: reading` without a task ID), refusal (`access.refused`) and switch-off (entries marked `alarm: switch_off`). Thresholds from `config`. An hour or 10-minute alarm is not repeated for the same account within its window; a day alarm once per Indian day. The refusal alarm also goes to the technical team through `send_alert`.
13. **Digest** job `owners.digest` daily at 06:30 Indian time for the previous Indian day: sections (a) alerts raised, by kind with times; (b) actions marked `digest`, grouped by action and actor with count, first time and up to 3 subject IDs; (c) every audited action whose actor held the owner role, grouped the same way; (d) sections registered by later stages (`register_digest_section`). At most 100 groups; the rest as an overflow count. Sent as notice `owner_digest` to every active owner, source key `digest:<date>`; an empty day sends "nothing to report".
14. **Suspension** `server/app/modules/people/freeze.py` and routes: suspend (an owner or super admin, on someone below them, `below_caller`) sets `member.frozen` and `member.frozen_until` (72 hours on), writes `member_freeze` with its required note, calls `end_sessions` and `end_push_registrations`, opens an S33 `access_case` for the row, audits and alerts every owner. The session read treats the member as suspended only while `frozen_until` is in the future, so the end needs no job; the first read after it closes the row (`unfrozen_by` null, reason `ended_72h`). Lift: a different owner or super admin (`not_suspender`) or the upheld case. A confirmed S27 stop on the member closes the row with reason `became_stop`. A lift as `mistaken`, an upheld case or the 72-hour end calls S38's `release_member_holds` once (engineering default: an end that no one turned into a stop counts as a reversal). `ops/people/unfreeze` (break-glass): only when no other active owner or super admin can lift it; takes a written-request reference code; audited as a named technical person; alerts every owner.
15. **Screens**: "+ Freeze an account", worded "Suspend this account", from Member profile (owners and super admins, on members below them); the notice screen's security label and digest layout; wording; Maestro flows; documents.

**Owner alert kinds** (notice kind = `alert_` + code, except S26's `new_phone_signin`; wording `notices.alert<CamelCode>.*`; opens the inbox item).

| Code | Part 9 or source | Parameters | Raised by |
| --- | --- | --- | --- |
| `senior_member_added` | A new owner or super admin | member ID and name, role, granted by ID and name | Here (catalogue) |
| `named_request` | A named download asked for or approved; delivery (Part 12) | request ID, `operation` `asked`, `approved`, `produced` | S47 |
| `erasure` | An erasure | approval request ID, household count | S39 mark, delivered here |
| `form_change` | A form change | form version code, `operation` `published`, `withdrawn` | `published`: here, once, by the catalogue mark on `form.version_published` (S10), source key `form:<version>:published`; `withdrawn`: S56 |
| `bulk_switch_off` | More than 20 switched off in an hour | count, window start | Here (alarm) |
| `new_phone_signin` (S26 kind) | A new phone by an owner or super admin | as S26 | S26; push and class here |
| `reading_alarm`, `refusal_alarm` | The reading alarm; the refusal alarm | member ID and name, count, `window` `hour`, `ten_minutes` or `day` | Here |
| `ledger_check_failed` | A failed ledger check | run ID, `cause`, first bad number or null | Here; S43 adds cause `anchor_mismatch` (its nightly anchor check in `sync.reconcile`, three columns on `reconciliation_run`); S45 adds cause `reconciliation_difference` |
| `backup_failed` | A failed backup | run ID, `cause` (backup kind) | Here (S03 kinds); S44 its kinds |
| `account_frozen`, `account_unfrozen` | Suspension and its lift (security.md section 6, PA-38) | member ID and name, by ID and name, reason code | Here |
| `family_request_past_limit` | S39 mark | request ID | S39 mark, delivered here |
| `export_release` | Full export (PA-09) | request ID, `operation` | S49 |

## Files and modules

- `server/app/modules/announcements/push/` (`sender.py`, `fcm.py`, `apns.py`, `standin.py`, `titles.py`, `routes.py`), `server/app/modules/owners/` (`alerts.py`, `alarms.py`, `digest.py`), `server/app/modules/people/freeze.py`, `server/app/core/audit/` (hook), `server/app/worker/jobs/` (`push_fanout.py`, `owners_alarms.py`, `owners_digest.py`), `server/migrations/versions/`, `server/tests/owners/`, `server/tests/push/`.
- `data/reference/notices/push-titles.yaml`, `data/reference/audit/actions.yaml` (marks), `data/reference/permissions/routes.yaml`.
- `apps/mobile/src/services/push/`, `src/screens/team/freeze/`, `src/screens/announcements/` (security label, digest layout), `src/i18n/`; `apps/mobile/plugins/` (Firebase file from build configuration, never committed).
- `tools/push-standin/`, `ops/people/unfreeze`, `tools/synthetic/` (fixture `owners-world`).

## Database changes

**Server.**

| Table | Columns | Rules |
| --- | --- | --- |
| `push_registration` | `id` uuid; `member_id`, `device_id` uuid; `platform` text `android` or `ios`; `token` text, null once ended; `language` text `kn` or `en`; `build` integer; `created_at`, `updated_at` timestamp; `ended_at` timestamp, null; `end_reason` text, null (`sign_out`, `switched_off`, `frozen`, `replaced`, `lost`, `invalid_token`, `superseded`) | One live row per device (partial unique index on `device_id` where `ended_at` is null). Ending blanks `token`; no row is deleted. |
| `push_send` | `id` uuid; `announcement_id`, `registration_id` uuid; `platform` text; `result` text `sent`, `invalid_token`, `failed`; `attempts` smallint; `provider_code` text, null; `last_at` timestamp | Added and updated by the worker only; no token, no title. Index (`announcement_id`). S02's retention role may delete rows older than 30 days (PA-35). |
| `member_freeze` | `id` uuid; `member_id`, `frozen_by` uuid; `frozen_at` timestamp; `reason_code` text; `note` text, not null (PA-38); `case_id` uuid, null; `unfrozen_by` uuid, null; `unfrozen_at` timestamp, null; `unfreeze_reason_code` text, null; `break_glass_ref` text, null | One open row per member (partial unique where `unfrozen_at` is null). The unfreeze columns are set once. The note never leaves this row. |

`config`: `alarm.reading_hour` 100, `alarm.reading_day` 300, `alarm.refusal_ten_minutes` 10, `alarm.refusal_day` 30, `alarm.switch_off_hour` 20 (more than), `digest.max_groups` 100, `push.retry_minutes` `[1, 5, 15]`, `push.chunk_size` 500 and `push.reregister_days` 30 (engineering defaults), `suspension_hours` 72, `push.provider.android`, `push.provider.ios`. `job_schedule`: `owners.alarms` every 5 minutes; `owners.digest` daily 06:30 Indian time.

**Phone.** No table change and no phone schema version change: alerts and digests are `inbox_item` rows (S26). Device preferences hold the last registered token hash, language and date. Server: `member.frozen_until` timestamp, null.

## API changes

| Route | Class, action | Request | Answer | Errors | Repeat key, audit |
| --- | --- | --- | --- | --- | --- |
| `PUT /v1/push/registration` | `member`, `own_data.use` | `platform`, `token` (1 to 4096 characters), `language`, `build` | `registration_id`, `updated_at` | 401, 403 session codes; 422 `bad_platform`, `bad_token`, `bad_language` | `Idempotency-Key`; the same device's live row is replaced (`superseded`). Audit `push.registered` (device ID; never the token). |
| `DELETE /v1/push/registration` | `member`, `own_data.use` | none | `ended` true or false | 401, 403 | `Idempotency-Key`. Audit `push.ended`. |
| `GET /v1/members/{id}/freeze` | `role`, `account.freeze`; subject member | none | `frozen`, `frozen_at`, `frozen_by` (ID, name), `reason_code`, `can_unfreeze` | 404 `not_found` | A read; no audit |
| `POST /v1/members/{id}/freeze` | `role`, `account.freeze` (`below_caller`); step-up | `reason_code` (`suspected_takeover`, `lost_control`, `misuse`, `other`), `note` (required, 10 to 500) | `frozen` true, `frozen_at`, `frozen_until`, `case_id`, `sessions_ended`, `registrations_ended` | 403 `condition_not_met` (not below), step-up codes; 404; 409 `already_frozen`; 422 `bad_reason`, `note_required` | `Idempotency-Key`. Audit `account.frozen`. |
| `POST /v1/members/{id}/unfreeze` | `role`, `account.unfreeze` (`not_suspender`); step-up | `reason_code` (`resolved`, `mistaken`, `other`) | `frozen` false, `unfrozen_at` | 403 `same_owner`, step-up codes; 404; 409 `not_frozen` | `Idempotency-Key`. Audit `account.unfrozen`. |

Both push routes refuse the upload credential and the five special callers as S23's oracle says. All five are in `routes.yaml` and the OpenAPI snapshot. A suspended member signs in again by OTP after the lift or the 72-hour end (S05's eligibility reads `frozen_until`).

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| + Freeze an account ("Suspend this account") | Member profile, owners and super admins | Shape | Not applicable | Needs network and says so | "Could not freeze. Nothing was changed." with Try again; `same_owner`: "Another owner must unfreeze this account." |
| Announcement or notice (changed) | Inbox; push tap | As S26 | Not applicable | W (cached) | As S26 |

- The screen shows the member's name, role and area, and "Suspended since {time} by {name}, ends {time}" when suspended. Suspend opens the risky-action sheet: reason, a required note, "This person will be signed out at once for up to 72 hours. Their phone keeps collecting and what it sends waits with their leader. The access panel will look at it.", "Confirm it is you". Success: a tick and "Suspended. Every owner has been told."
- Security items in the inbox carry a shield icon and the word "Security". The digest shows its date, then each section as a list of lines worded from action labels (`auditActions.<camelCode>`; an unknown code shows the code), with "and {n} more".
- Keys: `freeze.*`, `push.channel.*`, `notices.alert<CamelCode>.*` for each kind, `notices.ownerDigest.*`, `auditActions.*`.

## Security and privacy

- A push holds a fixed title and an opaque announcement ID only. Never a name, number, area, count or record content. The title file is checked by the loader and the canary.
- Push tokens are never logged, audited or returned; they are blanked when a registration ends. Firebase and Apple hold no census data (ADR-0015).
- Security alerts reach every active owner whatever any preference says; the phone's own settings may still silence them, and the inbox still holds them.
- No route alters or hides a digest line or an alert: both are built from append-only rows. Notes stay in `member_freeze`.
- Suspension takes effect on the member's next request (security.md section 2). The phone keeps collecting and sends on the upload credential after `frozen` (PA-34, security.md section 4); what arrives is held (S08) until the lift, the case or the 72-hour end.

## Tests

All against real PostgreSQL with fixture `owners-world`: S33's `approvals-world` plus 3 owners, 2 super admins and one registered phone per member on the push stand-in.

| What | How | Expected |
| --- | --- | --- |
| Each alert kind | Interface, one fixture per kind | Each of the 14 kinds (raised by a test caller where a later stage owns the source) reaches each of the 3 owners once, as a `security` item and a stand-in push; a repeat of the source sends 0 more |
| Catalogue hook | Generated over the catalogue | Every entry with `owner_alert: true` raises its kind once; `when: senior_role` fires for owner and super admin, not for admin |
| Alarms | Interface, injected clock | 99 browsing reads: none; 100: 1 alarm; 100 task-bound reads: none; 300 in a day: 1 day alarm; 10 refusals in 10 minutes: owners and the technical channel; 21 switch-offs in an hour: 1, 20: none |
| Digest | Interface | A day with one of each `digest` action and owner actions: one line group each; owner A's reads appear in owners B's and C's digests; 150 groups: 100 shown, overflow 50; an empty day: "nothing to report" |
| Payload | Stand-in record and canary | 0 names, numbers or areas in any payload; title from the file in the registration's language |
| Token lifecycle | Interface | Sign-out, switch-off, suspension, new phone and lost phone each end the registration and blank the token (5 of 5); a provider "unregistered" ends it |
| Mute bypass | Unit | With a stub muting everything, `security` and `important` still push |
| Suspension | Interface, injected clock | Next request: `frozen`; credential uploads held; the suspender's lift: `same_owner`; another owner's or super admin's: done; a super admin on an owner: refused; no note: refused; at 72 hours and 1 second the next request succeeds with no job run; 1 access case per suspension |
| Break-glass | Command test | Refused while another owner can unfreeze; works with a reference code otherwise; audited; owners alerted |
| Phone push | Jest and Maestro, fake token source | Registers after the grant; re-registers on token and language change and after 30 days, and not on 29 days with no change; sign-out deletes; refused permission: no registration and the inbox still fills |
| Screens | Component, screenshot matrix | The design-system section 10 checklist |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A leader's account is taken over | Any owner or super admin above suspends it; the next request is refused; every owner is told; the audit trail shows what was done |
| A push is not delivered or permission was refused | The inbox catches up at the next open |
| A provider is down | Retries, then `failed`; the inbox item stands |
| An owner misbehaves | Their actions are in every owner's digest; no route removes them |
| Nobody else can lift a suspension | The break-glass command on the committee's written word |
| The digest job fails | S30's failed-job alert; the next run covers its own day only, and the missed day is built by `owners.digest --date` |

## Acceptance criteria

- [A] Each of the 14 alert kinds of the table reaches every active owner exactly once as a `security` inbox item and one stand-in push; a repeated source sends 0 more (14 of 14).
- [A] An owner suspends a test account below them and that account's next request answers `frozen` within 60 seconds (measured: 0 further requests succeed), while its credential uploads are stored and held.
- [A] A lift by the person who suspended answers `same_owner`; by a different owner or super admin it succeeds; suspending and lifting both alert all 3 owners.
- [A] The reading alarm fires at 100 browsing reads in an hour and 300 in a day, never for task-bound reads; the refusal alarm at 10 in 10 minutes; the switch-off alert at 21 in an hour, not at 20.
- [A] Every catalogue action marked `digest` appears in the next digest, and every owner action appears in every other owner's digest (checklist over the catalogue: 0 missing).
- [A] No push payload, push title or `push_send` row in the suite holds a canary name, number, area or record content (0 hits).
- [A] A registration is ended and its token blanked on sign-out, switch-off, suspension, new phone and lost phone (5 of 5).
- [A] With a mute-everything stub, security and Important items are still pushed (2 of 2).
- [A] With alerts refused on the emulator, an owner alert appears in the inbox at the next open.
- [A] The five routes pass good, bad and repeat tests, are in the registry, `routes.yaml` and the OpenAPI snapshot, and refuse the upload credential and the special callers as S23's oracle says.
- [A] Screen checklist for "+ Freeze an account" and the changed notice screen: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says.
- [X] A push sent through the real Firebase project reaches a real Android phone, title only, in the phone's language. Stand-in: the push stand-in. Runbook: `ops/runbooks/push-setup.md`. Gate G2.
- [F] On two physical phones, an owner suspends a super admin's test account and the second phone is signed out at its next action yet still saves a household; the third owner's phone shows the alert.
- [X] A push sent through Apple's service reaches a real iPhone, title only, in the phone's language. Stand-in: the push stand-in. Runbook: `ops/runbooks/push-setup.md`. Gate G3.
- [A] A suspension without a note, on a peer, or by a super admin on an owner is refused (3 of 3); each accepted suspension opens exactly 1 access case (PA-38).
- [A] With the clock moved 72 hours and 1 second, the suspended member's next request succeeds with 0 jobs run for the end; at 71 hours 59 minutes it is still refused.
- [A] A lift as mistaken, an upheld case and the 72-hour end each release the member's held households together by 1 S38 job (3 of 3); a confirmed S27 stop closes the suspension as `became_stop` and releases nothing.
- [A] A push to 2,000 members runs as at least 4 jobs of at most 500 recipients each; the phone registers on a token change, a language change and after 30 days, and 0 times in 29 days with no change (PA-35).

## Completion conditions

- No code sends a push except through the fan-out job, and no code raises an owner alert except through `raise_owner_alert` (CI search).
- The Part 9 alert list (9 items) maps to kinds in the catalogue file; the mapping and the kinds still raised by later stages are listed in Progress notes.

## Documentation updates

- `docs/data-dictionary.md`: three tables and the `config` rows. OpenAPI snapshot: five routes. `routes.yaml`.
- `docs/architecture/data-model.md` section 2: the three new tables.
- [screen-map.md](../architecture/screen-map.md): "+ Freeze an account" confirmed; "What a notice opens": owner alerts and the digest open the inbox item. [system-overview.md](../architecture/system-overview.md) section 6 if a detail of push changes.
- `.claude/rules/access-audit.md`: the catalogue marks `alert_kind`, `when`, `alarm`; `raise_owner_alert` as the only owner sender. `.claude/rules/mobile-app.md`: push registration rules. `ops/secrets-inventory.md`: the Firebase and Apple rows. `ops/runbooks/push-setup.md`. `docs/FIELD-VERIFICATION.md`: the [X] and [F] rows.
- `tools/i18n/sources.yaml`: `push-titles.yaml`, so the push titles' Kannada is reviewed and counted (PA-26).

## Handoff

- **S42** registers the ledger checksum digest section and reads `member_freeze` for nothing; **S43** adds cause `anchor_mismatch` to `ledger_check_failed`; **S44** raises `backup_failed` for its run kinds; **S45** adds cause `reconciliation_difference` and routes owners through `raise_owner_alert`; **S47** raises `named_request`; **S49** raises `export_release`; **S56** raises `form_change` with `operation` `withdrawn` from the Forms area, and nothing for a publish, which the catalogue mark here alerts once. Each of S42, S43, S44, S45, S47, S49 and S56 carries a re-test criterion that its alert source reaches every owner once (TRB-20).
- **S55** fills `is_muted`, adds Important sending, audiences and the number addressed on the same tables, and never mutes the security class. **S46** links suspension and break-glass in the breach page. **S57** verifies iPhone delivery.
- Stand-ins left: the push stand-in and fake token source (G2, G3); placeholder IDs (OQ-22); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D2 | Input with stand-in: the Firebase project and Apple push key in the organisation's name; the push stand-in until G2 and G3 |
| D6 | Input with stand-in: named owners; synthetic owners until G1 |
| OQ-22 | Input with stand-in: the permanent IDs the push services register; placeholders until the first store upload |
| OQ-16 | Input with stand-in: Kannada wording of alerts, digest and the freeze screen, awaiting a native reader |
| OQ-30 | Default adopted: a push carries a fixed title per notice kind in the member's language (`push-titles.yaml`), never the sender's own title; the owner may choose the sender's title, which is then checked for names and numbers before sending |

## Master plan sections implemented

- Part 9: alerts to owners (all nine); insiders (each owner's actions in the other owners' digest; the reading alarm); administrative actions (the freeze, replaced by emergency suspension, PA-38). Part 15: the routine's nightly digest to owners.
- Part 14: how one travels, step 2 (push with the title only); permissions and battery; when push does not arrive. Part 11: Firebase for push, refined by PA-10.
- Part 3: QL9 (alerts and digest), AN2 (push). Part 18, Stage 4: "alerts and the daily digest to owners"; accepted when "an owner freezes a test account and its sessions end within a minute" and "every sensitive action is in the audit trail and in the owners' digest".

## Progress notes

- [ ] 1 Server migration
- [ ] 2 Push titles file and loader
- [ ] 3 Security class and mute check
- [ ] 4 Push sender and providers
- [ ] 5 Payload and canary sink
- [ ] 6 Registration routes and the end rule
- [ ] 7 Phone push service
- [ ] 8 Tap and arrival
- [ ] 9 Owner alert function and kinds
- [ ] 10 Catalogue hook and marks
- [ ] 11 Reconciliation and backup hooks
- [ ] 12 Alarms job
- [ ] 13 Digest job
- [ ] 14 Suspension, lift, 72-hour end, break-glass
- [ ] 15 Screens, wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: S55 adds no read counts, only the number each announcement was addressed to (PA-30).
- 2026-12-21: updated for PA-34, PA-35, PA-38 (owner's decisions of 2026-12-21): suspension replaces freeze; push in chunks; monthly registration.
