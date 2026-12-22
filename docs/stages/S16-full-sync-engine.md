# S16. The full sync engine

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** S09's minimal sender becomes the full sync engine of [sync-protocol.md](../architecture/sync-protocol.md): every move of the state machine (section 3) is made by one guarded function and proven by a unit test, refused moves included; a saved record can be changed until it is sent (section 8); the five triggers, households first with the check-in after the batches and only at its moments (PA-33), a token renewed before sending and sending on the upload credential when the session has expired or the member is switched off or is a locked owner (PA-34, PA-45), the waits with random offsets, the 30-second timeout, the adaptive batch size and compressed bodies of section 6 work; a record that fails alone is flagged `stuck` and never dropped; the edit after a lost receipt ends Received with `change_not_sent`; another member's waiting records on a shared phone still go, on that member's upload credential; a kept file that opens again has its unsent records sent (PA-47). A random-fault property test, a named test for every sending row of the Part 8 failure table and emulator kill, clock and storage tests run in CI.

**Why.** "The sync engine is one module with a written state machine, and it has the heaviest automated tests in the project" (Part 11). Part 8 ("How sending works", "Changes and conflicts", failure cases) and Part 18, Stage 2 ("The full sync engine: batches, retries"; "The full sync failure suite") require it. The audits found that an edit after a lost receipt could strand a record and that no single move table existed (SYN-01, SYN-03, TRA-04); the missing tests were listed in SYN-12.

Requirement codes delivered here: SY3 (no move discards an unsent record; the trim guard is S17's), SY4 (all five triggers), SY6 (under every fault), SY8 (this build's requests become replay fixtures).

## Scope

**In scope.**
- `applyMove`: the only writer of `record.state`, enforcing the whole move table of section 3 with typed evidence; a unit test for each allowed move and each refused pair. S17 calls it for the server-driven moves.
- Changing a saved record: the change draft, Saved to Saved with revision `n+1`, Change waiting while the record is in a request, discard of a change draft.
- The run loop: one run at a time; batches first, with no request before them but a due renewal, until nothing waits or an attempt fails; then a check-in slot that S17 fills, called only at the check-in moments of PA-33; records with a change form open left out.
- Triggers: app opened, a record saved, network returned, Sync now, a push, the background slot. The check-in moments: app opened or back after 5 minutes away, Sync now, a receipt of a newer epoch (one retry), a push, the background task once a day when nothing waits.
- Waits of 30 s, 2 min, 10 min, then hourly, each with a random offset up to a fifth of its length; Sync now and a network change retry at once.
- The 30-second timeout, batch size halved on a timeout down to 1 and grown back after a success, gzip bodies.
- Per-record attempt counts and the `stuck` flag. Renewal before sending, one at a time; sending on the upload credential when the session has expired or the member is switched off or is a locked owner, so no queue waits for a sign-in (PA-34).
- Sending other members' waiting records from this phone on their upload credentials.
- Sending the unsent records of a kept file that opens again (PA-47, [ADR-0052](../decisions/0052-a-file-that-will-not-open-is-set-aside.md)).
- Run-status events and a status read for S18 and S19.
- Tier 1 named tests, the property test and its action generator; tier 2 emulator tests; the failure-table list and its CI check; this build's request fixtures.

**Out of scope.**
- The check-in, the secured marker, trimming, the resend instruction, reference-data fetches in the run, reconciliation: [S17](S17-checkins-secured-trim-reconciliation.md).
- Home, Sync details, My entries, Record view and its Change button: [S18](S18-home-my-entries-settings-shell.md). Nudges and the guarded sign-out: S19.
- The 2,000-household soak and the network shaping wrapper: S21. The device set: S21, S53.
- What the phone shows for `phone_replaced`, `phone_lost` and `frozen`: S26. Switch-off and the held list: S27.
- The correction request pre-filled from `change_not_sent`: S38.

## Dependencies and inputs

**Earlier stages.**
- [S09](S09-sender-fault-harness-phase1.md): the sender (`sender.ts`, `receipt-check.ts`, `keys.ts`, `transport.ts`, `triggers.ts`), the credential fallback, `sync_attempt`, the `phone_status` keys `ledger_epoch` and `failed_receipts`, the server fault switches and `PUT /v1/test/faults`, the tier 1 harness and its named tests, the tier 2 Maestro flows, the recorder and `tools/fixtures/replay`.
- [S12](S12-household-member-entry-review.md): the household and member entry flow, opened here on a change draft.
- [S13](S13-drafts-consent-resume.md): the draft rules (drafts, resume, discard), which a change draft follows.

