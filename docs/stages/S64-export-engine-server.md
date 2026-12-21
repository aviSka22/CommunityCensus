# S64. Export engine on the server: series, runs, chunks and checks

Phase 9: Exports (master plan Part 22; PA-41). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** The server builds full and incremental exports exactly as [desktop-exports.md](../architecture/desktop-exports.md) sections 1 to 5 and 7 describe. A holder with an export right creates a series for one computer; each run covers the ledger window (W, H], is cut into chunks of 2,000 households in receipt order, and each chunk is computed on request as of H from the version rows, with erasures applied when served. Chunks stream as compressed CSV, are hashed when first served and are byte-identical when served again unless an erasure intervened. The server computes the dataset check value as of H, in full for a full run and, for an incremental run, derived from the last verified value and the window's members only (in full once a month per series); a run completes, and the series' watermark moves to H, only when the computer's value is equal. A quiet week makes a run with 0 chunks. Nothing runs on the server between a person's requests. Property tests show that records arriving, corrections, status changes and erasures during runs never cause a skipped or duplicated household over at least 50 random schedules. This stage is server only.

**Why.** PA-41: weekly downloads "without unnecessarily downloading the previous 10,000 again", "resumable", "verification that the exported dataset is complete", "prevention of missing or duplicated records", "do not rely on ordinary offset-based pagination". Part 22, Downloads: "built in the background in parts that can resume". Mechanism: ADR-0046.

