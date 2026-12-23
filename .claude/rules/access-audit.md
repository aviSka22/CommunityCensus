---
paths:
  - "server/app/core/permissions/**/*"
  - "server/app/core/approvals/**/*"
  - "server/app/core/audit/**/*"
  - "server/app/modules/people/**/*"
  - "server/app/modules/quality/already_counted/**/*"
  - "server/app/modules/signin/**/*"
  - "server/tests/permissions/**/*"
  - "data/reference/permissions/**/*"
  - "data/reference/audit/**/*"
  - "data/reference/approvals/**/*"
  - "server/app/core/access/**/*"
  - "server/app/core/stepup/**/*"
  - "server/app/modules/owners/**/*"
  - "server/app/modules/extracts/**/*"
  - "docs/architecture/security.md"
---

# Access, approvals and audit

The design is `docs/architecture/security.md`. Source: master plan Parts 4 and 9. Signing in proves who a person is; it grants nothing.

## Access

- Access is decided by two things only: the role a person holds and the area it covers. Not by who invited whom.
- One permission check, by role, area and action, is used by every request. It is closed by default.
- The permission matrix is kept as two machine-readable files in `data/reference/permissions/`: actions and routes. The check reads them and the tests are generated from them. Never add a special case in code.
- Where the matrix and the plan's prose differ, the matrix wins. The readings are in security.md section 6.
- A route the matrix does not list gets a row by the derived-row rules in security.md section 6. Changing a cell of the master plan's own matrix needs the owner.
- An assignment is one role over one area with start and end dates. A person can hold several.
- Each level manages only the levels below it, inside its own area. Exception: any member may add a sanchalaka in their own area (PA-37); a sanchalaka's addition takes effect only when a leader above over that area approves it (PA-53). One leader stops, restores, moves or ends a role of a member below them, alone, in one step (PA-44). Nobody acts on themselves or on the same level. No ordinary route acts on an owner; a different owner may lock one (PA-45). See security.md section 6.
- Nobody sees the statewide picture except owners, super admins and the data team's totals.
- The viewing switch governs browsing only. A read that belongs to a review task follows that task's own row and is logged with the task ID.
- The permissions reserved for the desktop application exist in the model and stay switched off until S58, which switches them on for desk sessions only.
- The technical team is not a role in the app.

## Approvals

- Two-person actions go through the one approvals mechanism: a request, one decision row per confirmer, and a policy per kind.
- Kinds: named data request, erasure, duplicate mark, withdrawal, form change, new owner, full export release, closing the census. Taking access away is not one (PA-44).
- The confirmer is a different eligible person. Nobody approves an action on their own records or their own request.
- Every action on the step-up list in security.md section 3 (PA-36) carries a step-up proof: a keyed hash over a single-use server challenge and the request body, made with a secret registered only with a fresh OTP and released by the app only after a local unlock. A flag or a timestamp from the phone is never accepted as proof.
- Whatever can be undone has an undo (reactivate, release a held record, reverse a duplicate mark). A counted record is never sent back to Held.

## Sign-in and sessions

- OTP goes only to invited or member numbers: six digits, valid 5 minutes, five tries, generated on the server, stored hashed, single use. The app shows one wording for every kind of refusal.
- The stand-in OTP route and any fixed code exist only off live. The live server refuses to start with them configured.
- Tokens are opaque and stored hashed; every request checks the session, the member's state and the phone binding. The refresh token rotates on every use.
- One active phone per member. All session tokens die on deactivation, a new phone or a lost-phone report.
- The upload credential is separate: it sends records and checks in, reads nothing, and survives all of the above. Records that arrive on it alone are held.
- An invitation is for one number, one role and one area, valid 7 days, used once. Its link carries no secret. There is no invitation SMS.

## Audit

- Record: sign-ins, invitations, role and area changes, every read of a named record, every record version, every decision on duplicates, withdrawals and erasures, every data request from request to file, every export run, form changes, messages sent, settings changed, refusals, failed OTPs and failed step-up proofs.
- Each entry holds the actor type (member, system, or a named technical person), who, what, when and from which device, with record IDs and no personal details.
- Reasons are coded. A free-text note stays with its workflow row and is never copied to the audit trail, a digest, a notice or a push.
- Append-only. Tamper evidence comes from a checkpoint written to the ledger every 5 minutes, not from a per-row chain. Nothing can switch logging off.

## Conventions added during implementation

- **An audit action** (S02) is one entry in `app/core/audit/actions.py`: its name (`noun.verb`), and each detail key with its kind: `ID`, `CODE`, `NUMBER`, `FLAG`, `SETTING` (a key of the `config` table), `KEYED_HASH` or `ROUTE`. There is no kind for text, and a number has at most eight digits, so a mobile number cannot pass. Anything undeclared raises.
- **Writing** (S02): `audit.write(db, "action", subject=("kind", id), detail={...})` in the transaction of the change itself, so neither is stored without the other. The actor comes from the context: the gate names the member, the worker the system, a tool `OPERATOR_ID`. Nobody named is an error.
- A refusal at the gate is written as `access.refused` with the actor `system`, because the caller is not known (S02).
- **Who a member is** (S05): `app/core/routes/member_resolver.py` reads session, member and phone in one query and gives the handler `request.state.caller` with `member_id`, `device_id` and `session_id`. The five state answers and their order are in `session_state.py`, which the refresh route shares.
- **The upload credential** (S08) comes in `X-Upload-Credential`, and only the resolver of the class `device-upload` looks at it (`app/modules/sync/resolver.py`). It takes a live session first, by the same `live_session` as the member routes, and writes nothing.
- **Secrets that a phone holds** (S05) come from `app/core/tokens.py`: 32 random bytes with the prefix `cca_` (access), `ccr_` (refresh) or `ccu_` (upload credential), stored as SHA-256. The log hides whatever begins like one. A new kind of token gets a prefix there and in `app/core/logging/redaction.py`.
- **The roles of a member** reach the access lifetime through `app.state.sessions.roles_of`, which gives none until S22.
- **Lock order** (S05): the member's row, then codes, phones and sessions, then the audit trail. So a route writes its audit rows last.
- **A question with a daily limit** (S15, `modules/quality/already_counted/`): the limit is a row of `config`, and the member's rows since midnight in India are counted under a lock of the member (`FOR NO KEY UPDATE`, for which no arriving household waits). Every call has its audit entry, a refused one too (`ApiError(…, keeps_work=True)`). The phone's ID of the question is the row's key, so a repeat is answered and not counted.
- **A route that asks for a step-up proof** (S19): `@declare(..., step_up=True)`, and the function takes `answered: StepUp` (from `app.core.stepup`), the ID of the challenge, for the audit entry or a decision row; one that does not need it names it `_`. One without the other stops the start, and so does a query parameter. The check refuses, uses the challenge up and writes `stepup.failed` by itself; the handler does nothing for it. In tests a phone confirms with `server/tests/signin/confirming.py`.
- The sign-in tests (`server/tests/signin/conftest.py`) search their log and audit trail for every number, code, token and credential they saw, after each test.
