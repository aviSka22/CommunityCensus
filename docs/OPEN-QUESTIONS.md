# Open questions and decisions

The one place for anything undecided, and for how each earlier question was settled. Stage files, the roadmap and the ledger link here by ID and do not restate the question.

- **Part A**: the few decisions that need the owner. Nothing else waits for him.
- **Part B**: the master plan's own seventeen decisions (D1 to D17), and where each stands.
- **Part C**: questions raised by planning (OQ-01 onward), and how each was settled.
- **Part D**: inputs that people supply, with the stand-in used until each arrives.
- **Part E**: what the master plan says it could not verify.

**The rule** (plan amendment PA-02). A decision that the master plan makes with a recommendation is adopted as the default. A question that technical research and established practice can settle is settled with a documented default. Accounts, hosting, legal review and credentials are inputs with stand-ins and never block engineering. The owner can overrule any default; the change is recorded here and in `docs/plan-amendments.md`.

**States.** *Owner decision*: only the owner can settle it. *Default adopted*: work follows the stated default, which the owner may overrule. *Resolved*: settled, with the document that holds the answer. *Input*: something people supply.

## Part A. Decisions that need the owner

| # | Decision | Needed before | What happens until then |
| --- | --- | --- | --- |
| 1 | Approve the roadmap and plan amendments, and give one instruction to start | Any implementation | Nothing is built |
| 2 | OQ-22: the permanent application ID for Android and iPhone, and which account publishes first | The first store upload (gate G1) | A placeholder ID is used in development and preview builds |
| 3 | D15: the closing date and how long named data is kept | Gate G3, and the closure tools | No closure or retention job exists |
| 4 | Three go or no-go sign-offs: the pilot (G1), the Android opening (G2), the whole state (G3) | Each gate | Engineering continues past each gate; nothing reaches real members |
| 5 | OQ-28: what the app does when a phone's database key is missing | S06 is built (the first stage that stores records) | Stage files describe the case only as "as decided by the owner" and test what both answers share: no file deleted or overwritten, no record lost, the event reported at check-in. S06 as written builds one of the two answers; see OQ-28. |

Defaults the owner may wish to look at, because each is a product choice made on his behalf. No action is needed for work to proceed.

| Default | Where |
| --- | --- |
| A member may discard their own unfinished draft | OQ-21, PA-11 |
| The viewing switch governs browsing; review tasks can always read their own records | PA-14 |
| A full export may be released outside backup custody only by two owners | OQ-23, PA-09 |
| The iPhone app is distributed unlisted, by link | OQ-24, PA-08 |
| The declined tally is a count per village, shown on no screen | OQ-11 |
| A record is held only because of the member's or phone's state, never its content | OQ-18 |
| Erasure needs two approvers, one of them an owner | PA-20 |

## Part B. The master plan's decisions

From "Decisions that need your approval" in the master plan. The plan's wording and recommendation are in the plan; this table says where each stands.

| ID | Decision | State | Effect on the work |
| --- | --- | --- | --- |
| D1 | Team and money | Owner and committee; a matter between people | Not an engineering gate (PA-02) |
| D2 | The body that owns the data and the store accounts | Input | Needed at G1 for store uploads. Placeholders until then. |
| D3 | One adult answering for the family; children's details; the notice wording | Input: the lawyer's written view | Needed at G1, before real family data. The design follows the plan. |
| D4 | The frozen form | Default adopted: the Part 7 questions with the three additions are form version 1, with placeholder sub-community names | Final content needed at G1 |
| D5 | Source of hobli, village and ward lists, and Kannada names | Partly answered. On 2026-12-19 Avi told the planning session to write the Kannada names of districts and taluks itself; they are in `data/reference/places/`, awaiting a native reader's check. The source for lists below taluk is an input. | Synthetic lists below taluk until supplied; real lists and the native check needed at G1 |
| D6 | Named owners, super admins and data team, and the rule they sign | Input | Needed at G1 |
| D7 | Where the data team manages the form | Default adopted: in the app's Forms area | S56 is planned on it |
| D8 | The order of opening | Default adopted: first districts on Android, then the whole state with the complete release | Gates G2 and G3 |
| D9 | How named data leaves the system before analytics | Default adopted: only by the request route, plus the weekly totals sheet | S47 |
| D10 | Quality essentials in the first release | Default adopted: all five | S15, S37, S40 |
| D11 | "District-level leadership" | Default adopted: the admin role assigned to a district | S22 |
| D12 | Three behaviours that differ from the draft | Default adopted: all three | S16, S17, S27, S28 |
| D13 | The default location rule | Default adopted: try everywhere; required only where set; never blocks saving | S15 |
| D14 | Hosting provider, budget, the outside security test | Input | The local production-like stack stands in. A provider checklist is ready (S03). Hosted environments needed at G1; the outside test at G2. |
| D15 | Retention after closure, and a closing date | **Owner decision** | Before G3 and C01 |
| D16 | The contract between Avi and the committee | A matter between people | Not an engineering gate |
| D17 | The app's name and store wording | Input, with a placeholder name | Needed at G2 for the store listing |

