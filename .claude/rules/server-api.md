---
paths:
  - "server/**/*"
---

# Server and API

The design is `docs/architecture/system-overview.md` section 4. Source: master plan Parts 9, 10 and 11.

## Shape

- One FastAPI program divided into modules: signin, people, forms, sync, ledger, quality, overview, announcements, reports, and the six later stages add: owners, status, extracts, weekly_sheet, legal, records (ADR-0002). No separate services.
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

- **Errors** (S01): `{"error": {"code", "message": {"kn", "en"}, "request_id", "retry_after_seconds"?, "fields"?, "params"?}}`. Raise `ApiError(code)`; a new code gets its status and both sentences in `app/core/errors/catalogue.py`. `fields` holds a path and our own reason code, never a value that was sent and never the name of an unknown field.
- **Headers** (S01): `X-Request-Id` on every answer, always made by the server. The app may send `X-App-Version`, `X-App-Build`, `X-Platform`, `X-OS-Version`; a value of the wrong form is left out of the log and never refuses a request.
- **Logs** (S01): `_logger.info("event_name", extra={"fields": {...}})`. Message arguments and the text of an exception are never written, and a field whose key holds a denied word (`app/core/logging/redaction.py`) is dropped. Write `error` or `reason`, not `code`. The name must be `_logger`: Ruff looks for it to refuse f-strings.
- **Settings** (S01): one line in `app/core/config/settings.py` with its flags, and the name in `ops/env/`.
- **A route** (S02): `router = gated_router("/prefix", "tag")`, then below the router's own decorator `@declare("public" | "member" | "device-upload", write=, repeat=, audit= or no_audit_reason=)`. A write needs `repeat="key"`, or `"natural"` with a `repeat_reason`. The gate runs before the body is read. The caller is `request.state.caller`; `db: Db` is the request's one session, committed before the answer leaves, so a handler never commits.
- **Repeat key** (S02): `repeat="key"` is all a route needs. The header, its errors, the stored first answer and the contract's entry come from the gate. A caller for a class is found by `app.state.resolvers[class]`.
- **A refusal with an effect** (S05): `ApiError(code, keeps_work=True)` commits what the handler wrote, such as a counted try or an audit row. Without it everything is rolled back. `params` holds numbers for the sentence.
- **What stays when a request is undone** (S19): `if_taken_back(db, write)` (`app/core/db`) keeps `write` for the case that the work of this request is not committed, and runs it then in a transaction of its own; after a commit it is forgotten. For a refusal that must not be stored under the repeat key, which `keeps_work=True` would do.
- **The time of an answer** (S05): `@declare(..., answer_floor="<config key>")` holds every answer of a route back until the floor has passed, with no connection held.
- **Only a keyed hash of what a person sent** may be stored, of a whole request too: a plain hash of a mobile number is guessed in an hour (`core/keyed_hash.py`; S02's repeat key did it until S07).
- **The network address** (S05): `network_address(request)` and its keyed hash `address_key(request)`, never a header. `TRUSTED_BALANCERS` names who may pass one on.
- **A body** (S08, S17): the gate reads the body of every write, plain or in gzip, and refuses one of more than 64 KB, as sent or once opened, with 413; `@declare(..., largest_body=<bytes>)` for a route that needs more. It never opens more than that, and gives up a body that is not whole after 60 seconds, because the caller was looked at before it.
- **A list in a body** (S08) has a `max_length` in its model, even when a setting gives the real limit. The answer names every bad item, so without one a request of 171 bytes got 9 MB back.
- **A list that phones keep in step** (S10, S14): `GET /v1/reference/<list>` gives what changed after a marker, as it stands now. A page looks at the list's version first and at the rows after that, in the order (`changed_in`, `id`) from an index on the two, and its cursor is that pair: a change between two pages is then told twice at worst and never lost. `app/core/areas/` is the pattern. Put `OR_BAD_MARKER` on the marker, and answer one that this server never gave with `bad_marker` too.
- **What a place is called and what it lies in** (S14): ask `app.core.areas` (`get`, `children`, `ancestors`, `is_within`, `names`, `list_version`). No other module reads the two tables. The register has no foreign key to them: a record that names a place unknown here is stored like any other.
- A module's routes are mounted in `app/main.py` under the one `/v1` router. The function's name is the operation's name in the contract.
