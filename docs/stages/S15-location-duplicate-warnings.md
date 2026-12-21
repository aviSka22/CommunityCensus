# S15. Location rule and the duplicate warnings

Phase 2: Complete collection, offline hardened (master plan Stage 2). Template and rules: [README](README.md).

## Status

**PLANNED.** Planned in full; no implementation exists.

## Goal and why it is needed

**Goal.** Every household carries a location reading with its accuracy, or the reason there is none, under a rule (Off, Try or Required) set for the state or per district. The reading is attempted only while a form is open, for up to a minute, and never blocks saving. The phone warns, with both households shown, when a new household's mobile number or head's name matches one it already holds, and, when online, asks the server "already counted?" and shows yes or no with a taluk and a date.

**Why.** Part 7 ("Location"; "Stopping the same family being entered twice") and Part 2 point 12: location must be configurable and must never stop collection in concrete houses or valleys. Two of the four layers against double entry live on the phone. Decisions D10 and D13 (defaults adopted) settle both.

Requirement codes delivered here: CO8, CO9 (the phone and online layers; the server layer is S37), FM4 (rule storage and its delivery; the data team's control arrives in S56).

## Scope

**In scope.**
- The "Why we ask for location" explain-and-ask screen; the system prompt requested once, after it, for use while the app is open only (UX-05).
- The location service: starts at the Place step only when the family is met at their home; "Somewhere else" takes no reading (PA-39). It runs only while a form is on screen, up to 60 seconds of trying, keeps the best reading and its accuracy, stops at Save, on leaving the form or when the app leaves the screen.
- The rule: server table, a reviewed rule file loaded by the technical team (OQ-15), delivery on the forms route of S10, the phone's copy, and the choice of rule by the household's district (D13: Try everywhere by default).
- Required with no reading: the collector picks a reason; the record saves with flag `location_missing`.
- The Location status screen and a location line in the step frame.
- The register keeps the reading or the reason (projector mapping).
- The on-phone duplicate lookup (it supplies S11's `mobile_on_phone` soft check and the head's-name match by comparison key) and the Possible duplicate screen.
- The online "already counted?" route: yes or no with a taluk and a date only; 40 a day per member; every check and refusal logged.

**Out of scope.**
- The Forms area screen where the data team sets the rule (FM4 control): S56. Setting it is a data-team action in the matrix (security.md section 6, derived rows).
- Comparing a reading against the village picked, and "many households at one exact spot": quality marker, S40.
- Server-side duplicate scoring and review: S37. Door slips and stickers: people's matter (D10), no engineering.
- Moving the rule fetch into the check-in: S17. Practice mode's no-op online helper: S20. Adding Possible duplicate to the screenshot-protected list: S19 (it is on S19's list).
- The record view a match could open: S18.

## Dependencies and inputs

**Earlier stages.**
- [S13](S13-drafts-consent-resume.md): the draft write rule and `draft.position`, the discard dialog that "the same family" opens, the decline and discard transactions this stage extends, Resume.
- [S14](S14-place-lists-pickers.md): the Place step (the district that chooses the rule), the places service for taluk and village names, the `area` table and `area-ids.csv` for rule scopes.

Reached through them, not direct dependencies: S01 (`expo-location` installed), S02 (`config`, audit writer and its keyed-hash helper for numbers, route registry, data dictionary check), S04 (scaffold, step header, stacked record comparison, choice row, banner, dialog), S06 (record store, byte format 1 with its `location` key and flag list, migration runner), S08 (projector), S09 (tier 1 harness, self-check screen), S10 (the forms route and `form_change_seq`), S11 (`comparisonKey`, the soft-check engine with an injected lookup), S12 (flow, step frame, Household questions, Review).

**Inputs and stand-ins.**

| Input | Stand-in until it arrives |
| --- | --- |
| Which districts want Required (committee, D13) | `location-rules.json` with the state set to Try and no district row |
| A native reader for the new wording (OQ-16) | Session-written Kannada, marked awaiting review |
| A physical phone outdoors and indoors | The CI emulator's mock location; the [F] rows wait (S21 C30) |
| Hosted test environment (D14) | The local production-like stack of S03 |

## Read first