Reached through S09: S08 (`POST /v1/sync/batch`, its answers, gzip accepted up to 6 MB, the hold rules), S06 (record store, `moves.ts` as data, `draft.base_rev`, device index, the kept files it tries again at every start, key manager, migration runner, Node adapter), S07 (Save, minimal Home), S05 (network client, session store, `upload.<member id>`, `auth.onSignedIn`), S03 (compose stack), S01 (`expo-network`, `expo-background-task`, emulator and simulator jobs).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| The reference phone and the device set (Part 16) | The CI emulator and simulator; tier 3 is S21 and S53 |
| How often real phones grant the background slot | Nothing depends on it; measured on the device set (S21) |
| A test server phones can reach (D14) | The compose stack with S09's fault switches |
| Kannada wording (OQ-16) | One new line, "Check the phone's date" (`sync.status.checkDate`), written in the session and marked awaiting review |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 1 to 9, 12 and 13. [security.md](../architecture/security.md) sections 4 and 5. [data-model.md](../architecture/data-model.md) section 8.
- [test-strategy.md](../architecture/test-strategy.md) sections 1 to 4. [ADR-0020](../decisions/0020-sync-state-machine-and-protocol.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md), [ADR-0023](../decisions/0023-sessions-upload-credential-and-step-up-proof.md), [ADR-0024](../decisions/0024-local-store-per-member-database-key-handling-and-migration-runner.md).
- `.claude/rules/offline-sync.md`, `tests-ci.md`, `mobile-app.md`. Master plan Part 8, Part 11 (sync engine), Part 16 test 4.

## Implementation activities

