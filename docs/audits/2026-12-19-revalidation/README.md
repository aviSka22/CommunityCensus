# The revalidation audits of 2026-12-19

The evidence behind `docs/plan-amendments.md`. Before any code was written, the owner asked for one final, independent revalidation of the whole planning set. Six reviewers, each working alone and read-only, audited the plans against the master plan. Their reports are kept here as they were saved by the lead, condensed but complete.

| File | Reviewer's area |
| --- | --- |
| `SYN-report.md` | Offline storage, synchronisation, data architecture, portability |
| `SEC-report.md` | Sign-in, access, security, privacy, audit, notifications |
| `UX-report.md` | Information architecture, design system, accessibility, Kannada and English |
| `REL-report.md` | Platform, builds and distribution, deployment, operations, testing, performance |
| `TRA-report.md` | The earlier stage plans S01 to S23, one by one |
| `TRB-report.md` | The earlier stage plans S24 to S42 and the outline for later work |
| `stage-corrections.md` | The lead's decision for each new stage: which findings it applies and where they went |
| `writer-brief.md` | The brief given to every writer of the new stage files |
| `earlier-stages/` | The 42 earlier stage files that the audits reviewed (earlier numbering), kept exactly as they were; their links point to their old locations and do not resolve here |
| `tools/` | The checker for stage files and the generator of the field-verification register |
| `RESUME.md` | While the revalidation is unfinished: its exact state and the steps to finish it |

**Read these as history, not as instructions.**

- Stage numbers in the six reports are the **earlier** numbering (42 stages). The map to the present 57 stages is in `docs/plan-amendments.md` (PA-18). `stage-corrections.md` uses the present numbers.
- Where a report and the present documents differ, the present documents are the decision. The reviewers sometimes disagreed with each other; the lead chose, and the choice and the rejected alternative are in `docs/decisions/`.
- Nothing here is needed to build a stage. Everything a stage needs is in its stage file, `docs/architecture/` and the rules files.
- The reviewers were AI agents. Facts they marked "verified" were checked against the named source on 2026-12-19; facts marked "unverified" or "from memory" were not.
