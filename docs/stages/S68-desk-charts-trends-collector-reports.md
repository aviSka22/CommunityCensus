# S68. Charts, comparisons, trends, collector reports and PDF summaries

Phase 10: Maps, charts, owner tools and the desktop release (master plan Part 22; PA-40). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** A desk user with the `stats` right turns any statistics answer into a chart: bars, stacked bars, a population pyramid of age band by gender, or a comparison of two areas side by side. Trends over time come from a new route that gives counts by collection day for an area, drawn as lines. Admins and above see a collector report for an area: households and people per collector, active days and the last entry. A chart or table can be kept as a saved view on the computer and made into a PDF summary on the computer, holding aggregates only; each PDF is made from answers fetched in S63's save mode, so the server audits it with its filters as codes before the file is written. Every chart obeys the small-number rule, shows its denominator and says when its figures were refreshed.

**Why.** Part 22 lists "Dashboards: progress and totals for the state, a district, a taluk, with trends over time", "Charts and comparisons", counts "by collector", "Totals, collector reports" among downloads, and "PDF for summaries". Below taluk level a cell under 5 is hidden for people without named-data rights (Part 22). Collector identities are for admins and above only (desktop-access-control section 3).

Requirement codes delivered here: none; supports PA-40 and master plan Part 22.

## Scope

**In scope.**

- `GET /v1/reports/trends` and `GET /v1/reports/collectors`.
- S63's save mode (`save=pdf`) on both routes, so each PDF is audited by the server with its filters as codes; no new write route.
- The chart library chosen by written criteria; chart kinds: bar, stacked bar, line (trends), population pyramid, comparison of two areas.
- The Charts and reports area: chart builder over S63's filters, Trends, Collector report, Compare two areas.
- Saved views on the computer, encrypted with a key held in `safeStorage`.
- PDF summaries made on the computer from a printable page, aggregates only, with an ID, the as-of ledger number and the time on every page.

**Out of scope.**

- The totals route, its filters and the statistics screen: [S63](S63-desk-statistics.md). Maps and constituency totals: S67.
- Row exports and saved files: S64 to S66. Collector reports as files with rows: not offered; the PDF holds the table.
- Dashboards shared between people, saved views on the server, scheduled reports: not in the plan.
- Any chart in the phone app: never (CLAUDE.md rule 5).

## Dependencies and inputs

**Earlier stages.**

- [S63](S63-desk-statistics.md): `GET /v1/reports/totals` (`area_id`, `group`, `f.<dimension>`, `from`, `to`, `save`; cells with `lt5`, margins, `denominator`, `ledger_no`, `refreshed_at`); the save mode and its audit `reports.totals_saved`; `suppress.py` and the second-smallest rule; the report indexes and summaries switched on in production; the Statistics screen, filter builder and table; the main-process PDF printing (`save-aggregate.ts`); the 10-minute answer cache.

Reached through them (TESTED before this stage starts): `report_household_summary`, `report_person_summary`, `report_collector_summary`, the age band function and queries Q13 and Q14 (S48); `daily_total` and the collection-day rule (S34); the area tree and freshness line (S61); desk sessions, grants with `stats`, the desk process and its limits (S58, S60); the Electron shell, bridge, `safeStorage`, language files and end-to-end harness (S59); the generated permission tests (S23); the audit catalogue (S33).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Live data with real collection days (G4) | `analytics-1l` and `overview-10k` on test |
| Windows and Mac test computers (Part D) | CI's Windows and Mac runners |
| Kannada wording (OQ-16) | Written in the session, marked awaiting review |

## Read first

- [desktop-data-access.md](../architecture/desktop-data-access.md) sections 4 to 6; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 2 to 5; [desktop-application.md](../architecture/desktop-application.md) sections 3, 5, 6 and 8.
- [design-system.md](../architecture/design-system.md) sections 1 (patterns as well as colours) and 9; [system-overview.md](../architecture/system-overview.md) section 3 (formats of dates and numbers); [security.md](../architecture/security.md) section 9.
- [ADR-0044](../decisions/0044-the-desktop-application.md), [ADR-0048](../decisions/0048-desktop-workload-isolation.md). Master plan Part 22.
- Rules: `server-api.md`, `access-audit.md`, `privacy-and-data.md`, `ui-i18n.md`, `tests-ci.md`.

## Implementation activities

