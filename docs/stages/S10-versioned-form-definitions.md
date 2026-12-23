# S10. Versioned form definitions

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-23. 16 of 17 [A] criteria pass. Open: A10, each with its reason under Progress notes.

## Goal and why it is needed

**Goal.** The form is a numbered definition: a reviewed file in the repository, held on the server, published with a start date and fetched by phones. Form version 1 is the Part 7 form. Every record names the version it was made on, and the server accepts every version for the whole census.

**Why.** The form will change during the count. Because a question's code and type never change, a record made on an old version always means what it meant on the day it was collected (Part 7, "Publishing a form change safely"). The engine (S11) and the collection screens (S12, S13) are drawn from this definition; the Forms area (S56) later edits it.

Requirement codes delivered here: FM3; CO6 (the data side: the condition lives in the definition, the engine applies it in S11).

## Scope

**In scope.**
- The server forms module and five tables: `form_version`, `question`, `option`, `consent_notice`, `sub_community`.
- The form version file, format 1 (JSON), with one validator on the server and one reader on the phone.
- Form version 1: the Part 7 questions with the three additions, on the question codes S06 fixed; 26 placeholder sub-community names and "Other"; consent notice version 1 as placeholder wording.
- The rules of Part 7 enforced by the validator and by the database: no question deleted, no type changed, no code reused; options retired, not removed; a version withdrawn, never deleted; both labels required; one condition per question.
- Publishing by the technical team from reviewed files (until S56): validate, load for the test group, publish with a start date at least 48 hours ahead, withdraw. Each step audited.
- The test-group flag on a member, set by an operator command.
- The fetch route: versions changed since a marker, in pages.
- The phone's definition store: version 1 bundled in the app; an atomic apply; the choice of version for a new form; a form already open keeps its version.
- Acceptance on the server: a record on any known version is accepted; one with a missing or unknown version is stored, receipted and held, never refused.
- Answers to added questions kept by question code in the register, with "not asked" apart from "not answered".

**Out of scope.**
- Drawing the form, conditions, age rules and checks on the phone: S11. The collection screens: S12, S13.
- Place lists: S14. The location rule, which rides on this stage's fetch route: S15.
- Calling the fetch from the check-in, and reporting the version in use: S17.
- The Forms area, drafting in the app, two-person publishing, an owner for core questions, the count of phones on each version (Part 7, publishing steps 1 to 3): S56 with S33.
- Corrections after sync (Part 7): S38. Reports that show "not asked": the desktop application.

## Dependencies and inputs

**Earlier stages.**
- [S08](S08-sync-route-receipts-projector.md): `POST /v1/sync/batch`, projector version 1 and the hold rule `unreadable`. This stage adds the form-version check to the projector step.
- [S09](S09-sender-fault-harness-phase1.md): the phone sender and the tier 1 harness, used to prove that an old-version record is still accepted; the archived Phase 1 build and its request fixtures; the self-check screen in test builds.

