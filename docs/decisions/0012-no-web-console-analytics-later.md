# ADR-0012: No web console in the first release; analytics is a separate, later application

- **Status:** Approved decision. **Replaced by [ADR-0044](0044-the-desktop-application.md)** (PA-40, 2026-12-21): the later application is a read-only Electron desktop application.
- **Source:** Master plan "What your clarification changed"; Parts 2, 12, 22; "taken as settled"
- **Related:** ADR-0006; S47; S48; docs/stages/after-first-release-outline.md. Stage numbers converted 2026-12-20 to the 57-stage roadmap (PA-18): the earlier S35 and S36 are now S47 and S48.

## Decision

- The first release is one app for Android and iPhone. Administrative work is done in the app by role.
- Reports, filters, charts, detailed maps, record search, downloads and desk tools belong to a separate analytics application built after the first release, on the same server and database.
- The backend is built once for the whole system. The reports module stays empty; report and download paths are reserved and described in a written contract (S48).
- Until the analytics application exists, a named extract leaves only through the written request route.

## Reason

- The user decided that detailed analysis belongs in a separate, later application.
- Keeping the app to one job reduces build time, testing and ways for named data to leak.

## What follows from it

- No first-release stage builds a report, filter, chart, table of data, download or population map in the app.
- Website or desktop for the analytics application is decided later.
