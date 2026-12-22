# ADR-0048: Desktop load is kept away from collection by a reading login, a desk process and limits

- **Status:** Owner requirement (PA-41, the mobile app "must remain reliable and responsive"), 2026-12-21; the mechanism is an engineering default
- **Source:** The owner's message of 2026-12-21; master plan Part 22, "Keeping it fast without touching the phones"; Part 11, "Deliberately left out"
- **Related:** ADR-0004; ADR-0039; PA-16; [desktop-data-access.md](../architecture/desktop-data-access.md), sections 5 to 7; S48; S58; S63; S70

## Decision

- A reading login, `census_reader`: SELECT only, no access to submission bytes, a 20-second statement timeout and a 30-second idle-transaction timeout.
- A desk login, `census_desk`, for the desk process's writes: grants only on the desk tables (its own session and OTP tables included) and audit, plus inserting a viewer's member row; it can never write submissions, the ledger, the register or history.
- Changed 2026-12-22 (PA-51): `census_desk` also gets INSERT on `job` (S61, one worker job for the owner alert) and SELECT on four columns of `audit_event` (S69, the renewal check); see [plan-amendments](../plan-amendments.md).
- A desk process: the same image in a fourth mode, `desk`, with its own host name and pool. It mounts only routes declared `client: desk`; the phone API mounts none.
- The desk process reads the readable standby where the host gives one, and writes its own rows to the primary through a tiny pool. A chunk is served only once the standby has replayed to the run's H.
- Nothing runs for the desktop while nobody uses it: pools open on demand, summaries refresh only after a desk request in the last 24 hours, alarms are counted in the desk process.
- Limits: 4 heavy queries and 3 chunk streams at once in total, 2 requests at once per person; over that, `try_later`.
- Proof: S48 (smoke level, 30 lakh people), S63 (statewide filters), S70 (sized stack and hosted, G4, with the desk loop and an idle check): sync's 95th percentile within 10 percent of the run without desk load, and under 1 second.

## Reason

- A heavy desk query can use only the desk process's connections and the reader's time limit; it cannot take the phone API's.

## Rejected

- A second database, an analytics engine, a cache server or a queue for exports (Part 11 leaves them out; nothing measured needs them).
- Serving desk routes from the phone API process.
- Requiring a standby now: the host is an open input (D14). Without one, S70 must prove the primary copes, or a standby becomes a G4 requirement.
