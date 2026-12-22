# ADR-0038: A roadmap of 57 stages

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 17 and Part 18 (six stages and the pilot); PA-03, PA-04, PA-05, PA-06, PA-07, PA-18
- **Related:** ADR-0017; ADR-0018; ADR-0019; ADR-0029; ADR-0030; ADR-0031; ADR-0034; ADR-0035; [ROADMAP.md](../ROADMAP.md); [plan-amendments.md](../plan-amendments.md) ("Stage numbering"); S29; S30; S49
- **Changed 2026-12-21 (PA-40):** thirteen stages are added after S57 for the desktop application, S58 to S70 in Phases 7 to 10, with a fourth gate, G4. The first release still ends at S57 and G3; nothing in S01 to S57 waits for the new stages.

## Decision

- The first release is 57 stages in six phases. The plan's own six stages are called phases, and each stage is sized for one focused working session.
- Ten of the earlier 42 stages are split, and three areas that had no stage are added: the release pipeline (S29), observability and pilot readiness (S30) and the portable export (S49).
- Five reorderings move work to where it is first needed. The work itself does not change.

| Amendment | Work | Now in |
| --- | --- | --- |
| PA-03 | Inbox and system notices; push; composing announcements | S26; S41; S55 |
| PA-04 | Backup, restore and verification scripts; OP1 completed | S03; S44 |
| PA-05 | Practice mode | S20, before the pilot build |
| PA-06 | Reconciliation and the ledger check; error reports, uptime check, alerts and the breach page | S17; S30 |
| PA-07 | Build variants, signing, the build archive and the update channel; the update client | S29; S01 |

- Changed 2026-12-22 (PA-46): the update channel and the update client are dropped; variants, signing and the build archive stay in S29; see [ADR-0051](0051-app-changes-go-through-the-stores.md).

- No dependency points forward. No stage depends on the pilot (S32), so Phase 4 proceeds while the pilot runs. The order of work lives only in [ROADMAP.md](../ROADMAP.md), and the map from earlier to present stage numbers only in the amendments register.

## Reason

- Two audits found the largest of the 42 stages too big to finish and verify in one session, and found that release engineering had no stage.
- A stage is the unit that is worked, checked and handed over without the owner (ADR-0018). One that cannot be finished in a session cannot be handed over cleanly.
- In each of the five cases the plan's order could not work. The pilot's own acceptance needs a balanced reconciliation every night; training enrols practice families; phones trim records on the strength of the backup; the update channel is compiled into each build; leaders must be told things from the plan's third stage.

## Rejected

- 35 to 40 stages, the range asked for when the stages were first planned. Fewer stages means larger ones, and the largest of 42 were already too big.
- Keeping the 42 and adding only the three missing areas. The oversized stages would remain.
- Splitting each stage that waits for people into an engineering half and a people's half (suggested by the audits). The [X] and [F] classes and three gates do the same with fewer stages (ADR-0019).
- Leaving the five items where the plan's Part 18 puts them. See the third reason.

## What follows from it

- A stage number written before 2026-12-19 is the earlier numbering and is converted with the map under PA-18. The six audit reports use the earlier numbers.
- A change to the order, or a split or merge of a stage, is a new row in the amendments register (ADR-0017). It is never a silent edit of the roadmap.
- The plan's list of what to defer if the whole state must open sooner still stands. It is at the foot of the roadmap, and deferring is the owner's decision.
