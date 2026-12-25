# Data dictionary

The tables as built: what the migrations in `server/migrations/` make. Why they have this shape is in [data-model](architecture/data-model.md). `tools/datadict/check` builds the schema and compares it with this file: every table, column, type, "empty allowed" and right of the application login. A migration changes this file in the same commit. "Places file" is the list of places that the app carries. The last part, "Phone database", is what the phone's migrations make, in `apps/mobile/src/storage/migrations/`; the app's tests compare it with them.

- Every time is stored with its zone and set by the server, except `collected_at`, `consent_at` and `location_at`, which are the phone's clock.
- Every hash is SHA-256, written as 64 lower-case hexadecimal characters.
- "Code" is a value from a coded list. Codes and area IDs in the register carry no foreign key: an unknown one is stored, never refused.
- "Rights" are those of `census_app`, the login of the API and the worker. It holds no other right on any table.

## Logins and roles

| Role | Signs in | What it may do |
| --- | --- | --- |
| `census_release` | yes | Owns the schema and runs the migrations. Used by nothing else. |
| `census_app` | yes | Reads and adds in every table; changes rows only where "Rights" says so. Never deletes, empties a table, or changes structure. |
| `census_erasure` | no | Owns `erase_household`. |
| `census_retention` | no | Owns `prune_byproducts`. May delete from `idempotency_key`, `job` and `already_counted_check` only. |

None is a superuser. A later table gives `census_app` reading and adding by default; its migration names any further right.

## Submissions and ledger

### `submission`

Each record exactly as its phone sent it. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made by the server |
| `record_id` | uuid | no | The household's ID, made by the phone. Once only. |
| `rev` | integer | no | Revision, 1 or more |
| `payload` | bytea | no | The bytes as received; after an erasure, the marker |
| `payload_hash` | text | no | Hash of the bytes as received. Kept after an erasure. |
| `device_id` | uuid | no | The phone: `device` |
| `member_id` | uuid | no | The collector: `member` |
| `form_version` | integer | yes | Empty when the bytes name none |
| `received_at` | timestamp with time zone | no | |
| `ledger_no` | bigint | no | Its entry: `ledger_entry` |
| `erased` | boolean | no | True once the bytes are the marker |
| `erased_at` | timestamp with time zone | yes | Set exactly when `erased` is true |
| `erasure_request_id` | uuid | yes | The approved request |
| `auth_mode` | text | yes | How it came: `session`, or `credential` for the upload credential alone. Every row since S08 has one |
| `arrival_hold_reason` | text | yes | Why it was held when it came: `not_bound_phone`, `member_inactive`, `no_live_sign_in` or, for the closure tools, `after_close`. Empty when it was not |

The database refuses a row whose bytes do not match `payload_hash`, unless `erased` is true. With the last two columns a row says everything that the projector is told, so a rebuild gives the same register (S43).

### `receipt_log`

