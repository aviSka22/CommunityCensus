# ADR-0043: The lock guards saved families and leaders' work, not collecting

- **Status:** Owner decision (PA-36); the details are engineering defaults, open to the owner's review, 2026-12-21
- **Source:** The owner's messages of 2026-12-21 (a passcode asked repeatedly "doesn't make sense"; many volunteers are elderly); master plan Part 3 (EN5), Part 8 ("App lock"), Part 9 ("Administrative actions")
- **Related:** ADR-0011; ADR-0023 (its step-up list is changed by this record); ADR-0024; [security.md](../architecture/security.md), section 3; S18; S19; S24

## Decision

- Opening the app, Add household, the form, drafts and Add a helper ask for nothing. Nothing locks while a form is open.
- Three places ask the member to unlock: a record opened from My entries, the Team tab, the data team area. They stay open 15 minutes.
- Unlocking uses the phone's own fingerprint, face or screen lock. Only where the phone has no screen lock does the app keep its own PIN for those places: 4 digits, or 6 for admins, super admins, owners and the data team.
- The wrong-PIN waits and the OTP after ten wrong tries stay. A forgotten PIN never stops collection.
- Step-up proof is asked only for: asking for or confirming a stop, a move, the end of a role or a number change; giving the taluk leader role or higher; approvals and panel decisions; named data requests and export release; publishing a form; the viewing switch; changes to organisations; suspension.
- Changed 2026-12-22 (PA-44, PA-45): a stop, a move, the end of a role or a number change is one leader's step with nothing to confirm; there are no panel decisions; locking or unlocking an owner takes the place of suspension; see [ADR-0049](0049-one-administrator-manages-access-below-them.md) and [ADR-0050](0050-the-owner-lock-and-owner-changes-on-the-server.md).
- It is not asked for adding sanchalakas or hobli leaders, or for sharing an invitation again.
- Sign-in stays one OTP. No second factor.

## Reason

- Home shows no family's name, and the database key is not tied to the PIN, so opening the app exposes nothing private and adding while locked needs no new cryptography.
- People already know their phone's lock; a new code is one more thing to forget, and a forgotten one stopped collection when there was no network.
- Named family details sit on each phone until trimmed, so the screens that show them keep a lock.
- NIST SP 800-63B-4, section 3.2.10: an activation secret of at least 4 characters, with no more than ten failed tries.

## Rejected

- No lock anywhere. Saved families' details would be open to anyone holding the phone.
- A lock at every start and after 5 minutes away. It interrupts every house visit and every phone call.
- A PIN for every member whatever the phone has. A second code to remember, for no gain where the phone is already locked.

## What follows from it

- Someone holding a member's unlocked phone can add a household or a helper in that member's name. Both are recorded and can be undone or withdrawn.
- The step-up secret's design (ADR-0023) stays; only what asks for it changes.
- A member with no fingerprint and no screen lock sets the app PIN at onboarding.
