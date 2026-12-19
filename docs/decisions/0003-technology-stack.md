# ADR-0003: Technology stack

- **Status:** Approved decision
- **Source:** Master plan Part 11 ("Each choice, checked")
- **Related:** ADR-0004; D14

## Decision

- Phone: React Native with Expo and TypeScript, one code base for Android (7 and later) and iPhone (iOS 16.4 and later). Development builds from the first day; not Expo Go.
- Server: FastAPI, one program divided into modules.
- Database: PostgreSQL with PostGIS. Phone storage: encrypted SQLite.
- Push: Firebase, for push only. OTP: MSG91, plus a second route.
- Hosting: managed PostgreSQL with a standby, one or two small app servers, one worker, a smaller test copy, all in India.

## Reason

- The plan checked each choice and kept the stack the user named.
- A managed database brings tested point-in-time restore, and data loss is the top risk.

## What follows from it

- No other framework, database or cloud product is added without a measured need and the user's agreement.
- No Firebase product other than push, so no census data sits there.
