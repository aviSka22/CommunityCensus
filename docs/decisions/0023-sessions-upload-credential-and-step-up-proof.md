# ADR-0023: Sessions, the upload credential and the step-up proof

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 9 ("Sessions", "Administrative actions") and Part 8 (failure cases); PA-19; settles part of OQ-09
- **Related:** ADR-0008; ADR-0010; ADR-0020; ADR-0024; ADR-0026; ADR-0027; [security.md](../architecture/security.md), sections 2, 3 and 4; S05; S19; S26; S27

## Decision

- A session is two opaque random tokens, stored on the server only as hashes: an access token of 15 minutes and a refresh token. Every request loads the session, the member's state and the phone binding with one indexed read.
- The refresh token changes on every use. The token just before it stays valid until the new one is first used. Any older token ends the session and raises a notice.
- One live session per member, on one bound phone.
- Each phone gets an upload credential at first sign-in (PA-19). It is accepted only by the sync batch and check-in routes, does not expire during the census, and survives sign-out, switch-off, a new phone and a lost-phone report. Records that arrive on it alone are stored, receipted and held.
- The phone uses the credential only after the server has answered that the member is switched off or the phone replaced or lost, or for records of a member who is not the one signed in. Ordinary expiry still asks for an OTP.
- The step-up proof: when the PIN is set, the phone registers a secret that the app releases only after a local PIN or fingerprint success. Each approval and each change to people or forms sends a keyed hash over a single-use server challenge and the request body. The server refuses the action without it.
- No server-side session state ever stops PIN unlock or collection. Only sending and online screens wait for a sign-in.
- Changed 2026-12-21 (PA-34, PA-36): the access token lasts 12 hours for sanchalakas and hobli leaders and 1 hour for other roles; every token issued for the last-used refresh token stays valid until one is first used; the phone also sends on the credential after `session_expired` and a suspension, so households never wait for a sign-in; the step-up secret is registered only with a fresh OTP and is asked for only by the list in security.md section 3; see ADR-0041 and ADR-0043.
- Changed 2026-12-22 (PA-45): the suspension is replaced by the owner lock (`frozen`), for owners only; a locked owner's phone still sends on the credential; see [ADR-0050](0050-the-owner-lock-and-owner-changes-on-the-server.md).

## Reason

- Switching a member off, a lost-phone report or a freeze must take effect on the next request, with no live connection.
- The plan says all tokens die on switch-off, and also that a switched-off phone can still upload. Only a separate credential that can do nothing but upload keeps both.
- The server cannot see a local PIN entry, so "ask for the PIN again" needs something the server can check.
- Lost replies are routine on village networks. A refresh token that worked strictly once would sign members out for no fault of theirs.

## Rejected

- Self-contained signed tokens (JWT). They stay valid until they expire unless the server keeps a list of cancelled ones, which is the same look-up with more parts.
- Checking the PIN on the server. The PIN would leave the phone, and unlocking would need network.
- Letting the ordinary session keep uploading after switch-off. A switched-off member would keep a working sign-in.
- Refusing uploads from a phone reported lost. Such uploads can only add held records for a leader to review; refusing them could lose real households.

## What follows from it

- Taking held uploads from a phone reported lost is an assumption, recorded in security.md section 4.
- The generated permission tests include the upload credential as a caller. It is refused on every other route.
- `session.client_kind` is reserved so the later analytics application can sign in beside the phone app.
- Lifetimes and limits are configuration numbers, listed in security.md section 10.
