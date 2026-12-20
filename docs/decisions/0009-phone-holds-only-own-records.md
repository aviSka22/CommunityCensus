# ADR-0009: A phone stores only what its own member entered

- **Status:** Approved decision
- **Source:** Master plan Part 9; gap 5; decision D12. Changed 2026-12-19 (PA-02, ADR-0019): D12 is adopted as the default; it was awaiting the user's yes.
- **Related:** ADR-0008; ADR-0024; ADR-0026; ADR-0032; ADR-0035; S28; S47 (stage numbers converted 2026-12-19, PA-18)

## Decision

- A phone stores only its own member's records. Changed 2026-12-19 (PA-22, ADR-0024): if a second member uses the same phone, each member has their own encrypted database, and neither can read the other's. Home shows only a count of another member's unsent records.
- Other people's named records are read online, a page at a time, only when the viewing switch allows, and every read is logged. Changed 2026-12-19 (PA-14, ADR-0026): the switch governs browsing. A review task gives a logged, online read of only the records in that task, whatever the switch says.
- All counting is done on the server. A phone receives a few numbers, a page of a list, or one record, never a data set.
- The app does not export unsent records to files, WhatsApp or another phone.

## Reason

- A leader's lost phone must not hold a whole area's records.
- A copy outside the encrypted store is a leak waiting to happen.

## What follows from it

- In the first release nobody can download anything themselves; named extracts go only through the request route (S47).
- Changed 2026-12-19 (PA-09, ADR-0035): the whole register can also leave as a portable export. It is a technical-team script, never a screen or a route, and its release outside backup custody needs two owners.