The one signed receipt of each submission, as it was sent and is sent again (S08; the one exception is in sync-protocol section 5). Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | bigint | no | Numbered by the database; may have gaps |
| `record_id` | uuid | no | `submission.record_id`. Once only |
| `rev` | integer | no | As in `submission`, like the next two |
| `payload_hash` | text | no | |
| `ledger_no` | bigint | no | Its entry: `ledger_entry` |
| `ledger_epoch` | integer | no | The entry's epoch |
| `server_time` | timestamp with time zone | no | The time inside the receipt: the entry's `at` |
| `key_id` | text | no | Which key signed: the first 16 characters of the SHA-256 of the public key |
| `signature` | text | no | Ed25519 over the signed text, in base64 |
| `answer` | text | no | `received` or `held`: the first answer to the phone |
| `hold_reason` | text | yes | Set exactly when the answer was `held` |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device` |
| `issued_at` | timestamp with time zone | no | |

### `ledger_entry`

The numbered, chained list of everything that happened to a record. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `ledger_no` | bigint | no | 1, 2, 3 … without a gap |
| `epoch` | integer | no | Raised after a restore that moved the head back, with the first entry that is written then (S17) |
| `event_type` | text | no | `submission.received`, `household.released` (S17), `ledger.epoch_raised` (S17) or `audit.checkpoint`; later stages add theirs |
| `subject_id` | uuid | yes | The household. Empty for a checkpoint and for a new epoch. |
| `content_hash` | text | no | Hash of what the entry is about: of a submission its `payload_hash`, of a checkpoint and of a release see below, of a new epoch the hash of the signed text of its instruction (`resend_instruction`) |
| `previous_hash` | text | no | `entry_hash` of the entry before; 64 zeros for the first |
| `entry_hash` | text | no | See "The two hash rules" |
| `actor_type` | text | no | `member`, `system` or `technical` |
| `actor_id` | uuid | yes | Set exactly when the actor is a member |
| `at` | timestamp with time zone | no | |

### `ledger_head`

One row: where the ledger stands. A writer locks it, so entries are stored in the order of their numbers.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | smallint | no | Always 1 |
| `epoch` | integer | no | Never falls |
| `last_no` | bigint | no | Rises by exactly one |
| `last_entry_hash` | text | no | `entry_hash` of the last entry |

### `household_release`

Where each `household.released` of the ledger comes from, unless a leader decided it (S17, PA-51). S38 keeps a leader's decision in a table of its own. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `household_id` | uuid | no | `household` |
| `reason_code` | text | no | `signed_in_again` (S26); later stages add theirs. The phone shows it |
| `released_by` | uuid | yes | `member`. Empty when a rule released it and no person |
| `device_id` | uuid | yes | `device`: the phone whose sign-in or check-in led to it |
| `released_at` | timestamp with time zone | no | |
| `ledger_no` | bigint | no | Its entry: `ledger_entry`. Once only |

The entry's `content_hash` is the hash of seven lines joined by a line feed: `household-release-v1`, `id`, `household_id`, `reason_code`, `released_by`, `device_id`, `released_at`, written as in rule 1 of "The two hash rules". It never changes, because a rebuild derives it again. In code: `server/app/modules/sync/release.py`.

## Register

What the projector makes of the submissions (S08). It can be rebuilt from them. Until then a column that a later stage added is empty in the rows from before it.

### `household`

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made by the phone |
| `reference` | text | yes | The short reference a person can read out |
| `status` | text | no | `active`, `held`, `duplicate`, `withdrawn` or `erased` |
| `hold_reason` | text | yes | Code |
| `version` | integer | no | 1 or more |
| `village_id` | uuid | yes | Area |
| `hobli_id` | uuid | yes | Area |
| `taluk_id` | uuid | yes | Area |
| `district_id` | uuid | yes | Area |
| `sub_community` | text | yes | Code |
| `sub_community_other` | text | yes | As typed, when the code is "other" |
| `head_name` | text | yes | Name of the head of the family |
| `name_key` | text | yes | Filled by the derivation step of S37 |
| `mobile` | text | yes | In full |
| `ration_card_type` | text | yes | Code |
| `income_band` | text | yes | Code |
| `house_tenure` | text | yes | Code |
| `house_type` | text | yes | Code |
| `land_band` | text | yes | Code |
| `location` | geometry(Point,4326) | yes | Where the family was met at home. Empty without a reading, as the accuracy and the time are |
| `location_accuracy` | integer | yes | Metres |
| `location_reason` | text | yes | Code: why there is no reading. Empty with one |
| `location_at` | timestamp with time zone | yes | When the reading was taken |
| `collected_by` | uuid | no | The collector: `member` |
| `device_id` | uuid | no | The phone |
| `organisation_id` | uuid | yes | |
| `collected_at` | timestamp with time zone | yes | The phone's clock |
| `received_at` | timestamp with time zone | no | |
| `consent_contact` | boolean | yes | May the family be contacted |
| `respondent_person_id` | uuid | yes | Who answered: `person` |
| `form_version` | integer | yes | |
| `added_answers` | jsonb | yes | Answers to questions added later, by question code |
| `ledger_no` | bigint | no | The entry last applied |
| `flags` | text[] | no | The soft checks that the phone found, as codes in order. `{}` when there are none |
| `at_home` | boolean | yes | The family was met at their home (PA-39). Empty when the bytes do not say |
| `consent_at` | timestamp with time zone | yes | When the family was asked whether it agrees, by the phone's clock (S13) |
| `consent_notice_version` | integer | yes | The notice that was read to it: `version` in `consent_notice` |

A record that cannot be read fills only the columns that may not be empty and `hold_reason` (PA-51).

### `person`

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made by the phone |
| `household_id` | uuid | no | `household` |
| `position` | integer | no | Order in the family |
| `status` | text | no | |
| `version` | integer | no | 1 or more |
| `name` | text | yes | |
| `name_key` | text | yes | Filled by the derivation step of S37 |
| `relation` | text | yes | Code: to the head of the family |
| `gender` | text | yes | Code |
| `lives_where` | text | yes | Code |
| `marital_status` | text | yes | Code |
| `education` | text | yes | Code |
| `studying` | text | yes | Code |
| `study_class` | text | yes | Code |
| `work` | text | yes | Code |
| `birth_date` | date | yes | |
| `age_stated` | integer | yes | Years, when no birth date is known |
| `mobile` | text | yes | In full |
| `added_answers` | jsonb | yes | As in `household` |

### `household_version`

The row of `household` after each event that changed it. The state at ledger number H is the version with the highest number at or below H (ADR-0045). Added only; the erasure function alone may turn values inside `data` into null.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `household_id` | uuid | no | `household` |
| `version` | integer | no | 1, 2, 3 … without a gap |
| `ledger_no` | bigint | no | The entry that made it: `ledger_entry` |
| `event_type` | text | no | As in `ledger_entry` |
| `at` | timestamp with time zone | no | The entry's `at` |
| `data` | jsonb | no | The whole row as written, by column |

### `person_version`

The same for `person`.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `person_id` | uuid | no | `person` |
| `version` | integer | no | 1, 2, 3 … without a gap |
| `household_id` | uuid | no | `household` |
| `ledger_no` | bigint | no | `ledger_entry` |
| `event_type` | text | no | |
| `at` | timestamp with time zone | no | |
| `data` | jsonb | no | |

## How a record becomes rows

Projector version 1 reads byte format 1 (`data/reference/record-format/`). Nothing but `server/app/modules/sync/projector/` writes the four tables above, and a test searches the code for any other writer. The same submission always makes the same rows.

| `household` | From |
| --- | --- |
| `id`, `received_at`, `ledger_no` | The submission |
| `collected_by`, `device_id` | The submission, not the bytes: these may name an ID that the member had before a restore (PA-51) |
| `status`, `hold_reason` | `active`; or `held`, with the submission's `arrival_hold_reason` |
| `reference`, `form_version`, `flags`, `at_home` | The key of the same name; `at_home` is true for `yes` |
| `district_id`, `taluk_id`, `hobli_id`, `village_id` | `place` |
| `collected_at` | `saved_at` |
| `location`, `location_accuracy`, `location_at` | `location`: microdegrees as a point, metres, and its time. Empty when it gives a reason instead |
| `location_reason` | `location.reason`: `rule_off`, `no_reading`, `no_signal_indoors`, `permission_refused`, `entered_later` or `met_elsewhere` |
| `sub_community`, `sub_community_other`, `head_name`, `mobile`, `income_band`, `house_type` | The answer under the same code |
| `ration_card_type`, `house_tenure`, `land_band` | The answers `ration_card`, `house_ownership` and `land` |
| `consent_at`, `consent_notice_version` | `consent`: its `at` and its `notice_version` |
| `consent_contact` | The answer under the same code: true for `yes`, false for `no` |
| `respondent_person_id` | The answer `respondent` |
| `added_answers` | Every answer about the household under another code than its core codes, as it came |

| `person` | From |
| --- | --- |
| `id`, `position` | The entry in `persons`, and its place there, from 1 |
| `status` | `active` |
| `name`, `relation`, `gender`, `lives_where`, `marital_status`, `education`, `studying`, `study_class`, `work` | The answer under the same code |
| `birth_date`, `age_stated` | The answer `birth`, which is one of the two |
| `mobile` | The answer `own_mobile` |
| `added_answers` | As in `household`, from the answers about this person |

- Each row is version 1, and its version row has the event type `submission.received`.
- The other columns stay empty. So does the column of a question that was not asked, or asked and not answered.
- `data` in a version is the row itself: a key for every column, times in UTC, the point as GeoJSON. `jsonb_populate_record` makes the row again from it.
- `consent_count` has no column, because no household stands here without its `yes`. The adult who answers, `respondent_person_id`, is recorded as consenting, as parent or guardian, for every member under 18 of the household too (master plan Part 9, "Children"). So there is one consent record for each household, and no mark for each child.

A record is **unreadable** when no such rows can be made of it. The code is the reason in the audit event `sync.unreadable`:

| Code | Meaning |
| --- | --- |
| `not_json`, `unknown_format` | Not JSON in UTF-8; a byte format that this server does not know |
| `not_as_written` | Not written the way format 1 is: rules 2 and 3 of its README |
| `record`, `record.<key>` | Not what the schema says, and where. Also a time that no calendar has, and a number above 2147483647, the most that a column holds |
| `form_version_unknown` | The record names no form version, or one that is not in `form_version`. `submission.form_version` keeps the number |
| `another_record`, `another_revision` | The bytes name another ID or revision than the phone sent them under |
| `answers.consent_count` | Any answer but `yes`, or none |
| `answers.<code>` | An answer that its column cannot hold: of another kind, a birth date that no calendar has, an age above 2147483647 |
| `a_person_twice` | Two entries in `persons` have one ID |
| `refused_by_database` | A value that PostgreSQL does not take, such as the ID of a person whom another household has |
| `projector_failed` | Our own fault, not the record's: the log says where. A rebuild with a better projector reads the bytes again |

Bytes that name another member or another phone are not stored, also when nothing else in them can be read: the phone sends them again as that member.

## People and access

`mobile_key` and `address_key` are the keyed hash of a mobile number or a network address: HMAC-SHA256 with `IDENTIFIER_HASH_KEY`. The audit trail names an unknown number the same way.

### `member`

Written by the technical team's `tools/people/add-member` (S05), later by the first sign-in on an invitation (S24).

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `created_at` | timestamp with time zone | no | |
| `mobile` | text | yes | Ten digits. One member for each number. Every row since S05 has one |
| `name` | text | yes | As the member writes it. Empty until it is known |
| `language` | text | no | `kn` or `en`: the last choice on a phone |
| `state` | text | no | `active` or `switched_off` |
| `frozen` | boolean | no | True only for a locked owner (PA-45) |
| `former_ids` | uuid[] | no | IDs that a phone of this member held before a restore (PA-51) |
| `updated_at` | timestamp with time zone | no | |
| `form_test_group` | boolean | no | Gets a version of the form while it is only being tried out |

### `device`

One row for each member on each installed app. One of a member's phones is `bound`. No time a phone was last seen is kept (PA-29).

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `member_id` | uuid | no | `member` |
| `created_at` | timestamp with time zone | no | |
| `install_id` | uuid | yes | Made by the app when it is installed. Every row since S05 has one, and a code |
| `device_code` | text | yes | Four characters that begin every household reference of this phone. Never used again |
| `upload_credential_hash` | text | yes | SHA-256 of the credential that only uploads |
| `credential_issued_at` | timestamp with time zone | yes | |
| `binding_state` | text | no | `bound`, `replaced` or `lost` |
| `platform` | text | yes | `android` or `ios`; this and the next three as at the last sign-in |
| `os_version` | text | yes | |
| `model` | text | yes | |
| `app_version` | text | yes | |
| `step_up_secret` | bytea | yes | The 32 bytes that the phone keeps behind its lock and proves a confirmation with. Never given out |
| `step_up_registered_at` | timestamp with time zone | yes | When they came. Set exactly when there are any |

### `otp_code`

One row for each code sent. The limits are counted from these rows. Only `state`, `tries_used` and `verify_key` ever change.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `member_id` | uuid | no | `member` |
| `mobile_key` | text | no | Keyed hash of the number |
| `code_hash` | text | no | HMAC-SHA256 of this row's ID and the code, with `OTP_HASH_KEY` |
| `created_at` | timestamp with time zone | no | |
| `expires_at` | timestamp with time zone | no | Five minutes later |
| `tries_used` | integer | no | Wrong codes so far |
| `state` | text | no | `live`, `used`, `cancelled` (a newer code was asked for, or the sending failed) or `exhausted` |
| `provider` | text | no | Which SMS provider carried it |
| `install_id` | uuid | yes | The app that asked |
| `address_key` | text | no | Keyed hash of the network address that asked |
| `verify_key` | text | yes | The `Idempotency-Key` of the request that used it: tells a repeat from a second use |

### `session`

One live row for each member. The tokens themselves are kept nowhere, only their SHA-256.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device` |
| `client_kind` | text | no | `phone` |
| `access_hash` | text | no | |
| `access_expires_at` | timestamp with time zone | no | |
| `refresh_used_hash` | text | yes | The refresh token that the phone used last |
| `refresh_pending` | text[] | no | Those given for it and not used yet (PA-34) |
| `refresh_retired` | text[] | no | The last 20 that may never be used again |
| `refresh_last_used_at` | timestamp with time zone | no | |
| `absolute_expires_at` | timestamp with time zone | yes | Set by role from S26 |
| `created_at` | timestamp with time zone | no | |
| `ended_at` | timestamp with time zone | yes | |
| `end_reason` | text | yes | Set exactly when the session is over |

