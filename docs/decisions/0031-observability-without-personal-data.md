# ADR-0031: Observability without personal data

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 11 ("Monitoring"), Part 9 ("Where data sits"), Part 8 ("Daily reconciliation") and Part 20 ("What is watched"); PA-06; settles part of OQ-09
- **Related:** ADR-0015; ADR-0029; ADR-0030; ADR-0038; [release-and-operations.md](../architecture/release-and-operations.md), section 8; `.claude/rules/privacy-and-data.md`; S17; S30; S45

## Decision

- Logs are structured: request ID, member ID, route, status, milliseconds. Never content.
- App errors are posted, with an allow-list of fields, to the census server's own diagnostics route and stored in the one database. Native crash rates come from the stores' consoles.
- From outside: one uptime check, a heartbeat from each nightly job, and one alert channel that reaches the technical team by phone.
- A privacy canary in CI seeds marked synthetic names, numbers, codes and tokens, runs the suite, then scans logs, diagnostics, push payloads and audit rows. Any hit fails the build.
- Order of work (PA-06): nightly reconciliation and the ledger check in Phase 2; error reports, the uptime check, alerts to the technical team and the one-page breach procedure before the pilot; monitoring in full in Phase 5.
- Alerts and thresholds are those of master plan Part 20, plus the expiry of the TLS certificate and the domain.

## Reason

- Real family data first exists in the pilot, and the pilot's own acceptance needs a balanced reconciliation every night.
- An allow-list fails safe: a new field is not sent until someone adds it.
- A dead server cannot report itself, so a missed heartbeat is the alert.

## Rejected

- A hosted error service abroad (one audit's default). The reports would leave India, and such services capture screen text by default.
- Scrubbing full error reports with a block-list. Anything nobody foresaw would leak.
- A hand sample of logs before launch as the privacy check. The canary runs on every change.
- Leaving error reports, the uptime check and the breach page to the hardening phase (the plan's order). The pilot would run without them.

## What follows from it

- The error reporter is part of the pilot build. Source maps are archived with each build so its reports can be read (ADR-0029).
- The canary's marked values are synthetic and come from the generator in `tools/synthetic/`.
- Error reports, logs and push payloads carry record IDs, never names, numbers or answers.
