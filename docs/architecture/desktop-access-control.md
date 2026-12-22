# Desktop access control, privacy and the law

Who may use the desktop application, what each person may see and export, how it is logged and taken away, and what Indian data-protection law asks of it. The server decides every request; the desktop decides nothing. Decisions: ADR-0047; extends [security.md](security.md) (sections 2, 6, 8, 9) and ADR-0026. Built in S58, S60 and S69; checked in S70. Sections: 1 locks, 2 grants and the `viewer` role, 3 field groups, 4 small numbers, 5 audit, 6 law, 7 computers, phones and recovery.

## 1. Three locks on every desk request

A desk request is answered only if all three pass, in the one permission check (ADR-0026), with the area limit inside the query:

1. **A desk session**, a row of the desktop's own table `desk_session` (S60; the phone's `session` table is not used), on a bound computer, not idle for 30 minutes, under 12 hours old. A phone session's token is unknown on every desk route and a desk session's on every phone route (`sign_in_required`), and the API process mounts no desk route (the route registry's `client` field, S58).
2. **The role and area rule**, exactly as in the app: the person's assignments decide the areas. A desk session never widens a role. A stopped member or a locked owner (`frozen`) is refused at once (PA-44, PA-45; security.md section 2).
3. **A desk grant** naming the rights below, given by an owner, not expired, not revoked. One exception, so the first owners can start: an owner with no grant may sign in and reach only the routes that need no grant right (their own details, desk grants and computers); every data route needs a grant (engineering default, S58).

## 2. Desk grants

| Right | Lets the person | Given by | Area |
| --- | --- | --- | --- |
| `stats` | Totals, percentages, crosses, trends, maps, summaries; below taluk level a cell under 5 is hidden (Part 22) | One owner | Their assignment areas |
| `records` | Browse and search named records; open a household; see small cells | One owner | Their assignment areas |
| `export` | Export series with the profile field group only (no names, no numbers) | An owner, confirmed once by a different owner with their own authenticator code on a bound computer, recorded on the grant itself (`confirmed_by`, `confirmed_at`, `confirm_totp_step`; S58). No approval kind: S33's approvals are not used | Their assignment areas |
| `export_named` | Add the named field group to their series | As `export` | Their assignment areas; the whole state only for owners and super admins (Part 22: nobody reaches statewide named data by default). Never a `viewer` |
| `export_contact` | Add the contact field group: mobile numbers of households that consented to contact | As `export` | As `export_named`. Never a `viewer` |
| `audit` | Audit search (owners and super admins); the export register (owners only, S58's `desk.audit`). Desk grant lists need only the owner's `desk.grant` action (S58) | Owners | State. Never a `viewer` |

- **Expected holders** (engineering default): owners, super admins and the data team, state; admins, their assigned districts (an admin is never assigned the state: Part 4); other senior officials, as `viewer`, their assigned districts. Because statewide named data is only for owners and super admins, the data team (which holds the state) never holds `export_named` or `export_contact`. At least two owners must exist before anyone has an export right, since nobody confirms their own request.
- **The `viewer` role** (OQ-36, resolved 2026-12-21): desk-only. An owner assigns it to one or more districts, never the state. It holds no action in the phone app, and the phone's OTP request treats a number whose only role is `viewer` as not invited, with the usual identical answer (S58; existing members are unaffected). A viewer may hold `stats`, `records` and `export` (profile group only, with the usual second-owner confirmation); the server refuses `export_named`, `export_contact` and `audit` for a viewer whoever asks, and never shows a viewer collector identities. A person who also holds another role gets the named, contact and audit rights only in that role's areas, never in areas held only as a viewer (S58's resolver).
- The desk `records` right takes the place of the phone app's viewing switch (PA-14) for desk reads: the switch governs browsing in the app only (settled 2026-12-21).
- A grant lasts 180 days (settled 2026-12-21) and is renewed by one owner after looking at the holder's export register, with the same rights and their original confirmation; a grant that expired at most 30 days ago can still be renewed this way, later it is a new grant (engineering default, S58). From 30 days before the end, the holder's Home says when access ends and to ask an owner (read from `GET /v1/desk/me` at sign-in; no extra request). An expired grant refuses every data route and the key part, so the computer's dataset cannot be opened; the series keep their watermarks, and a renewal lets them continue where they stopped (S64). Only an ended grant, a narrowed scope or a removed computer closes a series (engineering default).
- A grant is ended by any owner at once, with a reason; ending a grant, stopping the member, locking an owner's account (PA-45), or the end of the member's role stops every desk request and makes their local datasets unopenable (desktop-application section 5).
- **Keep it simple** (owner instruction, 2026-12-21): no extra approval for each export run, each view or each saved file. The second owner is asked once, when the export right is given. Every run and every save is still logged and shown to owners.

## 3. Field groups

| Group | Holds | Who |
| --- | --- | --- |
| Area | Counts only, no rows | `stats` |
| Profile | Area IDs to village, status, household and person coded answers, age band, analysis groups, collection day, form version, added answers | `export`; viewing needs `records` |
| Named | Household reference, head's name, people's names, birth date or stated age | `records` to view; `export_named` to export |
| Contact | Mobile numbers, only for households whose contact consent is yes | `records` to view the last four digits; full number on opening a household, logged; `export_contact` to export. A household without contact consent shows no digit anywhere on the desktop. Search by mobile number (`records` only) matches every household in the caller's areas, consented or not, shows the last four digits only for consented ones, and is logged by kind (S62) |
| Not available on the desktop | Coordinates and accuracy, device IDs, flags, notes, submission bytes, name keys | Nobody. Owners may propose a coordinates rule later; it needs its own amendment (Part 22: "a map of single households would need its own decision") |

Collector identities are shown to admins and above only, in the collector report (Part 22). The data team's desk use is limited to what its role reads in the app (engineering default).

## 4. Small numbers and aggregation

- Below taluk level, a cell under 5 is shown as "fewer than 5" to anyone without `records` (Part 22). Totals are computed after suppression so the hidden cell cannot be worked out from one table (engineering default: when one cell of a row or a column is hidden, the next-smallest cell of that row or column is hidden too, and row and column totals are checked so no hidden cell can be worked out by subtraction).
- Maps colour districts and taluks only; hobli and village maps wait for their boundaries (D5) and follow the same rule.

## 5. Audit and the owners' view

Every desk action writes an audit entry with IDs and codes only (security.md section 9): sign-in and computer binding; each list page and each named record opened (`record.read_named`); each search (its kind, never its terms); each statistics query's filters as codes; each export run created, chunk served, run verified or failed; each file saved with its purpose and save ID; each grant given, renewed, ended. A reading alarm like the app's (security.md section 10) fires for more than 2,000 named rows read in an hour, counting every named row on a list page as well as each record opened, and a search alarm fires for more than 100 searches in an hour (settled 2026-12-21). Both are counted by the desk process itself (S61, S62), with no scheduled job; when one fires, the desk process queues one worker job, which sends the alert to the owners. Owners see in the daily digest: desk sign-ins, runs, saves, alarms, authenticator resets and computers removed. Audit search reads through the reading login, from the standby where there is one (S69). Audit is kept at least one year (master plan Part 10; the Rules' one-year minimum, section 6).

## 6. Indian law: what is known, and what a lawyer must confirm

Researched 2026-12-21 for planning. Not legal advice. The lawyer's review (D3) is widened to cover the desktop (OQ-37).

| Point | What the sources say | Status |
| --- | --- | --- |
| The Digital Personal Data Protection Act, 2023 and Rules, 2025 | Rules notified November 2025; Board provisions in force; most duties of a data fiduciary (notice, security, breach reporting, retention, rights) start about 13 May 2027, during the count. A proposal to bring that forward was not found notified. | Verified from the Act and Rules text and government releases; the exact date: lawyer |
| Who is responsible | The committee or the registered body that decides why and how data is processed is the data fiduciary, also for copies on its officials' computers | Lawyer to confirm (D2, D3) |
| Notice and purpose | Consent covers only the purposes in the notice. Analysis, reports and exports to authorised officials must be named in the notice families hear **before** collection (PA-43) | Verified as a duty; wording: lawyer |
| Security safeguards (Rule 6) | Encryption or masking, access control, logs and monitoring, backups, logs kept at least one year, processor contracts | Verified; this design follows it |
| Breach | Tell affected people without delay; a detailed report to the Board within 72 hours. A lost unencrypted pen drive is a breach. | Verified; procedure in S46 and S69 |
| Erasure | Erase when consent is withdrawn or the purpose is served; ensure processors erase too. Copies the organisation controls are in scope. | Verified as a duty; how it applies to saved files: lawyer |
| Children | Under 18 is a child; data needs a parent's or guardian's verifiable consent | Verified; the plan records the respondent as consenting as parent or guardian (Part 9); lawyer (D3) |
| Caste or community data | No special category in the Act; sensitivity is one factor in being named a significant data fiduciary | Verified; risk of designation: lawyer |
| The older IT Act rules (2011) | Stay in force until the Act's later provisions start | Reported by law firms; lawyer |
| CERT-In directions (2022) | 6-hour incident reports, logs kept 180 days in India, for bodies they cover | Whether a society is covered: lawyer |

Sources are listed in the review report (docs/audits/2026-12-21-desktop-review/README.md). **What the design does about it**: the consent notice names the desk purposes (PA-43, S13); exports default to the least data; every export right needs two owners; every run and save is logged with its purpose; local copies are encrypted and unopenable after revocation; erasure follows into local datasets and flags saved files; audit and logs are kept at least one year in India; breach steps for a lost computer or drive are written (S69). Nothing in this file claims the system is compliant; the lawyer's view is a G4 row.

## 7. Computers, phones and recovery

- **Sign-in** is the mobile number, an OTP by SMS, then a 6-digit code from an authenticator app on the person's phone (Part 22). The phone that receives the SMS and the phone with the authenticator are usually the same phone; that is accepted (assumption: the people are known to the owners, and a lost phone is reported).
- **A lost or changed phone.** Any owner other than the person resets the authenticator after speaking to the person on a known number (procedure, S69). The reset is audited, reported in the owners' digest, and opens a 24-hour window in which the person's next sign-in sets up a new authenticator; after that the window closes and the owner resets again (engineering default). The technical team is needed only when no other owner can act.
- **A lost or stolen computer.** The person removes it from their other linked computer, or any owner removes it; its session ends and its key part is never released again, so its dataset cannot be opened. Saved files on it follow the lost-drive procedure (S69).
- **Two computers** at most per person, each with its own downloads. Signing in on one ends the desk session on the other.
- **Reinstalling** removes the app's data on Windows; the computer then links again, replacing the old link in one step (S60).
- **Shared computers and shared Windows accounts.** Every opening of the app asks for the authenticator code; one member's session can never obtain another member's key part (desktop-application section 5).