Reached through them, not direct dependencies: S02 (`config`, the audit writer, the route registry, the data dictionary check), S05 (`member` and the `member` route class), S06 (the phone migration runner, the byte-format document, the version 1 question-code file), S07 (the fixed core form).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The frozen form (D4) | Part 7 with the three additions is form version 1 |
| The 26 sub-community names (D4) | 26 rows named "Sub-community 01" to "26" in both languages, marked `placeholder` |
| Option lists the plan does not spell out (income bands, house types, land bands, relation, gender, marital status, education, class levels for `study_class`, work); for the desktop's counts, the frozen lists should include "never went to school" in an ordered education list and fixed income and land bands (PA-42) | The option codes S06 fixed. Where S06 left a list open, a short placeholder list, each option marked `placeholder`. |
| Consent notice wording (D3, OQ-16, OQ-37) | Placeholder text covering the six points of Part 9 and the desk purposes of PA-43 (analysis, statistics and exports to the organisation's authorised officials on secured computers), with "[phone number]" in place of a number, marked awaiting review |
| The Forms area (S56) | Operator commands run by the technical team from reviewed files |

## Read first

- [data-model.md](../architecture/data-model.md) sections 1, 2 and 9; [sync-protocol.md](../architecture/sync-protocol.md) sections 1, 2, 4, 7 and 12; [system-overview.md](../architecture/system-overview.md) sections 3 to 5; [security.md](../architecture/security.md) sections 6 and 9; [release-and-operations.md](../architecture/release-and-operations.md) section 5.
- [ADR-0014](../decisions/0014-versioned-forms-bounded-builder.md); the byte-format decision record written by S06.
- `.claude/rules/forms-collection.md`, `server-api.md`, `database.md`, `privacy-and-data.md`.
- Master plan Part 7 (questions; added questions; publishing) and Part 10 (reference data).

## Implementation activities

1. Write the format 1 schema (`data/reference/forms/format-1.schema.json`) and the decision record that marks it stable.
2. Write `data/reference/forms/form-v0001.json` from Part 7. Codes come from S06's question-code file; a test fails if the two differ. "Studying now, and class" is two member questions: `studying`, a single choice of `yes` or `no` asked from age 3 to 25; and `study_class`, a single choice of class levels (placeholder options), asked from age 3 to 25 with the condition `studying` has `yes`.
3. Migration: the five tables, their triggers, `member.form_test_group`, the sequence `form_change_seq`, two `config` rows. Update the data dictionary in the same commit.
4. The validator (`server/app/modules/forms/validate.py`), with one named error code per rule below.
5. The publish functions and the operator commands: `validate`, `load`, `publish`, `withdraw`, `test-group`, `sheet` (prints a version as a table in both languages for the committee), `load-base` (run by the migration job: loads version 1 when `form_version` is empty). Each change writes one audit entry.
6. The live guards: the start-date lead cannot be under 48 hours on live; a version holding any placeholder, a notice not marked reviewed, or any Kannada question, option or sub-community label not marked reviewed by `tools/i18n mark-reviewed`, can be loaded on live only as withdrawn. The form files are added to `tools/i18n/sources.yaml` (PA-26). The review steps in `data/reference/forms/README.md` require, from S11 on, a passing screenshot-matrix run of the Form preview on that file before it is published (PA-52).
7. The route `GET /v1/reference/forms`: registry entry, OpenAPI snapshot, interface tests.
8. The projector check: a form version that is missing or not in `form_version` makes the submission held as `unreadable`, detail `form_version_unknown`.
9. Register the Phase 1 fixed form. Read the number S07 wrote into its records. If it is 1, nothing more is needed: those records are version 1 records in which the member questions are absent, which is what "not asked" means. If it is another number, load a row for it with status `withdrawn`. Consent notice version 1 is loaded with the wording of S07's fixed consent screen, so the notice version 1 that Phase 1 records carry keeps its meaning.
10. Phone: migration for `form_definition` and `form_state`; the definition store (`apply`, `versionForNewForm`, `get`); version 1 copied into the app at build time and seeded into each new member database.
11. Phone: a simple fetch at app open when signed in with network. S17 moves this call into the check-in run.
12. One line on the self-check screen: the form versions this phone holds, with status.
13. Tests; `.claude/rules/forms-collection.md` gains the real commands.

## Files and modules

- `data/reference/forms/`: `format-1.schema.json`, `form-v0001.json`, `README.md` (how a version is reviewed and published).
- `server/app/modules/forms/`: `models.py`, `validate.py`, `publish.py`, `routes.py`, `cli.py`. `server/migrations/`. `server/tests/forms/`.
- `server/app/modules/sync/`: the projector step (the check only).
- `apps/mobile/src/services/form-engine/definitions/`: `store.ts`, `select.ts`, `types.ts` (generated from the schema), tests. `apps/mobile/src/storage/migrations/`. `apps/mobile/src/network/` (one call).

## Database changes

**Server.** No table here allows a delete. Triggers enforce the rules; tests try to break them with the application login.

| Table | Columns | Rules |
| --- | --- | --- |
| `form_version` | `version_no` integer, primary key; `based_on` integer, null only for the first; `status` text: `testing`, `published` or `withdrawn`; `definition_text` text, the file exactly as loaded; `definition_hash` text, SHA-256 of that text in lower-case hex, unique; `consent_notice_version` integer, references `consent_notice`; `changes_core` boolean; `added_question_count` integer; `starts_at` timestamp with zone, required once published; `loaded_at`, `published_at`, `withdrawn_at` timestamps; `loaded_by`, `published_by`, `withdrawn_by` text, as the audit trail names an actor; `created_seq`, `change_seq` bigint from `form_change_seq` | Only the status, its three time and actor pairs, `starts_at` and `change_seq` may change: UPDATE granted on those columns only. Status moves `testing` to `published` to `withdrawn`, or `testing` to `withdrawn`, never back. Index on `change_seq`. |
| `question` | `code` text, primary key; `scope` text: `household` or `member`; `type` text; `core` boolean; `register_column` text, null for an added question; `first_version` integer; `label_kn`, `label_en` text, as in the newest loaded version; `updated_in_version` integer | `code`, `scope`, `type`, `core` and `first_version` never change. UPDATE granted on `register_column`, `label_kn`, `label_en` and `updated_in_version` only. |
| `option` | `question_code` text; `code` text; primary key on both; `label_kn`, `label_en` text; `first_version` integer; `retired_in_version` integer, null while in use; `placeholder` boolean | Keys and `first_version` never change. `retired_in_version`, once set, is never cleared. UPDATE granted on `label_kn`, `label_en`, `retired_in_version`, and `placeholder` only. |
| `consent_notice` | `version` integer, primary key; `text_kn`, `text_en` text; `text_hash` text; `kn_reviewed`, `legal_reviewed` boolean, default false; `created_at` timestamp | The texts never change. New wording is a new notice version. UPDATE granted on `kn_reviewed` and `legal_reviewed` only. |
| `sub_community` | `code` text, primary key; `name_kn`, `name_en` text; `position` integer; `is_other` boolean, true on exactly one row; `placeholder` boolean; `first_version` integer; `retired_in_version` integer, null while in use | Retired, never removed. `code`, `is_other` and `first_version` never change. UPDATE granted on `name_kn`, `name_en`, `position`, `placeholder` and `retired_in_version` only. |

- `member.form_test_group` boolean, default false (OQ-19). S02's UPDATE grant on `member` covers it.
- `config`: `form_start_lead_hours` 48; `forms_page_size` 5.
- The register holds codes as received. There is no foreign key from `household`, `person` or `submission` to these tables: an unknown code is stored and flagged, never refused (sync-protocol section 1, principle 4).

**Phone**, in the member's database, added through the S06 runner (phone schema version plus one).
- `form_definition`: `version_no` integer, primary key; `status` text; `starts_at` text; `definition_text` text; `definition_hash` text; `change_seq` integer; `fetched_at` text. Rows are never deleted.
- `form_state`: one row; `marker` integer; `test_group` integer 0 or 1.

**The form version file (format 1).**

```json
{ "format": 1, "version_no": 2, "based_on": 1,
  "consent": { "notice_version": 1, "text": {"kn": "…", "en": "…"},
               "count_question": "<code>", "contact_question": "<code>" },
  "lists": { "sub_community": [
      {"code": "sc01", "kn": "…", "en": "Sub-community 01", "placeholder": true},
      {"code": "other", "kn": "…", "en": "Other", "other_text": true} ] },
  "questions": [
    { "code": "<core code>", "scope": "household", "step": "household", "type": "single_choice",
      "core": true, "mandatory": true, "label": {"kn": "…", "en": "…"},
      "options": [ {"code": "apl", "kn": "…", "en": "APL"},
                   {"code": "old", "kn": "…", "en": "…", "retired": true} ] },
    { "code": "<core code>", "scope": "member", "type": "single_choice", "core": true,
      "mandatory": true, "ask_age": {"min": 18}, "label": {"kn": "…", "en": "…"}, "options": [] },
    { "code": "q001", "scope": "household", "type": "yes_no", "core": false, "mandatory": false,
      "condition": {"question": "<earlier code>", "when": "has", "option": "none"},
      "label": {"kn": "…", "en": "…"} } ] }
```

| Field | Rule the validator enforces |
| --- | --- |
| `format` | 1 |
| `version_no`, `based_on` | The highest loaded number plus one, and that highest number |
| `questions` | Screen order within a scope. Every question of every earlier version is present, with the same `scope`, `type` and `core`. |
| `code` | Lower-case letters, digits and underscore. Core codes are S06's. An added question takes the next unused `q` plus three digits. A code that ever existed keeps its meaning. |
| `type` | Added questions: `single_choice`, `multi_choice`, `number`, `short_text`, `date`, `yes_no`. Core only: `name`, `mobile`, `birth_or_age`, `member_ref`, `sub_community`. Place is not a question; it is the place step. |
| `step` | Household scope only: `consent`, `household`, `members` or `review`; default `household`. An added question may use only `household`. |
| `mandatory` | Either value. A change on a core question sets `changes_core`. |
| `ask_age` | Core member questions only: `min`, `max` or both, in whole years, inclusive |
| `condition` | At most one. It names an earlier question of a choice type, in the same scope or the household scope, and one of that question's options. `when` is `has` or `has_not`. |
| `label` | Kannada and English both present; the Kannada text holds a Kannada letter |
| `options` | Every option of an earlier version is still listed, in use or `retired`. A retired option stays retired. A label may change in meaning only on an option still marked `placeholder`. |
| `consent` | The notice version exists, or is new with both texts |
| Size | The file is under 200 KB. More than eight added questions gives a warning, not a refusal. |

## API changes

**`GET /v1/reference/forms`**. Route class `member`. Not audited: it changes nothing and reads no record.
- Query: `since` (whole number, default 0), `limit` (1 to 10, default from `config`).
- Answer: `marker`; `has_more`; `test_group` (boolean); `versions`, ordered by `change_seq`, each with `version_no`, `status`, `starts_at`, `definition_hash`, `change_seq`, and `definition_text`, always there ([ADR-0057](../decisions/0057-form-definition-format-version-1.md)).
- Which versions: every `published` and `withdrawn` version; `testing` versions only when the caller's `form_test_group` is true.
- Errors: 400 `bad_marker`; the session codes of S05; 503 `try_later`. A read needs no repeat key.

Operator commands are not routes. `POST /v1/sync/batch` keeps its contract; only the hold detail is new.

## UI and UX

No release screen changes. The self-check screen in test builds gains one line. The S07 fixed form stays the collection flow until S12.

## Security and privacy

- A definition holds wording only. It never holds a family's data.
- The audit entries (`form.version_loaded`, `form.version_published`, `form.version_withdrawn`, `form.test_group_changed`) carry the version number, the hash and the actor (actor type: named technical person). No question text.
- Publishing takes a database advisory lock, so change numbers commit in order and no phone can miss one.
- The route sends the same definitions to every member. Only the test-group flag changes what a caller sees.
- A placeholder name or an unreviewed notice cannot be used for collection on live.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Validator rules | pytest, one test per rule, fixtures in `server/tests/forms/fixtures/` | Each bad file is refused with its own error code; version 1 passes |
| Database rules | pytest with the application login | Every delete, and every update of a fixed column, is refused |
| Publish flow | pytest with an injected clock, as the application login | 47 hours 59 minutes ahead is refused, 48 hours is accepted; a second run of the same command changes nothing; a different file with a used number is refused |
| Route | Interface tests: good, bad marker, signed out, paging over 7 versions, test group on and off | As the contract above |
| Old and odd versions | Tier 1 harness against the real server | Version 1 after version 2 has started: `received`. A withdrawn version: `received`. Version 999, and no version field: stored, receipted, `held(unreadable)`. |
| Phase 1 fixtures | Replay of S09's recorded requests | All `received`, none held |
| Live guards | pytest with the environment marked live | A placeholder, an unreviewed notice and an unreviewed Kannada label each load only as withdrawn; with all reviewed, the version loads as published |
| Added answers | pytest on the projector | The answer sits under its code; absent on a version 1 record; present and empty when asked and not answered |
| Phone store | Jest | A page with a wrong hash is not applied; a kill between pages leaves the earlier set in use; `versionForNewForm` passes its table of 8 cases |
| On a phone | Maestro on the CI emulator, two signed-in members | The flagged phone holds version 2 after one app open; the other does not until it is published |

## Failure scenarios

| What happens | What the system does |
| --- | --- |
| A phone offline for weeks sends records on an old version | Accepted and counted |
| A file breaks a rule | Refused at `validate` and at `load`, before any phone sees it |
| A fetch is cut half-way | The phone keeps using the last complete set; the marker moves only after a page is committed |
| A test version is found faulty | It is withdrawn. A corrected file is loaded under the next number. |
| A version is withdrawn while a form is open on it | The form finishes on it and the record is accepted |
| Withdrawing would leave no usable version | Refused |
| The phone's clock is wrong | A form may start on the older or the newer version. Both are accepted. |
| The server is restored to before version N was loaded | Records on N are held as `unreadable`. The same file is loaded again from the repository and gives the same hash; the register rebuild (S43) then reads them. |

## Acceptance criteria

- [A] `form-v0001.json` passes the validator and holds every household and member question of Part 7 with the three additions, 26 placeholder sub-communities and "Other", and consent notice 1 in both languages. Its question and option codes equal S06's code file.
- [A] Eight never-allowed changes are each refused with their own error code: a question removed; a type changed; a scope changed; an option removed; a retired option's code used again; a label missing in one language; two conditions on one question; a condition on a later question.
- [A] With the application login, a delete on each of the five tables fails, and so does an update of each fixed column.
- [A] A start date under 48 hours ahead is refused and one at 48 hours is accepted. A server configured as live with a lead under 48 hours refuses to start.
- [A] On an environment marked live, a version holding a placeholder, an unreviewed notice or an unreviewed Kannada question, option or sub-community label can be loaded only as withdrawn (3 of 3 cases), and one with all three reviewed loads as published.
- [A] A `testing` version is returned to a flagged member and to no other member. Once published it is returned to all, with its start date.
- [A] On the CI emulator the flagged phone holds the new version after one app open, shown on the self-check screen.
- [A] A record made on version 1 after version 2 has started, and a record on a withdrawn version, are both answered `received` and appear in the register.
- [A] A submission with a missing or unknown form version is stored, gets a signed receipt, is answered `held(unreadable)` and writes S08's `sync.unreadable` audit entry, on which S30 raises the technical team's alert. None is refused.
- [A] The recorded requests of the Phase 1 build are all answered `received`.
- [A] An added question's answer is in the register under its code. A version 1 record has no such key. An asked and unanswered question is present and empty.
- [A] On the phone, a page that fails its hash is not applied, and a kill between two pages leaves the earlier complete set in use.
- [A] A draft created on version 1 before version 2 starts still carries version 1 in its saved bytes after version 2 has started.
- [A] A withdrawn version is not chosen for a new form, and withdrawing the last usable version is refused.
- [A] The route is in the registry as `member` and in the OpenAPI snapshot, with passing tests for good input, bad input and a repeated call.
- [A] Each operator command that changes state writes exactly one audit entry, with no question text in it.
- [A] Loading a file with nine added questions prints the warning and still loads.
- [F] On a physical test phone in the test group, a new version arrives at the next app open, and a record saved before it on the old version is accepted (plan Stage 2 acceptance; run again in S21).
- [X] The same flow on the hosted test environment, by runbook. Proven now on the local production-like stack.

## Completion conditions

- The format is written down in a decision record and marked stable.
- Every row of the tables above is in `docs/data-dictionary.md`, and the OpenAPI snapshot is committed.
- No test was weakened; S08's and S09's suites still pass.

## Documentation updates

- `docs/data-dictionary.md`: the five tables, `member.form_test_group`, the two phone tables.
- The OpenAPI snapshot: the new route.
- `docs/decisions/`: a new record for the form definition format, version 1, extending ADR-0014.
- [data-model.md](../architecture/data-model.md) section 8: the phone tables `form_definition` and `form_state`.
- `.claude/rules/forms-collection.md`: the operator commands and the review steps for a form file.
- `data/reference/forms/README.md` (the review steps, with the matrix pass). `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S11** receives the format, its TypeScript types, the store and `versionForNewForm`. It adds the "understood" test.
- **S12 and S13** receive version 1, the sub-community list and the consent notice text and version.
- **S14** copies the fetch pattern: a marker, pages, an atomic apply. **S15** adds the location rules to this route's answer.
- **S17** calls the fetch from the check-in run, reports the form version in use, and tells the phone its test group.
- **S23** maps the route to a permission action. **S48** proves a filter on an added question. **S49** exports these tables.
- **S56** builds the Forms area on the tables, the validator and the publish functions, and replaces the operator commands with two-person publishing.
- Stand-ins left in place: placeholder sub-community names and option lists (D4, gate G1); placeholder notice wording (D3 and OQ-16, gate G1); publishing by operator command (S56).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D4 | Default adopted: Part 7 with the three additions is version 1, with placeholder names. Final content is an input before G1 and arrives as the next version. |
| D3 | Input with stand-in: placeholder notice wording until the lawyer's view |
| OQ-16 | Input with stand-in: Kannada labels and notice are marked awaiting review |
| OQ-15 | Default adopted: the technical team publishes from reviewed files until S56 |
| OQ-19 | Default adopted: the test group is a flag on the member, set on the server |
| D7 | Default adopted: the Forms area is in the app (S56) |

## Master plan sections implemented

- Part 7: core questions (as data); questions added by the data team (types, where, languages, condition, mandatory, options, never allowed); publishing steps 4 to 7.
- Part 10: reference data; answers to added questions by code. Part 9: the notice and its version.
- Part 3: FM3, CO6. Part 18, Stage 2: "the form drawn from a versioned definition"; "a new form version reaches a test phone, and a record made on the old version is still accepted".

## Progress notes

- [x] 1 Format schema and decision record
- [x] 2 Form version 1 file
- [x] 3 Migration and data dictionary
- [x] 4 Validator
- [x] 5 Publish functions and operator commands
- [x] 6 Live guards
- [x] 7 Fetch route
- [x] 8 Projector check
- [x] 9 Phase 1 fixed form registered
- [x] 10 Phone definition store and bundled version 1
- [x] 11 Fetch at app open
- [x] 12 Self-check line
- [x] 13 Tests and rules file
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. The server's tests are in `server/tests/forms` and run with `uv run --locked pytest`; the phone's are in `apps/mobile/src` and run with `npx jest`. The commit is the one on which the whole gate was run after joining.

- A1 | pass | 23 questions (12 of the household, 11 of a member), 26 placeholders and "Other", notice 1 in both languages; the codes equal S06's | `test_validate.py` | 3bc3322 | none | 2026-12-23
- A2 | pass | 8 of 8 refused, each with its own code | `test_validate.py` | 3bc3322 | none | 2026-12-23
- A3 | pass | 36 of 36 attempts refused | `test_form_tables.py` | 3bc3322 | none | 2026-12-23
- A4 | pass | 47:59 refused, 48:00 accepted; a live server with a shorter lead does not start | `test_publish.py test_live_guards.py` | 3bc3322 | none | 2026-12-23
- A5 | pass | 3 of 3 kinds in 8 cases | `test_live_guards.py` | 3bc3322 | none | 2026-12-23
- A6 | pass | Flagged member yes, every other member no, all after publishing, with the start date | `test_routes.py` | 3bc3322 | none | 2026-12-23
- A7 | pass | On the newest Android: one opening of the app brought version 2 to the phone of the test group alone, and a second one to every phone once it was published; the self-check page names the version. A form that was open kept version 1, and the next began on version 2 | `tools/phone/form-version-flow`, job `android-emulator (newest)` | a24d9e7 | 51365677345 | 2026-12-23
- A8 | pass | 15 of 15 received and in the register | `run old-form-version`; `tests/sync/test_form_versions.py` | 3bc3322 | none | 2026-12-23
- A9 | pass | Missing and unknown: stored, signed, `held(unreadable)`, audit entry written; 0 refused | `run unknown-form-version` | 3bc3322 | none | 2026-12-23
- A10 | open | 22 of the 23 recorded records are received; one is held on purpose, from a member who was switched off. The kept build of S09 (activity 12) has to be recorded and answered too | `tools/fixtures/replay` | 3bc3322 | none | 2026-12-23
- A11 | pass | An added question's answer stands under its code; a version 1 record has no such key; asked and unanswered is there and empty | `tests/sync/test_form_versions.py` | 3bc3322 | none | 2026-12-23
- A12 | pass | A page with a wrong hash is not applied; a kill between two pages leaves the earlier set | `form-engine/definitions/store` | 3bc3322 | none | 2026-12-23
- A13 | pass | The bytes still say version 1 after version 2 has started | `form-engine/definitions/store` | 3bc3322 | none | 2026-12-23
- A14 | pass | 9 of 9 cases on the phone; the server refuses to withdraw the last usable version | `form-engine/definitions/select`; `test_publish.py` | 3bc3322 | none | 2026-12-23
- A15 | pass | `member` in the registry and in the snapshot; good, bad and repeated input tested | `test_routes.py`; `tools/openapi/write-snapshot --check` | 3bc3322 | none | 2026-12-23
- A16 | pass | 1 entry for each command that changes something, 0 for the same command again, no word of the form in it | `test_commands.py` | 3bc3322 | none | 2026-12-23
- A17 | pass | The warning is printed and the file loads | `test_validate.py` | 3bc3322 | none | 2026-12-23

Of 27 faults planted in the server's part and 49 in the phone's, the tests catch all.

Engineering choices made here, each open to change:

- The route always sends a version's text, also of a withdrawn one (the text above lets it be null; ADR-0057).
- `load-base` runs as a second step of a deployment. Live takes a file that is not reviewed only with `--withdrawn`, so version 1 arrives there withdrawn until G1.
- The review marks are read from `review.json` and `legal-review.json` when a file is loaded, and only ever go from no to yes.
- The same command again changes nothing; another start date for a published version is refused; a version that has not started can be withdrawn.
- On the phone version 1 stands from the first day, as published and without a start date. If its place in the database fails, the form comes from the app's own copy.
- The phone asks once after a member's file has opened, when the first sending run has ended, however it ended (PA-33), and not when the app comes back to the front; S17 has the check-in for that.
- A status that this build does not know is kept and not used. `bad_marker`, and joining the test group, begin again from 0.

For later stages: **S14** copies the fetch; its list joins `FETCHES` in `services/reference/index.ts`, and the lock must be tested with two unrelated rows. **S17** moves that list into the check-in; a page holds up to five versions, 21 KB each and not compressed, so a first question needs about 28 kbit/s to end within the phone's 30 seconds, and the phone can ask with `limit=1` if field tests show that this is too much. **S29** the release check refuses a bundle with placeholders (G1). **S43** after a restore `form_change_seq` must go on above its old value, or phones miss changes. **S56** labels typed in the app need a source of review marks of their own.

Session log (newest first):

- 2026-12-23: built in a worktree by three agents, joined with S11 and S12 on a trial branch, and reviewed by an agent that wrote none of it. Gate on 3bc3322.
- 2026-12-22: sign-off review (PA-52): a form file needs a passing screenshot-matrix run before publishing.
- 2026-12-21, planning session, no code: desktop-foundation review (PA-43): the placeholder notice names the desk purposes. (A district question and analysis groups added earlier the same day were removed again at the owner's request; groups live with the desktop, PA-42.)
