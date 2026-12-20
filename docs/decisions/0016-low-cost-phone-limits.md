# ADR-0016: Built for low-cost phones, with written speed limits

- **Status:** Approved decision
- **Source:** Master plan Part 11; LA4
- **Related:** ADR-0018; ADR-0028; ADR-0032; ADR-0036; S21 (stage number converted 2026-12-19, PA-18); .claude/rules/mobile-app.md

## Decision

- The reference phone is an entry-level Android phone with 2 GB of memory, several years old, on Android 7 or later.
- Limits, timed on it: the app opens in under 3 seconds; Add household opens in under 1 second; a step changes in under a third of a second; Save completes in under 1 second.
- The download stays under about 40 MB. Memory does not grow across 200 households in one sitting.
- Long lists draw only the rows on screen; villages are searched in the phone's database; nothing runs in the background except the sync slot the phone grants.

## Reason

- Most of the 5,000 to 10,000 members are expected to carry low-cost phones.

## What follows from it

- Every stage that adds a screen records its timing on the reference phone. Changed 2026-12-19 (PA-01, ADR-0018): a timing on the reference phone is a field check, class [F]. It is a row in `docs/FIELD-VERIFICATION.md` and is needed at a release gate, not before the next stage. The stage itself records the trend on the CI emulator, as a warning.
- Role screens are loaded only when that role opens them.