"For later, not now" in the plan: website or desktop for analytics (A01); a read-only analyst role (A01); each Priority 3 item (X01 to X04); a visual designer for two weeks at the start (would improve S04; not budgeted).

## Part C. Questions raised by planning

| ID | Question | State | Answer and where it lives |
| --- | --- | --- | --- |
| OQ-01 | Requirement codes placed before what they need | Resolved | CO2 is delivered in S28. EN8: the name in S18; photo, role and area in S25. |
| OQ-02 | How leaders and owners are told things before announcements exist | Resolved | PA-03: inbox in S26, push in S41, composing in S55, one model |
| OQ-03 | When backups are built | Resolved | PA-04: scripts in S03, completed in S44 |
| OQ-04 | Do taluk leaders use the map | Resolved | The matrix reading: their own taluk card. `docs/architecture/security.md` section 6. |
| OQ-05 | How many people an erasure needs | Resolved | PA-20 |
| OQ-06 | Other places the matrix and the prose differ | Resolved | The matrix wins. Readings in security.md section 6. |
| OQ-07 | Corrections to a data team member's own entries | Resolved | A leader of the area raises it; a different data team member applies it |
| OQ-08 | Numbers the plan leaves open | Resolved | Defaults in security.md section 10, kept in one configuration table, reviewed at each gate. Quality-check thresholds are set as defaults in S40. |
| OQ-09 | Technical choices the plan leaves open | Resolved | ADR-0021 to ADR-0036 |
| OQ-10 | Repository layout | Resolved | ADR-0002, adopted |
| OQ-11 | The declined tally | Default adopted | A count per village on the phone, sent as a number at check-in, stored on the server, shown on no screen in the first release. It is kept for the closing method note. |
| OQ-12 | The demonstration sign-in, and "ask to leave" | Resolved | Demonstration numbers reach the test environment only (security.md section 1). "Ask to leave" sends a request to the member's leader, who deactivates the member (S27). |
| OQ-13 | An Apple account for early iPhone builds | Resolved | Simulator builds in CI need no account. Builds for real iPhones need the organisation's account ([X]). |
| OQ-14 | The Karnataka boundary files | Partly resolved | (a) In the repository since 2026-12-19, unchanged, in `data/boundaries/`. (b) Terms of use, (c) who prepared them, (d) a yes to 240 as the list of taluks: inputs, needed at G2 when the map reaches members. (e) Kannada names: written, awaiting a native reader (D5). (f) Missing codes: the area's own ID is the key. |
| OQ-15 | Who changes the form before the Forms area exists | Resolved | The technical team publishes versions from reviewed files until S56 |
| OQ-16 | Who writes and reviews Kannada wording | Input | A session writes it marked "awaiting review". A named native reader must check the collection flow before G1 and everything before G2. On 2026-12-19 Avi told the session to write the district and taluk names itself; whether that extends to the app's wording has not been asked. |
| OQ-17 | Schedule details | Noted | No dates are tracked in these documents, with one exception that is a field constraint, not a schedule: no field work from 9 to 28 February 2027 (Part 17), an input at G1 and G2 (Part D). No other effect on the work. |
| OQ-18 | What sends a record to Held; out-of-area entries; "returned" | Default adopted | `docs/architecture/sync-protocol.md` section 7 and `data-model.md` section 5 |
| OQ-19 | The form test group and the update pilot group | Resolved | Flags set on the server; the check-in tells the phone |
| OQ-20 | Acceptance steps a session cannot do | Resolved | PA-01 and `docs/FIELD-VERIFICATION.md` |
| OQ-21 | May a member discard a draft | Default adopted | Yes, their own unfinished draft, after a confirmation; it is erased (PA-11). The app never removes a draft by itself. |
| OQ-22 | The permanent application ID, and which account publishes first | **Owner decision** | It cannot be changed after the first upload. Part A, row 2. |
| OQ-23 | Who may release a full export outside backup custody | Default adopted | Two owners. No release route is switched on until the owner confirms; custody runs only. |
| OQ-24 | iPhone listing: unlisted or public | Default adopted | Unlisted, by link; public listing as the fallback. Owner's choice before G3. |
| OQ-25 | How a collector reports a record entered by mistake | Default adopted | A correction request of the kind "this record should not exist", taken by a leader to the two-person withdrawal path |
| OQ-26 | A village or hamlet missing from the picker | Default adopted | Helper text: choose the main village the hamlet belongs to. A typed hamlet name would be a new form question, for the form freeze (D4). |
| OQ-27 | Signed over-the-air updates need a paid plan tier | Default adopted | Updates are signed. If the tier is not taken, code updates are switched off and wording is served from the census server. The cost is the owner's call. |
| OQ-28 | A phone's database key is missing (the key store lost it, or it cannot be read) | **Owner decision** | Two documents disagree. `docs/architecture/sync-protocol.md` section 9: the app stops collection and reports. `docs/architecture/security.md` section 5 and decision record 0024: the app sets the unreadable file aside, untouched, opens a fresh file so collection continues, and reports. Either way no file is deleted or overwritten and the set-aside file can be read again if the key returns. Found in the final revalidation (2026-12-20); left undecided on the owner's instruction. S06 activity 4 and its criterion on the set-aside path follow security.md; if the owner chooses sync-protocol's answer, S06 changes and a plan-amendments row records it. Cited by S09, S16, S17, S52, S57. Part A, row 5. |

