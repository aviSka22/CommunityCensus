# ADR-0044: The later application is a read-only Electron desktop application

- **Status:** Owner decision (PA-40), 2026-12-21; the details are engineering defaults, open to the owner's review
- **Source:** The owner's message of 2026-12-21; master plan Parts 2, 11, 12, 22
- **Related:** Replaces ADR-0012; ADR-0045 to ADR-0048; [desktop-application.md](../architecture/desktop-application.md); S48; S58 to S70

## Decision

- The first release is one phone app for Android and iPhone; administration is in the app by role (as ADR-0012).
- The later application of Part 22 is an Electron desktop application for Windows, then Mac, for about 50 named people. It views, searches, counts, maps and exports census data. It never edits, corrects, withdraws or erases a record.
- It joins the same server, database and `/v1` interface, under its own paths, served by a separate desk process of the same server image (ADR-0048). No second server or database.
- It is built after the first release, in Phases 7 to 10 (S58 to S70), behind gate G4. Nothing in Phases 1 to 6 builds a desktop screen, and the phone app gains no report, filter, chart, download or map because of it.
- The backend foundations it needs that cannot be added later are built in first-release stages (ADR-0045).

## Reason

- The owner chose it: a separate, advanced, primarily read-only tool for a small group, released after the phone app.
- Keeping record changes in the phone app's two-person routes leaves one way to change a record, with one audit trail.

## Rejected

- A website (Part 22's leaning). Its strengths are kept by rules: the data a computer holds is encrypted and unopenable after revocation (ADR-0047).
- Corrections or desk review tools in the desktop now. They write; each needs its own justification and amendment.
- Connecting the desktop to the database directly, or giving it a database copy. The server must stay the authority for access.

## What follows from it

- Desk review tools and invitations from a list stay outline items.
- Electron's security baseline is part of S59 and is tested again in S70 (desktop-application section 4).
