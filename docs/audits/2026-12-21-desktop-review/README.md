# Desktop application review and decision report, 2026-12-21

The owner asked, on the evening of 2026-12-21, for the complete lifecycle of the census data to be planned now: how authorised people will later view, filter, count, map and export the data through a separate Electron desktop application, and which backend foundations must exist before the phone app is released. Planning only; no code. This folder is the review; its accepted results are PA-40 to PA-43 and decision records 0044 to 0048.

Model: Claude Opus 5.5. Branch `claude/project-thread-aszziu`, started from e655593 as the owner asked.

## 1. What was examined (Deliverable 1)

The master plan (Parts 2, 4, 7, 9, 10, 11, 12, 13, 16, 20, 21, 22), every plan amendment, decision records 0001 to 0043, the nine architecture documents, the 57 stage files, ROADMAP, PROGRESS, OPEN-QUESTIONS, TRACEABILITY, FIELD-VERIFICATION, the rules files and the planning tools. The decisions that most affect the desktop:

| Existing decision | Effect on the desktop |
| --- | --- |
| Ledger numbers taken under one lock, never a sequence (ADR-0025, S02) | A gap-free, commit-ordered clock: the basis of incremental exports |
| Version rows for every register state, with the ledger number (S08) | "State as of ledger number H" without a long transaction |
| Submissions and ledger never altered; register rebuildable (ADR-0006) | Exports can always be proved against the source |
| Every household row carries its area IDs (Part 10) | Area limits and geographic totals are indexed filters |
| Coded columns for every answer; added answers by code (Part 10) | Combinable filters with no new columns |
| Summary tables and the 30-lakh proof (S48) | Fast totals; the reports contract |
| Role-and-area check on every request; reserved analytics actions (ADR-0026, S22) | The server stays the authority for the desktop too |
| Approvals mechanism (ADR-0027, S33) | One second-owner confirmation for export rights |
| `session.client_kind` reserved (S05) | Not used: desk sessions get their own table (S60), so the phone's sessions stay as approved |
| Portable export (ADR-0035, S49) | Its file conventions are reused; it stays the custody copy |
| Erasure blanks register and history (S39) | Erasure can follow into exports and local copies |
| One server image, one database, one worker; no broker, cache or second database (Part 11) | The desk process is the same image; exports use no worker |
| Part 22: "nobody reaches statewide named data by default"; named lists one district, 72 hours | Replaced for the desktop by PA-41's controls |

## 2. Decisions (all written as PA rows and ADRs)

1. The later application is a **read-only Electron desktop application**, completely separate from the phone app: it shares the server and the data, nothing else (PA-40, ADR-0044). It never edits, corrects, withdraws or erases records.
2. **The ledger is the change feed** (ADR-0045). No new register columns; downloads and "as of H" reads come from the ledger and version rows.
3. **Downloads by ledger window** (ADR-0046): "everything new since my last download" by default, in chunks the desktop pulls and resumes, applied to an encrypted local copy, checked with an order-free check value before the next one starts. Record ranges and offsets are rejected as the mechanism.
4. **Access by grant on top of role and area** (ADR-0047): rights `stats`, `records`, `export`, `export_named`, `export_contact`, `audit`; an export right is confirmed once by a second owner, on the grant itself; field groups; GPS points never leave the server; the local copy stops opening when access ends. A desk-only `viewer` role serves other senior officials.
5. **No added server load** (ADR-0048): a reading login, a desk login with no right on phone data, a desk process of the same image on its own host name; nothing runs while nobody uses the desktop; hard limits so desk work cannot slow phones.

## 3. What must happen before the phone app is released

