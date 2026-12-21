# Security: sign-in, sessions, access, the phone store, keys and audit

The design behind master plan Parts 4 and 9. Where this file is more detailed than the plan, the detail is an engineering default recorded in the decision file named in each section. Conventions for code are in `.claude/rules/access-audit.md` and `privacy-and-data.md`.

Signing in proves who a person is. It grants nothing. The desktop application's sign-in, desk sessions, grants and field groups are in [desktop-access-control.md](desktop-access-control.md); they add to this file and change nothing in it for the phone. What a person may do is decided on every request by their role and area (section 6).

## 1. OTP sign-in (S05, S24)

- A code is sent only to a number that holds a live invitation or membership. It is six digits, valid 5 minutes, five tries. The server generates it, stores only its hash, and it works once; a new code cancels the old.
- The app shows one screen and one wording, "this number is not invited", for a number that is unknown, expired, revoked or switched off. The server's answer does not say which.
- The second resend goes through the second SMS provider automatically. There is no invitation SMS: an invitation is shared by the member who made it as a link that carries no secret.
- Limits are in section 10. Limits count distinct numbers per phone and per network address as well as sends, so a training hall on one address is not locked out.
- **The stand-in route.** Until the SMS sender is registered, a stand-in delivers codes in development and test. It exists only when the environment is not live. The live server refuses to start with it configured, and CI tests that. The code is read by a test-only operator command, never from an API answer or a log.
- **The demonstration sign-in** (EN7). Reserved demonstration numbers make the app talk to the test environment, which holds only synthetic data and accepts a fixed code. The live server has no demonstration members and no fixed-code path.

## 2. Sessions (S05, S26). ADR-0023, ADR-0041, PA-34