### `step_up_challenge`

One row for each time a phone was asked to confirm. The hourly limit is counted from these rows, and an approval names the one that it was confirmed with (S33), so none is ever removed. The text that a phone answers with is in [`data/reference/step-up/`](../data/reference/step-up/README.md).

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device`. Only this member on this phone can answer it |
| `nonce` | bytea | no | 32 random bytes |
| `created_at` | timestamp with time zone | no | |
| `expires_at` | timestamp with time zone | no | Two minutes later |
| `used_at` | timestamp with time zone | yes | The first answer, good or bad. After it the row never changes |
| `result` | text | yes | `accepted`, `invalid` or `expired`. Set exactly when it was used |

## The form

What the phones ask, by version. The file format, and what may change from one version to the next, are in [`data/reference/forms/`](../data/reference/forms/README.md). Rows are written only by the commands of `tools/ops/forms`.

### `form_version`

One row for each version that was ever loaded. Never deleted.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `version_no` | integer | no | The number that a record names in `form_version` |
| `based_on` | integer | yes | The version before it. Empty only for version 1 |
| `status` | text | no | `testing`, `published` or `withdrawn`. Moves only forwards |
| `definition_text` | text | no | The file exactly as loaded |
| `definition_hash` | text | no | Hash of that text |
| `consent_notice_version` | integer | no | `consent_notice` |
| `changes_core` | boolean | no | A core question, a sub-community or the notice differs from the version before |
| `added_question_count` | integer | no | Questions that are not core |
| `starts_at` | timestamp with time zone | yes | New forms use it from then on. Set exactly when it is published |
| `loaded_at` | timestamp with time zone | no | |
| `loaded_by` | text | no | This and the next two pairs: the actor as the audit trail names it |
| `published_at` | timestamp with time zone | yes | |
| `published_by` | text | yes | |
| `withdrawn_at` | timestamp with time zone | yes | Set exactly when it is withdrawn |
| `withdrawn_by` | text | yes | |
| `created_seq` | bigint | no | The change number of its loading, from `form_change_seq` |
| `change_seq` | bigint | no | The number of its last change. A phone asks for all changes after the last one it has |

### `question`

One row for each question of any version. Its code, scope, type and `core` never change.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `code` | text | no | The key of its answer in a record |
| `scope` | text | no | `household` or `member` |
| `type` | text | no | |
| `core` | boolean | no | One of the plan's own questions |
| `register_column` | text | yes | Its column in `household` or `person`. Empty for an added question, whose answer is in `added_answers`, and for `consent_count`, without which there is no record |
| `first_version` | integer | no | `form_version` |
| `label_kn` | text | no | This and the next: as in the newest loaded version |
| `label_en` | text | no | |
| `updated_in_version` | integer | no | The version that wrote the labels last |

### `option`

One row for each option of a choice question.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `question_code` | text | no | `question` |
| `code` | text | no | What a record holds |
| `label_kn` | text | no | |
| `label_en` | text | no | |
| `first_version` | integer | no | `form_version` |
| `retired_in_version` | integer | yes | Not offered from this version on. Once set, it stays |
| `placeholder` | boolean | no | Made up until the committee gives the real one |

### `sub_community`

The options of the question `sub_community`.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `code` | text | no | What a record holds |
| `name_kn` | text | no | |
| `name_en` | text | no | |
| `position` | integer | no | From 1, in the order of the list |
| `is_other` | boolean | no | True on one row: the family says its own word |
| `placeholder` | boolean | no | As in `option` |
| `first_version` | integer | no | `form_version` |
| `retired_in_version` | integer | yes | As in `option` |

### `consent_notice`

Each wording that was ever read to a family. A new wording is a new row.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `version` | integer | no | The number that a record names as its notice |
| `text_kn` | text | no | |
| `text_en` | text | no | |
| `text_hash` | text | no | Hash of the Kannada text, a zero byte and the English text |
| `kn_reviewed` | boolean | no | A native speaker has read it |
| `legal_reviewed` | boolean | no | The lawyer has read it |
| `created_at` | timestamp with time zone | no | |

### `location_rule`

Whether a phone looks for its location while a form is open. The state has one rule, and a district one of its own where the committee asked for it. A changed rule is a new row; the row before it stays, as `replaced`.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `area_id` | uuid | no | `area`: the state or a district. It has one `active` row at a time |
| `rule` | text | no | `off`, `try`, or `required`: without a reading the collector says why. No rule ever stops a household from being saved |
| `status` | text | no | `active`, then `replaced` |
| `change_seq` | bigint | no | From `form_change_seq`, because a phone asks for changed versions and changed rules together |
| `source_hash` | text | no | Hash of the rule file that said so |
| `set_by` | text | no | The actor as the audit trail names it |
| `set_at` | timestamp with time zone | no | |

## Places

Where a family can live, in one list with one version. The files that it is made from are in [`data/reference/places/`](../data/reference/places/README.md), and only their loader writes here. Everything else asks `server/app/core/areas/`.

### `area`

One row for each place: the state, 31 districts, 240 taluks, and the hoblis, villages and wards below them. Never deleted: a place that is gone is retired, and one that moves is retired and added again under a new ID.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | The same on the server, in the app and in every record |
| `level` | text | no | `state`, `district`, `taluk`, `hobli`, `village` or `ward` |
| `parent_id` | uuid | yes | What it lies in. Empty for the state only |
| `district_id` | uuid | yes | Its district; empty for a district and the state |
| `taluk_id` | uuid | yes | Its taluk; empty for a taluk and above |
| `hobli_id` | uuid | yes | Its hobli. Every village and ward has one, and nothing else |
| `name_kn` | text | no | |
| `name_en` | text | no | |
| `key_kn` | text | no | This and the next: the comparison key, version 1, of the name |
| `key_en` | text | no | |
| `kn_review` | text | no | `awaiting` until a native reader has checked the Kannada name, then `reviewed` |
| `source_code` | text | yes | Its code in the list that it came from. `SYN-` and a number in a made-up list |
| `lgd_code` | text | yes | This and the next: codes of the supplied map files, never keys. Empty until S35 |
| `kgis_code` | text | yes | |
| `shape` | geometry(MultiPolygon,4326) | yes | Of a district or taluk. Empty until S35 |
| `assembly_id` | uuid | yes | This and the next: the constituencies of a village or ward. Empty until S67 |
| `lok_sabha_id` | uuid | yes | |
| `status` | text | no | `active` or `retired`. A retired place is not offered, and keeps its name for earlier records |
| `retired_at` | timestamp with time zone | yes | Set exactly while it is retired |
| `synthetic` | boolean | no | Made up, for development and test. Live never has one |
| `list_id` | text | no | The list that brought it: `base` for the state, the districts and the taluks |
| `changed_in` | integer | no | The version of the list in which a phone last had something to learn about it |

### `area_alias`

Another name by which a district or taluk is found. It is searched and never shown.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made of the place and the key, so it is the same in the app |
| `area_id` | uuid | no | `area` |
| `alias` | text | no | |
| `alias_key` | text | no | Its comparison key, version 1. One place has it once |
| `kind` | text | no | `former_name`, `older_spelling`, `short_form` or `kn_variant` |
| `status` | text | no | `active` or `retired` |
| `changed_in` | integer | no | As in `area` |

## Operations

### `audit_event`

Who did what, to which record, when. IDs, codes and numbers only: never a name, a mobile number or an answer. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | bigint | no | Numbered by the database; may have gaps |
| `at` | timestamp with time zone | no | |
| `actor_type` | text | no | `member`, `system` or `technical` |
| `actor_id` | uuid | yes | Set exactly when the actor is a member |
| `actor_label` | text | yes | Set exactly when the actor is technical: the account name |
| `action` | text | no | One of `server/app/core/audit/actions.py` |
| `subject_type` | text | yes | The kind of record |
| `subject_id` | uuid | yes | |
| `device_id` | uuid | yes | |
| `request_id` | text | yes | The request's own ID, as in the log |
| `outcome` | text | no | `ok`, `refused` or `failed` |
| `reason_code` | text | yes | |
| `detail` | jsonb | yes | Only the keys that the action declares |

The sync route (S08) gives these reasons. `sync.identity_mismatch`: `other_member` or `other_device`, whose record the bytes say it is. `sync.already_held_alert`: `other_device`, `lower_revision` or `other_content`, what differs from the copy that is held. `sync.unreadable`: the codes under [How a record becomes rows](#how-a-record-becomes-rows). `sync.hash_mismatch` needs none.

### `audit_checkpoint`

Every five minutes, a hash over the audit rows since the last one. The ledger holds it too. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `ledger_no` | bigint | no | Its entry: `ledger_entry` |
| `first_event_id` | bigint | no | First `audit_event` covered |
| `last_event_id` | bigint | no | Last one covered |
| `row_count` | integer | no | Rows covered, 1 or more |
| `rows_hash` | text | no | See "The two hash rules" |
| `previous_content_hash` | text | no | `content_hash` of the checkpoint before; 64 zeros for the first |
| `content_hash` | text | no | See "The two hash rules" |
| `at` | timestamp with time zone | no | |

### `idempotency_key`

The first answer to a write, so that a repeat gets the same one. Pruned.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | bigint | no | |
| `caller_key` | text | no | The member, the phone, or a keyed hash of the network address |
| `route` | text | no | Method and path template |
| `idem_key` | text | no | The `Idempotency-Key` header, 8 to 64 characters |
| `request_hash` | text | no | Keyed hash of the path and body (HMAC-SHA256 with `IDENTIFIER_HASH_KEY`), to tell a repeat from a reused key |
| `status_code` | integer | yes | |
| `response` | json | yes | The body as sent, unchanged. Empty when there was none. |
| `created_at` | timestamp with time zone | no | |
| `completed_at` | timestamp with time zone | yes | |

### `config`

The adjustable numbers. Changed only by `tools/ops/config-set`, with an audit entry.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `key` | text | no | One of `server/app/core/settings/keys.py` |
| `value` | jsonb | no | |
| `value_type` | text | no | `integer`, `text` or `boolean` |
| `description` | text | no | |
| `updated_at` | timestamp with time zone | no | |
| `updated_by` | text | no | The operator's account name, or `migration` |

The file store and the nightly copy read two of them (S03): `files.link_seconds` (300) and `backup.scratch_factor` (2). Signing in reads 13 (S05): the keys that begin with `otp_`, `access_token_` and `refresh_`, whose defaults are in [security](architecture/security.md) section 10. The sync route reads four (S08): `sync_max_items` (20) and `sync_max_item_bytes` (262,144), which are never lowered because released apps rely on them, `sync_lock_wait_ms` (5000) and `sync_busy_retry_seconds` (30). The step-up confirmation reads three (S19): `step_up_challenge_seconds` (120), `step_up_challenges_per_hour` (20) and `step_up_reregister_minutes` (10). `unlock_open_minutes` (15) is the phone's own; the server keeps it and reads it nowhere.

The places have two (S14): `places_list_id`, which only the loader of the places changes (`base` until a list of hoblis, villages and wards is loaded), and `places_page_size` (500).

S15 has two: `already_counted_daily_limit` (40), and `location_try_seconds` (60), which no route sends: the app has the number itself.

The check-in has eight (S17). For each platform `app.<platform>.min_collect_build` (0), the lowest build that may begin a new household, and `app.<platform>.min_collect_now` (false), which makes it hold without the days of grace. `checkin.status_page` (200) is the most later statuses in one answer. `checkin.trim_days` (7) and `checkin.trim_cap` (500) are never lowered, because a phone that has not heard of them goes by these two numbers. `markers_paused` (false) stops the secured markers: none is published, and no phone is told an older one. A check-in sets it when a phone shows the receipt of an entry that this server does not have, and `sync.publish_marker` when the ledger has lost the last entry of the newest copy or of the newest marker. Only `ops/sync/raise-epoch` ends it; `config-set` refuses. While it is true, `sync.publish_marker` keeps `resend/<environment>/paused-<epoch>.json` in the off-site store, because a restore turns this row back.

A test server that was told to fail has one row more, `test.fault_switches` (S09), written by its test route. Live has neither the route nor the row.

### `job`

Work for the worker. Pruned once finished.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | bigint | no | |
| `kind` | text | no | Which handler runs it |
| `payload` | jsonb | no | IDs only |
| `run_at` | timestamp with time zone | no | Not before this time |
| `state` | text | no | `queued`, `running`, `done` or `failed` |
| `attempts` | integer | no | |
| `max_attempts` | integer | no | 5 unless the job says otherwise |
| `unique_key` | text | yes | One queued or running job for each value |
| `locked_at` | timestamp with time zone | yes | When a worker took it |
| `last_error_code` | text | yes | A code, never the text of an error |
| `created_at` | timestamp with time zone | no | |
| `finished_at` | timestamp with time zone | yes | |

### `job_schedule`

What the worker queues by itself. Exactly one of the two timing columns is set.

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `name` | text | no | |
| `kind` | text | no | As in `job` |
| `every_seconds` | integer | yes | |
| `daily_at` | time without time zone | yes | Indian time |
| `enabled` | boolean | no | |
| `last_slot` | timestamp with time zone | yes | The slot last queued, so none is queued twice |

`sync.publish_marker` runs every 900 seconds, and does nothing as long as the newest copy has its marker. `sync.reconcile` runs daily at 03:00 Indian time, after the nightly copy (S17).

The row `backup.nightly_copy` (S03) runs daily at 01:30 Indian time. The worker switches it on or off when it starts: on where `OFFSITE_BUCKET` is set.

### `backup_run`

One row at the end of every run of a backup or a restore check (S03). Added only. A verified row of a nightly copy always names its checksum and its manifest, because the secured marker (S17) trusts it. The manifest itself is the authority on what a copy holds.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | The run, as in the object keys and the manifest |
| `kind` | text | no | `nightly_copy`; `restore_verify`, of which a failed one stops the secured markers, and with them every trim, until one passes, of the same copy or of a newer one (S17); `restore`, which says where the ledger of a restored database ends, for `ops/sync/raise-epoch` (S17). S44 adds more |
| `environment` | text | no | `development`, `test` or `live` |
| `started_at` | timestamp with time zone | no | |
| `finished_at` | timestamp with time zone | no | |
| `result` | text | no | `verified` or `failed` |
| `checksum` | text | yes | SHA-256 of the stored, encrypted file, also where that is the copy that was restored. Empty when the run failed before it was stored |
| `manifest_key` | text | yes | Where the manifest lies in the off-site store. Empty when none was written |
| `detail` | jsonb | no | Codes, numbers and hashes only. Of a failed run: `step` and `code`. Of a verified copy: `ledger_epoch`, `highest_ledger_no` and `highest_entry_hash` of its last entry; `compared_up_to`, the number up to which every entry and every record was read out of the copy's own file and found right (S17); `dump_bytes`. Of a restore check: what it compared. Of a restore: the same first three, as the copy's manifest has them |

### `already_counted_check`

Each time a member asked whether a mobile number is on a household already (S15). The day's limit is counted from these rows, and a repeat is known by its ID. Added only, and pruned.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made by the phone for this one question |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device` |
| `checked_at` | timestamp with time zone | no | |
| `number_hash` | text | no | Keyed hash of the number, as `mobile_key` in `otp_code`. Never the number |
| `counted` | boolean | no | What was answered |

