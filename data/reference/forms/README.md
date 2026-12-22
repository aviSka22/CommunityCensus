# Question codes of the core form

`core-codes-v1.json` holds the codes of the questions of master plan Part 7 with its three additions, and every option code that a record can hold for them. Both sides of the system read the same file (S06).

| Field | Meaning |
| --- | --- |
| `code` | Lower-case letters, digits and underscore. Never used again for another meaning. |
| `scope` | `household`: a key of the record's `answers`. `member`: a key of a person's `answers`. |
| `type` | As in the form definition ([S10](../../../docs/stages/S10-versioned-form-definitions.md)). `yes_no` is written `yes` or `no`. |
| `options` | In the order of the list on the screen |
| `asked_with` | Asked only when an earlier question has this answer |
| `placeholder` | The options are made up until the committee freezes the form (D4, gate G1). A frozen list gets new codes where its meaning differs; the old codes are then retired, not used again. |

`studying` is a `single_choice` of `yes` and `no`, because S10's form definition makes it one.

The labels in both languages belong to the form (S07, S10), not to this file.
