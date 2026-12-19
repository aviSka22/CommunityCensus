# ADR-0014: Versioned forms, every version accepted, a bounded builder

- **Status:** Approved decision
- **Source:** Master plan Part 7; FM1 to FM4; SY8
- **Related:** S08; S09; S41; D7

## Decision

- The form is a versioned definition. Each record keeps its version, and the server accepts every version for the whole census.
- A question's code and type never change, a question is never deleted, and a code is never reused. Options are retired, not removed.
- The data team may add questions and options, set mandatory for new records only, and use one simple condition per question. Publishing needs two people, a test group first, and a start date at least 48 hours ahead. A core question also needs an owner.

## Reason

- Free changes during collection break comparison between early and late records.
- A wrongly built condition could hide a question from every phone.

## What follows from it

- Reports must show "not asked" apart from "not answered".
- Where the data team does this (app or a small web page) is decision D7.
