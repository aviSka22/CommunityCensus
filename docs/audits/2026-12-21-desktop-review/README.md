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
| `session.client_kind` reserved (S05) | Desk sessions beside phone sessions |
| Portable export (ADR-0035, S49) | Its file conventions are reused; it stays the custody copy |
| Erasure blanks register and history (S39) | Erasure can follow into exports and local copies |
| One server image, one database, one worker; no broker, cache or second database (Part 11) | The desk process is the same image; exports use no worker |
| Part 22: "nobody reaches statewide named data by default"; named lists one district, 72 hours | Replaced for the desktop by PA-41's controls |

## 2. Recommended decisions (all written as PA rows and ADRs)

1. The later application is a **read-only Electron desktop application** (PA-40, ADR-0044). It never edits, corrects, withdraws or erases records.
2. **The ledger is the change feed** (ADR-0045). No new register columns; incremental exports and "as of H" reads come from the ledger and version rows.
3. **Exports by ledger window** (ADR-0046): series and runs over (W, H], chunks of 2,000 households pulled by the desktop, hashed, applied to an encrypted local dataset, checked against the server before the watermark moves. Offsets and record ranges are rejected as the mechanism.
4. **Access by grant on top of role and area** (ADR-0047): rights `stats`, `records`, `export`, `export_named`, `export_contact`, `audit`; export rights confirmed once by a second owner; field groups; coordinates never leave the server; the local dataset unopenable after revocation.
5. **Workload isolation without new infrastructure** (ADR-0048): a reading login, a desk login that cannot write census records, a desk process of the same image, the standby where the host gives one, and hard limits.

## 3. What must happen before the phone app is released

| Item | When | Where |
| --- | --- | --- |
| The consent notice names analysis, statistics and exports to authorised officials, in the lawyer's words | Before G1 | PA-43; S13; OQ-37; IN-G1-02 |
| One optional question: which district, for a member living elsewhere in Karnataka | Before G1 | PA-42; S06, S08, S10, S12 |
| Education with "never went to school" and ordered levels; fixed income and land bands; analysis groups | Before G1 (form freeze, D4) | PA-42; IN-G1-03 |
| The change-feed invariant written and tested | Built in S02 to S39; tested in S48 | `.claude/rules/database.md` |
| Route registry `client` field; one live session per member and client kind; nullable phone-proof columns on approval decisions | S02, S05, S33 | PA-43 |
| Reserved export paths and desk actions; proof of Q31 to Q38; desk load in the full load test | S22, S48, S51, before G2 | PA-43 |
| The host checklist asks about a readable standby | S03, before G1 | OQ-38 |

Everything else waits for Phases 7 to 10 and is additive.

## 4. What safely waits for the desktop phases

Desk grants, computers, the authenticator, the reading and desk logins, the desk process, report indexes, summaries switched on, export tables and routes, saved-file records, constituency links, every desktop screen, signing certificates and installers. See [backend-readiness.md](backend-readiness.md).

## 5. Changes made to the planning documents

New: four architecture documents (`desktop-*.md`); ADR-0044 to 0048; stage files S58 to S70; this folder. Changed: plan-amendments (PA-40 to PA-43); ROADMAP (Phases 7 to 10, G4); OPEN-QUESTIONS; TRACEABILITY (sections 5 to 8, 11); FIELD-VERIFICATION (regenerated, G4); PROGRESS; CLAUDE.md (two lines); rules files (database, privacy-and-data, access-audit, server-api, forms-collection); architecture (data-model, security, system-overview, data-export, release-and-operations, test-strategy, screen-map); ADR-0012 replaced; changed lines in 0002, 0004, 0018, 0023, 0027, 0038; first-release stages S02, S03, S05, S06, S08, S10, S11, S12, S13, S14, S21, S22, S24, S26, S28, S33, S34, S35, S37 to S42, S45, S46, S47, S48, S49, S51, S52, S56, S57 (foundations, or pointers that now name the desktop stages); the planning tools (70 stages, G4). The master plan's own text is unchanged, as CLAUDE.md requires: the amendments win where they differ.

## 6. Risks that remain

- **Nothing is measured.** Every timing is an engineering default until S48, S51 and S70 run.
- **The standby.** If the chosen host gives no readable standby and the primary cannot carry desk load, a standby becomes a G4 requirement (OQ-38).
- **Files that leave the app** cannot be recalled; only the watermark, the server checksum and the export register remain.
- **Legal points** need the lawyer (OQ-37): copies on officials' computers, erasure of saved files, the one-year log minimum, CERT-In, children's names, significant-data-fiduciary risk.
- **Differencing across separate queries** can still narrow a hidden small cell; the rule covers one table at a time.
- **Incremental runs applied in place**: an abandoned incremental run can force a full run; slower, never wrong.
- **Areas that change parent** without a ledger event would be missed by incremental runs. Areas have fixed IDs (ADR-0036); if a parent ever changes, every series needs a full run. S64 should record that rule when it is built.
- **Minor points left for the stage sessions** (severity 3, from the revalidation): the server enforces the 30-minute idle lock only through the 15-minute access token (S60); the run manifest should give the expected check value only in the completion answer (S64); the server's key part could be renewed at each grant renewal (S58, S60); the limit of 3 chunk streams lets about one download run at full speed (measure in S70); the Electron fuse that limits `file://` privileges could be added (S59).

## 7. Can the backend serve both applications without a disruptive redesign?

Yes, provided the items of section 3 land before real families are counted. The rest is additive (backend-readiness.md, section F).

## 8. Decisions that need the owner

- **OQ-36**: a read-only analyst role for "other senior officials". Needed before S58; not blocking.
- **The panel's five names** (unchanged, still open), **OQ-28** (unchanged), **paid over-the-air updates** (OQ-27, unchanged) and **the database host** (D14, unchanged).
- **To look at** (defaults, changeable): the district question for members living elsewhere in Karnataka; "Bengaluru" meaning the Bengaluru Urban district; search by mobile number covering all households; grants of 180 days; export rights confirmed once, not per run; the local dataset opening only online; the reading alarm at 2,000 named rows an hour; the desk `records` right replacing the viewing switch for desk reads.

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
