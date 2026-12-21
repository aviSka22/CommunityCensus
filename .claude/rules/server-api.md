---
paths:
  - "server/**/*"
---

# Server and API

The design is `docs/architecture/system-overview.md` section 4. Source: master plan Parts 9, 10 and 11.

## Shape

- One FastAPI program divided into modules: signin, people, forms, sync, ledger, quality, overview, announcements, reports, and the six later stages add: owners, status, extracts, weekly_sheet, legal, records (ADR-0002); the desktop stages add `desk` (S58). No separate services: the desk process is the same image run in a fourth mode, mounting only `client: desk` routes (ADR-0048).
- The reports module stays empty until the desktop application. Its paths are reserved by the contract written in S48 and are closed to every role.
- One worker process. Background jobs use the queue kept in PostgreSQL. No message broker, no cache server, no live sockets, no orchestrator.
- Shared code (configuration, database access, route registry, permission check, audit writer, approvals, areas) lives in `server/app/core/`. Modules call each other's functions; they do not read each other's tables.
- Configuration is typed and read from the environment. The server refuses to start when a required name is missing, or when a development-only option (the stand-in OTP route, a stand-in secured marker) is set on live.

## Interface rules

- One versioned interface. Version 1 (`/v1`) stays alive for the whole census. Never break a released route; add instead.
- The OpenAPI file is committed. CI fails on a removed or changed route or field. The app's types are generated from it.
- Every write carries a unique key, so a repeat is harmless. The check-in carries none: it repeats safely by its file counter and event IDs (`docs/architecture/sync-protocol.md` section 4, PA-33).
- Lists come in pages. The area limit is applied in the query before anything is returned.
- Errors carry a code and parameters, which the phone words from its own language files; a fallback sentence in both languages is shown only for a code the phone does not know (PA-26; system-overview, "Errors"). No stack traces or internal names in responses.
- Phones fetch only what changed since their last contact.
- The server does all counting. A phone receives a few numbers, a page of a list, or one record, never a data set.
- No personal data in any URL.

## Every route

- Is declared in the route registry with its class (`public`, `member`, `device-upload`) or its permission action. An undeclared route fails CI.
- Declares its `client`: `phone` (the default), `desk` or `both`. The gate refuses a session of the other kind with 403 `wrong_client`; the API process never mounts a `desk` route (PA-43, ADR-0045; S02, S58).
- Passes the one permission check (see `access-audit.md`).
- Writes an audit entry if it changes state or reads a named record.
- Has interface tests for good input, bad input and repeats.
- Returns mobile numbers in full only where the plan needs them (call-backs); elsewhere the last four digits.
- Never returns an owner's or super admin's number to a lower level.

## Accept and flag

- The sync route stores every authentic submission, even one it cannot parse, and flags it. It never throws data away for failing a rule.
- The server stamps its own time and keeps the phone's time as well.

## Logging

- Structured: request ID, member ID, route, status, milliseconds. Never content.
- No names, numbers, answers, OTPs or tokens in logs, diagnostics or error reports. Record IDs only. The CI privacy canary enforces this.
- The automatic API documentation pages are off on live.

## Conventions added during implementation

None yet. Add them here, shortest form, when a stage settles one.
