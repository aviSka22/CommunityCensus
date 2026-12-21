# ADR-0047: Desk access by grant on top of role and area; local data encrypted and tied to the server

- **Status:** Owner requirement (PA-41), 2026-12-21; the rights, field groups and numbers are engineering defaults, open to the owner's review
- **Source:** The owner's message of 2026-12-21 (security, privacy, "the backend must remain the authority for permissions"); master plan Parts 9 and 22
- **Related:** ADR-0026; ADR-0027; ADR-0044; [desktop-access-control.md](../architecture/desktop-access-control.md); [desktop-application.md](../architecture/desktop-application.md), sections 4 and 5; S58; S60; S69

## Decision

- Every desk request needs a desk session on a bound computer, the role-and-area rule of the app, and a desk grant. The one exception: an owner with no grant may sign in and reach only the grant and computer routes, so the first grants can be given. The desktop decides nothing.
- Grant rights: `stats`, `records`, `export`, `export_named`, `export_contact`, `audit`. One owner gives `stats` and `records`; the export rights need a second owner once (confirmed once, on the grant itself, with the confirming owner's authenticator code; S58). Statewide named data only for owners and super admins. A desk-only `viewer` role (OQ-36, settled) serves other senior officials: districts only, `stats`, `records` and profile `export`, never named or contact data or audit. Its one effect on a phone route: a number whose only role is `viewer` is answered as not invited by the phone's code request (S58), so phones never see a viewer. Grants last 180 days.
- Field groups: area, profile, named, contact (consented households only). Coordinates, device IDs, flags, notes and submission bytes are never on the desktop.
- Below taluk level, a cell under 5 is hidden for people without `records`.
- Sign-in: OTP plus an authenticator code; lock after 30 idle minutes; session ends after 12 hours (Part 22).
- The local dataset's key needs a part the server releases only to a live desk session, so revocation also locks the computer's copy.
- Every desk action is audited by IDs and codes; owners see runs, saves and alarms in the digest.

## Reason

- Part 22 asks for the app's role-and-area rule, named-data rights and logs. The owner asked for simplicity: one approval per export right, none per run.

## Rejected

- An approval for every run or file: weekly exports would wait on two people each time.
- Trusting the desktop to hide fields or areas.
- Offline use of local data: it would leave a revoked person's copy readable.