Only what cannot be added once families are counted (revised after the owner's message of 18:44; everything else moved into the desktop stages):

| Item | When | Where |
| --- | --- | --- |
| The consent notice names analysis, statistics and exports to authorised officials, in the lawyer's words | Before G1 | PA-43; S10, S13; OQ-37; IN-G1-02 |
| The frozen lists: education with "never went to school", in order; fixed income and land bands (list content only) | Before G1 (D4) | PA-42; S06, S10; IN-G1-03 |
| The change-feed rule written, and tested with Q35 to Q38 | S02 to S39 follow it; S48 tests it, before G2 | `.claude/rules/database.md`; S48 |
| S48 reserves six report paths instead of nine; S03's host checklist asks about a readable standby | S48, S03 | PA-43 |

No new question on the phone form, and no change to phone sessions, sign-in, approvals, permissions or load tests.

## 4. What waits for the desktop phases

Everything else: desk sessions and desk OTP (own tables), grants, computers, viewers, the authenticator, the reading and desk logins, the desk process, report indexes, summaries switched on, export tables and routes, saved-file records, constituency links, the statewide filter proof (S63) and the desk load runs (S70), every desktop screen, signing and installers. See [backend-readiness.md](backend-readiness.md).

## 5. The second revalidation (owner's message of 18:44)

Three independent Opus reviews, then fixes, then a fourth pass that moved desktop work out of the phone stages:

- **Phone app untouched.** The district question proposed in the first pass was withdrawn; location is the household's own area. Analysis groups and regions live in the desktop's own file. Desk sessions, desk OTP, desk actions and the second-owner confirmation moved out of S02, S05, S22, S26, S33 and S51 into S58 and S60.
- **Server load.** Summaries refresh only while the desktop has been used in the last 24 hours; desk database pools open on demand; the check value is computed incrementally; the statistics cache now actually hits during collection; an idle open window makes at most one request, a locked or closed one none; S70 proves 0 desk connections when unused.
- **Simpler.** One-click "Update my data" with defaults, plain screen words ("update number", "part 3 of 300"), one save dialog, Excel laid out for people, a recovery table for lost phones and computers that needs no technical team.
- **Edge cases fixed.** Erased households blanked when a local copy opens; downloads continue behind the lock screen; grants renewable after expiry; formula injection in Excel; two owners acting at once; computers revoked mid-download; restores; shared Windows accounts; wrong clocks.

## 6. Changes made to the planning documents

New: four architecture documents (`desktop-*.md`); ADR-0044 to 0048; stage files S58 to S70; this folder. Changed: plan-amendments (PA-40 to PA-43); ROADMAP (Phases 7 to 10, gate G4); OPEN-QUESTIONS; TRACEABILITY; FIELD-VERIFICATION (regenerated, G4); PROGRESS; CLAUDE.md (two lines); rules (database, privacy-and-data, access-audit, server-api); architecture (data-model, security, system-overview, data-export, release-and-operations, test-strategy); ADR-0012 replaced; changed lines in 0002, 0004, 0018, 0038; first-release stages S03, S06, S10, S13, S48 in substance, and pointer lines elsewhere that now name desktop stages instead of A01 to A10. The master plan's text is unchanged, as CLAUDE.md requires: the amendments win where they differ.

## 7. Risks that remain

- **Nothing is measured.** Every timing is a target until S48, S63 and S70 run.
- **The standby** (owner's input): if the host has none and the primary cannot carry desk load, one becomes a G4 requirement (OQ-38).
- **Files that leave the app** cannot be recalled; only the watermark, the server checksum and the export register remain.
- **Legal points** for the lawyer (OQ-37): copies on officials' computers, erasure of saved files, the one-year log minimum, CERT-In, children's names, significant-data-fiduciary risk.
- **Small cells**: a person with figures only could narrow a hidden cell by comparing two separate queries; the rule covers rows and columns within one table.
- **An authenticator reset by an owner** could be abused through a stolen SIM and persuasion; a phone call and a 24-hour set-up window narrow it.
- **The incremental check value** cannot catch a fault in choosing a run's households until that series' monthly full check.

## 8. Can the backend serve both applications without a disruptive redesign?

Yes, provided the items of section 3 are in place before real families are counted. The rest is additive and lives in the desktop stages (backend-readiness.md, section F).

## Decisions settled at the owner's request (no answer needed)

The analyst role (a desk-only viewer, OQ-36); place grouping by the household's own area, no new phone question (PA-42); mobile-number search covering all households in the caller's areas, last four digits shown only with contact consent, every search logged; grants of 180 days, renewable after expiry; an export right confirmed once, not per download; the local copy opening only online; the reading alarm above 2,000 named rows an hour and the search alarm above 100 searches an hour; the desk `records` right in place of the viewing switch for desk reads.

**Still the owner's, untouched:** the five panel names, paid over-the-air updates, the database host, and what happens when a phone's database file cannot be opened (OQ-28).

## 9. Sources for the law (desktop-access-control section 6)

Researched 2026-12-21 for planning; not legal advice.

- The Digital Personal Data Protection Act, 2023: https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf
- Government release on the DPDP Rules, 2025: https://pib.gov.in/PressReleasePage.aspx?PRID=2190655
- The Rules' text, as reproduced: https://dpdpa.com/DPDP_Rules_2025_English_only.pdf
- Phased commencement: https://www.azbpartners.com/bank/indias-digital-personal-data-protection-act-phased-rollout-and-key-compliance-milestones/ and https://www.mondaq.com/dpdp-act-and-rules-2025-the-2026-compliance-milestones-businesses-cant-afford-to-miss/1830402
- A proposal to shorten the timeline (not found notified): https://chambers.com/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs
- The 2011 SPDI Rules: https://www.wipo.int/wipolex/en/text/494931; their relation to the Act: https://www.taxmann.com/post/blog/spdi-rules-vs-dpdp-act
- CERT-In directions, 2022: https://www.internetsociety.org/wp-content/uploads/2022/06/IIB-India-CERT-In-Directions-2022.pdf
- DSCI on reasonable security safeguards: https://www.dsci.in/files/content/documents/2025/reasonable-security-safeguards.pdf
