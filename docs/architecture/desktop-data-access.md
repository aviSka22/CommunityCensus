# Desktop data access: the data's journey, reading, counting and load

How data travels from a phone to a desktop user's screen, what each step guarantees, how the desktop reads and counts without slowing collection, and what must be measured. Exports are in [desktop-exports.md](desktop-exports.md); access rules in [desktop-access-control.md](desktop-access-control.md). Decisions: ADR-0045, ADR-0048.

## 1. The journey of a record, and what protects it at each step

| # | Step | Where the data is | What protects it | Who can see it |
| --- | --- | --- | --- | --- |
| 1 | Draft | The phone's encrypted file | Crash-safe drafts (S13) | The collector |
| 2 | Saved, not yet sent | The phone: immutable revision bytes and their hash | Never deleted or overwritten (rule 1; S06) | The collector |
| 3 | Sending | In flight | Idempotent batch, one transaction per record (S08) | Nobody |
| 4 | **Committed** | `submission`, `ledger_entry`, register and history rows, in one transaction | The ledger number, taken under the head-row lock so numbers commit in order with no gaps (data-model section 3); the hash chain; the signed receipt is sent only after commit | Leaders in the app; the desktop |
| 5 | Status settled | Register status: counted (Active) or not (Held, Duplicate, Withdrawn, Erased) | Changed only by a ledger event with a version row (data-model sections 4 and 5) | As step 4 |
| 6 | Secured | A verified backup holds it; the phone may trim its copy (S17) | The secured marker | As step 4 |
| 7 | **Visible to the desktop** | The same rows, read through the reading login, on the standby where there is one | Only committed rows exist to be read; the desktop shows the ledger number it read up to | Desk users by grant |
| 8 | In an export run | The rows "as of ledger number H" of a run | Fixed H, chunk hashes, the dataset check (desktop-exports sections 3 to 5) | The run's holder |
| 9 | On a computer | The encrypted local dataset | Key split with the server; idle lock; revocation (desktop-application section 5) | The holder, while signed in |
| 10 | Saved out | A CSV, Excel or encrypted package, possibly on a pen drive | Purpose, watermark, server checksum, the export register; nothing technical after it leaves | Whoever holds the file |

**What the desktop never sees.** Steps 1 to 3 exist only on phones. The desktop never reads a phone, a sync queue, an idempotency row, a receipt log as a source of data, or anything not yet committed. Records still waiting on phones appear at most as the area total "as last reported" that phones send at check-in, kept apart from every count (PA-29; S34), never as rows.

**The words the desktop uses** (engineering default, shown in the interface): *on phones, not yet sent* (a reported total only); *received by the server* (committed); *counted* (committed and Active); *in your export* (in a verified run up to ledger number H); *saved to a file*.

## 2. The ledger number is the clock

Every change to a household or person is a ledger event, numbered under one lock, so ledger numbers are a gap-free, commit-ordered clock (data-model section 3; S02). Three facts make it the desktop's reference point (ADR-0045):

