# ADR-0013: The map is drawn from boundary shapes stored in the app

- **Status:** Approved decision
- **Source:** Master plan Part 13
- **Related:** S27; OQ-14

## Decision

- The map of 31 districts and their taluks is drawn from simplified shapes stored inside the app, from the boundary files the user supplies.
- There is no Google Maps and no map service. No network is needed to draw it.
- It shows areas, never a dot for one household. The screen never holds more than the 31 districts or the taluks of one district.

## Reason

- It must work offline and stay light on a low-cost phone.
- Household dots would expose families.

## What follows from it

- The boundary files are not yet in the repository. No substitute is downloaded (OQ-14).
- Their source, preparer and terms of use are recorded when they arrive.
