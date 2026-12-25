# S16. The full sync engine

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**IMPLEMENTED.** Built 2026-12-24. 21 of 21 [A] criteria pass. It is TESTED with the first run of `phone.yml` that is green with all its jobs.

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

1. **`applyMove`** in `services/record-store/moves.ts`: `applyMove(tx, recordId, to, evidence)`, inside the caller's exclusive transaction, checks the row of section 3 for (current state, `to`) and the evidence kind: `save` (a new revision), `receipt_verified`, `status_verified` (an own-record status from a check-in answer), `marker_verified`, `resend_verified`, `held_verified` and `held_missing` (S17's signed `held` list: trim, or send again). Evidence types are built only by the receipt, marker and resend checks, so an unsigned statement cannot produce one, with one exception: `status_verified` (Held to Received, the member's word only). No move rests on an unsigned time (PA-61). Any other pair throws `move_refused` with both states. Replace every direct write of `record.state` (S06, S09) with this call; a lint rule forbids others.
2. **Change of a saved record** in `services/record-store/change.ts`: `openChangeDraft(recordId)` refuses unless the state is Saved, the record is not in flight and no change draft is open; it writes a `draft` row with `base_rev` = `latest_rev`, answers decoded once from the latest revision. Save on it writes revision `n+1` through S06's Save (the reference is kept). `discardChangeDraft` removes only the draft row; the record and every revision stay. S12's flow opens on the draft unchanged.
3. **In-flight registry**: `engine.isSending(id)` and a `whenSettled(id)` promise, so Change waits for the attempt to end, then re-reads the state.
4. **Run loop** `services/sync/engine.ts`: `run(trigger)` behind a mutex; (a) renew the access token if its elapsed age is past its lifetime less 5 minutes (engineering default), through S05's client, one renewal at a time: callers that arrive meanwhile await the same renewal (PA-34); (b) choose the signed-in member's Saved records, oldest `first_saved_at` first, latest revision each, leaving out records with an open change draft and stuck records before their hourly time; (c) send with S09's sender; (d) apply each answer; (e) go on while records not yet tried in this run wait and the last request was answered; (f) then the member's kept files that opened, then other members' records (activity 9); (g) the `afterBatches` port, a no-op here, which S17 fills with the check-in, called only when a check-in moment is due (activity 10; PA-33); (h) emit events.
5. **Answers** (extending S09): `received`, `held`, `already_held` with a passing receipt move through `applyMove`; a receipt matching an earlier retained revision sets `change_not_sent` and keeps later revisions. `try_later(too_large, hash_mismatch, sign_in)` and a failed receipt check count against that record. **A busy server is not the record's fault** (PA-51): `try_later(busy)`, for one item or for the whole request, counts as a failed request and never against the record; the answers beside it are applied, the run stops, and the next try, whatever its trigger, waits at least the answer's `retry_after_seconds` (30, S08's default, when none is given; engineering default). A record is tried at most once in a run; only the repeats named in this activity (after a renewal, on the credential, after a newer epoch) are part of the same try. A 401 after the one renewal and retry, or `session_expired`, `member_switched_off`, `frozen` (a locked owner, PA-45), `phone_replaced` or `phone_lost`, sends the same batch again at once on the member's upload credential, and later batches go on it until the member signs in again (`auth.onSignedIn`); nothing pauses for a sign-in (PA-34). A receipt whose epoch is newer than the phone's counts against no record at first: the run calls the check-in port, retries that batch once, and counts a second such answer as a failed receipt (PA-33). No reply, a timeout, a 5xx, a partial reply or a refusal of the credential itself fails the whole request and counts against no single record. **A certificate-date error** (the phone's date is wrong) is a failed request with its own result code, `certificate_date`: never a pin failure (S26) and never counted against a record; the status line of S09's Home then says "Check the phone's date" (PA-51).
6. **Scheduler** `services/sync/scheduler.ts` with `Clock` and `Random` ports: after a failed request the next run waits 30, 120, 600, then 3,600 seconds, each plus a random 0 to one fifth of its length; a success resets the step; Sync now and a network change run at once and reset it, except inside a busy server's wait (activity 5). Waits use elapsed time, so a clock change neither fires nor delays them. Timers run only while the app is open.
7. **Stuck flag**: `sync_attempt.consecutive_failures` rises when the request was answered but this record failed, and resets on its success. At 5, `record.stuck` = 1 and `next_attempt_at` = now + 1 hour, renewed after each later failure. It is cleared by a success and never removes the record from the queue.
8. **Timeout, batch size, gzip** `services/sync/batching.ts`: a 30-second abort on each request; the next batch is half the size after a timeout or a 413 `too_large` (20, 10, 5, 2, 1; twenty of the largest households are about 7 MB and the server takes 6, found in S08) and doubles after a success, up to 20 (engineering default for "grows back"). Bodies are gzip by `fflate`, a pure JavaScript library recorded in ADR-0028, with `Content-Encoding: gzip`.
9. **Other members and re-opened files on this phone** `services/sync/other-members.ts`: after the signed-in member's batches, for each member in S06's device index with waiting records and an `upload.<member id>` credential, open that member's file through the key manager in a sending-only context (no screen, no read model, no count beyond the index), send with that member's credential alone, and update the index count. The server holds these records (`no_live_sign_in`). Engineering default: they go at once rather than waiting for that member to sign in again, because a sent record cannot be lost with the phone. A file that cannot be opened is skipped: the engine never writes to, renames or deletes it (S06 alone sets a file aside, when that member next opens the app). **Re-opened files** (PA-47): when S06 has opened a kept file at this start and verified its hashes, the ordinary sender runs on it in the same sending-only context, with the same batches, receipt checks, waits, `stuck` rule and credential as that member's other records. One file at a time, a member's current file first, then the kept files by `file_no` (engineering default). A record whose hash does not verify stays in the file, is not sent and is still counted as waiting. A kept file that has nothing left to send is still never deleted. No new route and no new server table.
10. **Triggers** `services/sync/triggers.ts` with Expo adapters in `services/sync/adapters/`: app opened or brought to the front; a Save; Sync now; network returned or changed type (`expo-network`); a push (`onPush()`, which S41's push handler calls); the background slot (`expo-background-task`, registered once at one fixed minimum interval of 60 minutes, engineering default, one run with a 25-second budget). The background task is defined at module scope under one name, so the phone can start it with no screen mounted (headless). Its handler sends when records wait, checks in when nothing waits and no check-in has run today, and otherwise makes no request; no one is promised background sync (PA-33). A check-in is due on app open or return after 5 minutes away (`app_left_at`), Sync now, a newer-epoch receipt, a push, and that daily background case. A trigger during a run starts no second one, and is not lost (PA-60).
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

- [x] 1 `applyMove`
- [x] 2 Change of a saved record
- [x] 3 In-flight registry
- [x] 4 Run loop
- [x] 5 Answers
- [x] 6 Scheduler
- [x] 7 Stuck flag
- [x] 8 Timeout, batch size, gzip
- [x] 9 Other members and re-opened files on this phone
- [x] 10 Triggers
- [x] 11 Events and status
- [x] 12 Minimum version never stops sending
- [x] 13 Tier 1 additions and generator
- [x] 14 Tier 2 flows
- [x] 15 Failure-table list and check
- [x] 16 Fixtures
- [x] 17 Move-table check
- [x] 18 Documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Results. A<n> counts the [A] criteria from the top. `run <name>` is a named test of `tools/fault-injection/run` (job `sync-faults`): the app's own sign-in, files, store and engine against the real server, on a clock that the test moves. The other commands run in `apps/mobile` with `npx jest`: SE is `src/services/sending`, SY is `src/services/sync`, RS is `src/services/record-store`; there the server is played too, and the receipts are signed and checked with real keys. The run on 681a06b: 5,855 of 5,855 tests of the app, 1,679 of the server, 58 on the container stack, 77 of 77 of the fault harness.

- A1 | pass | 14 of 14 moves made, each with its evidence; the 36 other pairs of states, and a household that comes from nowhere, refused with every kind of evidence (331 tries), and nothing written; evidence about another household, about other bytes or from before the trim time refused too. No move rests on a time that nobody has signed (PA-61). `move-table` finds 0 differences; a missing, a spare and a changed move each make it fail | `RS/moves`; `tools/checks/move-table`; `tools/checks/test_move_table.py` | 681a06b | 51561472951 | 2026-12-24
- A2 | pass | The reply is lost after the server stored it, the household is changed, and the next answer, `already_held`, ends it Received at revision 1 with `change_not_sent`; both revisions are on the phone; 3 more runs make 0 requests | `run edit-after-lost-receipt`; `SE/engine SY/sender` | 681a06b | 51561472951 | 2026-12-24
- A3 | pass | 500 of 500 walks of 20 to 200 steps (38,000 steps, 2,292 ends of the app at any step of its storage, eleven of the server's twelve fault switches, cuts, a full phone, clock jumps, two members): 0 revisions lost, 0 households stored twice, 0 hash differences. At their end 5,195 were received and 2,009 held, 210 with a change that was not sent. In Jest 40 of 40 more walks with 60 acts each | `run random-faults-edits`; `SE/walk` | 681a06b | 51561472951 | 2026-12-24
- A4 | pass | With the server stopped, runs came after 34.4, 136.9, 628.1, 4,222.2 and 4,089.5 seconds: each within its fifth of 30, 120, 600, 3,600 and 3,600. Sync now and another network each start one at once and begin again at 30 s | `run retry-schedule sync-now-and-network-change`; `SY/scheduler SE/waits` | 681a06b | 51561472951 | 2026-12-24
- A5 | pass | Of 1,000 phones that lost the server in one moment for 30 minutes at most 8 (0.8 percent) came back in any one second | `run return-spread`; `SY/scheduler` | 681a06b | 51561472951 | 2026-12-24
- A6 | pass | One household of 20 is refused 8 times (`hash_mismatch`), the 19 others are taken in the first run. Flagged after exactly 5 failures, not after 4; then asked for once an hour, 3 times in vain, and at no time between, whatever asks for a run; taken the fourth time, and the flag is gone. It never left the queue | `run stuck-after-five`; `SE/waits RS/sending` | 681a06b | 51561472951 | 2026-12-24
- A7 | pass | Requests of 20, 10, 5, 2 and 1 with four timeouts, each stored by the server before the phone gave up, then 2, 5, 10 and 20 with four answers. A packed batch and the same one unpacked: 20 of 20 receipts byte for byte the same, whichever came first | `run timeout-halves-batch gzip-batch`; `SY/batching SE/waits src/network/client` | 681a06b | 51561472951 | 2026-12-24
- A8 | pass | 500 of 500 at the server and none twice, over a link of 1,000 bytes a second that is cut every 30 seconds (9 requests were cut, 6 on their way there and 3 before the reply; 10 minutes of the phone's time). With the server stopped for 30 minutes 20 of 20 Saves, and all 20 at the server afterwards | `run drop-every-30s server-down-30-minutes`; `SE/waits` | 681a06b | 51561472951 | 2026-12-24
- A9 | pass | An app that calls itself 0.0.1, build 0, sends 20 of 20. The engine reads no minimum version; the server knows of none before S29 | `run below-minimum-sends` | 681a06b | 51561472951 | 2026-12-24
- A10 | pass | The second member's list holds 0 households of the first; the first one's 5 arrive held `no_live_sign_in` on her credential, after the second one's own; 0 of their IDs, names and numbers in events, status and the phone's log, and 0 of their names and numbers in the server's log | `run shared-phone`; `SE/others` | 681a06b | 51561472951 | 2026-12-24
- A11 | pass | On the newest emulator 100 of 100 kills in each of the three moments: during Save 54 before the record was written, every answer kept, and 46 after it, no half record; while a request was on its way 83 before the server had stored its households and 17 after it, 1,240 households; while the receipts were written with 1 to 19 of 20 kept, 2,460 households. 0 lost, 0 doubled, all sent at the end. On the iPhone's simulator the two kills of the sending, 100 of 100 each, over 100 and 1,740 households, the same. The kills during Save have not run on the simulator. Without a phone, in a process of its own, 100 of 100 during the sending and 100 of 100 over the 254 statements after the reply; in Jest 100 of 100 for each | `tools/phone/form-flows … kill-during-save` (48fa68c, run 51570995313); `tools/phone/sync-flows … kill-during-request kill-during-receipt-write` (jobs `sending` and `ios-simulator (kills)`); `run kill-during-upload kill-during-receipt-write`; `SE/kills` | 478398d | 51636244074 | 2026-12-24
- A12 | pass | On the newest emulator: with the clock set a day back, three years back and thirty days on, while 20 waited and before 20 more were saved, 40 of 40 arrived each time, none twice, and three years back the run ended as `certificate_date`; with no room for one more block 20 stayed without a receipt and went once more, each once at the server; a file of a newer structure was neither written nor sent from in 40 s; a change of the structure that failed was put back, 20 of 20 with their right bytes, and all went. Without a phone: a clock set back a day, back three years or on by thirty days starts no run and delays none, and 10 of 10 arrive, five of them saved by the new time; with the date three years back and no connection the result is `certificate_date`, Home says "Check the date on this phone", and once it is right every household arrives; a full phone at any step of the receipt write leaves them Saved, and they go later; a file of a newer structure is neither opened for its member nor lent, and keeps every byte; a change of the structure that fails puts the copy back, and its households go. There is nothing that could count a failed pin before S26 | `run clock-jump`; `SE/waits SE/progress SE/walk SY/sender src/screens/screens src/storage src/services/local-store`; `tools/phone/sync-flows … clock-jump storage-full-on-receipt newer-schema migration-failure` | 478398d | 51636244074 | 2026-12-24
- A13 | pass | 15 of 15 rows, in the plan's own words, have a test that passed in the same run or a stage; the 28 tests that are named all passed, and the six rows of the sending each name tests of this stage or of S09. A row without either, a test that did not run and one that failed each make the check fail | `tools/checks/failure-table <reports>` (job `failure-table`); `tools/checks/test_failure_table.py` | 681a06b | 51561472951 | 2026-12-24
- A14 | pass | `phase-1`: 9 requests, 23 households, 0 failures. `phase-2-sync`: 16 requests, 46 households, 0 failures; it holds packed batches of 1, 2, 5, 10 and 20, one of them again after a lost reply, on the session, and on the credential of a member whose sign-in is over, of one who was switched off and of one who shares the phone | `tools/fixtures/replay` (job `fixture-replay`) | 681a06b | 51561472951 | 2026-12-24
- A15 | pass | 0 hits; a planted import of a screen, of React Native, and a second writer of `record.state` (also by an alias, in quotes, or in another file of that name) are refused. Three named adapter files of the engine may hear the phone, and nothing else | `npm run lint`; `eslint/boundaries.test.ts eslint/kept-records.test.ts` | 681a06b | 51561472951 | 2026-12-24
- A16 | pass | The function that is registered under the task's name, called with no page mounted and 20 waiting: 1 run, 20 of 20 arrive; a second call during it starts none; where nothing waits 0 requests. On the app's own modules, with a server that is played, because the harness cannot load the phone's task manager. How often a real phone calls it is S21's | `SE/background SY/adapters/background` | 681a06b | 51561472951 | 2026-12-24
- A17 | pass | The households are the first request in 20 of 20 runs, whatever started them, and the check-in follows where it is due (in 12 of the 20). Check-ins at exactly 5 of the 7 events, 0 requests at the seventh. What a check-in asks is S17's: here a port stands for it | `run household-first checkin-moments`; `SE/engine SY/moments` | 681a06b | 51561472951 | 2026-12-24
- A18 | pass | 20 of 20 held each time, for an expired session (`no_live_sign_in`), a member switched off and a locked owner (`member_inactive`): one request on the session, the same batch at once on the credential; 0 pauses; 3 more households go on the credential without another question; after the next sign-in the session is used again | `run expired-sends-on-credential`; `SE/engine` | 681a06b | 51561472951 | 2026-12-24
- A19 | pass | 10 sends at once two minutes before the token ends: 1 renewal, before all of them, and 10 of 10 on the new token. A receipt of a newer ledger: 1 check-in, 1 repeat, then 1 failed receipt and no third request | `run single-renewal epoch-ahead-once`; `SE/engine src/services/auth` | 681a06b | 51561472951 | 2026-12-24
- A20 | pass | A set-aside file with 20 opens again: 25 of 25 at the server in 2 requests and no other of any kind, the 5 of the file in use first, none in a second run. With one household's bytes changed 24 arrive, that one is sent 0 times in 3 runs and goes on waiting in its file. A file that stays closed: the same checksum of each of its files, 0 sends, 5 of 5 of the file in use | `run kept-file-reopens kept-file-closed`; `SE/others` | 681a06b | 51561472951 | 2026-12-24
- A21 | pass | Six busy runs, once for 1 household of 20 and once for all of them: each asked for once a run, 0 failures counted, 0 stuck; the next request came 90.0 to 90.6 seconds after the one before, never inside the 90 that the server asked for, whichever trigger came; then 20 of 20 | `run busy-is-the-server`; `SE/waits` | 681a06b | 51561472951 | 2026-12-24

Every named test of S09 is unchanged and runs on the new engine. Before the join 163 different faults were planted, each alone, in the engine, one run, the waits, the sender and the files that are lent: 161 are caught, 28 of them only by another test than the first that was asked, or after a test was sharpened. One of the other two is what the code says today, and one changes nothing that can be seen.

Engineering choices made here, each open to change:

- **The waits belong to the phone** and not to a member: whoever signs in next goes on with them. The time that a busy server asks for is at most an hour, and its written end is rounded up to a second.
- **Who goes last.** Households for which the server had no time (busy, or no answer in time) go after all others and after the other files in the next run, so twenty that are never taken hold back nobody.
- **A batch** also ends at 4.4 million bytes, below the 6 MB that the server takes unpacked; one household always goes.
- **Other members' files.** Each is looked into once after every start whatever its count says, and the count is written anew. Without that member's credential on the phone the file is not opened. They also go while nobody is signed in, and while the member's own file does not open. A file that has a copy of before a structure change beside it waits for its own member.
- **A set-aside file with an open change** sends that household too, as it was saved: the form of the change stayed in the file, and nobody can end it there any more.
- **A sign-in goes first.** The request ends, the file is closed, and only then is it opened for its member; the same member signing in again keeps the run, on the new session from the next batch on. A run that a sign-in cut off leaves the first wait behind, also where that sign-in comes to nothing.
- **The word that a session is over** is kept for that member until their next sign-in. Home then says "Sign in again to send" for an expired session; the four other words have no text before S26.
- **`certificate_date`** is said where no connection can be made and the phone's clock is more than a day behind the newest time heard from the server. A clock that is ahead cannot be told from a server that is away.
- **The check-in** that a run could not get to stays due; one that failed waits for its next moment. While a household is answered busy every time, there is none.
- **Time limits**: 30 s for a request, also where the phone does not heed that it is called off; 10 s for whatever sending needs from the key store, so that one which never answers holds up neither the sending nor a sign-in.
- **A start in the background** gives no time for the measure of S09, sets no file aside, and asks for neither the form nor the lists; the next start that somebody sees looks again.
- **Names.** `last_sync_at` and `last_sync_result` are `last_run_at` and `last_run_result` now; no other key of the phone changed. The text is `home.sync.check_date` ("Check the date on this phone"), as Home's other lines are named, where the activity says `sync.status.checkDate`.
- **The app's entry** is `apps/mobile/index.ts`: the background task has to be known before any page is.
- **A kept set of requests** is replayed with the state that no request tells of: a session that was over is ended on the server before its request is asked again.

What looking for faults found in this stage's own code: a phone that is full asked a busy server again (the end of the wait was heard only after a write; found by the random walks, seeds 73, 108 and 210); a write of a token that never ended kept the next sign-in out; Home did not count again after a file that was set aside had been sent; a run that a sign-in cut off left no wait behind where that sign-in came to nothing. Each has its test.

Seven tests of S09 went, because the rule that they told has changed; each has its row in `tests/skip-reasons.md` and one in its place. S09's Jest case that an expired session waits for a sign-in is replaced, as its failure table foretold (PA-34).

For later stages: **S17** the check-in is `afterBatches({ memberId, moment, signal })` in `src/services/sending/index.ts`; the moves for its answers wait in `moves.ts`, with branded evidence that its checks must make; its tests go into `failure-table.yaml` in the place of its lines. **S18** `engine.status()`, `engine.subscribe`, `engine.whenSettled(id)` and then `openChangeDraft(id)`; `localStore.others.list()` for the line that only counts. **S26** words for `member_switched_off`, `frozen`, `phone_replaced`, `phone_lost`, and one more reason to pause. **S41** its handler calls `sending.onPush()` and `appOpen.passOver()`. **Native reader (OQ-16)** 3 new texts are unread.

Session log (newest first):

- 2026-12-24, the independent review ended: nothing of severity 1; one finding of severity 2 (c4c04b4) and five of severity 3, all repaired, the last three on de36cbc (run 51632643878, all ten jobs green). Of 33 faults that the last reviewer planted in the engine 12 went unnoticed and have tests now. The walks of the harness could not see a family that was lost inside Save; they can now, and none is lost in 500 walks with 2,300 kills. Known and left as they are, with no byte lost: after a sign-in that breaks off at the key store that member's households wait for the next sign-in of anybody, or the next start; of two members in a row whose files both do not open the first one's wait for the next trigger; in a file that could not be brought to structure 6 a change says `no_reading` for its location.
- 2026-12-24: built in a worktree by two agents one after the other, joined on it, and reviewed by an agent that wrote none of it. Gate on 681a06b.
- 2026-12-22: sign-off review (PA-51): busy answers never count against a record; certificate-date error named.
- 2026-12-22: updated for PA-45, PA-47 (owner's decisions of 2026-12-22): sender for re-opened files; `frozen` now means a locked owner. One criterion appended.
- 2026-12-21: updated for PA-33, PA-34 (owner's decisions of 2026-12-21): batches first, check-in moments, renewal, credential sending, quiet background.