1. **Committed and complete up to H.** When a reader sees ledger head H, every entry at or below H is committed and visible. No later commit can appear below H.
2. **Every register change names its household.** Every event that changes a register row has the household's ID as its subject and writes version rows carrying its ledger number: `submission.received` (S08), `household.released` (S17), `household.duplicate_marked` and `household.duplicate_reversed` (S37), `household.returned` and `household.corrected` (S38), `household.withdrawn` and `household.erased` (S39). This invariant is a rule from now on (`.claude/rules/database.md`) and is tested in S48.
3. **State as of H.** The state of a household or person "as of H" is its version row with the highest ledger number at or below H (S08's `household_version` and `person_version`). History is never changed except by erasure, which blanks it (S39). So any answer computed "as of H" is repeatable without holding a database transaction open.

Derived columns that are filled outside an event (`name_key`, `out_of_area`, `form_seconds`) are not part of a version and are never exported (desktop-exports section 2).

A restore raises the ledger epoch (sync-protocol section 10). The desktop treats every ledger number as the pair (epoch, number); a change of epoch makes the next export of every series a full one (desktop-exports section 7).

## 3. Reading records

- **Lists** are offered at taluk level and below (engineering default, S61); they come a page at a time, by keyset on (area, household ID) or (receipt ledger number), never by offset. A page is at most 200 households. The area limit is inside the query (security.md section 6).
- **A record opened** shows the household, its people and its versions. Opening a named record is audited (`record.read_named`), as Part 22 requires; a list page is audited once per page with the IDs it returned.
- **Search** terms travel in a request body, never a URL. Search by name uses the name key of S37; by mobile number, the exact index; by household reference, exact; by village, the area index. Results are pages of 50. Search by mobile number (settled 2026-12-21) needs the `records` right, matches every household in the caller's areas whatever its contact consent, shows only the last four digits and only for households that agreed to contact, and every search is audited.
- **Times** shown on the desktop are the server's; the computer's clock decides nothing but the idle lock. List cursors carry the ledger epoch, so a restore restarts a list instead of mixing two histories.

## 4. Counting and statistics

The filter dimensions the data already supports (data-model; S06 code lists). Nothing is added to the phone form for the desktop (PA-42):

| Level | Dimensions |
| --- | --- |
| Place | District, taluk, hobli, village or ward; assembly and Lok Sabha constituency once linked (A08 work in S67) |
| Household | Sub-community, ration card type (Antyodaya, BPL, APL, none, not said), income band, land band, house ownership, house type, contact consent, status, collection date, collector, form version, met at home or elsewhere |
| Person | Gender, age band (five-year bands from birth date or stated age, S48), relation, marital status, education (and its analysis group), studying and class, main work, where they live now (here, elsewhere in Karnataka, outside Karnataka) |
| Added questions | Any question the data team added, by its code, from `added_answers` with no new column (S48, Q21) |

Location is always the household's own place: district, taluk, hobli, village. "Educated or not", income groups and regions (several districts counted together) are analysis groups over these codes, kept in the desktop's own file `data/reference/reports/analysis-groups.json`, never in the phone form and never as new columns ([desktop-exports.md](desktop-exports.md) section 2; PA-42; ADR-0045).

**How a question is answered** (engineering default, proven in S48 and S63):

1. If every filter and grouping dimension is in one summary table (S48: household summary; person summary; collector summary), the answer comes from it. These cover most dashboards and maps.
2. Otherwise the register is queried with the filters as indexed conditions: the area columns first, then the coded columns. Household and person dimensions combined (for example Shivamogga, a taluk, men, BPL households, one education group) are one join of `person` to `household` inside one district or taluk.
3. Answers carry the ledger number and time they reflect, and are cached in memory in the desk process for 10 minutes against (query, caller's areas and rights, groups version, source mark), engineering default. A summary answer's mark is the summaries' refresh mark; a register answer is kept for its 10 minutes while collection goes on and states the ledger number it read (a key on the ledger head, which moves every second during collection, would never be reused). Saving a table or a PDF reuses the cached answer.
4. Below taluk level, a cell under 5 is hidden for people without the records right (Part 22; [desktop-access-control.md](desktop-access-control.md) section 4).
5. Percentages are of the filtered total, and every table shows its denominator and what "not said", "not asked" and "unknown" mean. "Not asked" and "not answered" stay distinct (ADR-0021).
6. **Summaries are refreshed only while the desktop is used** (S63; engineering default). The worker's `reports.refresh` walks the ledger from its marker and recomputes only the touched (hobli or taluk, day) cells, at most 5,000 a run, and only within 24 hours of a statistics, map, chart or freshness request; otherwise each 10-minute run reads one row and stops. When summaries are more than 60 minutes behind, a question within one district is answered from the register; a wider one from the summaries, with their time.

A flattened analysis table, a materialised view or a column store is **not** added now. It is considered in S63 only if the measured statewide crosses (Q31 to Q34, defined and measured in S63) miss their limit, and only as a table the worker fills from the register, like the summaries.

## 5. Keeping collection fast while the desktop works (ADR-0048)

The danger is a desk query or export taking database time, connections or worker time that sync needs. Five measures, all additive, introduced in S58:

| Measure | What it does |
| --- | --- |
| A reading login, `census_reader` | SELECT only on the tables the desktop reads; column grants leave out `submission.payload`. Column grants cannot hide keys inside the JSON of version rows, so a field allow-list in the reports module decides every field that leaves the server, and tests check that no coordinate, note or flag leaves; a statement timeout of 20 seconds and an idle-transaction timeout of 30 seconds, set on the login |
| A separate desk process | The same server image run in a fourth mode, `desk`, beside `api`, `worker` and `migrate` (PA-16), on its own host name, with its own small connection pool. Only routes declared `client: desk` are mounted in it; the phone API mounts none of them. A desk surge can exhaust only the desk process. It writes with its own login, `census_desk`, which can write desk tables (its own sessions and grant confirmations included) and audit, but holds no grant on any record table or on the phone's `session`, `otp_code` and approvals tables (S58; proved in S70). What needs a household's area is therefore read through `census_reader`, after the replay check. Its two grants on shared tables: queue a worker job (S61, owner alerts) and read four columns of the audit trail (S69, the renewal check). |
| The standby, where the host gives one | The desk process reads the readable standby; it writes (grants, export runs, audit) to the primary through a second, tiny pool. Before serving an export chunk it checks the standby has replayed at least to the run's H. |
| Limits | At most 4 heavy statistics queries and 3 export chunk streams at once across the desk process, 2 requests at once per person; over the limit, the answer is `try_later` with a wait (configuration, engineering defaults) |
| No worker time for exports | Export chunks are computed when the desktop asks, in the desk process, not as worker jobs (desktop-exports section 3). The worker only refreshes the summaries, and only while the desktop is being used (section 4, point 6). Alarms are counted by the desk process as it answers; one that fires queues one short worker job to tell the owners. |

**Without a standby** (the database host is an open input, D14), the desk process reads the primary with the same login and limits, and S70 must show the same interference result on it. If it cannot, a standby becomes a requirement for G4, recorded as an open question then. No other infrastructure is planned.

## 6. Capacity questions and the tests that answer them

Expected scale (Part 10): 4 to 7 lakh households, 18 to 30 lakh people, 10,000 members; about 50 desk users, under 10 at once (assumption, medium). Nothing here is measured yet.

| Question | Where it is measured | Limit (engineering default) |
| --- | --- | --- |
| Do Part 22's queries answer fast enough on 30 lakh people? | S48, Q01 to Q30 | Under 5 s; searches under 2 s |
| Do combined household-and-person filters, statewide, answer? | S63, Q31 to Q34 (moved there from S48, so the first release carries no desktop query) | Under 5 s on the standby or the stated hardware |
| Can an export chunk of 2,000 households be built as of H? | S48, Q35 to Q37 | Under 2 s per chunk |
| Is the change feed (W, H] for a week found quickly? | S48, Q38 | Under 5 s for 1 lakh changed households |
| Does sync stay fast while desk queries and exports run? | S58 (smoke level, through the desk process); S70, the desk loop under full load on the sized stack and then on the hosted environment | Sync 95th percentile within 10 percent of the run without desk load and under 1 s; 0 errors |
| How far behind is the standby under load? | S70 | Recorded; chunks wait rather than read behind H |
| How long does a full statewide export take end to end? | S64, S70 | Under 30 minutes on the hosted environment |
| What does a desktop nobody uses cost? | S58, S63, S69 (counted); S70 on the host | 0 desk connections; 1 one-row read per 10 minutes; at most 3 digest queries a day |

## 7. What runs on the server when nobody uses the desktop

The owner asked (2026-12-21) that the desktop add no server load and stay separate from the phone app. Engineering defaults, each tested in the stage named:

| Mechanism | When nobody uses the desktop | When it is used |
| --- | --- | --- |
| Desk process (S58) | Running, 0 database connections, 0 queries | Up to 10 reading and 2 writing connections, behind the limits |
| Summary refresh (S63) | One one-row read every 10 minutes | Incremental from its marker, at most 5,000 cells a run |
| Reading and search alarms (S61, S62) | Nothing | Counted in the desk process's memory as it answers; one queued job per alarm raised |
| Export runs, chunks, check values (S64) | Nothing: no job, no file, no schedule | Only when a person asks; incremental check values read only the changed households |
| Owners' digest section (S69) | One check inside the daily digest run | At most 3 queries a day |
| Constituency check (S67) | Nothing | At each load and release |

Nothing moves onto the phone API or its pool. The worker gains no scheduled job; its extra duties are the summary refresh, which the desktop wakes, and one short job for each alarm raised. The phone app's routes, tables, form and behaviour are unchanged, except that a number whose only role is `viewer` cannot ask for a code on the phone (S58).