### `device_report`

What each file of a member on a phone reported last (S17, PA-32, PA-47). One row for each file, replaced only by a report with a higher counter and never deleted. It serves the reconciliation and the technical team. No member and no leader is ever shown when a phone reported (PA-29).

Rights: SELECT, INSERT, UPDATE

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `file_id` | uuid | no | Made once by the phone for all files of this member on it |
| `file_no` | integer | no | 1 for the first file, and one more for each that had to be opened beside one that was set aside |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device` |
| `report_counter` | bigint | no | The phone counts its reports |
| `received_at` | timestamp with time zone | no | |
| `counts` | jsonb | no | Households in the file. By state: `saved` (they wait to be sent), `received`, `held`, `secured`, `trimmed`; by flag: `stuck`, `change_not_sent`. Of a file that was set aside only `saved` is brought up to date |
| `auth_mode` | text | yes | `session` or `credential`. This and every column below it is empty for a file that was set aside before it ever reported |
| `phone_time` | text | yes | The phone's clock, as it was sent |
| `app_version` | text | yes | |
| `app_build` | integer | yes | |
| `platform` | text | yes | `android` or `ios` |
| `os_version` | text | yes | |
| `model` | text | yes | |
| `cipher_version` | text | yes | Of the library that encrypts the file |
| `schema_version` | integer | yes | The structure of the phone's database |
| `byte_format` | integer | yes | The format in which this app writes households |
| `form_version_in_use` | integer | yes | |
| `rooted` | boolean | yes | Empty too when the phone cannot tell |
| `highest_receipt_epoch` | integer | yes | The newest receipt in the file: the highest number of its latest epoch. Both empty before the first one |
| `highest_receipt_no` | bigint | yes | |
| `free_space_mb` | integer | yes | |
| `declined` | jsonb | yes | Families who did not agree, by village ID: the totals as they stand |
| `markers_in` | jsonb | yes | What the phone said that it has already |

### `phone_event`

What a phone reports once because somebody has to look at it (S17, PA-32, PA-33). Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | Made by the phone, which sends an event until the server has it |
| `member_id` | uuid | no | `member` |
| `device_id` | uuid | no | `device` |
| `received_at` | timestamp with time zone | no | |
| `kind` | text | no | `store_event`: a file did not open. `failed_receipts`: receipts that the phone refused. `trimmed_above_floor`: households that the phone can no longer send and that a restore may have lost. Which of them the server still holds, the nightly comparison sees |
| `detail` | jsonb | no | In the same order: `reason` (`key_absent` or `file_unreadable`) with `file_no`; `count`; `record_ids` |

### `secured_marker`

Up to where the ledger is in an off-site copy that was read back and compared, signed (S17, ADR-0022). `sync.publish_marker` adds one for each night's copy, and on a test server `tools/ops/standin-marker` adds one by hand. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `ledger_epoch` | integer | no | Unique together with the next two |
| `secured_up_to` | bigint | no | The highest ledger number in the copy, which holds everything up to it |
| `source` | text | no | `offsite`: from a store of which a person has said that a copy came back out of it (`OFFSITE_STORE_VERIFIED`). `standin`: development and test only |
| `backup_run_id` | uuid | yes | `backup_run`: the copy. Empty only for a `standin` that was added by hand |
| `published_at` | timestamp with time zone | no | |
| `key_id` | text | no | As in `receipt_log`, like the next |
| `signature` | text | no | Over the text `census-secured-v1` |

### `resend_instruction`

One for each restore: what it left, signed (S17, PA-25). Phones send again what they hold above the floor. Each is kept in the off-site store too, as `resend/<environment>/<epoch>.json`, and written there first. A restore takes the rows above it away: the next raise puts them back from there, so that a phone which missed several restores hears of each. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `ledger_epoch` | integer | no | The epoch that began with it: 2 or more, each once only |
| `floor` | bigint | no | Up to where earlier receipts are still true: the last entry that the restore left, or a lower one (sync-protocol section 5) |
| `issued_at` | timestamp with time zone | no | |
| `reason_code` | text | no | `restored_from_copy`, `restored_to_time`, `failover_lost_entries`, or `loss_found_late` when the server had lost entries without anybody noticing and went on |
| `key_id` | text | no | As in `receipt_log`, like the next |
| `signature` | text | no | Over the text `census-resend-v1` |

### `reconciliation_run`

What the nightly comparison found (S17). Counts, numbers and IDs only. Each list names the first 1,000, but for `lost_above_floor`, and `totals` says how many there are. Added only.

Rights: SELECT, INSERT

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | uuid | no | |
| `started_at` | timestamp with time zone | no | |
| `finished_at` | timestamp with time zone | no | |
| `result` | text | no | `balanced`, `difference` or `failed`. Only a run whose three checks passed is `balanced` |
| `ledger_epoch` | integer | no | Where the ledger stood, with the next |
| `head_no` | bigint | no | |
| `totals` | jsonb | no | Of the whole server: `submissions`, `receipts` and `entries`, which are equal. Of the lists: `unmatched_receipts`, `wrong_submissions`, `phone_files`, `store_events`, `phones_with_losses` |
| `device_differences` | jsonb | no | A record that is not the same in the three places: `ledger_no`, `device_id` where one is known, and `what`: `no_receipt`, `no_submission`, `other_receipt` or `wrong_submission` (it is not the one of its entry, or its bytes have changed) |
| `phone_differences` | jsonb | no | A file of a phone that says more than the server knows: `device_id`, `file_no`; `receipted`, what the phone counts as received, held, secured and trimmed; `issued`, the receipts that it was given; `lost`, the households that it reported as lost by a restore; `unknown_receipt`, its newest receipt when the server has not given it |
| `store_events` | jsonb | no | What phones reported since the last run: `device_id`, `kind`, `reason` for a file that did not open, `how_many` |
| `lost_above_floor` | jsonb | no | The households that a restore lost and that a phone can no longer send, reported since the last run: `device_id`, `record_ids`. Every phone, and at most 10,000 of one: what no run has named here is a difference in later nights |
| `chain_ok` | boolean | yes | This and the next two are empty for a check that a failed run did not reach |
| `submissions_ok` | boolean | yes | |
| `checkpoints_ok` | boolean | yes | |
| `chain_first_bad` | bigint | yes | The first entry that does not fit the one before it |

## What the database itself refuses

| Trigger | Table | Refuses |
| --- | --- | --- |
| `submission_append_only` | `submission` | DELETE and TRUNCATE |
| `submission_only_erasure` | `submission` | Every UPDATE but the one of the erasure function |
| `receipt_log_append_only` | `receipt_log` | UPDATE, DELETE and TRUNCATE |
| `household_version_append_only`, `person_version_append_only` | the table of that name | DELETE and TRUNCATE |
| `household_version_only_blanking`, `person_version_only_blanking` | the table of that name | Every UPDATE but the one of the erasure function, which only turns values inside `data` into null |
| `ledger_entry_append_only` | `ledger_entry` | UPDATE, DELETE and TRUNCATE |
| `audit_event_append_only` | `audit_event` | UPDATE, DELETE and TRUNCATE |
| `backup_run_append_only` | `backup_run` | UPDATE, DELETE and TRUNCATE |
| `audit_checkpoint_append_only` | `audit_checkpoint` | UPDATE, DELETE and TRUNCATE |
| `phone_event_append_only`, and the same for `secured_marker`, `resend_instruction`, `reconciliation_run` and `household_release` | the table of that name | UPDATE, DELETE and TRUNCATE |
| `device_report_never_deleted` | `device_report` | DELETE and TRUNCATE |
| `ledger_head_moves_by_one` | `ledger_head` | A number that does not rise by exactly one, and an epoch that falls |
| `ledger_head_one_row` | `ledger_head` | A second row, DELETE and TRUNCATE |
| `form_version_never_deleted`, and the same for `question`, `option`, `sub_community` and `consent_notice` | the table of that name | DELETE and TRUNCATE |
| `form_version_fixed_columns`, and the same for the other four | the table of that name | A change of any column but those named in "Columns that change" |
| `form_version_moves_forwards` | `form_version` | Any step but `testing` to `published` or `withdrawn`, and `published` to `withdrawn` |
| `option_stays_retired`, `sub_community_stays_retired` | the table of that name | A change of `retired_in_version` once it is set |
| `location_rule_never_deleted` | `location_rule` | DELETE and TRUNCATE |
| `location_rule_fixed_columns` | `location_rule` | A change of any column but `status` |
| `location_rule_moves_forwards` | `location_rule` | Any step but `active` to `replaced` |
| `already_counted_check_append_only` | `already_counted_check` | UPDATE and TRUNCATE |
| `already_counted_check_only_pruned` | `already_counted_check` | Every DELETE, but that of a row over 7 days old by `census_retention` |
| `area_never_deleted`, `area_alias_never_deleted` | the table of that name | DELETE and TRUNCATE |
| `area_fixed_columns`, `area_alias_fixed_columns` | the table of that name | A change of any column but those named in "Columns that change", and the five of an area that a later stage writes: `lgd_code`, `kgis_code`, `shape`, `assembly_id` and `lok_sabha_id` |
| `step_up_challenge_never_deleted` | `step_up_challenge` | DELETE and TRUNCATE |
| `step_up_challenge_fixed_columns` | `step_up_challenge` | A change of any column but those named in "Columns that change" |
| `step_up_challenge_used_once` | `step_up_challenge` | Every change once `used_at` is set |

The triggers hold for every login, `census_release` included.

Columns that change, in the tables of the form, of its location rule and of the places, and in `step_up_challenge`. `census_app` may update these and no others:

| Table | Columns |
| --- | --- |
| `form_version` | `status`, `starts_at`, `published_at`, `published_by`, `withdrawn_at`, `withdrawn_by`, `change_seq` |
| `question` | `register_column`, `label_kn`, `label_en`, `updated_in_version` |
| `option` | `label_kn`, `label_en`, `retired_in_version`, `placeholder` |
| `sub_community` | `name_kn`, `name_en`, `position`, `placeholder`, `retired_in_version` |
| `consent_notice` | `kn_reviewed`, `legal_reviewed` |
| `location_rule` | `status` |
| `area` | `name_kn`, `name_en`, `key_kn`, `key_en`, `kn_review`, `source_code`, `status`, `retired_at`, `changed_in` |
| `area_alias` | `status`, `changed_in` |
| `step_up_challenge` | `used_at`, `result` |

## The two hash rules

Neither may ever change: every stored entry is verified by it.

1. **Ledger entry.** `entry_hash` is the hash of ten lines joined by a line feed: `ledger-entry-v1`, `ledger_no`, `epoch`, `event_type`, `subject_id`, `content_hash`, `previous_hash`, `actor_type`, `actor_id`, `at`. Numbers are decimal; IDs are lower-case with hyphens, or empty; the time is UTC as `YYYY-MM-DDTHH:MM:SS.ffffffZ`. In code: `server/app/modules/ledger/entry.py`.
2. **Audit checkpoint.** `rows_hash` is the hash over one line for each row, in ID order, holding every column. `content_hash` is the hash of `audit-checkpoint-v1`, the previous `content_hash`, the first ID, the last ID, the count and `rows_hash`, joined by a line feed. In code: `server/app/core/audit/digest.py`.

## The two functions with rights of their own

**`erase_household(request_id)`** is the only path that may blank stored bytes. The design (built in S39): it sets the flag `erased`, puts a marker in place of `payload`, and names the approved request in `erasure_request_id`. The trigger on `submission` allows that one change, once for each row, by `census_erasure` only, with every other column unchanged. Until S39 the function raises `erasure_not_available`.

**`prune_byproducts()`** is the only path that deletes rows. The worker runs it once a day and writes the counts to the audit trail. Its body holds the whole list:

| Table | Rows that go |
| --- | --- |
| `idempotency_key` | Older than 30 days |
| `job` | `done` or `failed` for over 30 days |
| `push_send` | Last sent over 30 days ago (table from a later stage) |
| `diagnostic_event` | Kinds `timing`, `session_health` and `measure`, over 90 days old (table from a later stage) |
| `already_counted_check` | Over 7 days old |

The stage that creates one of the two that are still to come grants `census_retention` DELETE on it. No table that only gains rows may ever be listed.

## Places file

`places.db`, which the app carries and copies beside the members' files (S14): one unencrypted SQLite file at **format 1** (`PRAGMA user_version`). It holds no personal data. `tools/load-places/build-bundle` writes it from `data/reference/places/`, the same bytes every time; it is never committed or edited by hand. Its size for the 30,000 made-up places is 10.3 MB, about 3 MB of the download. Every table is `STRICT`.

A place's ID stands once, in `place.id`, as the 16 bytes of the UUID. Every other column names a place by its row number. A row number means something only inside one file, so none ever leaves it (PA-49).

### Places: `place`

Every place of the list, the retired ones too.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `row_id` | integer | no | Primary key. A place stands after the one it lies in |
| `id` | blob | no | Unique. 16 bytes |
| `level` | text | no | `state`, `district`, `taluk`, `hobli`, `village` or `ward` |
| `parent_row` | integer | yes | What it lies in. Empty for the state only. Indexed |
| `district_row` | integer | yes | Its district; empty for a district and the state |
| `taluk_row` | integer | yes | Its taluk; empty for a taluk and above |
| `hobli_row` | integer | yes | Its hobli; only a village and a ward have one |
| `name_kn` | text | no | |
| `name_en` | text | no | |
| `status` | text | no | `active` or `retired`. A retired place keeps its name for earlier records and is not offered |
| `changed_in` | integer | no | The version of the list that last changed it |

### Places: `place_alias`

The other names of a place. They are searched and never shown.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | blob | no | Primary key. 16 bytes, the same as on the server |
| `place_row` | integer | no | Indexed |
| `alias` | text | no | |

### Places: `place_word`

What the search reads: the word keys ([data-model](architecture/data-model.md), section 7) of each active place. One row for each different word of its two names, and one for each different word of its aliases.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `level` | text | no | Of the place. Primary key: `level`, `taluk_row`, `word_key`, `place_row`, `from_alias` |
| `taluk_row` | integer | no | Of the place; 0 for a taluk and above |
| `word_key` | text | no | A second index: `level`, `word_key` |
| `place_row` | integer | no | |
| `from_alias` | integer | no | 1: a word of an alias. 0: of a name |
| `first_word` | integer | no | 1: one of these names begins with it |
| `district_row` | integer | no | Of the place; 0 for a district and above |

### Places: `place_meta`

One row: which list this is.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `list_id` | text | no | `synthetic-1` until the official list arrives |
| `version` | integer | no | The highest `changed_in` of the list. The phone asks the server for what changed after it |

### Places: `place_staging`

Empty in the app's own copy. The places of `GET /v1/reference/places`, as they came, until every page is there.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | blob | no | Primary key. 16 bytes, as the next four |
| `level` | text | no | |
| `parent_id` | blob | yes | |
| `district_id` | blob | yes | |
| `taluk_id` | blob | yes | |
| `hobli_id` | blob | yes | |
| `name_kn` | text | no | |
| `name_en` | text | no | |
| `status` | text | no | |
| `changed_in` | integer | no | |

### Places: `alias_staging`

The same for the aliases of that route.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | blob | no | Primary key. 16 bytes |
| `area_id` | blob | no | 16 bytes |
| `alias` | text | no | |
| `status` | text | no | |
| `changed_in` | integer | no | |

## Phone database

One encrypted SQLite file per member and phone, at **structure version 7** (`PRAGMA user_version`). Every table is `STRICT`. Times are the phone's clock in UTC, as `YYYY-MM-DDTHH:MM:SSZ`, except `server_time` and `trim_at`, which are the server's. What is stored in `revision.bytes` is [ADR-0056](decisions/0056-record-byte-format-version-1.md).

### Phone: `draft`

One row per unfinished form. The app never removes one by itself. A row goes in three ways: inside Save, by a decline and by a discard, both confirmed by the member. A form in which nothing at all was given, not even the meeting place, is no family, and goes when it is left. The database refuses to put a draft in the place of another one, and to change whose it is, its version or when it was begun.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key. The household's UUID, made with the draft and kept for life |
| `base_rev` | integer | no | 0 for a new household; else the revision that is being changed |
| `form_version` | integer | no | The form version it was started with, and is finished on |
| `step` | text | no | The page of `position` |
| `answers` | text | no | JSON: `answers`, the household's answers by question code; `persons`, an ordered list of `{id, answers, presets}`; the household's own `presets`; and `atHome`. `presets` holds the codes of the answers that the form chose and nobody has touched (S12); it is absent where there are none, and never reaches a record |
| `place` | text | yes | JSON: the four area IDs |
| `consent_at` | text | yes | The time of the first answer to the notice |
| `created_at` | text | no | When the form was begun |
| `updated_at` | text | no | When something was last given in it. What the phone finds by itself (`location`, `online_check`) does not change it. Seven days after this the draft is shown as old, and nothing else happens to it |
| `position` | text | yes | JSON: `page`, `person` and `code`: where the form opens again. `code` is the question that was given something last, null at the beginning of the page; `person` is null for a question of the household. Empty in a draft that was last written before structure 4: it opens at the beginning of its `step` |
| `location` | text | yes | JSON: what the phone has found of where the household is (S15). `rule` is that of its district when the place was confirmed; `reading` is the best one so far, or null; `state` is `trying`, `found`, `none` or `refused`; `why` is the reason that the member gave where the district wants a reading and there is none. Empty until the phone was to look, and for a family that is met somewhere else |
| `online_check` | text | yes | JSON: what the server said of the mobile number (S15). `mobile` is the number that it was asked about; `counted` its answer; `taluk` (`id`, and `names` where the server knows them) and `date` stand with a yes, else null; `day` is the day in India on which it was asked |

### Phone: `declined_tally`

How many families of a village did not agree to be counted (PA-12). The count only rises: the database refuses to lower, replace or remove it. Nothing says who the families were: no name, number, household ID or time of a visit is kept. No screen shows it; the check-in reports it (S17).

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `village_id` | text | no | Primary key. The village that the member confirmed |
| `count` | integer | no | 0 or more |
| `changed_at` | text | no | The day on which it last rose (`YYYY-MM-DD`, UTC). Not the time: that would be the time of a visit |

### Phone: `record`

One row per saved household. Its state changes only through `moves.ts`.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `id` | text | no | Primary key. The household's UUID |
| `reference` | text | no | Unique. Device code, a hyphen, a count of four or more digits |
| `state` | text | no | `saved`, `received`, `held`, `secured` or `trimmed`. "Sending" is never stored |
| `latest_rev` | integer | no | The newest revision |
| `received_rev` | integer | yes | The newest revision with a verified receipt |
| `form_version` | integer | no | |
| `head_name` | text | yes | For the member's own list |
| `village_id` | text | no | |
| `first_saved_at` | text | no | |
| `last_saved_at` | text | no | |
| `stuck` | integer | no | 1 when it was refused again and again while others went through (S16) |
| `change_not_sent` | integer | no | 1 when a change to it waits to be sent |
| `hold_reason` | text | yes | The server's code for holding it. Empty again once it is released |
| `server_status` | text | yes | The server's later word on it: `released`, `returned`, `duplicate`, `withdrawn`, `corrected` or `erased` (S17). One that the build does not know is kept, and asks nothing of anybody. Empty where nothing was said, or the last word was taken back |
| `trim_at` | text | yes | From when its bytes may go, in the server's time and as the server writes it. It comes with `secured`, and is empty again where the household goes to the server once more. Of a household of which something stands on this phone alone it is when the server is asked for it next, a week on each time (S17) |
| `server_status_reason` | text | yes | The server's code for why (S17) |
| `server_status_ledger_no` | integer | yes | The ledger entry that this word comes from. Only a later one takes its place, also where the word was taken back (S17) |
| `resend_rev` | integer | yes | The revision that the server has lost, until the server has it again: it goes, and not a newer one (S17) |
| `trimmed_at` | text | yes | When its bytes went, by the phone's clock (S17) |

### Phone: `revision`

The bytes of each Save, written once. They go when the household is trimmed, all of them together, and in no other way (S17).

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key, with `rev` |
| `rev` | integer | no | From 1 |
| `bytes` | blob | no | The record, in its byte format |
| `hash` | text | no | SHA-256 of `bytes` |
| `form_version` | integer | no | |
| `saved_at` | text | no | |

### Phone: `receipt`

Every receipt that passed the phone's checks (S09). None ever goes: what a restore of the server has lost has its older receipt beside the new one, and the newest for `received_rev` counts (S17).

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key, with `ledger_epoch` and `ledger_no` |
| `rev` | integer | no | The revision it is for |
| `payload_hash` | text | no | |
| `ledger_no` | integer | no | |
| `ledger_epoch` | integer | no | |
| `server_time` | text | no | |
| `key_id` | text | no | Which of the server's keys signed it |
| `signature` | text | no | |
| `answer` | text | no | The server's code for the item |
| `stored_at` | text | no | The phone's clock |

### Phone: `phone_status`

What the phone knows of itself for this member. A later stage adds a key, not a column.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `key` | text | no | Primary key: one of the keys below |
| `value` | text | no | Empty is the same as no row: no row is ever removed |

| Key | Value |
| --- | --- |
| `device_code`, `ref_counter`, `byte_format` | What the next reference and the next record begin with (S06) |
| `last_place` | The four place IDs of the household saved last, as JSON. It is written in the transaction of that Save. The next form offers it, or the place of an open draft that is newer (S07, S12) |
| `last_sub_community` | The code that the household saved last gave as its sub-community. It is written in the transaction of that Save, and stands first in the list of the next form (S12) |
| `ledger_epoch` | The epoch of the server's ledger that the phone goes by. Not there means 1 (S09, S17) |
| `failed_receipts` | How many receipts failed a check since the last report. Not there means none (S09, S17) |
| `last_run_at`, `last_run_result` | When the last run that found something to send ended, and how: `all_sent`, `some_left`, `sign_in_needed`, `certificate_date` (no connection could be made, and the phone's date is wrong) or `failed` (S09 as `last_sync_*`, S16) |
| `batch_size` | How many households the next request may hold: 1, 2, 5, 10 or 20. Not there means 20 (S16) |
| `wait_step`, `next_run_at` | How many runs in a row came to nothing, and when the next one starts by itself, on the phone's clock. While `sync_paused` is `server_busy` it is the end of the time that the server asked for, before which no run starts (S16) |
| `sync_paused` | Why sending waits: `server_busy`, `no_network`, `certificate_date` or `sign_in`. Not there while it does not (S16) |
| `sending_on_credential` | The server's word on why this member's session is over. Until the member signs in again, their households go on the upload credential (S16) |
| `file_id`, `report_counter` | Under which ID the server knows the files of this member on this phone, and the number of the last report. Both stand in `device-index.db` too, which decides (S17, PA-47) |
| `server_time`, `server_time_at_phone` | The latest time that the server gave with an answer to a check-in, as it wrote it, and the phone's clock then. It never goes back (S17) |
| `last_contact_at` | When the phone last had such an answer, by its own clock (S17) |
| `secured_up_to`, `secured_epoch` | Up to which ledger entry, and of which epoch, a verified copy stands off the server's site (S17) |
| `epoch_floors` | The epochs that verified resend instructions have begun, each with its floor, as JSON: `{"2": 700}`. A receipt of an older epoch counts only where it is at or below the floor of every epoch since (S17, PA-25) |
| `status_marker` | Up to where in the ledger the later word on the member's households is known, as JSON: `epoch`, `ledger_no` (S17) |
| `trimmed_above_floor` | The IDs of trimmed households whose receipts the phone does not believe any more after a restore, at every restore anew, as JSON, until they are in an event for the server (S17) |
| `min_collect_build`, `min_collect_now` | The lowest build with which a new household may be begun, and whether that holds at once: `true` or `false` (S17, S18) |
| `held_to_list` | After which household ID the next check-in names those that the server holds because nobody was signed in, 200 at most each time. A sign-in sets it to `0`, which is before all of them. Empty once all were named (S17, PA-51) |
| `app_left_at`, `last_checkin_at` | When the app last left the front of the phone, and when it last checked in: they say whether a check-in is due (S16, S17) |
| `household_keys` | `made` once the households that were on the phone before structure 6 have their rows in `household_key` (S15) |
| `already_counted_stop_day` | The day in India (`YYYY-MM-DD`) on which the server took no more questions whether a number is counted. Until it is over the phone asks none (S15) |
| `min_heard_build`, `min_heard_at` | The first minimum above this build that the phone heard of, and when, by the phone's clock, or by the server's time where that clock is behind it. The 14 days begin there. Empty once this build is new enough (S18) |
| `update_told`, `update_dismissed` | What the member has read of a minimum (`required:` or `stopped:` with its build), and the newest build in the store that they have gone past (S18) |

### Phone: `sync_attempt`

One row per household that was tried (S09). Bookkeeping only: it never says that the server has a household. Left unwritten on a phone whose structure could not be changed.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key |
| `attempts` | integer | no | How often it was in a request that came to an end |
| `consecutive_failures` | integer | no | How often in a row the server's answer was of no use for this household alone. A busy server and a request without an answer count against no household |
| `last_attempt_at` | text | no | |
| `next_attempt_at` | text | yes | Only for a household that is stuck: not before this time, an hour after its last failure (S16) |
| `last_answer` | text | no | The server's code for the household, the receipt check that failed, or why the whole request had no answer |

### Phone: `phone_event_out`

What happened on this phone and is told to the server once (S17). A row stays until the server says that it has the event, and eight days longer: a restore can take the server back to a copy from before that, and then it is told again. After that the row goes. It is the only thing beside a draft and a trimmed revision that this database ever gives up.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `event_id` | text | no | Primary key. The server stores an event once by it |
| `kind` | text | no | `store_event` (a file did not open), `failed_receipts` or `trimmed_above_floor` |
| `detail` | text | no | JSON: codes, counts and record IDs, as the check-in carries them |
| `made_at` | text | no | |
| `acked_at` | text | yes | When the server said that it has it. Empty again after a restore |

### Phone: `trim_permit`

The household whose bytes are going (S17). The trim writes the row and takes it back in the one transaction that removes the bytes, so none is ever found here.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key |

### Phone: `form_definition`

One row per version of the form that the phone holds, as the server last described it (S10). Version 1 comes with the app and is written at every opening that does not find it. On a phone whose structure could not be changed there is no table, and the form in the app is used.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `version_no` | integer | no | Primary key |
| `status` | text | no | `testing`, `published` or `withdrawn`. A status that the build does not know is kept and never used |
| `starts_at` | text | yes | From when new forms are begun on it, in the server's time. Empty when it was never published, and for the version from the app until the server has described it |
| `definition_text` | text | no | The form file, character for character ([ADR-0057](decisions/0057-form-definition-format-version-1.md)) |
| `definition_hash` | text | no | SHA-256 of that text in UTF-8, checked before the row is written |
| `change_seq` | integer | no | The number of the server's last change to it. 0 for the version from the app |
| `fetched_at` | text | yes | When it came from the server. Empty for the version from the app |

### Phone: `form_state`

One row: how far the phone has asked for the versions of the form (S10).

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `only_row` | integer | no | Primary key. Always 1 |
| `marker` | integer | no | The server's marker of the last page that was stored: it counts the changes of versions and of location rules. It changes only in the transaction of that page. The step to structure 6 sets it to 0, because the apps before kept no rule. So does each resend instruction, because a server that was put back gives its numbers to other changes (S17) |
| `test_group` | integer | no | 1 while the member tries out versions before they are published. New forms use a version in `testing` only then |

### Phone: `location_rule`

Whether phones look for their location while a form is open, as the server last said it (S15). A row changes only in the transaction of the page that brought it. A phone that begins again from marker 0 is told of every rule there is: a row that no page has named goes with the last page, and holds until then. A district without a row goes by the state's, and where the state has none too, the phone tries.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `area_id` | text | no | Primary key. The ID of a district, or of the state |
| `rule` | text | no | `off`, `try` or `required`. A rule that the build does not know is kept, and works like `try` |
| `change_seq` | integer | no | The number of the server's last change to it. 0 while the phone has begun again and no page has named it yet |

### Phone: `household_key`

What the phone needs to see that a family stands on it already (S15). It only repeats what the drafts and the records say.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `record_id` | text | no | Primary key. The household's UUID |
| `kind` | text | no | `draft` or `record` |
| `mobile` | text | yes | Its mobile number. Taken out when the bytes of the record go (S17) |
| `head_key` | text | yes | The comparison key of the head's name |
| `village_id` | text | yes | Empty while a draft has no village |
| `head_name` | text | yes | As the warning shows it |
| `saved_at` | text | no | When the household was saved last; of a draft, when it was begun |

### Phone: `place_recent`

The villages and wards that the member has chosen, for the top of the list when they look for one in that taluk again (S14). Written after Save. It is a help and no record: where it cannot be read or written, only that help is missing.

| Column | Type | Empty allowed | Meaning |
| --- | --- | --- | --- |
| `area_id` | text | no | Primary key. The ID of the village or ward |
| `taluk_id` | text | no | The ID of the taluk that it lies in |
| `used_at` | text | no | When it was chosen last |

### What the phone's database itself refuses

| Table | Refuses |
| --- | --- |
| `record` | Every delete; a change of `id` or `reference`; a row that replaces another |
| `revision` | Every change, a row that replaces another, and every delete but one: that of a `secured` household for which there is a permit, once the server's clock, as last heard, has come to `trim_at`, and only where the server has its newest revision and no change of it is open (S17) |
| `receipt` | Every delete, every change, a row that replaces another |
| `form_definition` | Every delete |
| `form_state` | A second row; a `test_group` that is neither 0 nor 1 |
| `household_key` | A `kind` that is neither `draft` nor `record` |

Beside the members' files stands `device-index.db`, which has no key: for each member ID their file numbers, structure versions, counts and the highest reference reserved, never a name (`src/storage/device-index.ts`). From S17 on also the ID under which the server knows these files and the number of the last report, for each file that was set aside the ID of the event that tells of it and whether the server has it, and whether the member has signed in while their file did not open.