When something here changes: write the answer and who gave it, change the state, and update the stage files that cite it. Do not delete a row.

## Part D. Inputs people supply

From Parts 17 and 21 of the master plan. No input blocks a stage: each has a stand-in, and each is a row in `docs/FIELD-VERIFICATION.md` under the gate that needs it.

| Input | Who | Stand-in until it arrives | Needed at |
| --- | --- | --- | --- |
| The registered body, its D-U-N-S number, a website | Committee | Placeholder name and IDs | G1 |
| Google Play developer account | Committee, with Avi | CI signing key | G1 |
| Apple developer account in the organisation's name | Committee, with Avi | Simulator builds | Asked for before the pilot (Part 17), so iPhones can join it through TestFlight; required at G3 (the plan's Stage 6) |
| SMS sender and OTP template registration | Avi | The stand-in OTP route, on development and test only | G1 |
| Hosting account and budget (D14) | Avi | The local production-like stack | G1 |
| The frozen form, the 26 names, the ration card wording (D4) | Committee | Form version 1 with placeholder names | G1 |
| Hobli, village and ward lists (D5) | Avi, then the committee | A synthetic list of realistic size | G1 |
| A native reader for Kannada wording and place names (OQ-16) | Not named | Session-written Kannada marked "awaiting review" | G1 for the collection flow; G2 for the rest |
| The lawyer's review (D3) | Committee | The design follows the plan | G1 |
| Named owners, super admins, data team; the signed rule (D6) | Committee | Synthetic members | G1 |
| Name, logo and colours (D17) | Committee | Placeholder name and palette | G2 |
| A low-cost reference phone and a device set of at least eight | Avi | The CI emulator | G1 for the reference phone and the set's Android phones and tablet (the plan's Stage 2 is accepted on the device set); G2 for their Stage 5 run; G3 for the set's iPhones and iPad (PA-23) |
| Pilot taluks, leaders, trainers, slips or stickers | Committee | None needed for engineering | G1 |
| A place to sync named in each taluk, such as a taluk meeting or a sangha office with Wi-Fi (Part 8, "a sync point") | Committee | None needed for engineering | G1 for the pilot taluks; G2 for the first wave, then each taluk as it is brought in |
| Field dates clear of the national census: no field work from 9 to 28 February 2027 (Part 17) | Committee, the owner | None needed for engineering | G1 for the pilot dates; G2 for the order of waves |
| A second technical person | Avi | The written runbooks | G2 |
| An outside security tester | Avi | The scripted attacks of S52 | G2 |
| Boundary files: terms of use, preparer, a yes to 240 taluks (OQ-14) | Avi | The files as supplied | G2 |
| Trainers and the committee's support people | Committee | None needed for engineering | G2 |
| The announcement rule signed by senders | Committee | None needed for engineering | G3 |

## Part E. What the plan says it could not verify

The master plan ends with 24 unverified points. They are not copied here. Checked since, on 2026-12-19: the Expo SDK facts (confirmed); Google Play's one-time fee (25 US dollars, from a secondary source); that iPhone simulator builds need no Apple account (confirmed). Still unverified and able to change a stage: the official number of taluks (S35, S36); Google Play's rules for an app that records caste, and whether the stores require an account-closing option (S27, S54); how the encrypted database and key store behave on low-cost Android phones across system updates (S06, S21); the India date for Android developer verification of directly installed apps (S29, S54); whether the chosen host offers write-once storage and a readable standby (S03, S44, S48).
