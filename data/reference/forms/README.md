# The form

| File | What it is |
| --- | --- |
| `form-v0001.json`, … | One version of the form each: its questions, their options, the sub-communities and the consent notice, in Kannada and English |
| `format-1.schema.json` | What such a file holds. A JSON Schema of draft 2020-12. |
| `core-codes-v1.json` | The question and option codes that a record can hold for master plan Part 7 (S06) |

**A form file that was loaded anywhere never changes.** Phones and servers hold its exact text and check it by its SHA-256 hash. A change to the form is the next file, whatever its size.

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
