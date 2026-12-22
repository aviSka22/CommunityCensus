# ADR-0041: Sessions that never interrupt collection

- **Status:** Owner decision (PA-34); the details are engineering defaults, open to the owner's review, 2026-12-21
- **Source:** The owner's priorities of 2026-12-21 (no fieldworker meets a session-expiry failure or a rejected submission; security is not weakened); master plan Part 8, Part 9 ("Sessions")
- **Related:** ADR-0023 (its token lifetime and rotation text are changed by this record); PA-19; [security.md](../architecture/security.md), sections 2 and 4; [sync-protocol.md](../architecture/sync-protocol.md), sections 7 and 9; S05; S16; S17; S18; S19; S26

## Decision

- Access token: 12 hours for sanchalakas and hobli leaders; 1 hour for taluk leaders, admins, super admins, owners and the data team. Several roles: the shortest.
- Revocation does not depend on the lifetime. Every request loads the session, the member's state and the phone binding; switching off, a lost-phone report or a suspension takes effect at the next request.
- The phone renews before it sends, by elapsed time, one renewal at a time. A refusal followed by a renewal and one retry stays as the fallback.
- Rotation tolerates lost replies: every token issued in exchange for the phone's last-used token stays valid until one of them is first used. Reuse of an older token still ends the session.
- Households never wait for a sign-in. With an expired session, a switched-off member or a suspended one, the phone sends on the upload credential; the server stores, receipts and holds.
- Release (engineering default, OQ-35): held households of an expired session are released when the same member signs in again on the same phone and that phone lists them by ID and hash at its next check-in. Households held for a stop or a suspension wait for that decision (ADR-0042).
- Changed 2026-12-22 (PA-44, PA-45): only an owner can be locked, and nobody else is suspended; restoring a stopped member releases together the households held because the member was off; see [ADR-0049](0049-one-administrator-manages-access-below-them.md) and [ADR-0050](0050-the-owner-lock-and-owner-changes-on-the-server.md).
- A held household reads "Sent", with "with your leader". "Needs attention" is for what the collector must do.
- The minimum-version guard gives a dated notice and a grace period before it disables Add household, except for a build that damages data.
- A step-up secret is registered only with a fresh OTP, never with a token alone.

## Reason

- With revocation checked on every request, a short lifetime only limits how long a stolen token works. A collector's token alone can add households and read its own entries; a senior token can read named records. So the two groups differ.
- RFC 9700 and OWASP ASVS set no lifetime; both ask for one that fits the risk.
- Built literally, the earlier rotation ended a session after two lost replies in a row, and the volunteer then needed SMS coverage.

## Rejected

- 12 hours for every role. A senior token read alone is too valuable.
- 15 minutes for every role. It protects little here and puts a renewal before most saves.
- Tokens bound to a device key. Safer still, but it needs key handling the plan does not have.
- A leader releasing every household held after an expired session. It turns a lapsed sign-in into an approval step.
- Never binding again an install that was marked lost or replaced. The review proposed it; it was dropped because one leader can mark a phone lost, and a forced reinstall destroys unsent records. A found phone is bound again by the member's own fresh OTP sign-in, as before.

## What follows from it

- A stolen collector token lives up to 12 hours unless that phone renews or the member is switched off.
- S52 tests two and three lost renewal replies, and a token alone against the step-up registration.
