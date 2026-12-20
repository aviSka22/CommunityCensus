# ADR-0014: Versioned forms, every version accepted, a bounded builder

- **Status:** Approved decision
- **Source:** Master plan Part 7; FM1 to FM4; SY8
- **Related:** ADR-0019; ADR-0021; ADR-0027; ADR-0037; S10; S11; S56 (stage numbers converted 2026-12-19, PA-18); D7

## Decision

- The form is a versioned definition. Each record keeps its version, and the server accepts every version for the whole census.
- A question's code and type never change, a question is never deleted, and a code is never reused. Options are retired, not removed.
- The data team may add questions and options, set mandatory for new records only, and use one simple condition per question. Publishing needs two people, a test group first, and a start date at least 48 hours ahead. A core question also needs an owner.

## Reason

- Free changes during collection break comparison between early and late records.
- A wrongly built condition could hide a question from every phone.

## What follows from it

- Reports must show "not asked" apart from "not answered".
- Changed 2026-12-19 (PA-02, ADR-0019): D7 is adopted as the default: the data team does this in the app's Forms area (S56). Until that stage, the technical team publishes versions from reviewed files (OQ-15). Before: D7 was open.