1. **Chart library choice.** Score at least three candidates (plain SVG with d3-scale and d3-shape; Recharts; Apache ECharts in SVG mode) against: works with no network; licence MIT, BSD, ISC or Apache 2.0; draws SVG that prints into a PDF as vectors; each mark reachable by keyboard and named for screen readers, with patterns as well as colours; added size under 400 KB minified (engineering default). Record the scores and the choice in desktop-application section 3.
2. **Trends route** with `routes.yaml`, OpenAPI snapshot, audit action and interface tests.
3. **Collectors route** the same way.
4. **Save mode** on both routes, as S63's: with `save=pdf` the answer is the same and the audit entry is the `_saved` one.
5. **Chart components**: one per kind, each taking cells with their `lt5` marks and denominators, each with a data table view of the same cells.
6. **Chart builder**: from any statistics answer of one or two dimensions, offer the kinds that fit (two dimensions: stacked bar; age band by gender: pyramid).
7. **Trends screen**: area, period (up to 366 days), households or people, daily or cumulative, one line per child area (at most 8, the rest as "others").
8. **Compare two areas**: two area pickers, the same filters, counts or per cents side by side, the difference in words.
9. **Collector report screen** for admins and above.
10. **Saved views**: name, kind, area, filters as codes; stored in `views.enc` in the app's folder, encrypted with a key held in `safeStorage`; at most 200 per person per computer (engineering default).
11. **PDF summaries**: a printable page (title, filters in words, charts, tables, denominators, notes on "not said" and "not asked", footer with ledger number and time on every page), printed by S63's main-process helper. Before printing, the desktop asks each part again with `save=pdf`; the server answers from S63's 10-minute cache where it holds the part (so a PDF of what is on screen costs audit rows, not new counting) and audits each; only when every part answers is the file written, through the operating system's save dialog.
12. Wording, flows, screenshot set, documents.

## Files and modules

- `server/app/modules/reports/trends.py`, `collectors.py`, `server/migrations/versions/` (config rows only), `server/tests/reports/`.
- `data/reference/permissions/routes.yaml` (two entries), `data/reference/audit/actions.yaml` (four actions).
- `apps/desktop/renderer/components/charts/`, `apps/desktop/renderer/screens/charts/` (`Builder.tsx`, `Trends.tsx`, `Compare.tsx`, `Collectors.tsx`, `SavedViews.tsx`, `PrintPage.tsx`), `apps/desktop/main/pdf/`, `apps/desktop/main/views/`, the desktop language files, `apps/desktop/tests/charts/`, `apps/desktop/tests/e2e/charts/`.

## Database changes

No table. Trends read `report_household_summary` (district, taluk and hobli by day) and, for a village, the register by collection day; collectors read `report_collector_summary`. No index beyond S63's.

- `config`: `desk.trend_max_days` 366; `desk.collectors_page` 100; `desk.views_max` 200 (engineering defaults).
- Local: `views.enc` (saved views), outside the local dataset so people without export rights have it too. Phone database: none.

## API changes

Each route: `client: desk`, mounted only in the desk process, the one permission check with the area limit inside the query, S63's limits (`try_later` over them), an audit entry with filters as codes.

| Route | Action and right | Request | Answer | Errors |
| --- | --- | --- | --- | --- |
| `GET /v1/reports/trends` | `reports.filtered`; `stats` | `area_id`; `from`, `to` (collection days, at most 366); `measure` `households` or `persons`; `by` `none` or `child` (one series per child area); `f.<dimension>` as S63 where the summary holds it; `save` (`pdf`, optional) | `series[]`: `area_id`, `points[]` (`day`, `value` or `lt5`); `ledger_no`; `refreshed_at`; `source` | 400 `range_too_long`, `bad_measure`, `bad_dimension`; 403 `grant_right_missing` and S58's lock refusals; 404 `area_not_found`; 429 `try_later`; 504 `query_timeout` |
| `GET /v1/reports/collectors` | `reports.filtered`; `stats`; roles admin and above only | `area_id` (taluk or above); `from`, `to`; `sort` `households` or `name`; `cursor`, `limit` up to 100; `save` (`pdf`, optional) | `items[]`: `member_id`, `name`, `role`, `households`, `persons`, `active_days`, `last_day`; `next_cursor`; `ledger_no`; `refreshed_at` | 400 `area_too_low`; 403 `not_allowed` (the data team, `viewer` and every role below admin, though S58 gives them `reports.filtered`); 404 `area_not_found`; 429 `try_later` |

