# ADR-0002: Repository layout

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19 (was an assumption; OQ-10 closed)
- **Source:** Derived from master plan Part 11 (layers of the phone app, modules of the server). The plan names no folders.
- **Related:** OQ-10; ADR-0017; ADR-0032; S01
- **Changed 2026-12-21 (PA-40):** the layout gains `apps/desktop/` (S59) and the server module `desk` (S58); the rules files' `paths:` lists change in those stages.

## Decision

- One repository holding everything:
- `apps/mobile/` the Expo React Native app. Inside `src/`: `design-system/`, `screens/` (entry, home, collection, entries, announcements, settings, team, forms, status), `services/` (form-engine, record-store, sync, auth, and others), `storage/`, `network/`, `i18n/`.
- `server/` the one FastAPI program and its worker: `app/core/` (permissions, audit, approvals, shared code), `app/modules/` (signin, people, forms, sync, ledger, quality, overview, announcements, reports), `app/worker/`, `migrations/`, `tests/`.
- `tools/` developer tools: synthetic data, fault injection, load, loaders. `ops/` deployment, backup, drill, monitoring, procedures, the extract script. `data/` non-personal reference data: `boundaries/` (supplied by the user), `reference/`. `docs/` planning and hand-over documents.
- Changed 2026-12-19: the final revalidation added these folders to the layout (OQ-10 closed; the architecture documents, with ADR-0026, ADR-0030, ADR-0032, ADR-0035 and ADR-0036). In `docs/`: `architecture/`, `contracts/`, `audits/`. In `data/reference/`: `permissions/`, `places/`, `forms/`. In `ops/`: `runbooks/`, `export/`, `env/`. In `tools/`: `boundaries/`, `i18n/`, `fault-injection/`, `load-places/`.
- Changed 2026-12-20 (second audit AUD-D-08): the layout as the 57 stage files use it. Server modules: also `owners`, `status`, `extracts`, `weekly_sheet`, `legal`, `records`. Server `core/`: also `access`, `alerts`, `areas`, `client_info`, `config`, `contact`, `db`, `files`, `observability`, `ops`, `people`, `register`, `routes`, `stepup`, `testing`, `text`. App: `apps/mobile/app/` (the route files of Expo Router), `config/`, `plugins/`, `assets/`; `screens/` also `data-team/` (the Forms area is `data-team/forms/`), `practice/`, `update/`; `services/` one folder per service a stage names. `data/reference/`: also `approvals/`, `audit/`, `demo/`, `erasure/`, `extract/`, `legal/`, `notices/`, `reasons/`, `receipt/`, `record-format/`, `text/`. `docs/`: also `test-records/`, `release-records/`, `guides/`, `training/`, `pilot/`, `launch/`, and the files `data-dictionary.md`, `handover.md`, `dev-setup.md`, `release-checklist.md`, `go-live-checklist.md`, `support-process.md`. `tools/` and `ops/`: one folder per tool or script a stage names. Changed 2026-12-21 (third audit AUD3-R2-12): also `apps/mobile/e2e/` (the Maestro flows), `apps/mobile/src/dev/`, `apps/mobile/src/navigation/`, `apps/mobile/eslint/` (the app's own lint rules) and `server/openapi/` (the OpenAPI snapshot).
- Changed 2026-12-22 (PA-48, PA-49): also `tests/` at the root (`tests/skip-reasons.md`, the test guard's list) and `data/reference/test-only-keys/` (fixed keys for tests, never used on live).
- Changed 2026-12-22 (S01, as built): in `tools/`: also `checks/` (repository checks), `dev/`, `openapi/`, `phone/` (phone builds and flows) and `scan/` (the three scans); in `server/app/core/`: also `errors`, `health`, `logging`, `request`; `.github/`.

## Reason

- The rules files in `.claude/rules/` load by path, so paths had to be fixed before any code exists.
- The folder names follow the plan's own names for layers and modules, so nothing new is introduced.

## What follows from it

- If S01 changes the layout, it must update this file, the `paths:` lists in every rules file, and the "Files and modules" sections of the stage files in the same commit.
- `data/` never holds personal data.
