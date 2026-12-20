# ADR-0003: Technology stack

- **Status:** Approved decision
- **Source:** Master plan Part 11 ("Each choice, checked")
- **Related:** ADR-0004; ADR-0028; ADR-0030; ADR-0034; D14

## Decision

- Phone: React Native with Expo and TypeScript, one code base for Android (7 and later) and iPhone (iOS 16.4 and later). Development builds from the first day; not Expo Go.
- Server: FastAPI, one program divided into modules. Changed 2026-12-19 (PA-16, ADR-0030): it is packaged as one container image, run as the API, the worker and the migration job. No orchestrator is used.
- Database: PostgreSQL with PostGIS. Phone storage: encrypted SQLite.
- Push: Firebase, for push only. Changed 2026-12-19 (PA-10, ADR-0034): Firebase reaches Android phones only; iPhones are reached through Apple's push service directly, and no push goes through a third relay. OTP: MSG91, plus a second route.
- Hosting: managed PostgreSQL with a standby, one or two small app servers, one worker, a smaller test copy, all in India.

## Reason

- The plan checked each choice and kept the stack the user named.
- A managed database brings tested point-in-time restore, and data loss is the top risk.

## What follows from it

- No other framework, database or cloud product is added without a measured need and the user's agreement.
- Changed 2026-12-19 (ADR-0028): exact versions are not fixed here. The toolchain versions and the upgrade rule are in ADR-0028.
- No Firebase product other than push, so no census data sits there.