- **Small numbers in trends.** S63's rule: below taluk level, for callers without `records`, a day from 0 to 4 is `lt5`; in a series with exactly one such day, the next smallest is `lt5` too, so the period total cannot reveal it (desktop-access-control section 4). With `by` `child`, the answer is a table of days by child areas with the parent's line as its margin, and S63's row-and-column rule runs over it, repeated until no day and no child series has exactly one hidden point, so a child's value cannot be worked out from the parent's line minus its siblings. Cumulative lines are worked out from the served points; an `lt5` point breaks the line.
- **Collectors.** Names and roles of collectors only, never a mobile number, never a household. Shown to admins and above only (desktop-access-control section 3); a viewer is refused.
- **Freshness.** Both routes read summaries woken on demand (S63): when the summaries are behind, the answer says the ledger number and time they reached, and a trend's last days are marked "still being brought up to date" rather than drawn as a fall.
- **Audit** (codes and IDs only): `reports.trends` and `reports.collectors` with area ID and filter codes; with `save`, `reports.trends_saved` and `reports.collectors_saved` with the same and the format. A PDF of a chart built on totals uses S63's `reports.totals_saved`. No table: the audit rows are the record. Both routes are reads; no repeat key.

## UI and UX

| Screen | Entry | Loading | Empty | Offline | Error |
| --- | --- | --- | --- | --- | --- |
| Chart builder | "Show as chart" on a statistics answer | Chart shape | "Nothing to chart: no households match." | "Figures need the server." Saved views list still shows | "Could not fetch the figures." with Try again |
| Trends | Side menu, Charts, Trends | As above | "No households collected in this period." | As above | As above |
| Compare two areas | Charts, Compare | As above | "Choose two areas." | As above | As above |
| Collector report | Charts, Collectors (admins and above) | Table shape | "No collectors in this area for these days." | As above | As above |
| Save as PDF | Any chart or table | Page preview shape | Not applicable | "Saving needs the server: every PDF is recorded first." | The server's sentence; nothing written |

- **Every chart**: title in words, filters in words, denominator, "Figures as of ledger number {n}, {time}", a "Show as table" switch, patterns as well as colours, `lt5` cells as "fewer than 5" in a hatched mark and in the table.
- **Pyramid**: men left, women right, five-year age bands from S48's function, "other" and "not said" listed under the chart.
- **Saved views**: name, kind, area, last opened; Open, Rename, Delete (deleting a saved view is local and asks once).
- **Collector report**: the table, sortable; no other person's mobile number anywhere.
- Keys under `charts.*`, `trends.*`, `compare.*`, `collectors.*`, `savedViews.*`, `pdf.*`. Keyboard: Tab through marks in order, arrow keys within a series, Enter opens the cell's table row.

## Security and privacy

- Aggregates only: the chart components take cells, never rows. The PDF page is built from the same cells; a test fails if a row reaches it.
- The server applies area limits, the small-number rule and the collector-report role check; the desktop never computes what the server hid.
- Saved views hold codes and area IDs only, encrypted at rest. Nothing else from these screens is written to disk except a PDF the person saves.
- Every PDF is audited on the server, through the save mode, before its file is written; its ledger number and time are on every page.

## Tests

| Test | Level and tool | Expected |
| --- | --- | --- |
| Trends equal the register | Interface on `overview-10k` | Every day's value equals a brute-force count; 0 differences |
| Trends small numbers | Interface | A hobli day of 3 is `lt5` for `stats` only; one `lt5` point makes the next smallest `lt5`; visible with `records`; with `by` `child` under a taluk, a solver over the parent line and the shown child points recovers 0 hidden values on 20 random periods |
| Trends speed | Interface on `analytics-1l` (S48 Q14 shape) | 90 days by district under 5 seconds |
| Collectors | Interface | Equal to `report_collector_summary`; refused for the data team; no number field in the answer |
| Save mode | Interface | With `save=pdf`: the same answer and one `_saved` audit row with codes; 0 rows written to any table; a part already in the cache costs 0 database queries |
| Viewer | Interface | A viewer with `stats` gets trends for their districts and is refused the collector report |
| Behind summaries | Interface | Summaries 2 hours behind: the trend's answer names their mark, and its last days are marked as catching up |
| Permissions | Generated (S23) | 2 routes × every role and the five special callers; a phone session refused on both |
| Chart components | Vitest | Each kind renders `lt5` cells hatched, has a table view with the same numbers, and names every mark |
| Pyramid | Vitest | Bands and genders from a fixture equal the served cells |
| Saved views | Vitest | Round trip through encryption; the file is unreadable without the `safeStorage` key; 201st view refused |
| PDF | End to end, Playwright's Electron driver (S59) | A summary of 3 charts and 2 tables is written after every part's save-mode answer; a refusal: 0 files; footer on every page; 0 row-level values |
| Screens | Playwright's Electron driver | The checklist below |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A trend spans the summaries' refresh | The answer names its ledger number and time; the next refresh shows the change |
| The desk process is at its limit | `try_later`; the screen waits and tries again once |
| A chart has hundreds of categories | The top 12 shown, the rest as "others"; the table lists all |
| A save-mode answer is lost | Nothing is written; trying again makes one more audit row, which is the record of the attempt |
| `safeStorage` is unavailable on the computer | Saved views are switched off with a message; nothing is stored in plain |
| A collector was stopped since | Shown with their role at the time and "no longer active" |