- [sync-protocol.md](../architecture/sync-protocol.md) sections 2 (bytes: location and flags), 4 (reference data), 7 (quality flags never hold). [data-model.md](../architecture/data-model.md) sections 2, 3, 7 and 8.
- [security.md](../architecture/security.md) sections 6 (derived row: set the location rule), 9 (audit; numbers as keyed hashes; nothing personal in a URL), 10 ("already counted" 40 a day).
- [screen-map.md](../architecture/screen-map.md): Entry and Collection. [design-system.md](../architecture/design-system.md) sections 4, 5, 7, 9 and 10.
- [ADR-0014](../decisions/0014-versioned-forms-bounded-builder.md), [ADR-0021](../decisions/0021-record-bytes-hashing-identifiers-and-household-reference.md), [ADR-0037](../decisions/0037-collection-flow-clarifications.md).
- `.claude/rules/forms-collection.md` (Location), `privacy-and-data.md`, `mobile-app.md`, `server-api.md`, `database.md`, `ui-i18n.md`.
- Master plan Part 7 (location; the four layers), Part 2 point 12, Part 10 (register columns), decisions 10 and 13.

## Implementation activities

1. **Server migration:** `location_rule`, `already_counted_check`, their triggers and indexes, the two `household` columns below, two `config` rows; data dictionary in the same commit.
2. **Rule file and commands.** `data/reference/forms/location-rules.json` (format 1: `state` rule; `districts[]` of `area_id`, `name_en`, `rule`). `forms location-rules check` (every area is the state row or a district of `area-ids.csv`; rule is `off`, `try` or `required`) and `apply` (writes only changed scopes, each with a number from `form_change_seq` under S10's advisory lock, one audit entry `form.location_rule_changed` per scope). `load-base` seeds the state row as Try when the table is empty.
3. **Forms route answer.** `GET /v1/reference/forms` gains `location_rules`; OpenAPI snapshot and interface tests updated.
4. **Projector mapping** (`server/app/modules/sync/`): the reading's time to `location_at`, or the reason to `location_reason`. S08's mapping covers the point (SRID 4326, from microdegrees), `location_accuracy`, and the flag list, `location_missing` included, as `flags`. Tier 1 harness proof.
5. **"Already counted" route** in `server/app/modules/quality/already_counted/`: registry entry, OpenAPI, limit, log, audit, interface tests.
6. **Phone migration** through the S06 runner: `location_rule`, `household_key`, the `draft` columns; backfill `household_key` from the latest revision of every record and from open drafts.
7. **Rule on the phone.** Apply `location_rules` in the same transaction as the forms page. `ruleFor(place)`: the district's row, else the state row, else Try. The rule is fixed in the draft when the Place step is confirmed.
8. **Location service** (`services/location/`, no React Native imports in its logic; the platform call behind an interface): `start(draftId)`, `stop()`, `retry()`; not started when the draft's `at_home` is `no`, and stopped if the answer is changed to `no` (PA-39); foreground "while in use" only; stops early at 20 m accuracy or better (engineering default); writes the best reading to the draft through the S13 write rule.
9. **Why we ask for location** screen and the once-only prompt, shown before the first form unless every rule held is Off.
10. **Location line and Location status screen**; the Required reason sheet before Save; byte values and the `location_missing` flag.
11. **Duplicate lookup.** `household_key` kept in the same transactions as draft writes, Save, discard and decline. `phoneMatches(draft)` returns other households with the same mobile, or the same head's-name comparison key, excluding the same record ID. It is the injected lookup of S11.
12. **Online check helper.** Called when a valid ten-digit mobile field is left, with network, not past today's limit; 3-second timeout; answer kept in the draft; skipped silently on any failure. Exposed as the online duplicate helper that S20's collection context will hold.
13. **Possible duplicate screen**, opened on Next from Household questions and before Save when there is a match or an online yes.
14. **Tests, three location flows, wording, documents.**

## Files and modules

- `data/reference/forms/location-rules.json`, `README.md` (the rule file section).
- `server/app/modules/forms/` (`location_rules.py`, `cli.py`, route answer). `server/app/modules/quality/already_counted/` (`service.py`, `routes.py`). `server/app/modules/sync/` (projector mapping). `server/migrations/`. `server/tests/forms/`, `server/tests/quality/`, `server/tests/sync/`.
- `apps/mobile/src/services/location/` (`service.ts`, `rule.ts`, `platform.ts`, tests). `apps/mobile/src/services/duplicates/` (`household-key.ts`, `phone-matches.ts`, `online-check.ts`, tests). `apps/mobile/src/storage/migrations/`. `apps/mobile/src/network/` (one call).
- `apps/mobile/src/screens/entry/why-location`, `apps/mobile/src/screens/collection/` (`location-status`, `possible-duplicate`, frame line). `apps/mobile/src/i18n/en.json`, `kn.json`. `app.config` permission strings (Android fine and coarse location; iPhone "when in use" text). Maestro flows `location-off`, `location-try`, `location-required`, `location-refused`, `duplicate-on-phone`, `already-counted`.

## Database changes

**Server.** Neither new table allows a delete or an update of a fixed column; tests try with the application login.

| Table | Columns | Rules |
| --- | --- | --- |
| `location_rule` | `id` uuid, primary key; `area_id` uuid, references `area` (the state row or a district); `rule` text: `off`, `try`, `required`; `status` text: `active` or `replaced`; `change_seq` bigint from `form_change_seq`; `source_hash` text (SHA-256 of the rule file); `set_by` text (actor, as the audit names one); `set_at` timestamp with zone | Only `status` may change, once, `active` to `replaced`: UPDATE granted on `status` only. Partial unique index on `area_id` where `status = 'active'`. Index on `change_seq`. History is kept for the whole census. |
| `already_counted_check` | `id` uuid, primary key (the phone's check ID: the repeat key); `member_id` uuid; `device_id` uuid; `checked_at` timestamp with zone; `number_hash` text (keyed hash; never the number); `counted` boolean | Append-only for the application login. Index (`member_id`, `checked_at`). The retention role of S02 may delete rows older than 7 days, and no other role may (PA-35). |

- `household` (adds): `location_reason` text, null; `location_at` timestamp with zone, null. `location` and `location_accuracy` exist from S02, and `flags` from S08.
- `config`: `already_counted_daily_limit` 40 (security.md section 10); `location_try_seconds` 60.

**Phone**, in the member's database, through the S06 runner (phone schema version plus one). Additive only.

| Table | Columns | Rules |
| --- | --- | --- |
| `location_rule` | `area_id` text, primary key; `rule` text; `change_seq` integer | Replaced only by a fetched page, in its transaction |
| `household_key` | `record_id` text, primary key; `kind` text: `draft` or `record`; `mobile` text, null; `head_key` text, null; `village_id` text; `head_name` text; `saved_at` text | Index on `mobile`; index on `head_key`. Holds no answer beyond what the warning shows. S17's trim sets `mobile` to null and keeps the name, as the trimmed stub does. |
| `draft` (S06, S13) | Added: `location` text (JSON: rule, best reading or state); `online_check` text (JSON: number checked, answer, taluk, date, day) | Written by the S13 write rule |

`phone_status` gains the key `already_counted_stop_day` (the Indian date on which the limit was reached). Bytes: `location` holds the reading in whole microdegrees and metres, or a reason: `rule_off`, `no_reading`, `permission_refused` (Try), or under Required the collector's choice of `no_signal_indoors`, `permission_refused`, `entered_later`; or, under any rule, `met_elsewhere` when the family was met somewhere else (PA-39; engineering default code). `met_elsewhere` never raises `location_missing`. `flags` may gain `location_missing`. No change to byte format 1.

## API changes

**`GET /v1/reference/forms`** (S10, route class `member`). The answer gains `location_rules[]`: `area_id`, `rule`, `change_seq`, for active rows with `change_seq` above `since` (all active rows when `since` is 0). The marker covers form and rule changes alike. No new error.

**`POST /v1/households/already-counted`**. Route class `member` (S23 maps it to `household.enrol`). The number is in the body, never the path or query.
- Request: `check_id` (uuid, the repeat key: a repeat returns the stored answer and does not count again); `mobile` (ten digits).
- Answer: `counted` (boolean); when true only `taluk_id`, `taluk_name_kn`, `taluk_name_en`, `date` (collection date of the earliest matching household, Indian date); always `checks_left`. Matching: households with that mobile and status Active or Held. Never a name, reference, collector, village or status.
- Errors: 400 `bad_number`; 429 `limit_reached` (the 41st check of an Indian day; logged as a refusal; not counted); the session codes of S05; 503 `try_later`.
- Audit: `household.already_counted_checked` (subject: the check ID; detail: `counted`), or `household.already_counted_refused`. Neither holds the number.

## UI and UX

| Screen (screen map name) | Entry | Loading | Empty | Offline | Error | Success |
| --- | --- | --- | --- | --- | --- | --- |
| Why we ask for location | Before the first form | Not applicable | Not applicable | Works | Not applicable | Continue opens the system prompt once |
| Location status | The location line, any step; before Save under Required | "Looking for your location" with seconds left | Rule Off: "Location is not taken here." Met somewhere else: "Location is not taken when you meet a family away from home." | Works (location needs no network) | "Could not read the location. The family's answers are safe." with Try again | Tick and "Found, within {n} metres" |
| Possible duplicate | Next on Household questions; Save on Review | Shape of two records | Not shown when nothing matches | Works for phone matches; the online part is simply absent | "Could not check this phone's families. The answers are safe." with Continue | Both households shown; two choices |

- **Why we ask for location.** Three short lines, Kannada first: why (to check that families are counted in the right village); when (only while a form is open, never between households); that saving never needs it. Continue. If the member refuses, collection carries on.
- **Location line** in the step frame: an icon and one word: Looking, Found, Not found, Off, Not allowed. Tap opens Location status, which shows the rule for this place, the state, the accuracy (never the coordinates), Try again (another 60 seconds), and "Open phone settings" when permission is refused.
- **Required with no reading** at Save: Location status as a sheet: "No location was found. Choose why." Three choice rows, nothing selected in advance; then Save goes on. The record is flagged; saving is never blocked.
- **Possible duplicate.** Heading "This family may already be counted". The stacked record comparison: this household above; below it each match on this phone (up to 3): head's name, mobile, village, reference or "Draft", date. An online yes adds one line: "This mobile number is already on a household counted in {taluk} on {date}." Main button "Not the same family, continue" (passes the soft check; `mobile_on_phone` is flagged as S11 says). Secondary "The same family": S13's discard dialog for this form; if the match is a draft, it then offers Resume of that draft; otherwise Home.
- Wording keys added under `location.*` and `duplicate.*`.

## Security and privacy

- The app holds only "while in use" location permission. No background location permission is declared on either platform; no reading is taken outside an open form; a reading is stored only in the draft and the record's bytes, never logged, never in diagnostics.
- The "already counted" answer reveals yes or no, a taluk and a date only: a privacy oracle, capped at 40 a day per member and logged per check. The number is stored only as a keyed hash.
- `household_key` lives in the member's own encrypted database; a second member's database is never searched.
- Possible duplicate shows named records: it is on S19's protected list.
- Rule changes are audited with the actor; the rule file holds no personal data.

## Tests

| What | How | Expected |
| --- | --- | --- |
| Rule tables and file | pytest, application login | Delete and fixed-column updates refused; a bad scope or rule refused by `check`; `apply` twice changes nothing the second time |
| Rule delivery | Interface tests; Maestro `rule-change` | A district changed to Required reaches the phone at the next app open; marker paging covers forms and rules together |
| `ruleFor` | Jest, table of 6 cases | District row, else state, else Try; fixed for an open draft |
| Location service | Jest with a fake platform and clock | Starts at Place, stops at Save, leaving, background and 60 s; best reading kept; early stop at 20 m; no start with rule Off |
| Met somewhere else | Jest and Maestro `location-elsewhere`, rule Required, mock location on | No request to the platform; bytes hold `{"reason": "met_elsewhere"}`; no `location_missing`; no reason sheet |
| Three location flows | Maestro with mock location: `location-off`, `location-try`, `location-required` | Off: `rule_off`, no request made. Try: reading and accuracy in the bytes; with no fix, `no_reading` and no flag. Required, no fix: reason asked, saved, `location_missing` flagged |
| Permission refused | Maestro `location-refused` | Prompt shown once; collection continues; Try stores `permission_refused` |
| No tracking | Built manifest and Info.plist inspection; emulator `dumpsys location` over 5 minutes idle on Home | No background permission; 0 location requests from the app outside a form |
| Projector | Tier 1 harness | Register holds point, accuracy, time, or the reason; flags as sent |
| Phone lookup | Jest; benchmark on 2,000 records | Same mobile and same head key (composed and decomposed Kannada, ZWNJ variant) match; the record's own change draft does not; under 100 ms on the CI emulator |
| Key upkeep | Jest with injected stops | Draft write, Save, discard and decline keep `household_key` in step, atomically |
| Already counted | Interface tests: good, bad number, repeat, 41st call, signed out; a field scan of the answer | Answer has exactly the listed fields; repeat not counted; 41st is `limit_reached`; one audit entry per call |
| Online helper | Jest with fake network | 3-second timeout skips silently; after `limit_reached` no call until the next Indian day |
| Possible duplicate | Maestro `duplicate-on-phone`, `already-counted` | Both households shown; continue flags; "the same family" opens the discard dialog |
| Screenshot matrix | Emulator | Three screens and the sheet in 2 languages, 2 themes, 3 sizes and 200 percent |

Fixtures: `phone-with-200-households` (synthetic, fixed seed, with planted same-mobile and same-name pairs); `server-100k-households` for the route timing.

## Failure scenarios

| What goes wrong | What the system does |
| --- | --- |
| No fix indoors or in a valley | Try saves `no_reading`; Required asks a reason and saves flagged. Saving is never blocked. |
| Permission refused for good | Collection continues; Location status offers the phone's settings |
| The app is killed while looking | The best reading so far is in the draft; on resume a new attempt starts if none was found |
| The rule changes while a form is open | The draft keeps the rule fixed at the Place step |
| No network, slow network or a server error during the check | Skipped silently within 3 seconds; the phone warning still works |
| The daily limit is reached | No further calls that day; nothing is shown to the member |
| A family moved and is entered again elsewhere | The online yes shows the taluk and date; the collector decides; S37 finds it on the server too |
| The rule file names an unknown district | Refused by `check` before anything changes |

## Acceptance criteria

- [A] In `location-off`, `location-try` and `location-required` on the CI emulator (3 of 3), the saved bytes hold exactly what the Tests table says, and every household saves with and without a reading.
- [A] Required with no reading asks for one of the three reasons with none selected, saves, and the record carries `location_missing`; Try with no reading carries no flag.
- [A] The location attempt stops within 1 second of Save, of leaving the form and of 60 seconds of trying; the best (smallest) accuracy is the one stored.
- [A] The built Android manifest declares no background location permission, the iPhone Info.plist has no "always" location key or background location mode, and over 5 idle minutes outside a form the app makes 0 location requests.
- [A] The system location prompt is requested at most once, only after Why we ask for location; with permission refused, 3 households still save.
- [A] Changing one district's rule with `apply` changes behaviour on a phone after one app open, with no app release; the other districts keep theirs.
- [A] With the application login, deletes and fixed-column updates on `location_rule` and `already_counted_check` fail; S02's retention role can delete only `already_counted_check` rows older than 7 days (PA-35).
- [A] A household whose mobile, or head's name by comparison key, matches another on the phone opens Possible duplicate with both shown; 0 false matches against the record's own change draft; the lookup takes under 100 ms over 2,000 records.
- [A] The "already counted" answer contains only `counted`, `taluk_id`, the two taluk names, `date` and `checks_left`; the 41st check in a day returns `limit_reached`; a repeat with the same `check_id` is not counted; every call writes one audit entry and no entry holds the number.
- [A] With the network off or the server slowed past 3 seconds, the online check is skipped and the form moves on within 3 seconds.
- [A] The register row built from a record holds its reading (point, accuracy, time) or its reason, and its flags.
- [A] The route is in the registry as `member` and in the OpenAPI snapshot, with passing tests for good input, bad input and a repeat; the forms route snapshot shows `location_rules`.
- [A] Screen checklist for Why we ask for location, Location status (with the reason sheet) and Possible duplicate: five states; both languages with no hard-coded text; both themes; three text sizes and 200 percent with nothing clipped; every control named for screen readers; every target at least 48 by 48; offline behaviour as the screen map says.
- [F] On a physical phone, outdoors under Try a reading and its accuracy are stored; indoors under Required with location off the reason is asked and the record saves (S21 C30).
- [F] On a physical phone left 30 minutes on Home between households, the phone's location indicator never shows the app.
- [X] The "already counted" check answers within 3 seconds over mobile data against the hosted test environment, by runbook. Proven now on the local production-like stack.
- [A] In `location-elsewhere` (rule Required), a household met somewhere else makes 0 location requests, saves with the reason `met_elsewhere`, shows no reason sheet and carries no `location_missing` flag (PA-39).

## Completion conditions

- S07's fixed `rule_off` value is replaced; no code path reads location outside the location service.
- Every Kannada key added here is marked awaiting review.
- The size of `household_key` with 2,000 records is recorded in Progress notes.

## Documentation updates

- `docs/data-dictionary.md`: `location_rule`, `already_counted_check`, the `household` columns, the phone tables and columns. OpenAPI snapshot: the new route and the forms answer.
- [data-model.md](../architecture/data-model.md) sections 2 and 8: the new server tables (Reference and Operations groups) and phone tables. [screen-map.md](../architecture/screen-map.md): confirm three rows.
- `.claude/rules/forms-collection.md`: the rule file, its commands, `ruleFor`, the reason codes and `location_missing`. `.claude/rules/privacy-and-data.md`: "already counted" answers only yes, taluk, date.
- `data/reference/forms/README.md`. `docs/FIELD-VERIFICATION.md`: the [F] and [X] rows.

## Handoff

- **S16** builds change drafts; they keep `household_key` and the location of their record. **S17** moves the rules into the check-in fetch, and its trim clears `household_key.mobile`. **S18** may open a match's Record view from Possible duplicate.
- **S19** protects Possible duplicate (it is on S19's list). **S20** wraps the online helper and the phone lookup in the collection context, with the no-op for practice. **S21** runs the three location flows and C30.
- **S23** maps both routes. **S37** builds server scoring on the same comparison key. **S40** reads the location columns and `location_missing`. **S45** watches the refusal count. **S56** gives the data team a screen over `location_rule` (FM4) through two-person publishing.
- Stand-ins left in place: Try everywhere until districts ask (D13); rule set by operator command (S56); Kannada awaiting review (G1).

## Open decisions

| ID | Effect on this stage |
| --- | --- |
| D13 | Default adopted: Try everywhere; Required only where a district asks; never blocks saving |
| D10 | Default adopted: the online "already counted" check and the on-phone warning are in the first release; door slips are a people's matter |
| OQ-15 | Default adopted: the technical team sets the rule from a reviewed file until S56 |
| OQ-16 | Input with stand-in: Kannada wording awaits a native reader before G1 |

## Master plan sections implemented

- Part 7: "Location" (all five lines); "Stopping the same family being entered twice" (on the phone; online); the soft check "a mobile number already used on this phone"; step 2 ("the location attempt starts quietly here").
- Part 2 point 12; Part 5: location status, possible duplicate, permissions explained (location). Part 10: register `location`, `location_accuracy`. Part 12: the location rule (data team, FM4 storage).
- Part 3: CO8, CO9, FM4 (part). Part 18, Stage 2: "Location with its rule. The on-phone duplicate warning"; "Off, Try and Required behave as written".

## Progress notes

- [ ] 1 Server migration
- [ ] 2 Rule file and commands
- [ ] 3 Forms route answer
- [ ] 4 Projector mapping
- [ ] 5 "Already counted" route
- [ ] 6 Phone migration and backfill
- [ ] 7 Rule on the phone
- [ ] 8 Location service
- [ ] 9 Why we ask for location
- [ ] 10 Location line, status screen, reason sheet
- [ ] 11 Duplicate lookup
- [ ] 12 Online check helper
- [ ] 13 Possible duplicate screen
- [ ] 14 Tests, flows, wording, documents
- [ ] tests written and run; actual results recorded below
- [ ] each [A] criterion checked and its result recorded
- [ ] [F] and [X] criteria entered in FIELD-VERIFICATION
- [ ] documentation updates done; ROADMAP and PROGRESS updated

Session log (newest first):

- 2026-12-21, planning session, no code: updated for PA-39 (owner's decisions of 2026-12-21): no location reading for a family met somewhere else; reason `met_elsewhere`. One criterion appended.