1. **`applyMove`** in `services/record-store/moves.ts`: `applyMove(tx, recordId, to, evidence)`, inside the caller's exclusive transaction, checks the row of section 3 for (current state, `to`) and the evidence kind: `save` (a new revision), `receipt_verified`, `status_verified` (an own-record status from a check-in answer), `marker_verified`, `resend_verified`, `server_time` (the trim time), `held_verified` and `held_missing` (S17's signed `held` list: trim, or send again). Evidence types are built only by the receipt, marker and resend checks, so an unsigned statement cannot produce one, with the two exceptions sync-protocol section 3 names: `status_verified` (Held to Received, the member's word only) and `server_time` (when a record already Secured by a signed marker trims, which S17 also makes wait for a signed `held` list). Any other pair throws `move_refused` with both states. Replace every direct write of `record.state` (S06, S09) with this call; a lint rule forbids others.
2. **Change of a saved record** in `services/record-store/change.ts`: `openChangeDraft(recordId)` refuses unless the state is Saved, the record is not in flight and no change draft is open; it writes a `draft` row with `base_rev` = `latest_rev`, answers decoded once from the latest revision. Save on it writes revision `n+1` through S06's Save (the reference is kept). `discardChangeDraft` removes only the draft row; the record and every revision stay. S12's flow opens on the draft unchanged.
3. **In-flight registry**: `engine.isSending(id)` and a `whenSettled(id)` promise, so Change waits for the attempt to end, then re-reads the state.
4. **Run loop** `services/sync/engine.ts`: `run(trigger)` behind a mutex; (a) renew the access token if its elapsed age is past its lifetime less 5 minutes (engineering default), through S05's client, one renewal at a time: callers that arrive meanwhile await the same renewal (PA-34); (b) choose the signed-in member's Saved records, oldest `first_saved_at` first, latest revision each, leaving out records with an open change draft and stuck records before their hourly time; (c) send with S09's sender; (d) apply each answer; (e) go on while records not yet tried in this run wait and the last request was answered; (f) then the member's kept files that opened, then other members' records (activity 9); (g) the `afterBatches` port, a no-op here, which S17 fills with the check-in, called only when a check-in moment is due (activity 10; PA-33); (h) emit events.
5. **Answers** (extending S09): `received`, `held`, `already_held` with a passing receipt move through `applyMove`; a receipt matching an earlier retained revision sets `change_not_sent` and keeps later revisions. `try_later(too_large, hash_mismatch, sign_in)` and a failed receipt check count against that record. **A busy server is not the record's fault** (PA-51): `try_later(busy)`, for one item or for the whole request, counts as a failed request and never against the record; the answers beside it are applied, the run stops, and the next try, whatever its trigger, waits at least the answer's `retry_after_seconds` (30, S08's default, when none is given; engineering default). A record is tried at most once in a run; only the repeats named in this activity (after a renewal, on the credential, after a newer epoch) are part of the same try. A 401 after the one renewal and retry, or `session_expired`, `member_switched_off`, `frozen` (a locked owner, PA-45), `phone_replaced` or `phone_lost`, sends the same batch again at once on the member's upload credential, and later batches go on it until the member signs in again (`auth.onSignedIn`); nothing pauses for a sign-in (PA-34). A receipt whose epoch is newer than the phone's counts against no record at first: the run calls the check-in port, retries that batch once, and counts a second such answer as a failed receipt (PA-33). No reply, a timeout, a 5xx, a partial reply or a refusal of the credential itself fails the whole request and counts against no single record. **A certificate-date error** (the phone's date is wrong) is a failed request with its own result code, `certificate_date`: never a pin failure (S26) and never counted against a record; the status line of S09's Home then says "Check the phone's date" (PA-51).
6. **Scheduler** `services/sync/scheduler.ts` with `Clock` and `Random` ports: after a failed request the next run waits 30, 120, 600, then 3,600 seconds, each plus a random 0 to one fifth of its length; a success resets the step; Sync now and a network change run at once and reset it, except inside a busy server's wait (activity 5). Waits use elapsed time, so a clock change neither fires nor delays them. Timers run only while the app is open.
7. **Stuck flag**: `sync_attempt.consecutive_failures` rises when the request was answered but this record failed, and resets on its success. At 5, `record.stuck` = 1 and `next_attempt_at` = now + 1 hour, renewed after each later failure. It is cleared by a success and never removes the record from the queue.
8. **Timeout, batch size, gzip** `services/sync/batching.ts`: a 30-second abort on each request; the next batch is half the size after a timeout or a 413 `too_large` (20, 10, 5, 2, 1; twenty of the largest households are about 7 MB and the server takes 6, found in S08) and doubles after a success, up to 20 (engineering default for "grows back"). Bodies are gzip by `fflate`, a pure JavaScript library recorded in ADR-0028, with `Content-Encoding: gzip`.
9. **Other members and re-opened files on this phone** `services/sync/other-members.ts`: after the signed-in member's batches, for each member in S06's device index with waiting records and an `upload.<member id>` credential, open that member's file through the key manager in a sending-only context (no screen, no read model, no count beyond the index), send with that member's credential alone, and update the index count. The server holds these records (`no_live_sign_in`). Engineering default: they go at once rather than waiting for that member to sign in again, because a sent record cannot be lost with the phone. A file that cannot be opened is skipped: the engine never writes to, renames or deletes it (S06 alone sets a file aside, when that member next opens the app). **Re-opened files** (PA-47): when S06 has opened a kept file at this start and verified its hashes, the ordinary sender runs on it in the same sending-only context, with the same batches, receipt checks, waits, `stuck` rule and credential as that member's other records. One file at a time, a member's current file first, then the kept files by `file_no` (engineering default). A record whose hash does not verify stays in the file, is not sent and is still counted as waiting. A kept file that has nothing left to send is still never deleted. No new route and no new server table.
10. **Triggers** `services/sync/triggers.ts` with Expo adapters in `services/sync/adapters/`: app opened or brought to the front; a Save; Sync now; network returned or changed type (`expo-network`); a push (`onPush()`, which S41's push handler calls); the background slot (`expo-background-task`, registered once at one fixed minimum interval of 60 minutes, engineering default, one run with a 25-second budget). The background task is defined at module scope under one name, so the phone can start it with no screen mounted (headless). Its handler sends when records wait, checks in when nothing waits and no check-in has run today, and otherwise makes no request; no one is promised background sync (PA-33). A check-in is due on app open or return after 5 minutes away (`app_left_at`), Sync now, a newer-epoch receipt, a push, and that daily background case. A trigger during a run is ignored.
11. **Events and status** `services/sync/events.ts`: `run_started`, `run_finished` (result code, counts), `record_changed`, `paused`, `resumed`; `status()` gives the waiting count, the IDs in flight, next run time, last result and time, pause reason and batch size. The minimal Home of S09 counts stuck records under "need attention".
12. **Minimum app version** is never read by the engine: sending works on any build.
13. **Tier 1 additions** in `tools/fault-injection/`: the named tests below; one new test-only fault switch, `item_try_later` (`record_ids`, `reason`), on S09's route; the seeded action generator `generator/` (save, change, discard change, sync, a fault, kill, restart, clock jump), which S18's property test also uses.
14. **Tier 2 flows** on the emulator, nightly: `kill-during-save`, `kill-during-request`, `kill-during-receipt-write` (100 each), `clock-jump`, `storage-full-on-receipt`, `newer-schema`, `migration-failure`, `shared-phone`.
15. **Failure-table list** `tools/fault-injection/failure-table.yaml`: one entry per row of the Part 8 failure table (15 rows, each with its plan wording) naming its tests or the stage that owns it; `tools/checks/failure-table` fails CI when a row has neither, or a named test is missing from or failing in the run's report. S17 completes the list.
16. **Fixtures**: the recorder keeps this build's batch requests (gzip, sizes 1 to 20, credential, shared phone) in `server/tests/fixtures/requests/phase-2-sync/`; S09's replay job runs them on every change.
17. **Move-table check** `tools/checks/move-table`: parses the allowed-moves table of sync-protocol section 3 and compares it with the data in `moves.ts`; any difference fails CI.
18. **Documents.**

## Files and modules

- `apps/mobile/src/services/record-store/` (`moves.ts`, `change.ts`, tests); `apps/mobile/src/services/sync/` (`engine.ts`, `scheduler.ts`, `batching.ts`, `other-members.ts`, `events.ts`, `adapters/`, tests).
- `tools/fault-injection/` (`suite/`, `generator/`, `failure-table.yaml`), `tools/checks/failure-table`, `tools/checks/move-table`, `server/app/modules/sync/faults.py` (one switch), `server/tests/fixtures/requests/phase-2-sync/`; Maestro flows above; `.github/workflows/ci.yml` (jobs `failure-table`, `move-table`, nightly `sync-faults-tier2`).

## Database changes

**Server.** None.

**Phone.** No table or column change; the phone schema version is unchanged. `sync_attempt.next_attempt_at` (S09) comes into use. New `phone_status` keys: `batch_size`, `wait_step`, `next_run_at`, `sync_paused`, `last_run_result`, `last_run_at`, `app_left_at`, `last_checkin_at`, `sending_on_credential`.

## API changes

None. `POST /v1/sync/batch` (S08) is called with gzip bodies and batches of 1 to 20; its contract and the OpenAPI snapshot are unchanged. The test-only fault route of S09 gains the switch `item_try_later`; it stays out of the snapshot and off live.

## UI and UX

No new screen. The engine is reached from S09's minimal Home (Sync now and its status line, which gains "Check the phone's date"; PA-51). Sync details, Record view and the Change button are S18's.

## Security and privacy

- Enforce: no move without its evidence; no record marked sent on a reply alone; every revision kept; a change refused while Sending or later; the credential used only as security section 4 says.
- Another member's records are opened only to send them; their content never reaches a screen, a log, a read model or an event.
- Never log or record: tokens, credentials, record bytes, answers, names. Events and logs carry record IDs, codes, counts and milliseconds.
- Fault switches, the generator and fixtures stay off live and hold synthetic data only.

## Tests

Unit (Jest): each of the 14 allowed moves (13 state pairs and the creation of a draft); each of the 36 state pairs not in the table, refused; each server-driven move given unsigned or wrong evidence, refused; scheduler waits and offsets on a fake clock; batch-size steps; stuck counting; gzip round trip; pause and resume; the engine and store import nothing from React Native.

Tier 1 (`tools/fault-injection/suite/`, compose stack; fixtures `phase1-households-20`, `queue-500`, seeded):

| Named test | Expected |
| --- | --- |
| `edit-after-lost-receipt` | Reply lost after commit; change; send: Received at revision 1 with `change_not_sent`; revision 2 kept; nothing more sent for it in 3 runs |
| `change-while-sending` | Change waits until the attempt ends; after a receipt it is refused |
| `revisions-kept` | Revised 3 times before sending: the server gets revision 3 only; all 3 revisions stay on the phone |
| `retry-schedule` | Server down: runs at 30, 120, 600, 3,600, 3,600 s, each within its offset |
| `return-spread` | 1,000 simulated phones, server back after 30 min: no 1-second window holds over 10 percent of first returns |
| `sync-now-and-network-change` | Each runs at once and resets the wait |
| `stuck-after-five` | One record refused 5 runs while 19 succeed: flagged, retried hourly, cleared by a success, never dropped |
| `busy-is-the-server` (PA-51) | 6 runs answered `try_later(busy)` with `retry_after_seconds` 90 for 1 of 20 records, then for whole requests: each record is asked for once a run, 0 failures counted against any record, 0 `stuck`, no run starts inside the 90 s, and all 20 arrive when the server recovers |
| `timeout-halves-batch` | Delay over 30 s: 20, 10, 5, 2, 1; after successes back to 20 |
| `gzip-batch` | The same receipts as an uncompressed batch |
| `expired-sends-on-credential` | An expired session, a switched-off member and a locked owner: the batch goes again at once on the credential and is held; saves continue; nothing pauses; after a sign-in batches use the session again |
| `household-first` | A save with the check-in due: the first request of the run is the batch, the check-in follows; with no moment due, 0 check-ins |
| `checkin-moments` | Open after 2 minutes away, open after 6, Sync now, newer-epoch receipt, push, daily background with nothing waiting, background with the day's check-in done: check-ins at 5 of the 7, 0 requests at the last |
| `single-renewal` | 10 sends at once with a token past its renewal point: 1 renewal request |
| `epoch-ahead-once` | A receipt of a newer epoch: one check-in, one retry; a second such answer counts 1 failed receipt and no third send |
| `server-down-30-minutes` | Saves succeed throughout; all records arrive after, none twice |
| `drop-every-30s` | 500 records over a connection cut every 30 s: 500 on the server, none twice |
| `below-minimum-sends` | A build below the minimum for collection sends all it holds |
| `shared-phone` | A saves 5 and signs out; B signs in: B sees 0 of A's records; A's 5 arrive held `no_live_sign_in` |
| `kept-file-reopens` (PA-47) | A kept file with 20 unsent records opens again beside a current file with 5: the current file's 5 go first, then the 20; 25 on the server, none twice; a second run sends nothing. With one record's stored bytes damaged: 19 go, that one stays in the file and is never sent |
| `kept-file-closed` (PA-47) | A kept file that still will not open: its checksum is unchanged, 0 sends from it, and the current file's records go as usual |
| `change-form-open` | A record with a change draft open is not sent in that run |
| `background-task` | The task defined under the registered name, invoked with no screen mounted and 20 records waiting: exactly 1 run starts (1 `run_started` event) and 20 of 20 records arrive; a second invocation while that run is active starts 0 runs |
| `random-faults-edits` | Property test, 500 seeded runs of up to 200 actions: no saved revision lost, no record stored twice, every Received record's server hash equals a retained revision, every flag consistent |

Tier 2 (emulator, nightly; simulator for the kill flows): kills during Save, request and receipt write, 100 each; clock back one day, back 3 years (the server's certificate is then not yet valid) and forward 30 days mid-queue; storage full while receipts are written (records stay Saved, sent later); a newer schema (nothing written or sent); a failed migration (the copy is restored, then sending works). Replay of the Phase 1 and Phase 2 fixtures. `move-table` and `failure-table` checks.

## Failure scenarios

| What goes wrong | What must happen |
| --- | --- |
| A receipt is lost and the member edits | Received at the held revision, `change_not_sent`, the edit kept on the phone |
| One record fails every time | `stuck` after 5, retried hourly, shown as needing attention, never dropped |
| The server is down for hours | Collection goes on; waits lengthen to hourly; offsets spread the return |
| The link is very slow | Timeouts halve the batch down to 1 record; it grows back |
| The sign-in expires mid-queue | The batch goes again on the upload credential and is held until the member signs in again; collection goes on (PA-34) |
| The app is killed or the battery dies mid-run | Sending is never on disk; every record without a stored receipt is Saved at the next start |
| The phone clock jumps | Waits run on elapsed time; nothing is sent twice or lost |
| The phone's date is so wrong that the certificate looks out of date | "Check the phone's date"; collection goes on; the records go when the date is right (PA-51) |
| The server is busy | The run stops and waits as long as the server asks; no record is marked `stuck` for it (PA-51) |
| A receipt cannot be written (phone full) | The record stays Saved and goes again |
| A file cannot be opened, the member's own or another's | It is skipped and left untouched; every other file is sent (PA-47) |
| A kept file opens again | Its hashes are verified and its unsent records are sent; a house entered again in the meantime is found by duplicate review (S37) |

## Acceptance criteria

- [A] Each of the 14 allowed moves (13 state pairs and the creation of a draft) passes its unit test and each of the 36 other state pairs is refused, as is each server-driven move given unsigned evidence apart from the two exceptions of sync-protocol section 3 (Held to Received; the trim time of a Secured record); `move-table` finds 0 differences from sync-protocol section 3.
- [A] `edit-after-lost-receipt` ends Received at revision 1 with `change_not_sent` and 2 revisions on the phone, and 0 further sends for that record in 3 runs.
- [A] `random-faults-edits` passes 500 of 500 seeded runs: 0 revisions lost, 0 records stored twice, 0 hash differences.
- [A] With the server down, runs fall at 30, 120, 600 and 3,600 seconds, each within plus one fifth; Sync now and a network change each start a run at once (fake clock).
- [A] Of 1,000 simulated phones, no 1-second window holds more than 10 percent of first returns after a 30-minute outage.
- [A] `stuck-after-five` flags the record after exactly 5 failures, retries it hourly 3 times, clears it on success, and the record is never removed.
- [A] Timeouts reduce the batch to 10, 5, 2 and 1 in turn, and 4 successes bring it back to 20; a gzip batch gives byte-identical receipts to an uncompressed one.
- [A] 500 records over a connection cut every 30 seconds all arrive, 0 twice; with the server stopped 30 minutes, 20 Saves succeed during the outage.
- [A] A build below the minimum version for collection sends 20 of 20 waiting records.
- [A] `shared-phone`: the second member's store lists 0 records of the first; the first member's 5 records arrive held `no_live_sign_in`; 0 of their names appear in logs or events.
- [A] Tier 2: 100 of 100 kills during Save, during a request and during the receipt write leave 0 records lost and 0 doubled.
- [A] Clock back 1 day, back 3 years and forward 30 days, storage full at the receipt write, a newer schema and a failed migration each end with 0 records lost (the newer schema: 0 writes, 0 sends); with the clock 3 years back the result code is `certificate_date`, the line "Check the phone's date" shows, 0 pin failures are recorded, and after the date is corrected every record arrives (PA-51).
- [A] `failure-table` finds, for each of the 15 rows of the Part 8 failure table, a passing named test or an owning stage; the sending rows (network drop, same batch twice, server down, reply lost, phone restart, wrong clock) each name a passing test of this stage or S09.
- [A] Phase 1 and Phase 2 request fixtures replay against the current server with 0 failures.
- [A] The record store and engine import nothing from React Native, and no code outside `applyMove` writes `record.state` (lint, 0 hits).
- [A] `background-task`: invoking the registered background task headless (no screen mounted, 20 records waiting) starts exactly 1 sync run, which sends 20 of 20 waiting records, and a second invocation while that run is active starts 0 runs.
- [A] `household-first`: in 20 of 20 runs with records waiting, the first request is a batch (a due renewal aside) and the check-in, when due, follows the batches; `checkin-moments` checks in at exactly 5 of its 7 events and makes 0 requests at the seventh (PA-33).
- [A] `expired-sends-on-credential`: with an expired session, a switched-off member and a locked owner (`frozen`), 20 of 20 waiting records arrive held each time and 0 runs pause for a sign-in (PA-34, PA-45).
- [A] `single-renewal`: 10 concurrent sends past the renewal point make exactly 1 renewal request; `epoch-ahead-once` makes 1 check-in and 1 retry, then counts 1 failed receipt (PA-33, PA-34).
- [A] `kept-file-reopens`: a kept file that opens again has 20 of 20 record hashes verified and its 20 unsent records sent once each after the current file's 5, in 2 batch requests and no other kind of request; a record whose hash fails is sent 0 times and stays in the file; `kept-file-closed`: a file that will not open has 0 sends and the same checksum, and the current file sends 5 of 5 (PA-47).
- [A] `busy-is-the-server`: over 6 busy runs every record is asked for at most once a run, 0 failures are counted against a record, 0 records are `stuck`, and no try starts before the server's `retry_after_seconds` has passed; then 20 of 20 arrive (PA-51).

## Completion conditions

- `moves.ts`, the unit tests and sync-protocol section 3 match move for move (the `move-table` check).
- Every named test of S09 still passes unchanged; no receipt check was weakened.
- The failure-table list is committed, with S17's rows named as owned by S17.

## Documentation updates

- `.claude/rules/offline-sync.md`: `applyMove` as the one state writer; the stuck rule; waits on elapsed time; other members' records go on their credential; a re-opened file goes through the same sender. `.claude/rules/tests-ci.md`: the tier 2 nightly job, `failure-table`, `move-table`, the generator.
- [sync-protocol.md](../architecture/sync-protocol.md) section 13: where each test lives (an engineering default, recorded in Progress notes; no rule changes). ADR-0028: `fflate`. ADR-0020: the evidence kinds under "What follows from it".
- `docs/data-dictionary.md`: the new `phone_status` keys. `docs/FIELD-VERIFICATION.md`: none new (tier 3 rows are S21's).

## Handoff

- **S17** fills `afterBatches` with the check-in, makes the secured, trimmed, released and resend moves through `applyMove` with its verified evidence, and completes `failure-table.yaml`.
- **S18** builds Sync details and My entries on `status()` and the events, opens `openChangeDraft` from Record view and uses the generator. **S19** plans reminders from `last_run_at`. **S20** keeps practice out of the engine.
- **S21** runs the suites at the phase gate and sends its soak through this engine. **S26** words the session answers on the phone. **S41** calls `onPush()` from its push handler. **S30** reads the run result codes. **S38** turns `change_not_sent` into a pre-filled correction request.
- Stand-ins left in place: none of this stage's own; the CI receipt keys and the compose stack remain S08's and S09's.

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D12 | Default adopted: a switched-off member's or another member's waiting records are sent and held for review |
| D14 | Input with stand-in: the compose stack stands in for a reachable test server until G1 |
| OQ-18 | Default adopted: a record is held only for the member's or phone's state, never its content |
| OQ-28 | Answered with option B (PA-47): this stage also sends from a kept file that opens again |

## Master plan sections implemented

- Part 8: "How sending works" (identity, batches, partial failure, sent twice, retry, triggers, background, sign-in expired, old versions); "Changes and conflicts" (a change before sync makes a new revision; nobody edits after sync); failure cases: network drops, same batch twice, server down, reply lost, phone restarts, wrong clock (waits), member switched off (sending side).
- Part 11: the sync engine with a written state machine. Part 16: test 4. Part 3: SY3, SY4, SY6, SY8.
- Part 18, Stage 2: "The full sync engine: batches, retries"; Tests: "The full sync failure suite" (engine part).

## Progress notes

- [ ] 1 `applyMove`
- [ ] 2 Change of a saved record
- [ ] 3 In-flight registry
- [ ] 4 Run loop
- [ ] 5 Answers
- [ ] 6 Scheduler
- [ ] 7 Stuck flag
- [ ] 8 Timeout, batch size, gzip
- [ ] 9 Other members and re-opened files on this phone
- [ ] 10 Triggers
- [ ] 11 Events and status
- [ ] 12 Minimum version never stops sending
- [ ] 13 Tier 1 additions and generator
- [ ] 14 Tier 2 flows
- [ ] 15 Failure-table list and check
- [ ] 16 Fixtures
- [ ] 17 Move-table check
- [ ] 18 Documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-22: sign-off review (PA-51): busy answers never count against a record; certificate-date error named.
- 2026-12-22: updated for PA-45, PA-47 (owner's decisions of 2026-12-22): sender for re-opened files; `frozen` now means a locked owner. One criterion appended.
- 2026-12-21: updated for PA-33, PA-34 (owner's decisions of 2026-12-21): batches first, check-in moments, renewal, credential sending, quiet background.