## Acceptance criteria

- [A] Trends for 90 days on `overview-10k` equal brute-force counts (0 differences), and on `analytics-1l` 90 days by district answers in under 5 seconds.
- [A] In trends, a hobli day under 5 is `lt5` for a `stats` holder without `records`, the next smallest point is `lt5` too when only one is, and both are visible with `records` (3 of 3 cases); with `by` `child`, 0 hidden values are recoverable from the parent's line on 20 random periods.
- [A] The collector report equals `report_collector_summary` for 3 areas, is refused to the data team, and carries 0 mobile numbers.
- [A] Every chart kind (5 of 5) draws `lt5` cells as "fewer than 5", has a table view with identical numbers, and names every mark for screen readers.
- [A] A PDF summary is written only after every part's save-mode answer (a refusal leaves 0 files), each part writes one `_saved` audit entry with codes only, the ledger number and time are on every page, and it holds 0 row-level values.
- [A] The generated permission tests pass for the 2 routes, and a phone session is refused on both.
- [A] Saved views are unreadable without the `safeStorage` key, and hold only codes and area IDs.
- [A] The chart library assessment scores at least 3 candidates against the 5 criteria and is recorded in desktop-application section 3.
- [A] Screen checklist for the five screens: five states; identical keys in `en` and `kn` with no hard-coded text; every control and mark usable by keyboard and named for screen readers; text and marks with contrast at least 4.5 to 1 and patterns as well as colours; 200 percent window scaling with nothing clipped.
- [F] On a Windows and a Mac test computer, a PDF summary in Kannada and one in English print and display correctly, and a reader checks one of each against the screen. Gate G4.
- [X] On live data, the collector report for the largest district and 90-day trends by district answer in under 5 seconds. Stand-in: `analytics-1l` on the test environment. Gate G4.
- [A] A viewer is refused the collector report, a PDF of parts already on screen costs 0 database queries beyond its audit rows, and a trend over summaries 2 hours behind marks its last days as catching up.

## Completion conditions

- The timings of the trends and collectors routes are recorded with the hardware.

## Documentation updates

- OpenAPI snapshot, `routes.yaml`, `docs/contracts/reports-v1.md`: two routes and their save mode. `docs/data-dictionary.md`: the `config` rows.
- `docs/architecture/desktop-application.md` sections 3 and 8; `docs/architecture/screen-map.md`: the desktop chart screens. `.claude/rules/ui-i18n.md`: charts carry patterns and a table view.
- `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S69** counts saved aggregates in the digest's desk lines. **S70** attacks the two routes and includes these screens in the desktop acceptance.
- Stand-ins left: live timings (G4); Kannada wording awaiting review.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| OQ-36 | Answered: the role `viewer` (S58) reaches trends and charts for its districts; collector reports stay admins and above |
| OQ-16 | Input with stand-in: Kannada wording awaiting review |

## Master plan sections implemented

- Part 22: Dashboards (trends over time); Reports and filters (charts and comparisons; counts by collector and date; the small-number rule); Downloads (collector reports; PDF for summaries).
- Part 22, keeping it fast: figures carry their refresh time; counting on the server. PA-40; ADR-0044; ADR-0048.

## Progress notes

- [ ] 1 Chart library choice
- [ ] 2 Trends route
- [ ] 3 Collectors route
- [ ] 4 Save mode on both routes
- [ ] 5 Chart components
- [ ] 6 Chart builder
- [ ] 7 Trends screen
- [ ] 8 Compare two areas
- [ ] 9 Collector report screen
- [ ] 10 Saved views
- [ ] 11 PDF summaries
- [ ] 12 Wording, flows, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): 2026-12-21, planning revalidation (no code): PDF parts reuse S63's cache; viewer refused the collector report; trends say when summaries are catching up (S63's refresh on demand); tests and one criterion added.
