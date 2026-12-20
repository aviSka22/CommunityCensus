# Lead points from step 1 writers (to settle in step 5 / report in step 7)

Round 1:
- S08: alert on repeat only when phone differs, rev lower, or same rev different hash (sync-protocol 4 step 3 literal reading alerts on every repeat; plan Part 8 "same ID, different bytes"). Narrower rule followed.
- S08: try_later(sign_in) per item when record names another member/device: not in sync-protocol.
- S08: already_held answer adds original_answer, hold_reason; held mark not inside signed receipt fields.
- device-upload route class: security.md s6 says upload credential only; S22/S23 say session or credential. Followed S22/S23.
- S24 activity 1 would re-add OTP config rows S05 now creates: S24 must skip existing keys.
- Device code 4 chars (data-model example 3 chars `K7F`).
- Register columns with no owning stage: soft-check flags, "at the family's home" tick (consent time S13, location S15).
- S08 roadmap deps omit S06 (used through order of work).
- S15/S25: onboarding order: screen-map gate order (signed in, app lock, onboarding) vs Part 5/EN4 Profile before PIN. S25 shows Profile then Set PIN; S19's gate must yield at first sign-in. Screen-map note requested.
- S25: member_photo history; replaced photo files kept (no delete) - privacy choice, D15.
- S49: export-release asking route POST /v1/export-releases + screen, always off (409 kind_off) until OQ-23; PA-09 says "never a screen or a route" (for the export itself). Needs confirmation.
- S49: suggest S46 as dependency. data-export s3: audit trail not in package; no reduced profile.
- S49: core columns may not distinguish not asked vs not answered (ADR-0021): exporter reads bytes via projector.
- S39: also needs S37 (dup links); S38 same gap. S40 uses S35, S38, S39 by order of work.
- S39: erasure-list after restore older than record: stores marker-only submission and receipts it (sync-protocol s4 step 2 assumes existing receipt). Needs agreement / amendment.
- S39: undoing a withdrawal not in Part 12 undo list: stays Withdrawn (possible owner question).
- No task-bound read for withdrawal proposals.
- S40: verification call without contact-for-schemes consent: assumed allowed; under D3 for lawyer.

Round 2:
- sync-protocol s3 self-contradiction: Held->Received on unsigned check-in status vs "never any move based on unsigned statement". Followed move table (label only).
- S06 activity 4 already builds the set-aside path (security.md s5/ADR-0024): S06 has in effect chosen one side of the DB key conflict. Must note in OQ.
- Shared phone: S09 says S16 sends other member's records, S19 says S26/S27. Put in S16.
- Wording keys: S45 notice.monitor.* vs notices.<camelCaseKind>.* (S26). Fix S45.
- Frozen member: S23 oracle says frozen records accepted on credential and held; security.md s4 says credential only after switched_off/replaced/lost. S26 follows security.md. S23 oracle mismatch.
- S17: new status value `cleared`; new tables secured_marker, resend_instruction not in data-model s2; OFFSITE_STORE_VERIFIED setting; change_not_sent not trimmed.
- S26: data team member's new phone tells all owners.

Round 3:
- phone_not_seen_days config: S34 lists as own; S28 creates if absent.
- Reading alarm counts per audit entry; S28 list page = one entry for up to 20 records. S41/S28 decide.
- Two routes for a held record: S38 GET /v1/held/{id} and S28 GET /v1/records/{id}?task=held:<id>.
- Bulk cap: S27 refuses past 20 switch-offs per person per 60 min (plan "more than 20 at once").
- Location rule: S15 handoff says two-person publishing; security.md s6 says one data team member location_rule.set. Followed security.md (S56).
- Refusal alarm in S41 (S45 "if no earlier stage").
- Ledger checksum undefined anywhere; S42 defines epoch+head number+head hash, head_hash column on reconciliation_run.
- New tables push_send, member_freeze, extract_download_ticket, extract_freeze, weekly_sheet(_row) not in data-model s2.
- S41/S47 use S30 send_alert (not in deps; order). S47 uses S46.
- S56: Part 7 "tried on a real device" -> [F] row + default one test-group phone reports version. Test group flag stays operator command.

Round 4:
- S55: push title fixed per kind (S41) vs Part 14 "title only" possibly sender title. Followed S41; owner may want amendment.
- S55: adds third Android channel `important`; new table member_alert_preference; every composed send counts as broadcast (3/day, 1 Important).
- S55: "announcement rule signed by senders" people's step, [F], no D/OQ ID.
- S52: S06 criterion line ~201 tests set-aside outcome (DB key conflict) - needs change if owner picks sync-protocol s9.
- S52: outside security test under D14.
- S51: CI smoke 200/s 2 min vs full target 100/s 10 min - unexplained in docs. Large machine stand-in.
- S51: new settings API_PROCESSES, DB_POOL_TIMEOUT_SECONDS; S03 sizing check changes.
- S43: anchor check added to S17 sync.reconcile, 3 columns on reconciliation_run, cause anchor_mismatch on S41 alert, S42 rule. Engineering default needs confirmation (extends S17/S41/S42 files).
- stage-corrections line numbers off by 2 (1525->1527 accepted when).
- tools/fault/ (S44,S45) vs tools/fault-injection/ (S09,S16): naming mismatch.
- S44 monthly drill never runs rebuild; S46 routine calendar should add it.

Traceability builder gaps:
- Part 6 number field with stepper missing (design-system s4; S04).
- Part 8 safeguard "a sync point" (taluk meetings, sangha offices) has no home -> S50 training.
- OQ-27 fallback (wording from census server) built by no stage.
- S57 evidence table vs stage lines: SY1 S09 first (S07), SY8 S53 first, FM3 S56, EN7 S57.
- Part 7 DOB "date picker or number" vs S04 no date picker.
- S54: GET /privacy public route; security.md s6 public examples update. Provisional closing date at G2.
- S57: AN3 automated test added; iCloud exclusion test added.
