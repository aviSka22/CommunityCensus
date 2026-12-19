---
paths:
  - "server/**/*"
---

# Server and API

Source: master plan Parts 9, 10 and 11. Paths assume `docs/decisions/0002-repository-layout.md`.

## Shape

- One FastAPI program divided into modules: signin, people, forms, sync, ledger, quality, overview, announcements, reports. No separate services.
- The reports module stays empty until the analytics application. Its paths are reserved by the contract written in S36 and are closed to every role.
- One worker process. Background jobs use the queue kept in PostgreSQL. No message broker, no cache server, no live sockets.
- Shared code (permission check, audit writer, approvals, database access) lives in `server/app/core/`. Modules do not reach into each other's tables directly; they call each other's functions.

## Interface rules

- One versioned interface. Version 1 (`/v1`) stays alive for the whole census. Never break a released route; add instead.
- Every write carries a unique key, so a repeat is harmless.
- Lists come in pages. The area limit is applied in the query before anything is returned.
- Errors carry a code for the app and a sentence for the person, in Kannada and English. No stack traces or internal names in responses.
- Phones fetch only what changed since their last contact.
- The server does all counting. A phone receives a few numbers, a page of a list, or one record, never a data set.

## Every route

- Passes the one permission check and has an entry in the permission matrix (see `access-audit.md`). A route without an entry fails the build.
- Writes an audit entry if it changes state or reads a named record.
- Has interface tests for good input, bad input and repeats.
- Returns mobile numbers in full only where the plan needs them (call-backs); elsewhere the last four digits.
- Never returns an owner's or super admin's number to a lower level.

## Accept and flag

- The sync route stores every authentic submission, even one with odd values, and flags it for review. It never throws data away for failing a rule.
- The server stamps its own time and keeps the phone's time as well.

## Logging

- No names, numbers, answers, OTPs or tokens in logs or error reports. Record IDs only.

## Conventions added during implementation

None yet. Add them here, shortest form, when a stage settles one.
