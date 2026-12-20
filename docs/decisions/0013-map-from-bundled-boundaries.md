# ADR-0013: The map is drawn from boundary shapes stored in the app

- **Status:** Approved decision
- **Source:** Master plan Part 13
- **Related:** ADR-0016; ADR-0036; S14; S35; S36 (stage numbers converted 2026-12-19, PA-18); OQ-14

## Decision

- The map of 31 districts and their taluks is drawn from simplified shapes stored inside the app, from the boundary files the user supplies.
- There is no Google Maps and no map service. No network is needed to draw it.
- It shows areas, never a dot for one household. The screen never holds more than the 31 districts or the taluks of one district.

## Reason

- It must work offline and stay light on a low-cost phone.
- Household dots would expose families.

## What follows from it

- The supplied files are in `data/boundaries/` and are never edited or replaced by a session. No substitute is downloaded. Bundled shapes and database rows are produced from them by a script.
- Changed 2026-12-19: ADR-0036. The bundled shapes are vector paths, pre-projected per district from the supplied light files. Districts and taluks have fixed IDs. The map stage fills shapes and codes onto them by matching the name pair, and fails on any mismatch.
- Their source and the checks done are in `data/boundaries/PROVENANCE.md`. Changed 2026-12-19: PA-02, OQ-14. Their preparer, their terms of use and a yes to 240 taluks are inputs needed at gate G2, when the map reaches members. They block no stage. Before: they were open questions.
