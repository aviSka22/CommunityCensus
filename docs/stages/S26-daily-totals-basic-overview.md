# S26. Daily totals and the basic overview

Phase 4: Map, basic overview and quality essentials (master plan Stage 4). Template and rules for this file: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

It becomes READY when every stage under Dependencies is TESTED, nothing under Blocking open decisions still blocks the start, and the user has asked for it to start. Status words are defined once, in [ROADMAP](../ROADMAP.md).

## Goal and why it is needed

**Goal.** Each leader sees a handful of plain numbers for their own area: households and people counted, active and inactive collectors, by district and taluk, records waiting on phones as last reported, phones not seen, and a rough coverage figure. Every figure shows when it was refreshed.

**Why.** Leaders must tell whether an area is moving (gap 25). The server does all the counting and sends a phone a few numbers, never the records behind them (Part 13).

Requirement codes delivered here: MA3, MA4, MA5.

## In scope

- A table of daily totals per area, refreshed by the worker every few minutes.
- The count: only records the server holds with status Active.
- Active collectors: at least one household in the last 7 days; inactive shown beside it.
- Waiting on phones: what each phone reported at its last contact, always labelled "as last reported", never added into the count.
- Phones not seen for 3 days or more, as a list for the leader to chase.
- Expected households per taluk entered by a leader; coverage labelled an estimate (MA5).
- Area overview and drill-down screens in the Team tab; a sanchalaka sees only their own count.
- Team list gains households entered per member.

## Out of scope

- Demographic breakdowns, filters, charts, tables, downloads: none of these, ever, in the app (Part 13).
- The map (S27).

## Dependencies

Earlier stages:

- [S14](S14-secured-trimming-checkins-worker.md): Secured, trimming, check-ins and the worker
- [S22](S22-team-tab-organisations-viewing-switch.md): Team tab, organisations and the viewing switch

## Areas and files touched

- `server/app/modules/overview/**`, `server/app/worker/jobs/totals/**`, `apps/mobile/src/screens/team/overview/**`.

Paths follow the assumed layout in [ADR-0002](../decisions/0002-repository-layout.md).

## Data model and API changes

- Tables: `area_daily_total` (area, day, households, people, active and inactive collectors, refreshed at), `expected_households`.
- API (proposed): overview for my area; drill down one level; set expected households.

## Deliverables

- The totals job, the overview routes and screens.

## Tests required

- Counts compared with a manual count on a synthetic data set with records in every status.
- Held, Duplicate, Withdrawn and Erased records are never counted.
- A taluk leader asking for another taluk gets nothing.
- Totals refresh while 100 submissions a second arrive on the test server (smoke level; full load in S37).

All test data is synthetic. The definition of done in `.claude/rules/tests-ci.md` also applies.

## Failure scenarios to handle

- The worker is behind: figures show their true, older refresh time; nothing is called real time.
- A collector offline for three days looks inactive: the screen says "as last reported" with the time.

## Acceptance criteria

- On a synthetic set of 10,000 households in mixed statuses, every figure equals a manual SQL count.
- Waiting records are never mixed into the count (test with phones reporting 500 waiting: the count does not move).
- Every figure on the screens carries its refresh time.
- The overview screen opens in under 1 second on the reference phone and receives numbers only (response inspected: no record rows).
- A leader never sees a figure outside their area (matrix tests pass).

## Exit conditions

- The totals table is documented in the data dictionary as the base for later report summaries.

## Blocking open decisions

| ID (see [OPEN-QUESTIONS](../OPEN-QUESTIONS.md)) | Effect on this stage | Note |
| --- | --- | --- |
| OQ-08 | propose and confirm | Refresh interval ("every few minutes"). |

## Master plan sections implemented

- Part 13 (the basic overview; team list; deliberately not in the app). Part 10 (fast totals). Part 11 (caching).
- Part 3, MA3 to MA5. Part 18, Stage 4.

## Progress notes

Filled in by implementation sessions. Tick a task only when its evidence exists in the repository.

- [ ] A table of daily totals per area, refreshed by the worker every few minutes
- [ ] The count: only records the server holds with status Active
- [ ] Active collectors: at least one household in the last 7 days; inactive shown beside it
- [ ] Waiting on phones
- [ ] Phones not seen for 3 days or more, as a list for the leader to chase
- [ ] Expected households per taluk entered by a leader; coverage labelled an estimate (MA5)
- [ ] Area overview and drill-down screens in the Team tab; a sanchalaka sees only their own count
- [ ] Team list gains households entered per member
- [ ] Tests written and run; actual results recorded below
- [ ] Each acceptance criterion checked and its result recorded
- [ ] ROADMAP, PROGRESS and the rules files updated

Session log (newest first): none yet.
