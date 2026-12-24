# The form

| File | What it is |
| --- | --- |
| `form-v0001.json`, … | One version of the form each: its questions, their options, the sub-communities and the consent notice, in Kannada and English |
| `format-1.schema.json` | What such a file holds. A JSON Schema of draft 2020-12. |
| `core-codes-v1.json` | The question and option codes that a record can hold for master plan Part 7 (S06) |
| `legal-review.json` | The consent notices that the lawyer has passed: the number of each, and the hash of the wording that he read |
| `location-rules.json` | Whether phones look for their location while a form is open: the state's rule, and each district's that has its own |

**A form file that was loaded anywhere never changes.** Phones and servers hold its exact text and check it by its SHA-256 hash. A change to the form is the next file, whatever its size.

## From a change to every phone

`tools/ops/forms` is the command of the technical team until the Forms area (S56). On a server it is `docker exec -e OPERATOR_ID=<your name> communitycensus-worker-1 entry forms …`.

1. **Write** the next file: a copy of the newest with the next `version_no`, `based_on` one lower, and the change. Every question and every option of the file before stays in it. An option that nobody may choose any more is `"retired": true`; if it was still a placeholder, that mark goes at the same time.
2. **Check** it: `tools/ops/forms validate form-v0002.json` names each fault and its place. Add its hash to `server/tests/forms/test_first_phase.py`.
3. **Show** it to the committee: `tools/ops/forms sheet form-v0002.json` prints it as a table in both languages.
4. **A native speaker** reads every new wording: `tools/i18n/export-review`, then `tools/i18n/mark-reviewed`. A wording that did not change keeps its mark.
5. **The lawyer** reads a new notice (D3). Once his view is on file, the hash of the notice, as the sheet shows it, goes into `legal-review.json` under the notice's number.
6. **The screens**: from S11 on, a passing screenshot-matrix run of the Form preview on this file (PA-52). A push that changes nothing but this folder starts it (`phone.yml`).
7. **Commit** the file and its marks together. They reach a server inside the image that is built from the commit.
8. **Try it out**: `load form-v0002.json`, and `test-group <member ID> on` for each tester. Their phones get it the next time the app is opened.
9. **Publish**: `publish 2 --starts-at 2027-01-20T06:00+05:30`, at least 48 hours ahead, so that phones without network have it by then.
10. **If it is faulty**: `withdraw 2`, and the corrected form is version 3. Records that were made on version 2 are taken for ever.

Live takes a version only as withdrawn (`load … --withdrawn`) while it holds a placeholder, a notice without both marks or a wording without its mark. Version 1 comes with the first deployment by itself, on live in the same way.

## The location rule

The committee decides which districts want another rule than the state (D13). Unlike a form file, `location-rules.json` is changed in place.

1. **Write** the change, and **check** it: `tools/ops/forms location-rules check` names each fault. It needs no database.
2. **Commit** it. It reaches a server inside the image that is built from the commit.
3. **Apply** it on each server: `location-rules apply`. Only a place whose rule changed gets a new one, with one entry in the audit trail. Phones hear of it the next time the app is opened, and need no new app.

| Part of the file | Meaning |
| --- | --- |
| `format` | 1 |
| `state` | The rule of every place in a district that has none of its own. A new server begins with `try` (`load-base`). |
| `districts` | Each with `area_id` and `name_en`, as [the places](../places/README.md) have them, and its `rule`. A district that leaves the file follows the state from then on. |

| Rule | While a form is open |
| --- | --- |
| `off` | The phone does not look for its location |
| `try` | It looks for up to a minute. When it finds nothing, nobody is asked. |
| `required` | The same, but without a reading the collector says why, and the record is marked |

No rule ever keeps a household from being saved.

## Form format 1

Stable ([ADR-0057](../../../docs/decisions/0057-form-definition-format-version-1.md)). A new way of writing is format 2, beside it.

| Part of the file | Meaning |
| --- | --- |
| `version_no`, `based_on` | The next number, and the number before it (`null` for version 1) |
| `consent.text` | The whole notice, read aloud. Each line is one paragraph. A new wording is a new `notice_version`; it never replaces an old one. |
| `consent.count_question`, `consent.contact_question` | The codes of the two `yes_no` questions that are asked with the notice |
| `lists.sub_community` | The options of the question of type `sub_community`. The one entry with `other_text` is followed by the question whose condition names it, where the family says its own word. |
| `questions` | In the order of the screen, within each scope |

| Field of a question | When | Meaning |
| --- | --- | --- |
| `code` | always | Its name for ever, and the key of its answer in a record. An added question is `q001`, `q002` and so on. |
| `scope` | always | `household`: asked once. `member`: asked of each person, on that person's card. |
| `step` | household questions only | `consent`, `household`, `members` (after the people) or `review`. Not there: `household`. The place step holds no question. |
| `type` | always | See the next table |
| `core` | always | `true` for the questions of Part 7 |
| `mandatory` | always | Must be answered where it is asked. Within a step, and on a person's card, mandatory questions stand before the others (PA-39). |
| `ask_age` | core member questions only | `min`, `max` or both, in completed years, both ends included. Not asked while the age is not known. |
| `condition` | not there: always asked | See below |
| `label` | always | `kn` and `en` |
| `options` | the two choice types only | Each has `code`, `kn`, `en`, and may have `retired` and `placeholder`, both only ever `true` |

| `type` | Its answer in a record ([byte format 1](../record-format/README.md)) |
| --- | --- |
| `single_choice` | An option's code |
| `multi_choice` | A list of option codes |
| `yes_no` | `yes` or `no`. These two options are not listed. |
| `number` | A whole number, 0 or more |
| `short_text` | Text |
| `date` | Text, `YYYY-MM-DD` |
| `name`, `mobile` (core only) | Text; a mobile number has ten digits |
| `birth_or_age` (core only) | `{"birth_date": "YYYY-MM-DD"}` or `{"age": 42}` |
| `member_ref` (core only) | The ID of a person of this household |
| `sub_community` (core only) | A code of `lists.sub_community` |

- **A condition** names one earlier question (`question`) with options, and one of them (`option`). `has`: ask only when that option is chosen, or is among those chosen. `has_not`: ask in every other case, so also when the earlier question is unanswered. A question that is itself not asked has no answer. A member question may name a household question.
- **A retired option** is not offered. An answer that holds it keeps its label, and a condition that names it works like any other.
- **A placeholder** is made up until the committee freezes the form (D4). Only then may the meaning of its label change; the code stays.

## The question codes of the core form

`core-codes-v1.json` holds the codes of the questions of master plan Part 7 with its three additions, and every option code that a record can hold for them. Both sides of the system read the same file (S06), and a test holds form version 1 to it.

| Field | Meaning |
| --- | --- |
| `code` | Lower-case letters, digits and underscore. Never used again for another meaning. |
| `scope` | `household`: a key of the record's `answers`. `member`: a key of a person's `answers`. |
| `type` | As in the form file. `yes_no` is written `yes` or `no`. |
| `options` | In the order of the list on the screen |
| `asked_with` | Asked only when an earlier question has this answer |
| `placeholder` | The options are made up until the committee freezes the form (D4, gate G1). A frozen list gets new codes where its meaning differs; the old codes are then retired, not used again. |

`studying` is a `single_choice` of `yes` and `no`, because the form file makes it one.
