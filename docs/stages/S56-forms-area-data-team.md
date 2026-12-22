# S56. The Forms area for the data team

Phase 6: Announcements, form management and iPhone (master plan Stage 6). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A data team member, on their own phone, drafts a form change in the Forms area: adds questions of the six types to the household step or the member screen, adds, reorders and retires options, sets mandatory for new households, sets one condition, and sees a preview. The app refuses what is never allowed, needs both labels, and warns past eight added questions. Submitting loads the version for the test group and asks for approval through the one approvals mechanism: a second data team member, and an owner as well when a core question changes. The approved version is published with a start date at least 48 hours ahead and every member is told. The data team sees how many phones use each version, withdraws a version from new use, and sets the location rule for the state or a district. The technical team's operator commands of S10 and S15 stop being the way the form changes.

**Why.** The data team must change questions without a developer, inside limits that keep early and late records comparable (Part 7, "Questions added by the data team" and "Publishing a form change safely"; Part 12, "Form questions, options, mandatory settings, the location rule: the Forms area"). D7 places the Forms area in the app (default adopted). FM1, FM2 and FM4 are Stage 6 items (Part 18).

Requirement codes delivered here: FM1, FM2, FM4 (the data team's control; storage and delivery were S15). FM3 was delivered in S10 and is re-tested here.

## Scope

**In scope.**
- The five Forms screens of the screen map, reached from the Data team landing (UX-02), and the Forms row on that landing.
- A server draft (`form_draft`) edited by data team members, validated by S10's validator on every save; never-allowed changes refused on save; missing labels and other errors block submit; the eight-question warning.
- Submit: S10's load as `testing` (test group first, OQ-19), and a `form_change` request through S33 with the core variant; `core_questions_only` built in the one check.
- The effect of the last confirmation: S10's publish with a start date at least 48 hours ahead; notice `form_version_published` to every active member; owner alert `form_change`, raised once by S41's catalogue mark on `form.version_published`.
- Closing unapproved drafts: their testing version withdrawn.
- Versions: status, start date, phones using each (from phones' latest check-in reports, PA-32), withdrawal from new use.
- The location rule control (FM4) over S15's `location_rule`.

**Out of scope.**
- Changing a core question's type, loading place lists, the test-group flag: technical team commands (S10, S17; Part 12).
- A wording editor for existing text: X04 (Priority 3). Reports that show "not asked": the desktop application (S63).
- iPhone verification of these screens and VoiceOver: [S57](S57-iphone-complete-release-acceptance.md).

## Dependencies and inputs

**Earlier stages.**
- [S10](S10-versioned-form-definitions.md): `form_version`, `question`, `option`, the format 1 file, the validator, `load`, `publish`, `withdraw`, the 48-hour live guard, `GET /v1/reference/forms`, `member.form_test_group`, audit actions `form.version_*`.
- [S15](S15-location-duplicate-warnings.md): `location_rule`, its `apply` function under S10's advisory lock, the rule in the forms answer, the phone's `ruleFor`.
- [S33](S33-approvals-audit-trail.md): `register_kind`, the `form_change` policy (one data team confirmer; core: data team and owner), Approvals and Approval request, the audit catalogue.
- [S41](S41-owner-alerts-digest-push-freeze.md): `raise_owner_alert` with kind `form_change`, the catalogue mark on `form.version_published` that raises it on publish, push titles, the digest.
- [S34](S34-daily-totals-basic-overview.md): the Data team landing's row registry, where the Forms row goes.
- [S38](S38-held-records-corrections.md): "Not asked" in a correction request, which this stage's offline-form test relies on.
- [S50](S50-in-app-help-training.md): `docs/guides/administrators-guide.md`, where this stage writes its chapter on the Forms area.
- [S49](S49-portable-export-data-dictionary.md): the export map `ops/export/map.yaml` and its `check-map`, which fails CI while a new table is neither mapped nor left out with a reason; this stage's new tables get their entries.


Reached through them: S11 (`understands`, `FormStep`, `QuestionField`), S12 (collection screens), S17 (`device_report.form_version_in_use`), S22 (`form.draft`, `form.publish`, `location_rule.set`, `form_version.withdraw`, the `core_questions_only` cell), S26 (`send_notice`).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Named data team members and owners (D6) | Synthetic members in fixture `forms-world` |
| The frozen form (D4) | Form version 1 and the versions published since, as S10 loaded them |
| A real device in the test group | A flagged emulator in CI; [F] row |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [screen-map.md](../architecture/screen-map.md): Data team area; "What a notice opens". [design-system.md](../architecture/design-system.md) sections 4, 5, 7 and 10. [system-overview.md](../architecture/system-overview.md) sections 3 and 6.
- [security.md](../architecture/security.md) sections 6 (derived rows: location rule, withdraw), 8 and 9. [sync-protocol.md](../architecture/sync-protocol.md) sections 1 and 12. [release-and-operations.md](../architecture/release-and-operations.md) section 5 (form test group).
- [ADR-0014](../decisions/0014-versioned-forms-bounded-builder.md), ADR-0027, ADR-0037. Master plan Part 7 (added questions; publishing; location), Part 12.
- `.claude/rules/forms-collection.md`, `access-audit.md`, `server-api.md`, `ui-i18n.md`, `mobile-app.md`.

## Implementation activities

1. **Migration**: `form_draft`, `form_draft_editor`, the `config` and `job_schedule` rows; grants; data dictionary.
2. **Validator additions** (S10's module, additive): a mandatory question whose condition names a retired option is refused (`condition_never_met`); a draft's save path separates never-allowed errors (refused) from incomplete errors (kept, block submit).
3. **Draft service** `server/app/modules/forms/drafts.py`: one open draft state-wide (`editing` or `submitted`); `based_on` is the highest loaded version; saves carry the whole definition and `rev`; each saver is recorded as an editor; the answer lists errors, warnings (more than eight added questions; `changes_core`) and the added-question count.
4. **Kind** `form_change`: `register_kind` with its description (version number, changes in words by question code and label, `changes_core`, test-group phones holding it, the start date) and its effect: refuse unless the draft is `submitted` and its testing version is loaded; publish with `starts_at` = the later of the requested date and 48 hours after now; mark the draft `published`; send `form_version_published` (version number, start date) to every active member. The effect raises no owner alert itself: S10's publish writes the audit entry `form.version_published`, and S41's catalogue mark on it raises `form_change` (`operation: published`) once, with source key `form:<version>:published`. Set `enabled: true`. Every editor of the draft goes into `excluded_member_ids`.
5. **`core_questions_only`** in the one check: an owner's confirm passes only for a `form_change` request whose `changes_core` is true.
6. **Submit route**: step-up; the requested start date is at least 48 hours ahead; validation passes; S10 `load` as `testing`; create the request (`confirmations_needed` and `must_include_roles` from the policy's core or plain entry).
7. **Tried first**: when a test-group phone's check-in names a testing version in use, the check-in route records that phone against the version once (`form_try`, below); the latest report alone would forget a version tried before another (PA-32). A confirmation is refused with `not_tried` until at least `forms.min_test_phones` (1) phones are recorded for the testing version.
8. **Close job** `forms.close_unapproved` every 15 minutes: a draft whose request is declined or expired, or that was abandoned, has its testing version withdrawn (S10) and its state set.
9. **Versions and phones**: each version's count of devices whose latest report, received in the last 30 days, names it in `form_version_in_use` (the report's time is used here and is never shown as a member's activity: PA-29). Withdraw route over S10's `withdraw` (refuses the last usable version); it raises owner alert `form_change` (`operation: withdrawn`) itself, with source key `form:<version>:withdrawn`.
10. **Location rule routes** over S15's `apply`, one scope at a time, under the advisory lock.
11. **Phone screens**: Questions list, Question editor, Preview (S11's `FormStep` on the draft; refused for a definition `understands` rejects), Publish and approve, Versions; the location rule section inside Versions; the Forms row on the Data team landing; drafts held in memory with an unsaved-change guard.
12. **Retire the operator path**: S10's `publish` and S15's `apply` commands refuse on live unless run with `--break-glass <written request reference>`, audited as a named technical person; `forms sheet` stays.
13. **Tests, wording, Maestro flows `form-change-two-phones` and `form-change-offline`, the administrators' guide chapter (S50's outline), documents.**

## Files and modules

- `server/app/modules/forms/` (`drafts.py`, `kind.py`, `phones.py`, `routes_area.py`, `validate.py` additions, `cli.py` guard), `server/app/core/access/conditions.py` (`core_questions_only`), `server/app/worker/jobs/forms_close.py`, `server/migrations/versions/`, `server/tests/forms_area/`.
- `data/reference/permissions/routes.yaml`, `data/reference/audit/actions.yaml`, `data/reference/notices/push-titles.yaml`, `data/reference/approvals/reasons.yaml`.
- `apps/mobile/src/screens/data-team/forms/` (five screens), `src/services/forms-area/` (in memory), `src/i18n/`.
- `docs/guides/administrators-guide.md` (the Forms area chapter, Kannada marked awaiting review); `tools/synthetic/` (fixture `forms-world`).

## Database changes

| Table | Columns | Rules |
| --- | --- | --- |
| `form_draft` | `id` uuid; `based_on` integer; `version_no` integer, null until submit; `definition_text` text; `rev` integer; `state` text (`editing`, `submitted`, `published`, `declined`, `abandoned`); `changes_core` boolean; `added_question_count` integer; `requested_starts_at` timestamp, null; `approval_request_id` uuid, null; `created_by` uuid; `created_at`, `updated_at`, `closed_at` timestamp | One row in `editing` or `submitted` at most (partial unique index). State moves forward only. Kept to closure. |
| `form_draft_editor` | `draft_id`, `member_id` uuid, primary key on both; `first_saved_at`, `last_saved_at` timestamp | Feeds `excluded_member_ids` |
| `form_try` | `form_version` integer; `device_id` uuid; primary key on both; `first_reported_at` timestamp | Inserted once, from a test-group phone's check-in that names a testing version; never updated. Feeds "Tried first" |

`config`: `forms.min_test_phones` 1, `forms.added_warning` 8, `forms.in_use_days` 30. `job_schedule`: `forms.close_unapproved` every 15 minutes. No change to S10's or S15's tables. Phone: no table change; drafts and lists live in memory.

## API changes

All class `role`. Writes take `Idempotency-Key`; a repeat returns the first answer.

| Route | Action; step-up | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/forms/area` | `form.draft` | none | Newest published version (number, start, added count), the open draft (ID, state, rev), test-group phone count | 401, 403 | none |
| `POST /v1/forms/drafts` | `form.draft` | none | `draft` (ID, `based_on`, definition, `rev`) | 409 `draft_open` | `form.draft_started` |
| `GET /v1/forms/drafts/{id}` | `form.draft` | none | definition, `rev`, `state`, `errors[]`, `warnings[]`, `editors[]` (ID, name) | 404 | none |
| `PUT /v1/forms/drafts/{id}` | `form.draft` | `definition`, `rev` | `rev`, `errors[]`, `warnings[]`, `added_question_count`, `changes_core` | 409 `stale_rev`, `draft_closed`; 422 never-allowed codes of S10 | `form.draft_saved` (draft ID, rev) |
| `POST /v1/forms/drafts/{id}/submit` | `form.draft`; step-up | `starts_at` | `version_no`, `approval_request_id`, `confirmations_needed` | 403 step-up codes; 409 `draft_closed`; 422 `start_too_soon`, validation codes | `form.draft_submitted` |
| `POST /v1/forms/drafts/{id}/abandon` | `form.draft` | `reason_code` | `state` | 409 `draft_closed` | `form.draft_abandoned` |
| `GET /v1/forms/versions` | `form.draft` | `cursor`, `limit` 1 to 50 | `items[]`: `version_no`, `status`, `starts_at`, `changes_core`, `added_question_count`, `phones_in_use`, published by (name) | 422 `bad_cursor` | none |
| `POST /v1/forms/versions/{no}/withdraw` | `form_version.withdraw`; step-up | `reason_code` | `status`, `withdrawn_at` | 404; 409 `last_usable`, `already_withdrawn` | `form.version_withdrawn` |
| `GET /v1/forms/location-rules` | `location_rule.set` | none | `state_rule`, `districts[]` (ID, names, rule or null) | none | none |
| `PUT /v1/forms/location-rules/{area_id}` | `location_rule.set`; step-up | `rule` `off`, `try`, `required`, or null for a district (use the state's) | `area_id`, `rule`, `change_seq` | 404; 422 `not_state_or_district`, `bad_rule` | `location_rule.set` |

The approval decision itself is S33's route; its effect may answer `effect_failed` with `not_tried` or `draft_closed`. All ten routes are in the registry, `routes.yaml` and the OpenAPI snapshot. `GET /v1/reference/forms` is unchanged.

## UI and UX

| Screen (screen map) | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Questions list | Data team landing, Forms row | Shape of rows | Not applicable (version 1 always exists) | Needs network and says so | "Could not load. Nothing was changed." with Try again |
| Question editor | Questions list | Shape | Not applicable | Needs network; an unsaved change is kept on screen and saved when the network returns | `stale_rev`: "Someone else changed this draft. Reload to see it." |
| Preview | Questions list; Publish and approve | Shape | Not applicable | W once loaded | "This preview needs a newer app." when not understood |
| Publish and approve | Questions list | Shape | "No change to publish" | Needs network | Each refusal in its own sentence |
| Versions | Data team landing; Questions list | Shape | Not applicable | Needs network | As above |

- Questions list: two groups (household step, member screen); core questions marked "Core: an owner must also approve"; added questions numbered with "{n} of 8 suggested" and, past eight, "Each added question adds seconds across lakhs of households."
- Question editor: type (six choices, new questions only), where, Kannada label, English label, mandatory ("Applies only to households started after the change"), one condition, options with add, move up or down, and retire (never delete). Disabled controls say why: "A question's type never changes."
- Publish and approve: changes in words, the start date (at least 48 hours ahead), test-group phones holding it, then Submit with the risky-action sheet. Confirmers approve on S33's Approval request, which links here.
- Versions: each version, its state, start date and "{n} phones use it"; Withdraw with a reason; the location rule section: the state's rule and each district's, set with the risky-action sheet.
- Notice `form_version_published`: "The form changes on {date}. Open the app before then." Opens the inbox item.
- Keys: `formsArea.*`, `notices.formVersionPublished.*`, labels for the new error codes.

## Security and privacy

- Only the data team reaches these routes; owners reach a form change only as confirmers of a core change. Every check is on the server.
- Submit, withdraw and the location rule ask for a step-up proof; confirmations do so through S33.
- A definition holds wording only; drafts never hold a family's data. Audit rows hold IDs, version numbers and hashes, never question text.
- Nothing here can delete a question, change a type or reuse a code: the validator and S10's triggers refuse it.

## Tests

Real PostgreSQL with fixture `forms-world`: S41's `owners-world` plus 3 data team members, a flagged test-group emulator and an unflagged one.

| What | How | Expected |
| --- | --- | --- |
| Never allowed | Interface, one case per S10 rule | Each save refused with its code (8 of 8); `condition_never_met` refused |
| Labels and warning | Interface | Submit with a missing Kannada label refused; a ninth added question warns and still submits |
| Two people | Interface | The submitter and any editor cannot confirm; a second data team member completes a plain change; a core change needs an owner too; an owner cannot confirm a plain change |
| Tried first | Interface | A confirmation before any test-group phone's report names the version: `not_tried`; after: accepted |
| Start date | Interface, injected clock | 47 hours 59 minutes refused; approval late: the start becomes 48 hours after approval |
| End to end | Maestro `form-change-two-phones` | A question added on phone A, approved on phone B, reaches the flagged emulator first, then after the start date the unflagged one |
| Offline across a change | Tier 1 harness `form-change-offline` | Phones offline through the change send 200 records on the old version: 200 received, the new question "not asked" in the register and in S38's correction request |
| Close job | Interface | Declined and abandoned drafts: their testing version withdrawn within 15 minutes |
| Phones per version | Interface | Check-ins of 30 devices on three versions give 30 in total; devices older than 30 days are not counted |
| Location rule | Interface and Maestro | Setting a district to Required reaches a phone at its next check-in and the next Place step uses it |
| Alerts and notice | Interface | Publish and withdraw each alert every owner once (S41 re-test); every active member gets one `form_version_published` |
| Routes | Interface | Good, bad, repeat; generated permission rows; special callers |
| Screens | Component, screenshot matrix | The design-system section 10 checklist |

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| The form changes while thousands of phones are offline | Their records on older versions are accepted; nothing needs repair |
| A faulty version is published | Withdrawn from new use; a corrected version follows; records made on it stay valid |
| Two data team members edit at once | The second save gets `stale_rev` and reloads |
| Approval is slow | The start date moves to 48 hours after approval; the request expires at 7 days and the testing version is withdrawn |
| An older app cannot understand the new version | It keeps using the newest version it understands (S11) |

## Acceptance criteria

- [A] A data team member adds a question in the app, a second approves it, it reaches the test-group phone first and all phones after its start date, and 200 records from phones offline across the change are accepted with the question "not asked" (Part 18, Stage 6).
- [A] Each never-allowed change is refused on save (8 of 8), and a version cannot be submitted without both labels on every question.
- [A] A ninth added question shows the warning and does not block submit.
- [A] Publishing by one person is refused; a core change without an owner is refused; an owner cannot confirm a plain change (3 of 3).
- [A] A start date under 48 hours ahead is refused, and no version starts less than 48 hours after its last confirmation.
- [A] A confirmation is refused until at least 1 test-group phone has reported the testing version in use.
- [A] Versions shows, for each version, a phone count equal to the devices whose latest report, received in the last 30 days, names it; withdrawing the last usable version is refused.
- [A] A location rule set for a district reaches a phone at its next check-in and governs the next Place step there.
- [A] Re-test of S41 (TRB-20): publishing and withdrawing each alert every owner exactly once and appear in the next digest.
- [A] The ten routes pass good, bad and repeat tests, answer `not_allowed` to every role but the data team (owners only through S33), and are in the registry, `routes.yaml` and the OpenAPI snapshot.
- [A] Screen checklist for Questions list, Question editor, Preview, Publish and approve and Versions: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent in the screenshot matrix; controls named for screen readers; targets at least 48 by 48; offline as the screen map says.
- [F] On the hosted test environment, so no trial question is asked of real families (PA-28), a real data team member adds a question on their own phone, a second approves it, it reaches the test group and then every phone there, a test-group phone collects one synthetic household on it, a record from a phone that was offline is accepted and shown as "not asked", and an owner confirms a core change.

## Completion conditions

- S10's publish and S15's apply commands refuse on live without `--break-glass`; `.claude/rules/forms-collection.md` says the Forms area is the way the form changes.
- The administrators' guide chapter on the Forms area exists, Kannada marked awaiting review.

## Documentation updates

- `docs/data-dictionary.md`: the three tables (`form_draft`, `form_draft_editor`, `form_try`), the `config` and schedule rows. OpenAPI snapshot: ten routes. `routes.yaml`.
- [data-model.md](../architecture/data-model.md) section 2: the new tables (`form_draft`, `form_draft_editor`, `form_try`). An export map entry for each new table (S49's `check-map`): mapped, or left out with a coded reason.
- [screen-map.md](../architecture/screen-map.md): the five rows confirmed; the Forms row on the Data team landing; "New form version" under "What a notice opens".
- `.claude/rules/forms-collection.md` and `access-audit.md` (the `form_change` kind, `core_questions_only`). `docs/FIELD-VERIFICATION.md`: the [F] row.

## Handoff

- **S57** verifies these screens on iPhone with VoiceOver and includes the Forms area in the complete Android release.
- The operator commands stay for break-glass use only; the test-group flag remains an operator command (OQ-19).
- Stand-ins left: synthetic data team and owners (D6); the frozen form's content (D4); Kannada awaiting review (OQ-16).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D7 | Default adopted: the Forms area is in the app, for the data team |
| D4 | Input with stand-in: the form content the committee froze; changes after it go through this stage |
| D13 | Default adopted: Try everywhere until the data team sets otherwise here |
| D6 | Input with stand-in: named data team members and owners |
| OQ-19 | Default adopted: the test group is a server flag set by the technical team |
| OQ-16 | Input with stand-in: Kannada wording awaiting a native reader |

## Master plan sections implemented

- Part 7: questions added by the data team (types, where, languages, condition, mandatory, options, never allowed, how many); publishing a form change safely (steps 1 to 7); location ("the data team sets the rule, for the state or per district").
- Part 12: "Form questions, options, mandatory settings, the location rule: the Forms area; data team"; "Add questions and options, set mandatory". Part 9: form change as a two-person action.
- Part 3: FM1, FM2, FM4. Part 18, Stage 6: "The Forms area for the data team, with two-person publishing, a test group and a start date"; tests "a form change with phones offline"; accepted when "a data team member adds a question ... shown as not asked".

## Progress notes

- [ ] 1 Migration
- [ ] 2 Validator additions
- [ ] 3 Draft service
- [ ] 4 `form_change` kind and effect
- [ ] 5 `core_questions_only`
- [ ] 6 Submit route
- [ ] 7 Tried-first rule
- [ ] 8 Close job
- [ ] 9 Versions, phones, withdraw
- [ ] 10 Location rule routes
- [ ] 11 Phone screens and landing row
- [ ] 12 Operator path retired to break-glass
- [ ] 13 Tests, wording, flows, guide chapter, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-49): `form_try` added to the documentation list, with the other tables.
- 2026-12-22: updated for PA-46 (owner's decisions of 2026-12-22): the update-pilot flag is gone; form changes from the server stay.
- 2026-12-21, planning session, no code: changed by the owner's decisions of 2026-12-21: phones per form version from the latest reports; "Tried first" reads a small insert-once table, `form_try`, because the latest report alone would forget a version tried before another (PA-32).
