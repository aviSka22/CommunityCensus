# ADR-0042: Easy to add, two to stop, a panel for objections

- **Status:** Owner decision (PA-37, PA-38); the details are engineering defaults, open to the owner's review, 2026-12-21. **Partly replaced by [ADR-0049](0049-one-administrator-manages-access-below-them.md) and [ADR-0050](0050-the-owner-lock-and-owner-changes-on-the-server.md)** (PA-44, PA-45, 2026-12-22): only "Adding" by leaders and "Undo" still stand; a sanchalaka's own addition now waits for a leader's approval ([ADR-0055](0055-a-leader-approves-a-helper-before-they-join.md), PA-53, 2026-12-22); taking away, the objection, the panel, the selection criteria, the emergency suspension and the reversal are replaced.
- **Source:** The owner's decisions of 2026-12-21 (14:08, 15:49, 16:18); master plan Part 4 (roles table), Part 9, Part 12
- **Related:** ADR-0008 (unchanged: access follows role and area); ADR-0010; ADR-0027; PA-17; [security.md](../architecture/security.md), section 6; S22; S24; S27; S33; S41

## Decision

- **Adding.** Any member may add a sanchalaka in their own area, from Home, with no passcode, approval or limit. Leaders add the roles below them as before. Who added whom stays on the invitation.
- Changed 2026-12-22 (PA-53): a sanchalaka's own addition waits until one leader above over that area approves it; leaders' additions are unchanged; see [ADR-0055](0055-a-leader-approves-a-helper-before-they-join.md).
- **Undo.** The adder may undo their own addition alone within 30 days. An unused invitation is cancelled only by its inviter or a leader above the inviter.
- **Taking away** (stop, move, end a role, change a number) needs the person's agreement in the app, or a second leader at a higher level than the asker, over that area. A request lapses after 7 days. A member who asked to leave is stopped by one leader. A member changes their own number with an OTP.
- **What never follows a stop.** The person's counted households stay counted; the people they added stay. Ending a leader role leaves a sanchalaka.
- **Objection.** The stopped person presses "This is a mistake". The access panel decides; the owner is the final appeal.
- **Panel.** A duty flag on a member, not a level, with no power to read family records. Five members and two reserves. A case is decided when two votes agree. No vote from the asker, the confirmer or the person. A case never closes by time.
- **Emergency suspension** replaces the freeze: any owner or super admin, on anyone below them, with a reason and a note; it ends after 72 hours unless made an ordinary stop; a panel case opens automatically; all owners are told; lifted early by a different owner or super admin or by the panel.
- **Reversal.** A reversed stop or suspension releases that member's held households together, by one job on the job table.

## Selection criteria for the panel (advice to the committee, not enforced by the app)

No two from one district, with the main regions covered. No more than two from one sub-community. Nobody holding or seeking elected office or a party post. Nobody with a taluk, hobli or sanchalaka role. Not an owner. At least one woman. People known as fair, who use a smartphone weekly. The five names are shown to every leader.

## Reason

- Before this, any leader over an area could stop a rival's people alone, and a leader could move an account to another number. Both let a local quarrel interrupt collection.
- An approval list before a helper can start is what a rival can sit on; a helper can only add households and see their own entries.

## Rejected

- Authority by who added whom. It breaks when a leader is replaced and contradicts ADR-0008.
- One access manager. A single point of ego and of absence.
- Taluk leaders stopping people alone. That is the level where the rivalry lives.
- Limits and extra checks on helpers. Dropped at the owner's instruction of 2026-12-21.

## What follows from it

- The bulk switch-off approval kind (PA-17) is dropped; every stop already needs two people.
- Until S33 builds the panel's screens, objections go to the owners.
- Nothing limits how fast one person adds helpers. The after-the-fact checks of S37 and S40 are unchanged.
