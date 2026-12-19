# ADR-0002: Repository layout

- **Status:** Assumption (proposed by planning; needs the user's confirmation; see OQ-10)
- **Source:** Derived from master plan Part 11 (layers of the phone app, modules of the server). The plan names no folders.
- **Related:** OQ-10; S01

## Decision

- One repository holding everything:
- `apps/mobile/` the Expo React Native app. Inside `src/`: `design-system/`, `screens/` (entry, home, collection, entries, announcements, settings, team, forms, status), `services/` (form-engine, record-store, sync, auth, and others), `storage/`, `network/`, `i18n/`.
- `server/` the one FastAPI program and its worker: `app/core/` (permissions, audit, approvals, shared code), `app/modules/` (signin, people, forms, sync, ledger, quality, overview, announcements, reports), `app/worker/`, `migrations/`, `tests/`.
- `tools/` developer tools: synthetic data, fault injection, load, loaders. `ops/` deployment, backup, drill, monitoring, procedures, the extract script. `data/` non-personal reference data: `boundaries/` (supplied by the user), `reference/`. `docs/` planning and hand-over documents.

## Reason

- The rules files in `.claude/rules/` load by path, so paths had to be fixed before any code exists.
- The folder names follow the plan's own names for layers and modules, so nothing new is introduced.

## What follows from it

- If S01 changes the layout, it must update this file, the `paths:` lists in every rules file, and the "Areas and files touched" lines of the stage files in the same commit.
- `data/` never holds personal data.