- Two opaque random tokens, stored on the server only as hashes: an access token and a refresh token. The access token lasts 12 hours for sanchalakas and hobli leaders and 1 hour for taluk leaders, admins, super admins, owners and the data team; a member with several roles takes the shortest (PA-34). Every request loads the session, the member's state and the phone binding with one indexed read, so switching a member off, a lost-phone report or a suspension takes effect on the next request, whatever the token's remaining life, with no live connection needed.
- The phone renews before it sends, by elapsed time, one renewal at a time. A refusal followed by a renewal and one retry stays as the fallback.
- The refresh token changes on every use. Every token issued in exchange for the phone's last-used token stays valid until one of them is first used, so lost replies, routine on village networks, never end a session (PA-34). Reuse of an older token ends the session and raises a notice.
- The refresh token dies after 30 days without use (the plan's "quiet for 30 days"; it is checked when the token is next used, and nobody is flagged: PA-29). For owners, super admins, admins and the data team it also dies 30 days after sign-in.
- One live phone session per member, on one bound phone (the rule holds per member and client kind; a desk session from S60 is separate and neither ends the other: PA-43). A sign-in on a second phone needs a fresh OTP, ends the first phone session, and tells every active holder of the level directly above; for an owner or super admin it tells all owners.
- Answers the app understands: `session_expired`, `member_switched_off`, `phone_replaced`, `phone_lost`, `frozen`, which is the answer for a suspended member (PA-38). Engineering default: the answer code, the column `member.frozen` and the table `member_freeze` keep their names; in words, the action is "suspension".
- No server-side session state ever stops the member collecting or sending. Households never wait for a sign-in (section 4); only online screens wait for one.
- Tokens live in the phone's secure key store. They are never logged.

## 3. The app lock and the step-up proof (S19). ADR-0023, ADR-0043, PA-36

- **The lock guards saved families and leaders' work, not collecting.** Opening the app, Add household, the form, drafts and Add a helper ask for nothing, and nothing locks while a form is open. Three places ask to unlock: a record opened from My entries, the Team tab and the data team area; they stay open 15 minutes.
- Unlocking uses the phone's own fingerprint, face or screen lock. Only where the phone has no screen lock does the app ask for its own PIN, for those places only: 4 digits, or 6 for owners, super admins, admins and the data team. Five wrong PINs bring a growing wait that survives a clock change; ten bring an OTP. Forgot PIN leads to an OTP. Wrong PINs never wipe anything, and a forgotten PIN never stops collection.
- **Step-up proof** ("Confirm it is you"). The server cannot see a local unlock, so the phone registers a step-up secret, kept in the secure store and released by the app only after a local unlock. The secret is registered only with a fresh OTP, never with a token alone (PA-34). For each listed action the app asks the server for a challenge (single use, valid 2 minutes) and sends a keyed hash over the challenge and the request body. The server refuses the action without it. A replayed proof is refused.
- Step-up is asked only for (PA-36): asking for or confirming that someone be stopped, moved, lose a role or change number; giving the taluk leader role or a higher one; approvals and panel decisions; named data requests and export release; publishing a form; the viewing switch; changes to organisations; suspension. Not for adding sanchalakas or hobli leaders, or for sharing an invitation again. Sign-in stays one OTP.

## 4. The upload credential (S05, S08, S26, S27). ADR-0023, ADR-0041, PA-19, PA-34

- At first sign-in on a phone the server issues a random credential bound to that phone and member. The phone keeps it in the secure store; the server keeps its hash.
- It is accepted only by the sync batch and check-in routes. It can read nothing. It does not expire during the census and survives sign-out, session expiry, switch-off, a new phone and a lost-phone report.
- The phone uses it when the server has answered `session_expired`, `member_switched_off`, `frozen` (suspended), `phone_replaced` or `phone_lost`, or when the records belong to a member who is not the one signed in on that phone. Households never wait for a sign-in (PA-34).
- Every record that arrives on the credential alone is stored, receipted and held (`no_live_sign_in`, `member_inactive`, which also covers a suspended member, or `not_bound_phone`). To its collector a held household reads "Sent", with the line "with your leader"; "Needs attention" is kept for what the collector must do. Taking held uploads from a phone reported lost is an assumption recorded here: it can only add records for a leader to review.
- Release. Held households of an expired session are released when the same member next signs in on the same phone and that phone lists them by ID and hash at its next check-in (engineering default, OQ-35). Those held for a stop or a suspension wait for that decision; a reversal releases that member's held households together, by one job (PA-38).

## 5. The store on the phone (S06). ADR-0024, PA-22

- One SQLCipher database file per member ID, in persistent app storage, never a cache or temporary folder. Its key is 32 random bytes from the system's secure source, held in the secure key store, readable after the first unlock since boot, on this device only, and not tied to a fingerprint.
- At every start the app asks the database for its cipher version and refuses to open collection without one.
- **Nothing ever deletes, overwrites or recreates a database.** Sign-out, a PIN reset and another member's sign-in delete no key, file, draft or credential. One exception: the practice database of S20 holds only make-believe families, is never sent and is never read by the record screens, so it is emptied and recreated when practice ends (PA-26).
- A second member on the same phone gets their own file. They cannot read the first member's file; Home shows only a count of another member's unsent records.
- If a file exists and the key store fails with an error, the app retries and asks the member to restart the phone; it does not go on. If the key is definitely absent, the app sets the file aside under a new name, keeps it, tells the member, reports it at check-in, and opens a fresh file so collection can continue. At each start it tries set-aside files again with the keys it holds. *Open: OQ-28, an owner decision. sync-protocol.md section 9 says instead that the app stops collection; neither text covers a damaged file whose key is present. See OPEN-QUESTIONS Part F.*
- A first-run marker lives in the database folder. On iPhone the key store survives an uninstall, so with no marker the app ignores old tokens and the old PIN and asks for an OTP.
- The database, its copies and set-aside files are excluded from Android backup and device transfer and from iCloud backup. CI inspects the built Android manifest for it.
- All writes go through one serialised writer using exclusive transactions, with full synchronous writes checked at start.
- Structure changes run through one migration runner: check free space, checkpoint, copy the file, migrate, verify every record hash, restore the copy on failure, remove the copy only after verification. An app that finds a newer structure than it knows writes nothing and asks for an update.
- No remote wipe, ever. No key escrow on the server.
- Screens that show a named record block screenshots where the phone allows. Practice mode and Help are exempt so training material can be made. Protection is a build constant: always on in production builds, off in development and preview builds, which hold synthetic data only, so the screenshot matrix can capture record screens; the release checks refuse a production build with it off (PA-26).
- A rooted or jailbroken phone is detected and reported at check-in. It is never blocked.

## 6. Access by role and area (S02, S22, S23). ADR-0026, PA-21

- **Route registry (from S02).** Every route is declared with a class, and an undeclared route fails CI. Classes before roles exist: `public` (OTP request and verify, health, the invitation page), `member` (any signed-in active member, own data only), `device-upload` (the upload credential).
- **The matrix as data (S22).** Two files in `data/reference/permissions/`: `actions` (for each action and role: scope none, own, area or state; whether a second person is needed; any condition such as "viewing switched on") and `routes` (method and path to action). The one check reads them; the tests are generated from them.
- The area limit is part of the database query, not a filter applied afterwards.
- **The matrix wins where prose differs.** The readings to implement:

| Question | Reading |
| --- | --- |
| Map for taluk leaders | They get the card for their own taluks and can assign from it. The state and district map is for admins and above. |
| Withdrawal | Proposed by an owner, super admin or admin in area; confirmed by a different owner or super admin. |
| Hobli leaders | Members, invitations and counts. No review work. |
| Verification calls | Taluk leaders and above, in their area, never on their own entries. |
| Corrections for a data team member's own entries | The data team cannot raise one. A leader of the area does; a different data team member applies it. |
| Duplicate review | Taluk leaders and above. |
| Add a sanchalaka (PA-37) | Any member, in their own area, with no step-up, approval or limit. Leaders add the roles below them as before; step-up only for taluk leader and above. The adder may undo their own addition alone within 30 days. |
| Stop, move, end a role, change a number (PA-38) | A request: asked by a leader over the area (owners and super admins anywhere), confirmed by the person in the app or by a second leader at a higher level than the asker, over that area. Both give step-up. Lapses after 7 days. Same-level leaders cannot act on each other. A member who asked to leave is stopped by one leader. A member changes their own number with an OTP to the new number. Ending a leader role leaves a sanchalaka in that area. |
| Emergency suspension (PA-38) | Any owner or super admin, on anyone below them, with a reason and a note. Ends by itself after 72 hours unless made an ordinary stop; opens a panel case; tells all owners. Lifted early by a different owner or super admin, or by the panel. |
| Access panel (PA-38) | Members with the panel duty flag; no power to read family records. Two agreeing votes decide; no vote from the asker, the confirmer or the person. The owner is the final appeal. Selection advice: [ADR-0042](../decisions/0042-adding-people-and-taking-access-away.md). |

- **Derived rows**, for routes the matrix does not list:

| Route | Who |
| --- | --- |
| A route serving only the caller's own data | Own, every role |
| Share an invitation again | Its inviter, with no step-up |
| Cancel an unused invitation | Its inviter or a leader above the inviter, never a peer (PA-37) |
| Reactivate, mark a phone lost | As "deactivate, replace or move" (a number change is a request, above) |
| Enter expected households; log a family's request | Taluk leaders and above, in area (hobli leaders do no review work; Part 9 says "any leader": default OQ-32) |
| Reverse a duplicate mark | As propose and confirm a duplicate |
| Name the super admin who sees the status card; freeze extracts | Owner |
| Set the location rule; withdraw a form version | Data team |
| Send an Important announcement | Admins and above |
| See the weekly totals sheet | Owners and super admins |
| See the name and number of leaders directly above, in one's own area | Every member. Never an owner's or super admin's number (PE8). |

- **The viewing switch** (PA-14). Off by default, stored per area, applies to levels below the setter. It governs browsing. A read bound to a task (a duplicate pair, a held record, a correction awaiting approval, a verification call) follows that task's own row and is logged with the task ID.
- Generated tests cover every route against every role, inside and outside the area, own and not own, and five more callers: anonymous, switched off, suspended (`frozen`), a replaced phone, and the upload credential. They check what comes back, not only the status code.
- The automatic API documentation pages are switched off on live.

## 7. Keys and the connection (S03, S08, S26). ADR-0022

- **Receipt key.** Ed25519. Every build carries two public keys: the current one and an offline spare. Receipts and secured markers name their key. Old keys stay trusted, so every released build can verify for the whole census. Each environment has its own keys. The private key lives only in the host's secret store; the spare's private half is held offline by the two key holders.
- **TLS.** The API is reached only over TLS that ends on a key the team holds. Renewals reuse that key. A spare key pair is made at the start and held offline by the two key holders.
- **Pinning (S26).** The app pins two public-key hashes, the live key and the spare, for the API host only, set in the Android network security configuration and the iPhone pinned-domains setting through a build plugin. The file store, push services and the update service are not pinned. After repeated pin failures with a working network, the app shows a local "update the app" screen.
- **Update signing (S29).** Over-the-air updates are signed; the key is held by two people and publishing happens only from CI after a second person's review. If signed updates are not available on the service plan, code updates are switched off and wording is delivered as versioned language files from the census server.
- **Secrets.** Names only in the repository, listed in `ops/secrets-inventory.md` with who holds each and how it is rotated. Values live in the host's secret store and CI's secret store.

## 8. Approvals (S33). ADR-0027, PA-17

- One mechanism: an `approval_request`, any number of `approval_decision` rows (decider, role, decision, time, step-up proof), and a policy per kind: who may ask, who may confirm, how many confirmations, whether one must be an owner, and the expiry.
- Kinds: named data request, erasure, duplicate mark, withdrawal, form change, new owner, access case, full export release, desk export grant (from S58, confirmed with the desk proof: PA-41, ADR-0047), closing the census (reserved for the closure tools). The access case replaces the bulk switch-off kind (PA-38): it opens on an objection ("This is a mistake") or automatically on a suspension, is decided by two agreeing panel votes, never closes by time, and the owner is final. Until S33, objections go to the owners.
- Nobody confirms their own request or an action on their own records.
- Erasure: logged by a taluk leader or above; approved by two different owners or super admins, at least one an owner (PA-20). An expired erasure request returns to waiting; it is never closed by time.
- A core form change: a second data team member and an owner.

## 9. Audit (S02, S33). ADR-0025

- The audit table is append-only from the first stage. Each entry: actor type (member, system, or a named technical person), actor, action, subject ID, time, device. IDs only; no names, numbers or answers.
- Refusals, failed OTPs and failed step-up proofs are audit entries. An unknown mobile number is stored as a keyed hash.
- Tamper evidence: every 5 minutes the worker writes a ledger entry holding the hash of the new audit rows and the previous checkpoint. A per-row chain is rejected: it would queue every logged read behind the ledger lock.
- Reasons are chosen from a coded list. An optional free-text note is kept with its workflow row and is never copied to the audit trail, a digest, a notice or a push.
- No personal data in any URL.

## 10. Numbers (engineering defaults, changeable by configuration)

Kept in one configuration table and reviewed at each release gate. This settles OQ-08.

| Number | Default |
| --- | --- |
| OTP resend wait | 30 seconds, then 60 |
| OTP sends per number | 3 in 15 minutes, 6 a day |
| Wrong codes | 15 in a day locks the number for 1 hour and tells the leader |
| Per phone | 10 sends an hour, 5 different numbers a day |
| Per network address | 60 sends and 30 different numbers an hour |
| Access token; refresh token | 12 hours (sanchalakas, hobli leaders) or 1 hour (others); 30 days without use (PA-34) |
| Access request (stop, move, role, number); suspension | Lapses after 7 days; ends after 72 hours (PA-38) |
| Step-up challenge | 2 minutes, single use |
| Approval expiry | 7 days, with a reminder at 48 hours |
| Reading alarm | 100 browsing reads in an hour, or 300 in a day |
| Refusal alarm | 10 refusals in 10 minutes, or 30 in a day |
| Broadcasts per sender | 3 a day, 1 of them Important |
| "Already counted" checks | 40 a day per member, each logged |
| File links | 5 minutes |
| Named extract | Lives 72 hours; each download needs the signed-in requester and a step-up proof |

## 11. Not done, on purpose

A per-row audit chain, row-level security in the database, signing of every request, remote wipe, key escrow, and store attestation checks. Each adds moving parts without closing a threat the plan names.
