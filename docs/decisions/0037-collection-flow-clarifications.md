# ADR-0037: Collection flow clarifications

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 7 (the steps, drafts, consent) and Part 8; PA-11, PA-12; OQ-11, OQ-21, OQ-25
- **Related:** ADR-0007; ADR-0010; ADR-0014; ADR-0020; ADR-0027; [sync-protocol.md](../architecture/sync-protocol.md), section 8; [data-model.md](../architecture/data-model.md), section 8; `.claude/rules/forms-collection.md`; S12; S13; S38; S39

## Decision

- Draft discard (PA-11): the app never removes a draft by itself. A member may discard their own unfinished draft, after a confirmation that names the family. The draft is then erased. A saved record can never be discarded.
- The head as member 1 (PA-12): the head typed in the household step becomes member 1, already filled in.
- Who is answering (PA-12): asked at the end of the members step, when the list it is picked from exists. Changed 2026-12-21 (PA-39): it is preset to the head when the head is 18 or over, one tap to change, and the household's first question is now "Where are you meeting this family?"; see design-system.md section 7.
- The declined tally (PA-12): if the family does not agree at the consent step, nothing about the family is stored. The app shows the remembered village with a Change button and adds one to that village's count. Only the village and a count are kept.
- The count travels in the check-in as a number, is stored on the server, and is shown on no screen in the first release (OQ-11).
- A mistaken record: a saved record entered by mistake is sent like any other. The member raises a correction request of the kind "this record should not exist", and a leader takes it to the two-person withdrawal path (OQ-25). It is withdrawn, never deleted.

## Reason

- The plan's steps could not be built as written. Consent is step 1 and place is step 2, yet the tally is "for that village". "Who is answering" is picked from the members list but asked before members exist. The head's name is typed in step 3 and again as a member.
- A family that stops part-way has not agreed to be recorded, and mistaken starts otherwise pile up on the phone.
- A saved record has final bytes and a reference the family may hold. Removing one on a single person's word would break the no-deletion rule (ADR-0007).

## Rejected

- Drafts that can never be removed (the plan as written). An unfinished form would keep the details of a family that did not agree.
- A discard that asks for a reason and adds "family withdrew" to the declined tally (one audit's suggestion). The adopted rule is one confirmation that names the family, and the tally counts only a decline at the consent step.
- The app clearing old drafts by itself. The plan forbids it; an old draft is highlighted instead.
- Typing the head twice, and asking who is answering before the members are listed (the plan's order).
- Storing anything about a declining family beyond the village and a count.
- Letting a collector delete or discard a saved record entered by mistake. A record leaves the counts only by the two-person paths.

## What follows from it

- Discard is offered only for a draft. It is never offered for a record that is Saved or later.
- Once the server holds a record, a change is a correction request (ADR-0020), and a mistake goes to withdrawal. The request kind belongs to S38 and the withdrawal to S39.
- The tally is kept for the closing method note. Tapping Add household with a draft open offers Resume or Start new.
- Draft discard and the declined tally are product choices made on the owner's behalf. Both are listed for his review in Part A of `docs/OPEN-QUESTIONS.md`.
