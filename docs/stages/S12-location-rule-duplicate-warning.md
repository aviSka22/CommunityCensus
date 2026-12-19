# S12. Location rule and the duplicate warnings

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Location is attempted quietly on every record under the rule Off, Try or Required, and never blocks saving. The phone warns when a new household looks like one it already holds, and can ask the server "already counted?" when online.

**Why.** Location must be configurable and must not stop collection indoors or in valleys (Part 7). Stopping the same family being entered twice starts at the door, not only on the server (gap 23).

Requirement codes delivered here: CO8, CO9.

## In scope

- Permission asked once, after a screen that explains why in Kannada.
- The attempt runs only while a form is open, for up to a minute, keeping the best reading and its accuracy.
- The rule for the state or per district: Off, Try (default), Required. Required means the collector picks a reason when no reading comes (no signal indoors, permission refused, entered later from notes); the record saves and is flagged.
- The rule is a server setting changed by the technical team until the Forms area exists (S41).
- The location status screen. The app never tracks a collector between households.
- On-phone warning: a new household whose mobile number or head's name matches one already on this phone, with both shown.
- Online check after the mobile number is typed: the server answers yes or no with a taluk and a date, never the record; limited to a set number of checks a day.

## Out of scope

- Server-side duplicate scoring and review (S28). Comparing a location against the village shape (S31).

## Dependencies

Earlier stages:

- [S10](S10-household-member-entry-drafts.md): Household and member entry, drafts and review
- [S11](S11-place-lists-pickers.md): Place lists and pickers

## Areas and files touched

- `apps/mobile/src/services/location/**`, `apps/mobile/src/screens/collection/**`, `server/app/modules/forms/**` (rule), `server/app/modules/quality/**` (already-counted check).

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Server: `location_rule` (scope, value, changed by, when). Register columns `location`, `location_accuracy`, missing-location reason.
- API (proposed): fetch location rule with reference data; `already counted` check by mobile number, rate limited and logged.

## Deliverables

- Location capture, the rule, the status screen, both duplicate warnings, the check route.

## Tests required

- Off, Try and Required each behave as written, including permission refused and no fix within a minute.
- The already-counted answer contains only yes or no, a taluk and a date; a test proves no other field can be returned.
- The daily limit on checks is enforced per member.
- No location is read when no form is open (checked on a device).

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- No fix indoors: the record still saves; under Required a reason is asked.
- Permission refused for good: collection continues; the record is flagged.
- No network: the online check is skipped silently and the on-phone warning still works.

## Acceptance criteria

- Under each of Off, Try and Required, a household saves both with and without a fix; under Required without a fix the saved record carries the chosen reason and a flag.
- Changing the rule for one district on the server changes behaviour on a phone at its next contact, with no app release.
- Entering a mobile number already on the phone shows the possible-duplicate screen with both households.
- The online check returns within 3 seconds on mobile data or is skipped, and the 1st check beyond the daily limit is refused.
- Battery and location indicators show no location use outside an open form during a 30-minute idle test.

## Exit conditions

- Decisions D10 (online check, door slips) and D13 (default rule) are confirmed or recorded as still following the plan's recommendation.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| D13 | follows plan recommendation | Default rule: Try everywhere, Required only where a district asks. |
| D10 | follows plan recommendation | The online already-counted check. |
| OQ-08 | propose and confirm | Number of online checks a day. |
| OQ-15 | assumption | The technical team sets the rule until S41. |

## Master plan sections implemented

- Part 7 (location; stopping the same family being entered twice). Part 3, CO8 and CO9.
- Part 18, Stage 2 (Off, Try and Required behave as written).

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] Permission asked once, after a screen that explains why in Kannada
- [ ] The attempt runs only while a form is open, for up to a minute, keeping the best reading and its accuracy
- [ ] The rule for the state or per district
- [ ] The rule is a server setting changed by the technical team until the Forms area exists (S41)
- [ ] The location status screen. The app never tracks a collector between households
- [ ] On-phone warning
- [ ] Online check after the mobile number is typed
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