Requirement codes delivered here: RP2 in part, as amended by PA-41 (the server's runs, chunks and checks; S65 and S66 complete it); supports PA-41 and master plan Part 22.

## Scope

**In scope.**

- Tables `export_series`, `desk_export_run`, `desk_export_chunk`.
- The seven routes of [desktop-application.md](../architecture/desktop-application.md) section 8 for S64, desk process only, with registry entries and generated permission tests.
- Members of a run (full and incremental with the change kinds), chunking, as-of-H reads, serve-time erasure with an erasure generation, deterministic compressed chunks, SHA-256 on first serve.
- The dataset check value computed on the server (full or derived), completion, the watermark, abandonment after 7 days, epoch change, the standby replay check, the chunk-stream limit.
- Sensible defaults: a new series covers all the holder's areas with the profile group only (the least data; named and contact are a deliberate choice, desktop-application section 11); asking again for the same series returns it; `auto` ("everything new since my last download") is the default run.
- Field groups and rights (`export`, `export_named`, `export_contact`); contact fields only for consented households; never coordinates.
- A reference client in the test suite, the property tests, and timings on `analytics-1l` and `analytics-30l`.

**Out of scope.**

- The download manager, the encrypted local dataset and the desktop screens: S65.
- Saving files, the save register and erasure notices for saved files (section 6 of the design): S66. Owners' view of runs: S69.
- Changing the portable export (S49) or the named data request (S47): never by this stage.

## Dependencies and inputs

**Earlier stages.**

- [S39](S39-withdrawals-erasure-family-requests.md): `erasure_list` (`position`, `household_id`), the column catalogue that classes each personal column as blanked or kept, the `household.erased` and `household.withdrawn` events.
- [S58](S58-desk-server-surface.md): the desk process and its reading and writing pools, `census_reader`, `desk_grant` and the third lock, `desk_computer`, the desk limits and `try_later`, the desk `config` rows, the contract extension with the export paths, `client: desk` in the registry and its generated tests.

Reached through them (TESTED before this stage starts): the ledger and `ledger_head` with epoch (S02); `submission.ledger_no`, `household_version`, `person_version` and the projector (S08); the register event registry and the corrections and status events (S17, S37, S38); the version-row invariant tested in S48, its age band, Q35 to Q38, `analytics-1l`, `analytics-30l` and recorded indexes; form versions and options (S10); restores raising the epoch (S43, S44); the compose `standby` profile (S48).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Hosted environment with a readable standby (D14, OQ-38) | S48's stated hardware and the compose `standby` profile; `analytics-1l` on the standard runner for the [X] rows |
| The desktop's groups file, written after the lists are frozen (D4, PA-42) | Form version 1 codes with synthetic groups in test files |
| The lawyer's view of exports to computers (OQ-37) | The design as written; the G4 row waits |

## Read first

- [desktop-exports.md](../architecture/desktop-exports.md) all sections; [desktop-data-access.md](../architecture/desktop-data-access.md) sections 2, 5 and 6; [desktop-access-control.md](../architecture/desktop-access-control.md) sections 1 to 3 and 5.
- [data-model.md](../architecture/data-model.md) sections 2, 3 and 9; [data-export.md](../architecture/data-export.md) section 3; [security.md](../architecture/security.md) sections 6 and 9.
- ADR-0025, ADR-0045, ADR-0046, ADR-0047, ADR-0048. Rules: `database.md`, `server-api.md`, `access-audit.md`, `tests-ci.md`, `privacy-and-data.md`.

## Implementation activities

1. **Migration**: the three tables, `config` rows, and any S48 index for Q35 to Q38 not yet present (one per revision, `CREATE INDEX CONCURRENTLY IF NOT EXISTS` by the release login outside a transaction, then checked valid in `pg_index.indisvalid`; an invalid one fails the revision and its retry drops only that index; rehearsed on a restore target and timed). Grants: `census_desk` SELECT, INSERT and UPDATE on the three tables; `census_reader` SELECT on them (S69's register reads them). Data dictionary in the same commit.
2. **Registry entries** use the cells S58 switched on: `export.records` (owner, super admin, data team state; admin and `viewer` area), `export.named` and `export.contact` (owner, super admin state; admin area; data team none), each with its `desk_right` (`export`, `export_named`, `export_contact`). The chunk route is `desk_load: chunk`, the others `light`. Named and contact groups over the State only for owners and super admins (`statewide_named_not_allowed`).
3. **Columns** `server/app/modules/reports/export_columns.py`: an allow-list per file and field group, exactly section 2 of the design; added answers as `added_<code>`; the portable export's codes for not asked and not answered. A test fails if any column holds coordinates, accuracy, `name_key`, a device ID, a collector below admin, a flag, a note or submission bytes.
4. **Scope** `export_scope.py`: in scope as of L means the household's version at or below L lies in the series' areas and passes its status filter (`all`, default, or `counted` by S27's filter).
5. **Members** `export_members.py`. Full (W = 0): households in scope as of H with `received_ledger_no` (the smallest `submission.ledger_no` of the record) at or below H. Incremental: distinct subjects of `ledger_entry` with epoch equal and number in (W, H], event types from the register event registry, kept if in scope as of W or as of H; change `new` (received in the window), `changed` (in scope at both), `entered` or `left` (at one end only), `erased` (a `household.erased` event in the window). One kind per member, in this order of precedence: `left` whenever the household is not in scope as of H (so in a "counted only" series an erased household is `left`, removed, and outside the check value); else `erased`; else `new`; else `entered`; else `changed`. Both ordered by `received_ledger_no`.
6. **Run creation**: in one request, take H and the epoch from `ledger_head` on the reading pool; W from the series' watermark, or 0 when the series has none, has `needs_full`, or its watermark epoch differs; compute members, cut into chunks of 2,000, store each chunk's first and last key and counts; compute the expected check value (activity 9); store the run. The manifest lists each file's columns: added-answer columns are every added question published at or below H, ordered by question code; a later run's list only grows, and a household of an earlier form version holds `not_asked` in them. A run with 0 members (an empty scope, or nothing changed in the window) has 0 chunks.
7. **Chunk builder** `export_chunks.py`: for keys in the chunk's range, recompute the members, read each household and person version with the highest ledger number at or below H, keep the run's field groups, apply the contact rule (consent as of H), apply erasure (activity 8), write `households.csv` and `persons.csv` (UTF-8, codes, rows by key then person position) into a tar with fixed metadata (mtime 0, owner 0, mode 0644, names sorted). The SHA-256 is over the uncompressed tar; the body is gzip. A household changed in an incremental run carries its whole current person set, so persons no longer present can be removed by the client. A `left` member is served as `household_id`, `change` `left` and `as_of_ledger_no` only, with no other column and no persons, because it is outside the series' scope as of H (for example, corrected into an area the holder does not cover).
8. **Serve-time erasure**: `erasure_list` is read on the primary through the writing pool (not the standby), so an erasure applies from the moment it commits. A member found in it is served as an empty numbered row: `household_id`, `version` as of H, `status` `erased`, `district_id`, `received_ledger_no`, `as_of_ledger_no`, every other column empty; its persons as `person_id`, `household_id`, `position`, `version`. The chunk's erasure generation is the highest `erasure_list.position` among its members, or 0.
9. **Check value** `export_check.py`, canonical form shared with S65 by test vectors in `tools/synthetic/desk/check-vectors.json`: per district, households and persons in the series' dataset as of H; `households_sum`, the sum modulo 2^256 of SHA-256 over `<household_id>,<version>` (lower-case ID text, UTF-8) for every household in the dataset, written as 64 hexadecimal digits; `persons_sum` the same for persons. An order-free sum (engineering default, in place of a hash over a sorted list) lets the value of a new run be derived from the last verified one: subtract each window member's rows as of W, add its rows as of H. A **full run** computes it over the whole scope as of H, in 16 ID ranges (first hexadecimal digit), each one statement under the reader's 20 seconds. An **incremental run** derives it from the series' last verified value and its members only: a week of 1 lakh changed households reads those households' rows at W and H, instead of 7 lakh households and 30 lakh people, about 7 times less. Once every `desk_export_full_check_days` (30) per series, the next incremental run computes it in full instead and records `check_basis` `full`: a derived value proves the computer applied every change it was sent; the monthly full value also proves the server sent every change.
10. **First serve and re-serve**: on first serve, store SHA-256 and generation. Later: if the generation is the same and the hash differs, answer 500 `chunk_mismatch` and raise a severity 2 alert; if the generation is higher, store the new hash and generation and serve.
11. **Guards before every chunk**: the run is open and not past `desk_export_run_open_days`; the epoch is unchanged; S58's `replayed_to(H)` is true (else 429 `try_later`, reason `standby_behind`); the caller is the holder on the series' computer; the grant still has every right the series needs; S58's limiter allows a stream (`desk_chunk_streams_max` 3).
12. **Completion**: every chunk served at least once (none for a 0-chunk run); the client's value compared with the stored one; equal: run `verified`, series watermark (epoch, H); unequal: run `failed` `check_mismatch`, series `needs_full`. Repeated completion answers the stored result; two completions at once: the first commit decides, the second answers it.
13. **Lifecycle**: a run older than `desk_export_run_open_days` (7, S58's config row) is marked `abandoned` when next touched; a series whose scope or groups are no longer covered by the grant or assignments is closed `scope_changed`, one whose holder has no live grant with `export` is closed `grant_ended` once the grant has ended (not merely expired, so a renewal continues it), and one whose computer is revoked is closed `computer_revoked`, each when next touched (until then its routes are refused by the locks); at most one open run per series. S58's grant end and viewer end and S60's computer revoke call `close_series_for(member or computer)` in their own transaction, so the register never shows as open a series that can no longer run (expiry writes nothing and closes nothing, so a renewal continues). A run request with `kind_wanted` `full` while a run is open marks that run `abandoned` first (audit `export.run_abandoned`), so a computer that gave up on a run is never blocked for 7 days; `auto` with a run open answers `run_open` with that run's ID, and the client resumes it.
14. **Routes**, registry, OpenAPI snapshot, contract entries built; audit actions. Series defaults: with no `scope_area_ids`, all the caller's assignment areas (viewer districts included); with no `field_groups`, `profile` only; `status_filter` `all`. A request matching an open series of the same holder, computer, scope, groups and filter returns that series (200), so one click never makes two. Every time in these tables is the server's; the computer's clock decides nothing.
15. **Reference client** `server/tests/reports/export_client.py` (test-only): pulls two chunks at a time, applies them to an in-memory dataset, computes the check value, completes.
16. **Property tests, timings**, CI job on `analytics-1l`, documents.

## Files and modules

- `server/app/modules/reports/` (`export_columns.py`, `export_scope.py`, `export_members.py`, `export_chunks.py`, `export_check.py`, `export_series.py`, `routes_exports.py`); `server/migrations/`; `server/tests/reports/test_export_*.py`, `export_client.py`, `export_schedules.py`.
- `tools/synthetic/desk/` (interleaving generator, `check-vectors.json`); `data/reference/permissions/routes.yaml`; OpenAPI snapshot; `docs/contracts/reports-v1.md`.

## Database changes

| Table | Columns | Keys, indexes, rules |
| --- | --- | --- |
| `export_series` (new) | `id` uuid; `full_check_at` timestamp with zone (last expected value computed in full); `holder_member_id` uuid; `computer_id` uuid (S58's `desk_computer`); `scope_area_ids` uuid[] (1 to 50); `status_filter` text (`all`, `counted`); `field_groups` text[] (`profile` always, `named`, `contact`); `state` text (`open`, `closed`); `watermark_epoch` integer, `watermark_ledger_no` bigint, `watermark_at` timestamp with zone (null until a run is verified); `needs_full` boolean default false; `created_at`; `closed_at`, `closed_by` uuid, `close_reason` text (`holder`, `scope_changed`, `grant_ended`, `computer_revoked`); `version` integer | Primary key `id`; index (`holder_member_id`, `state`); index (`computer_id`) |
| `desk_export_run` (new) | `id` uuid; `series_id` uuid; `kind` text (`full`, `incremental`); `full_reason` text (`first`, `epoch_changed`, `check_failed`, `requested`, null); `epoch` integer; `w`, `h` bigint; `chunk_count`, `households`, `persons` integer; `expected_check` jsonb; `check_basis` text (`full`, `derived`); `client_check` jsonb; `state` text (`open`, `verified`, `failed`, `abandoned`); `failure_reason` text (`check_mismatch`, `epoch_changed`, `scope_changed`, null); `created_at`, `last_activity_at`, `finished_at`; `version` integer | Primary key `id`; unique (`series_id`) where `state = 'open'`; index (`series_id`, `created_at`) |
| `desk_export_chunk` (new) | `run_id` uuid; `n` integer (1 to `chunk_count`); `first_key`, `last_key` bigint; `households`, `persons` integer; `sha256` bytea; `erasure_generation` bigint; `first_served_at`, `last_served_at` timestamp with zone; `serve_count` integer default 0 | Primary key (`run_id`, `n`) |

- Written through the desk process's writing pool; the application login has no DELETE on any of them. Rows are never removed.
- `config` (engineering defaults): `desk_export_chunk_households` 2000; `desk_export_series_max_per_member` 10; `desk_export_full_check_days` 30. The run's open days and the stream limit are S58's rows.

Phone database: none.

## API changes

All `client: desk`, desk process only, holder's own series only. Writes take `Idempotency-Key`.

| Route | Action, right | Request | Answer | Errors | Audit |
| --- | --- | --- | --- | --- | --- |
| `GET /v1/reports/export-series` | `export.records`, `export` | optional `series_id`, `cursor` | Series (scope, groups, filter, state, watermark, `needs_full`, last run) or one series with its runs, 20 a page | 404 | None (a read of own metadata) |
| `POST /v1/reports/export-series` | `export.records` (+ `export.named`, `export.contact` by group) | `scope_area_ids`, `field_groups`, `status_filter` (each optional, defaults above), `computer_id` (the session's) | The series (201 new; 200 the matching open one) | 403 `not_allowed`, S58's lock refusals, `grant_right_missing`, `statewide_named_not_allowed`, `wrong_computer`; 422 `bad_scope`, `bad_groups`, `too_many_series` | `export.series_created` |
| `POST /v1/reports/export-series/{id}/runs` | as the series | `kind_wanted` (`auto` or `full`) | Run: `id`, kind, `full_reason`, epoch, `w`, `h`, `chunk_count`, counts | 409 `run_open` (with `run_id`; not for `full`, which abandons the open run first), `series_closed`; 403 as above; 429 `try_later` | `export.run_created` |
| `POST /v1/reports/export-series/{id}/close` | as the series | `reason` | The series | 409 `already_closed` | `export.series_closed` |
| `GET /v1/reports/exports/{run_id}` | as the series | none | The manifest: series, run, window, filter, groups, chunks (`n`, counts, `sha256` and generation once served), `expected_check`, schema version, code lists with both labels, the groups file and its version, time, holder | 404; 410 `run_abandoned` | None |
| `GET /v1/reports/exports/{run_id}/chunks/{n}` | as the series | none | gzip body; headers `X-Chunk-Sha256`, `X-Chunk-Erasure-Generation`, `X-Chunk-Households`, `X-Chunk-Persons` | 404; 409 `epoch_changed`, `run_not_open`; 410 `run_abandoned`; 403 `grant_changed`; 429 `try_later` (limit or `standby_behind`) with `retry_after_seconds`; 500 `chunk_mismatch` | `export.chunk_served` (run, n, generation) |
| `POST /v1/reports/exports/{run_id}/complete` | as the series | `client_check` (districts, two hashes) | `state` (`verified` or `failed`), `watermark`, differing districts | 409 `chunks_missing`, `run_not_open` | `export.run_verified` or `export.run_failed` |

Abandonment writes `export.run_abandoned`; scope closure `export.series_closed` with reason. Audit holds IDs and codes only.

## UI and UX

None. The screens are S65's.

## Security and privacy

- Three locks (S58) on every route, the series' rights checked again on each chunk and on completion; a grant ended mid-run stops the next chunk.
- Named and contact groups only with their rights; contact columns empty unless the household consented as of H; statewide named or contact only for owners and super admins. Coordinates and the other excluded columns are never produced (allow-list and test).
- Nothing is written to the file store or disk on the server; a chunk exists only while it is sent. Bodies never appear in logs.
- Erasure: applied at every serve, so no chunk served after an erasure carries the family's data.

## Tests

| Test | Level | Expected |
| --- | --- | --- |
| Columns | Unit | Each group gives exactly the design's columns; 0 excluded columns in any combination |
| Members | Interface | Full and incremental members equal a brute-force computation for 20 windows; each change kind appears in a planted case |
| Determinism | Interface | A chunk served 3 times gives the same SHA-256; a server restart between serves gives the same bytes |
| Erasure between serves | Interface | After an erasure the generation rises, the hash changes, the row is empty and numbered; the check value is unchanged |
| Check value | Unit, shared vectors | Server and the vectors agree on 5 vector cases; 16-range result equals one-pass result |
| Completion | Interface | Equal value: watermark moves; one wrong version: `failed`, `needs_full`, next run full |
| Property: no skip, no duplicate | Interface, Hypothesis, the interleaving generator | At least 50 random schedules interleaving new households, answer and place corrections, releases, duplicate marks and reversals, withdrawals, erasures with run creation, partial pulls, abandoned runs and completions: after each verified run the client's dataset equals the server's scope as of H (0 skipped, 0 duplicated, 0 wrong versions) |
| Resumption | Interface | Pull stopped after chunk 7 and restarted: chunks 1 to 7 not fetched again; result verified |
| Restore | Recovery suite | After a restore raises the epoch, an open run's next chunk gives `epoch_changed`; the next run is full with `full_reason` `epoch_changed`; result verified |
| Abandon, scope | Interface | A run 8 days old is `abandoned` and the next run starts at the old W; a `full` request with a run open abandons it and creates a full run; a grant losing `export_named` closes a named series; an ended grant closes `grant_ended`, a revoked computer `computer_revoked` |
| Left rows | Interface | A household corrected out of a district admin's scope is served `left` with 0 columns beyond ID, change and as-of number, and 0 persons; in a "counted only" series an erased household is `left` and the check value excludes it |
| Standby | Interface, compose `standby` with replay paused | `try_later` (`standby_behind`) until replay passes H, then served |
| Limits | Interface | A fourth chunk stream gives `try_later` |
| Permissions | Generated (S23 pattern) | Every role, each missing right, an admin of two districts asking for statewide named data (`statewide_named_not_allowed`), another holder's series, another computer, a phone session, the five special callers |
| Timings | Command on `analytics-1l` (CI) and `analytics-30l` | Chunk build and run creation times recorded |
| Derived check | Interface, the 50 schedules | At every run the derived expected value equals a full computation (0 differences); after 30 days the next run is `full` basis; a planted member-selection fault is caught by the next full-basis run |
| Empty and quiet | Interface | A series over an area with 0 households: a 0-chunk full run verifies; a week with no change in scope: a 0-chunk incremental run verifies and the watermark moves |
| Defaults | Interface | A series made with no scope or groups covers every area of the holder with the profile group only; the same request again returns the same series (200) |
| Form version 2 | Interface | After an added question is published, the next run's manifest adds its column; earlier households hold `not_asked`; a chunk's header equals the manifest |
| Closure hooks | Interface | Ending a grant, ending a viewer's districts and revoking a computer close the open series in the same transaction; an expired grant closes none |

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| A record commits during a run | It is above H and arrives in the next run |
| Two runs are asked at once | The unique open-run index refuses the second: `run_open` |
| The standby lags | `try_later` with `standby_behind`; the client waits; nothing is read behind H |
| A restore | Epoch changes; open runs fail; next runs are full |
| The check value differs | Run failed, watermark unchanged, next run full; the run and both values stay in the record for S69 |
| A re-served chunk differs with no erasure | `chunk_mismatch`, severity 2 alert; the run cannot complete |
| The holder's grant expires mid-run | Next chunk `grant_changed`; the series stops; the watermark stays |
| A grant is ended or a computer revoked mid-run | The series is closed in that transaction; the next chunk is refused by the locks; the local copy becomes unopenable (S65) |
| An erasure lands mid-run | Every chunk served after it carries the empty numbered row; the check value is unchanged |
| Nothing changed since the last download | A 0-chunk run verifies at once; the person sees "Nothing new" |
| A question is added (form version 2) | New columns appear in the next run's manifest; nothing already downloaded is re-sent |

## Acceptance criteria

- [A] Over at least 50 random schedules, every verified run leaves the reference client's dataset equal to the server's scope as of H: 0 skipped, 0 duplicated, 0 wrong versions.
- [A] A chunk served 3 times, across a server restart, has one SHA-256; after an erasure its generation rises and the erased household is an empty numbered row.
- [A] A run interrupted after chunk 7 resumes without fetching chunks 1 to 7 again and verifies.
- [A] After a restore raises the epoch, the open run fails with `epoch_changed` and the next run is full and verifies.
- [A] The watermark moves only on an equal check value; a planted difference gives `failed` and a full next run (2 of 2 cases).
- [A] 0 coordinate, name key, device, flag, note or submission columns in any chunk; contact columns are empty for every household without consent (0 of 1,000 sampled).
- [A] A `left` member carries 0 columns beyond its ID, change and as-of number and 0 persons, and in a "counted only" series an erased household arrives as `left` and the run verifies (2 of 2 planted cases).
- [A] A `full` run request while a run is open abandons that run and creates the full run; an `auto` request answers `run_open` with the open run's ID.
- [A] Generated permission tests pass for every route, role, right, holder, computer, a phone session and the five special callers.
- [X] Each chunk of 2,000 households builds in under 2 seconds (Q35 to Q37 through the route, 5 runs) on `analytics-30l`. Stand-in: `analytics-1l` on the standard CI runner with the same limit. Gate G4.
- [X] A full statewide run on `analytics-30l`, pulled by the reference client two chunks at a time, completes and verifies in under 30 minutes on S48's stated hardware. Stand-in: `analytics-1l` with the same client, finishing in under 1 minute. Gate G4.
- [X] For a week's window of 1 lakh changed households the members are found in under 5 seconds (Q38), and any run, full statewide included, is created with its check value in under 60 seconds (engineering default). Stand-in: `analytics-1l` with 5,000 changed households and the same limits. Gate G4.
- [A] Over the 50 schedules the derived expected value equals a full computation at every run (0 differences), a series' next run after 30 days has `check_basis` `full`, and a planted member-selection fault is caught by it.
- [A] A series over an empty scope and a week with no change each give a 0-chunk run that verifies and moves the watermark (2 of 2).
- [A] A series asked for with no scope or groups covers every area of the holder with the profile group only, and asking again returns the same series.
- [A] After an added question is published, the next run's manifest and chunk headers carry its column, and earlier households hold `not_asked` in it.
- [A] Ending a grant, ending a viewer's districts and revoking a computer each close the holder's open series in the same transaction (3 of 3); an expired grant closes none.
- [X] An incremental run over a week of 1 lakh changed households on `analytics-30l` reads at most one seventh of the rows a full check value reads (rows counted by `pg_stat_statements`). Stand-in: `analytics-1l` with 5,000 changed households and the same ratio. Gate G4.

## Completion conditions

- The contract's seven export entries are built, with the canonical check form and the timings.
- The 50 or more property schedules and their seeds are recorded in the session log.
- A CI search finds no export code writing to the file store or disk.

## Documentation updates

- `docs/data-dictionary.md`; `docs/architecture/data-model.md` section 2 (the three tables); `docs/contracts/reports-v1.md`; OpenAPI snapshot; `routes.yaml`.
- `docs/architecture/desktop-exports.md` if a detail is settled here (manifest hashes after first serve, erased-row columns).
- `docs/FIELD-VERIFICATION.md`: the [X] rows under G4.

## Handoff

- **S65** pulls runs with these routes, implements the same check value from the shared vectors and replaces the reference client in the end-to-end test.
- **S66** records saves against `desk_export_run`. **S69** reads series and runs for the export register. **S70** repeats the timings on the host.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D14 | Input with stand-in: stated hardware and compose standby |
| OQ-38 | Default adopted: standby where available; the replay check guards it |
| OQ-37 | Owner and lawyer before G4: exports to computers; the engine is built as designed |
| D15 | None now; series are closed at the census's close by the retention decision |

## Master plan sections implemented

- Part 22: Downloads in parts that can resume, with a log; "Nobody reaches statewide named data by default". Part 9: logging. Part 10: the ledger and history that make "as of H" repeatable.
- PA-41; ADR-0046; desktop-exports sections 1 to 5 and 7.

## Progress notes

- [ ] 1 Migration and data dictionary
- [ ] 2 Registry entries for the export actions
- [ ] 3 Column allow-list
- [ ] 4 Scope as of a ledger number
- [ ] 5 Members and change kinds
- [ ] 6 Run creation
- [ ] 7 Chunk builder
- [ ] 8 Serve-time erasure
- [ ] 9 Check value and vectors
- [ ] 10 First serve and re-serve
- [ ] 11 Guards
- [ ] 12 Completion and watermark
- [ ] 13 Abandonment and scope closure
- [ ] 14 Routes, registry, OpenAPI, contract, audit
- [ ] 15 Reference client
- [ ] 16 Property tests, timings, CI job, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first): 2026-12-21, planning revalidation (no code): the check value became an order-free sum so incremental runs derive it from the window's members (a full computation at least monthly per series); 0-chunk runs for empty scopes and quiet weeks; series defaults and the idempotent series request; manifest columns for later form versions; closure hooks on grant end, viewer end and computer revoke; viewer `export.records` cell; tests and six criteria added.
