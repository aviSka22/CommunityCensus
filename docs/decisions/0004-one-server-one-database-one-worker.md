# ADR-0004: One app, one server program, one database, one worker

- **Status:** Approved decision
- **Source:** Master plan Part 11; priority 5 in Part 1 ("fewest moving parts")
- **Related:** ADR-0003
- **Changed 2026-12-21 (PA-40, ADR-0048):** the one server image also runs as a desk process for the desktop application, with its own pool and a reading login. Still one program, one database, one worker.

## Decision

- The system is one phone app, one server program, one PostgreSQL database and one worker.
- Background jobs use a queue kept in PostgreSQL itself.
- Almost no caching: a table of daily totals per area, and versioned reference lists.
- Deliberately left out: microservices, container orchestration, a message broker, a second database for analytics, live sockets, a ready-made sync framework.

## Reason

- The workload is small (under one submission a second on average) and one person or a small team must be able to run it.
- Each left-out item can be added later if a measured need appears. None is needed at this size.

## What follows from it

- A stage that seems to need one of the left-out items stops and raises an open question instead.
