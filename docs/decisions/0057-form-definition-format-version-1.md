# ADR-0057: Form definition format, version 1

- **Status:** Engineering default, 2026-12-22 (S10). **Stable:** format 1 is never changed. A different way of writing is format 2, beside it.
- **Source:** Master plan Part 7 (questions; added questions; publishing) and Part 10 (reference data); extends [ADR-0014](0014-versioned-forms-bounded-builder.md)
- **Related:** ADR-0021; ADR-0056; PA-39; [data-model.md](../architecture/data-model.md), section 1; S06; S11; S13; S15; S56

## Decision

- One version of the form is one JSON file. The schema, and what each part means, are in [`data/reference/forms/`](../../data/reference/forms/README.md). A form can be drawn from those two alone.
- **The text is the form.** The server keeps the file exactly as loaded and gives out that text with its SHA-256 hash; nobody writes it again. So a file that was loaded anywhere never changes.
- What the stage file left open is settled so:
  - `has_not` is the plain opposite of `has`: true also for a question that is unanswered. A question that is not asked has no answer.
  - "Earlier" means earlier on the screen: in an earlier step, or in the same step and before it, where mandatory questions stand first (PA-39).
  - `yes_no` has the options `yes` and `no`, which are not listed, and a condition may name them.
  - The words behind "Other" are a question of their own, `sub_community_other`, with a condition, as S06's codes have it. `other_text` marks the entry it belongs to.
  - The notice is one text in each language; a line is a paragraph.
  - A flag that does not apply is left out. It is never written as `false`.
- **A phone gets a changed version whole, with its text, each time.** It is one text of about 20 KB, a few times in the whole census.

## Reason

- One text with one hash lets a phone prove that it holds what was reviewed, and lets a restored server load the same file and get the same version.
- The rules that compare two versions need the version before, which a schema cannot see. The server's validator holds them, and the database's triggers hold the ones that must never break.

## Rejected

- Questions as rows and the file built from them. Two writers would have to agree on every byte for the whole census.
- More than one condition, or conditions with "and" and "or" (Part 7 allows one). A wrongly built condition could hide a question from every phone.
- Hints, limits for numbers, sections. The plan names none.
- Leaving the text out for a phone whose marker says that it has it. The marker cannot know: a version that changed again while a phone read page by page, or that was loaded before the member joined the test group, reached the phone without its text.

## What follows from it

- A phone meets either a format it knows or a higher number, which it leaves aside (S11). It never meets an unknown field in format 1.
- Location rules (S15) travel beside the form, not in it.
