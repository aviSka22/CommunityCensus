# Open questions and decisions

The one place for anything undecided, and for how each earlier question was settled. Stage files, the roadmap and the ledger link here by ID and do not restate the question.

- **Part A**: the few decisions that need the owner. Nothing else waits for him.
- **Part B**: the master plan's own seventeen decisions (D1 to D17), and where each stands.
- **Part C**: questions raised by planning (OQ-01 onward), and how each was settled.
- **Part D**: inputs that people supply, with the stand-in used until each arrives.
- **Part E**: what the master plan says it could not verify.
- **Part F**: the open owner decisions in detail: the question, what every answer shares, the options and what each means.

**The rule** (plan amendment PA-02). A decision that the master plan makes with a recommendation is adopted as the default. A question that technical research and established practice can settle is settled with a documented default. Accounts, hosting, legal review and credentials are inputs with stand-ins and never block engineering. The owner can overrule any default; the change is recorded here and in `docs/plan-amendments.md`.

**States.** *Owner decision*: only the owner can settle it. *Default adopted*: work follows the stated default, which the owner may overrule. *Resolved*: settled, with the document that holds the answer. *Input*: something people supply.

## Part A. Decisions that need the owner

| # | Decision | Needed before | What happens until then |
| --- | --- | --- | --- |
| 1 | **Answered 2026-12-22.** Approve the roadmap and plan amendments, and give one instruction to start: the owner wrote "I authorise implementation. Begin Stage 1." It is quoted in PROGRESS | Any implementation | Building has begun |
| 2 | OQ-22: the permanent application ID for Android and iPhone, and which account publishes first | The first store upload (gate G1) | A placeholder ID is used in development and preview builds |
| 3 | D15: the closing date and how long named data is kept | A provisional closing date at gate G2 (Part 19's go-live checklist; IN-G2-08); the decision at gate G3, and the closure tools | No closure or retention job exists |
| 4 | Four go or no-go sign-offs: the pilot (G1), the Android opening (G2), the whole state (G3), the desktop application on live data (G4) | Each gate | Engineering continues past each gate; no one new is let in until it is signed (ROADMAP, "Release gates") |
| 5 | During the build: let sessions keep `main` moved up to the build branch at each stage close (fast-forward only), or make the build branch the repository's default branch (PA-48). Done once: on 2026-12-22 the owner wrote "Move main up" and `main` was fast-forwarded to the sign-off commit. With the start instruction the owner wrote "Do not push to main", so making the build branch the default branch is the open choice | Stage 1 | Scheduled and hand-started CI runs only from the default branch, so nightly suites would test an old `main`. Default: sessions do not push to `main`; work goes on, and the nightly runs are recorded as waiting (ROADMAP rule 5) |
| 6 | Before Stage 1: a spending limit for CI minutes on the private repository (PA-48) | Stage 1 | The free allowance; when it runs out, phone checks wait and are recorded (ROADMAP rule 5). Since 2026-12-22 the repository is public and its standard runners cost nothing; the question returns if it is made private again |
| 7 | Who is the technical person after handover, and whether the closure tools (C01) and yearly upkeep (M01) are to be planned (PA-50) | Handover, after G3 | Nothing waits; `docs/handover.md` lists what still needs a technical person |
| 8 | May the production builds that S29 attaches to a release tag be public, now that the repository is? A build signed with the upload key that somebody installs from there cannot be updated by the store; the only way out is to uninstall it, which destroys families not yet sent | S29's first production tag | S29 keeps production builds in a draft release, once it has tried out that nobody without write access sees one (assumption); preview builds may be public |

Defaults the owner may wish to look at, because each is a product choice made on the owner's behalf. No action is needed for work to proceed.

| Default | Where |
| --- | --- |
| A member may discard their own unfinished draft | OQ-21, PA-11 |
| The viewing switch governs browsing; review tasks can always read their own records | PA-14 |
| A full export may be released outside backup custody only by two owners | OQ-23, PA-09 |
| The iPhone app is distributed unlisted, by link | OQ-24, PA-08 |
| The declined tally is a count per village, shown on no screen | OQ-11 |
| A record is held only because of the member's or phone's state, never its content | OQ-18 |
| Erasure needs two approvers, one of them an owner | PA-20 |
| A replaced profile photo is kept, never deleted, until the retention decision (D15) | S25 |
| Push shows a fixed title per kind, never the sender's own | OQ-30 |
| Hobli leaders do not log families' requests | OQ-32 |
| A confirmed withdrawal cannot be undone | OQ-34 |
| Households that reach the server after the census closes are received and held, never refused ("stops taking" read as "stops counting") | OQ-33 |
| The write-once lock on nightly copies arrives with S44, after the pilot; until then S03's verified nightly copy and S31's restore protect the pilot's data. The owner may bring the lock forward to before the pilot: retention on the second storage account in S03, and one G1 row | PA-23; release-and-operations section 7 |
| The device set's Android phones and tablet are needed at G1, as the plan's Stage 2 acceptance requires. The owner may accept them at G2 instead, which changes that acceptance | PA-23 |
| Twenty full-size checks (7 of S48, 1 of S49, 12 of S51) are [X]: they run on hired hardware before G2, because the standard CI runner cannot hold the 30-lakh set. A paid large CI runner would keep them [A] | S48, S49, S51 |
| iPhones join the pilot only after S31's iPhone row passes on a real iPhone; otherwise the pilot is Android only. The owner may decide on Android only from the start | PA-23; S31 |
| The form-change acceptance of the plan's Stage 6 runs on the hosted test environment, so no trial question is asked of real families | PA-28; S56 |
| Records waiting on phones are still shown, as an area total only, "as last reported" and apart from the count, with no per-member view and no times; the owner asked to drop when phones were seen, not this total, and may drop it too | PA-29; S34, S35, S36, S42 |
| A fall in sync traffic across all phones (a day under a quarter of the week's daily average) raises the sync rule to the technical team, naming no phone or member, in place of Part 20's phones rule | PA-29; S45 |
| A household with no member aged 18 or over is recorded, flagged `head_under_18`, with a child as respondent, until the lawyer's view (D3) says otherwise; the owner may instead refuse such households | S12; D3 |
| Access tokens last 12 hours for sanchalakas and hobli leaders and 1 hour for every other role; revocation is still checked on every request | PA-34; ADR-0041 |
| Households uploaded while a session had expired are released at the member's next sign-in on the same phone, with no leader step | OQ-35; PA-34 |
| A held household reads "Sent, with your leader" to its collector | PA-34; design-system section 6 |
| The minimum-version guard gives 14 days' notice before it disables Add household, except for a build that damages data | PA-34; S18 |
| The three locked places stay open 15 minutes after an unlock; the app PIN exists only where the phone has no screen lock | PA-36; ADR-0043 |
| Nothing limits how many helpers a member may add, at the owner's instruction; the adder may undo an addition alone for 30 days | PA-37; ADR-0042 |
| Whoever invites a number is told at once that it belongs to a member who is switched off, or who already has the role. The sign-in tells nobody whether a number is known. The other way: save the request and let only the leader who decides see it | S24, "Create, by case" |
| A sanchalaka's helper waits for one leader's approval (owner's decision). Chosen for him, open to his review: the waiting person cannot sign in or collect; any leader above over that area decides, not only the nearest; a request never lapses; no reason is asked on "Do not approve"; a leader's own additions need no approval | PA-53; ADR-0055 |
| One leader stops, moves or restores a member below them alone, at once; restoring releases together the households held because the member was off; when a district or state role ends, the leader names the taluk where the person stays a sanchalaka | PA-44; ADR-0049; S27, S38 |
| Only an owner can be locked, by another owner, with no time limit; ending or replacing an owner is an operator command on the server, on the committee's written request | PA-45; ADR-0050; S41 |
| The owners are told when one person stops more than 20 members within an hour; nothing is blocked. The leader directly above is told by one notice when a member's phone keeps a file aside | PA-44, PA-47; S41, S27 |
| A wording fix in the phone app waits for a store release; the desktop application's own updater is unchanged | PA-46; ADR-0051; S29, S59 |
| "Where are you meeting this family?" is its own first screen, before the notice; a family met somewhere else gets no location reading and is left out of the location quality checks | PA-39; S12, S15, S40 |
| Two answers on a member's row are preset (gender from the relation, "lives here") and the respondent is preset to the head; the timed trial before the form is frozen checks them against what families said | PA-39; S12, S21 |
| A phone marked lost is still bound again by the member's own fresh sign-in; the review's proposal never to bind it again was dropped, because one leader can mark a phone lost and a forced reinstall destroys unsent records | PA-34; ADR-0041 |
| Nothing is added to the phone form for the desktop; places are grouped by the household's own area. Frozen lists (D4) include "never went to school" in order and fixed income and land bands; analysis groups and regions live in the desktop's own file | PA-42; S06, S10, S63 |
| The consent notice names analysis, statistics and exports to the organisation's authorised officials, in the lawyer's words | PA-43; S13; OQ-37 |
| Desktop exports: an export right is confirmed once by a second owner, never per run; statewide named data only for owners and super admins; grants last 180 days; coordinates never leave the server; mobile numbers only for households that agreed to contact | PA-41; ADR-0047 |
| The desktop's local dataset opens only online, so revocation locks it; files saved out are Excel with a password or CSV in an encrypted ZIP unless the person gives a reason | PA-41; ADR-0047; desktop-application section 5 |
| The desk process reads the standby where the host has one; without one, the primary with limits, and S70 decides whether a standby is needed for G4 | OQ-38; ADR-0048 |
| Search by mobile number covers every household in the caller's areas for holders of the `records` right (they can open those records anyway); results show the last four digits only for households that agreed to contact; every search is logged | ADR-0047; S62 |
| The reading alarm counts every named row read, on list pages too, and fires above 2,000 named rows in an hour; the search alarm fires above 100 searches in an hour | desktop-access-control section 5; S61, S62 |
| An owner with no desk grant may sign in to the desktop to give and confirm grants; every data route still needs a grant | ADR-0047; S58, S60 |

## Part B. The master plan's decisions

From "Decisions that need your approval" in the master plan. The plan's wording and recommendation are in the plan; this table says where each stands.

| ID | Decision | State | Effect on the work |
| --- | --- | --- | --- |
| D1 | Team and money | Owner and committee; a matter between people | Not an engineering gate (PA-02) |
| D2 | The body that owns the data and the store accounts | Input | Needed at G1 for store uploads. Placeholders until then. |
| D3 | One adult answering for the family; children's details; the notice wording | Input: the lawyer's written view | Needed at G1, before real family data. The design follows the plan: the respondent is a member aged 18 or over whenever the household has one, and is recorded as consenting for each child as parent or guardian (Part 9). The lawyer is also asked about an adult respondent who is not a child's parent or guardian, and about a household with no adult, which is recorded with Part 7's flag `head_under_18` until the lawyer says otherwise. Also asked (PA-51, final review): if one adult asks for erasure, may the whole household's record be erased, or must one person be removable? Erasure is built per household (S39); nothing is changed until the lawyer answers. |
| D4 | The frozen form | Default adopted: the Part 7 questions with the three additions are form version 1, with placeholder sub-community names | Final content needed at G1 |
| D5 | Source of hobli, village and ward lists, and Kannada names | Partly answered. On 2026-12-19 Avi told the planning session to write the Kannada names of districts and taluks itself; they are in `data/reference/places/`, awaiting a native reader's check. The source for lists below taluk is an input. Each village and ward in it needs a hobli (PA-58); where an official source gives none for a ward, how the list names one is settled when the lists arrive. | Synthetic lists below taluk until supplied; real lists and the native check needed at G1 |
| D6 | Named owners, super admins and data team, and the rule they sign | Input | Needed at G1 |
| D7 | Where the data team manages the form | Default adopted: in the app's Forms area | S56 is planned on it |
| D8 | The order of opening | Default adopted: first districts on Android, then the whole state with the complete release | Gates G2 and G3 |
| D9 | How named data leaves the system before analytics | Default adopted: only by the request route, plus the weekly totals sheet | S47 |
| D10 | Quality essentials in the first release | Default adopted: all five | S15, S37, S40 |
| D11 | "District-level leadership" | Default adopted: the admin role assigned to a district | S22 |
| D12 | Three behaviours that differ from the draft | Default adopted: all three | S16, S17, S27, S28 |
| D13 | The default location rule | Default adopted: try everywhere; required only where set; never blocks saving | S15 |
| D14 | Hosting provider, budget, the outside security test | Input | The local production-like stack stands in. A provider checklist is ready (S03). Hosted environments needed at G1; the outside test at G2. |
| D15 | Retention after closure, and a closing date | **Owner decision** | A provisional closing date at G2 (IN-G2-08); the decision before G3 and C01 |
| D16 | The contract between Avi and the committee | A matter between people | Not an engineering gate |
| D17 | The app's name and store wording | Input, with a placeholder name | Needed at G2 for the store listing |

"For later, not now" in the plan: website or desktop for analytics (answered: an Electron desktop application, PA-40); a read-only analyst role (OQ-36, settled: a desk-only viewer role); each remaining Priority 3 item (X03, X04; X01 voice and X02 per-member delivery lists were dropped by the owner, PA-31 and PA-30); a visual designer for two weeks at the start (would improve S04; not budgeted).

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
| OQ-09 | Technical choices the plan leaves open | Resolved | ADR-0021 to ADR-0038 |
| OQ-10 | Repository layout | Resolved | ADR-0002, adopted |
| OQ-11 | The declined tally | Default adopted | A count per village on the phone, sent as a number at check-in, stored on the server, shown on no screen in the first release. It is kept for the closing method note. |
| OQ-12 | The demonstration sign-in, and "ask to leave" | Resolved | Demonstration numbers reach the test environment only (security.md section 1). "Ask to leave" sends a request to the member's leader, who deactivates the member (S27). |
| OQ-13 | An Apple account for early iPhone builds | Resolved | Simulator builds in CI need no account. Builds for real iPhones need the organisation's account ([X]). |
| OQ-14 | The Karnataka boundary files | Partly resolved | (a) In the repository since 2026-12-19, unchanged, in `data/boundaries/`. (b) Terms of use, (c) who prepared them, (d) a yes to 240 as the list of taluks: inputs, needed at G2 when the map reaches members. (e) Kannada names: written, awaiting a native reader (D5). (f) Missing codes: the area's own ID is the key. |
| OQ-15 | Who changes the form before the Forms area exists | Resolved | The technical team publishes versions from reviewed files until S56 |
| OQ-16 | Who writes and reviews Kannada wording | Input | A session writes it marked "awaiting review". A named native reader must check the collection flow before G1 and everything before G2. On 2026-12-19 Avi told the session to write the district and taluk names itself; whether that extends to the app's wording has not been asked. |
| OQ-17 | Schedule details | Noted | No dates are tracked in these documents, with one exception that is a field constraint, not a schedule: no field work from 9 to 28 February 2027 (Part 17), an input at G1 and G2 (Part D). No other effect on the work. |
| OQ-18 | What sends a record to Held; out-of-area entries; "returned" | Default adopted | `docs/architecture/sync-protocol.md` section 7 and `data-model.md` section 5 |
| OQ-19 | The form test group and the update pilot group | Resolved | Flags set on the server; the check-in tells the phone. Changed 2026-12-22 (PA-46): there is no update pilot group; the form test group stands |
| OQ-20 | Acceptance steps a session cannot do | Resolved | PA-01 and `docs/FIELD-VERIFICATION.md` |
| OQ-21 | May a member discard a draft | Default adopted | Yes, their own unfinished draft, after a confirmation; it is erased (PA-11). The app never removes a draft by itself. |
| OQ-22 | The permanent application ID, and which account publishes first | **Owner decision** | It cannot be changed after the first upload. Part A, row 2. |
| OQ-23 | Who may release a full export outside backup custody | Default adopted | Two owners. No release route is switched on until the owner confirms; custody runs only. Asking for a release is a route and a screen (S49), switched off until this is answered; the export itself is never a route or a screen (PA-09). |
| OQ-24 | iPhone listing: unlisted or public | Default adopted | Unlisted, by link; public listing as the fallback. Owner's choice before G3. |
| OQ-25 | How a collector reports a record entered by mistake | Default adopted | A correction request of the kind "this record should not exist", taken by a leader to the two-person withdrawal path |
| OQ-26 | A village or hamlet missing from the picker | Default adopted | Helper text: choose the main village the hamlet belongs to. A typed hamlet name would be a new form question, for the form freeze (D4). |
| OQ-27 | Signed over-the-air updates need a paid plan tier | Resolved | By the owner on 2026-12-22 (PA-46, ADR-0051): no over-the-air updates and no paid tier. Every change to the phone app goes through the stores; wording is not served from the census server. The earlier default (signed updates; wording from the server if the tier was not taken) is withdrawn. |
| OQ-28 | A member's database file on a phone cannot be opened: its key is missing, or the file is damaged | Resolved | By the owner on 2026-12-22 (PA-47, ADR-0052): option B, the same for a missing key and a damaged file. The file is kept aside untouched and collection carries on in a fresh file; the leader directly above is told by one notice; a kept file that opens again is sent by S16's sender for re-opened files. `sync-protocol.md` section 9 is corrected. S06 no longer waits. The brief is kept in Part F as the record. Cited by S06, S09, S16, S17, S52, S53, S57. |
| OQ-29 | Correcting a synced household's village or its list of people | Resolved | By the owner on 2026-12-21 (PA-39): option A. A household that has been sent is finished; nothing is added to it or changed from the phone, and no new correction kind is built. A person found later is entered as a new entry. Answer corrections (S38) and the two-person withdrawal with a new entry stay as written. Known effect, accepted: a new entry for a missed person looks like a duplicate of the first, and may be set aside at duplicate review (S37) or count that household twice. The earlier brief is kept in Part F. Cited by S34, S38, S40, S50 and sync-protocol section 8. |
| OQ-30 | The title a push shows for an announcement | Default adopted | A fixed title per notice kind, in the member's language (S41, `push-titles.yaml`), never the sender's own title, so no push carries a name or record details. Part 14's "title only" can also be read as the sender's title; the owner may choose that, and then the title is checked for names and numbers before it is sent. Raised by a stage writer (W-04). Cited by S41, S55. |
| OQ-31 | Following up an important announcement (Part 21, failure 13) | Resolved | By the owner on 2026-12-21 (PA-30): nothing about reading is sent back, so there are no counts and no lists of who has not read; an Important announcement stays at the top of each member's Home until opened, and a leader follows up an important instruction through the chain. The earlier default was counts only. Second audit AUD-A-05. Cited by S55. |
| OQ-32 | Who may log a family's request and ask for erasure | Default adopted | Taluk leaders and above, in their area (security.md section 6, derived row), because hobli leaders, an optional level, do no review work. Part 9 says "any leader"; the owner may widen it to hobli leaders. Second audit AUD-A-11. Cited by S33, S39. |
| OQ-33 | Households that reach the server after the census closes (C01) | Default adopted, for C01's planning | The plan says the server "stops taking" households collected after the closing time (Part 15, closing step 3) and that late uploads of households collected before it go to the held list. The outline reads "stops taking" as "stops counting": after-close households are received, receipted and held with reason `after_close`, never refused, because nothing authentic is ever thrown away (sync-protocol section 1, principle 4). The owner may choose to refuse them instead when C01 is planned. Second audit AUD-A-12. Cited by the after-the-first-release outline. |
| OQ-34 | Undoing a confirmed withdrawal | Default adopted | Not possible: Part 12's list of what can be undone does not include a withdrawal. A household withdrawn by mistake is entered again. The owner may ask for a two-person reversal like the duplicate mark's. Raised by a stage writer (W-09). Cited by S39. |
| OQ-35 | Who releases households that were uploaded on the credential while a session had expired | Default adopted | Nobody has to: they are released when the same member next signs in on the same phone and that phone lists them by ID and hash at its next check-in (PA-34; ADR-0041). The owner may instead ask for a leader to release them, as for a switched-off member. Households held because a member was stopped are released together when the member is restored (PA-44). Raised by the pre-build review of 2026-12-21. Cited by S17, S26. |
| OQ-36 | A read-only role for other senior people in the desktop application | Resolved | Settled by planning on 2026-12-21, at the owner's request to settle the smaller questions himself ("smartly handle all the edge cases and questions"). A desk-only role, `viewer`: assigned by an owner to districts, never the state; no action in the phone app, and a number whose only role is `viewer` is not invited on the phone; may hold `stats`, `records` and profile `export` (the export confirmed by a second owner as usual), never named or contact export or audit. Kept in its own table, never in `assignment` (S58). Why: Part 22 and the owner's message name "other specifically authorised senior officials"; giving them an admin role would hand them phone powers they do not need. |
| OQ-37 | The lawyer's view of the desktop application | Input (D3 widened) | Two parts. **Before G1**: the consent notice's wording names analysis, statistics and exports to authorised officials (PA-43). **Before G4**: whether copies on officials' computers and pen drives are processing by the organisation; how erasure applies to saved files; how erasure fits the one-year log minimum of the DPDP Rules; whether the CERT-In directions apply to the organisation; names of children in named exports; the risk of being named a significant data fiduciary. Research notes: desktop-access-control section 6. A G1 row (notice) and a G4 row (the rest). |
| OQ-38 | A readable standby for the desk process | Default adopted | The desk process reads the standby where the host gives one (D14). Without one it reads the primary with the reading login's limits, and S70's hosted load run decides: if sync's 95th percentile stays within 10 percent with desk load, no standby is needed; otherwise a standby becomes a G4 requirement and is recorded here. ADR-0048. |
| OQ-39 | Should live also refuse to start when the database has `fsync` off, as it does for `synchronous_commit` (S02, PA-51)? Found by the review of S09 (F13) | Default adopted | The server does not check it: no stage file names such a check, and a hosted database is not expected to let anyone turn it off (assumption). The host's answer is asked for in `ops/provider-checklist.md`, line 17, before gate G1. |
| OQ-40 | "How many people live in the household" is not a mandatory question, and once the first person's card is complete Next goes on with a family of one. Should the form ask once more before it takes one person as the whole family? Found by the review of S12 | Default adopted | It does not ask (engineering default): the number is on the page and Review lists every person. To be looked at in the pilot, G1. |
| OQ-41 | A family without a name yet stands on Resume draft with the time of its last change, and the question before a discard calls it by its village and the time when it was started (S13, activity 9 and its screens). With two such families in one village the member cannot match the two. Should the row of a family without a name say when it was started too? Found in the look at S13's pictures | Default adopted | Built as the stage says. Recommended: yes, one line more on such a row alone; it changes a screen's content, so it waits for the owner's word or the pilot, G1. |
| OQ-42 | A member who answers the phone's own question about the location with "Only this time" (Android) or "Allow Once" (iPhone) is not allowed to read it after a later start. S15 says that the question is put at most once, so that member's households then carry the reason `permission_refused`, though nobody refused, until they open the phone's settings from Location status. Should the app ask once more in that case? Found by the review of S15, by reading; no phone has shown it yet | Default adopted | Built as the stage says: once. Nothing is lost, and a household is never held up. To be looked at on real phones with S15's own checks, and in the pilot, G1. |
| OQ-43 | Should each nightly copy also be encrypted to a second key, made for that one file and thrown away, so that the run can open the finished file the same night? Found while building S17 | Default adopted | It is not (engineering default). ADR-0030 stays true: nobody but the two key holders can ever open a copy. Each night the plain copy is read to its end, every record in it is compared, and the stored file is held against the checksum of the one that was made. Only the step of `age` between the two is not proved the same night. One bad night costs nothing, because the next copy is whole again and a phone waits 7 days after a marker, and a fault of the program itself shows in CI, which opens copies with a key pair of its own. A second key would also not find the likelier mistake, a wrong `BACKUP_PUBLIC_KEY`: it opens the file all the same. Against that, a proposal for S44: a marker needs a restore check that has passed with the same key as the copy (`encryption.public_key_sha256` in the manifest), so that after a change of the key no marker comes until a key holder has opened a copy. Today only a check that failed stops the markers. |
| OQ-44 | On a phone without a screen lock the app has a PIN of its own. If somebody sets up a screen lock on that phone later, the app takes that lock from then on and asks for its PIN no more. So whoever holds such a phone can set up a screen lock of their own in its settings, and then open the saved families without the PIN. Should the app ask for its PIN once more before it trusts a screen lock that is new? Found while building S19 | Default adopted | Built as the stage says: the phone's own lock comes first (PA-36). The stricter rule: a screen lock that is newer than the PIN opens nothing until the PIN, or a sign-in with a code, was entered once. It costs a member who sets up a lock one more entry, once. Today it is about the member's own saved families only. From S24 on the same unlock confirms risky actions, such as making somebody a taluk leader, so it matters most for leaders: best answered before S24's part is in use, at the latest at gate G1. |

When something here changes: write the answer and who gave it, change the state, and update the stage files that cite it. Do not delete a row.

## Part D. Inputs people supply

From Parts 17 and 21 of the master plan. No input blocks a stage: each has a stand-in, and each is a row in `docs/FIELD-VERIFICATION.md` under the gate that needs it. Several have long waits (the registered body and its D-U-N-S number, the store accounts, the SMS sender registration, the lawyer, the village lists, signing certificates): the list in `docs/PLANNING-SIGNOFF.md` says which to start early.

| Input | Who | Stand-in until it arrives | Needed at |
| --- | --- | --- | --- |
| The registered body, its D-U-N-S number, a website | Committee | Placeholder name and IDs | G1 |
| Google Play developer account | Committee, with Avi | CI signing key | G1 |
| Apple developer account in the organisation's name | Committee, with Avi | Simulator builds | Asked for before the pilot (Part 17), so iPhones can join it through TestFlight; required at G3 (the plan's Stage 6) |
| SMS sender and OTP template registration | Avi | The stand-in OTP route, on development and test only | G1 |
| Build service account in the organisation's name, with two named holders (no update service is taken: PA-46) | Avi | The local build path | G1 |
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
| A second technical person (a release reviewer and someone who can restore alone); until one is named, the one maintainer approves with a written reason (PA-49) | Avi | The written runbooks | G2 |
| CI minutes and a spending limit, if the repository is private again (PA-48; public since 2026-12-22) | Avi | The free allowance | Before S01 |
| The technical person who runs the pilot's morning check (S32) | Avi | None needed for engineering | G1 |
| A named contact in the organisation who receives server-down, certificate and spending alerts (PA-50) | Committee | A test address | G2 |
| An outside security tester | Avi | The scripted attacks of S52, and of S70 for the desktop | G2; again at G4 for the desktop (S70) |
| Boundary files: terms of use, preparer, a yes to 240 taluks (OQ-14) | Avi | The files as supplied | G2 |
| Trainers and the committee's support people | Committee | None needed for engineering | G2 |
| The announcement rule signed by senders | Committee | None needed for engineering | G3 |
| Code-signing for the desktop: a Windows code-signing certificate and the Apple Developer ID (the organisation's Apple account) | Avi, with the committee | Unsigned development builds, on test computers only | G4 |
| Windows and Mac computers for desktop testing, one of each at least | Avi | CI's Windows and Mac runners | G4 |
| Assembly and Lok Sabha constituency links for villages | Avi | Synthetic links on the test environment only | G4 (S67) |
| The lawyer's view of the notice's desk purposes (before G1) and of desk exports (before G4) (OQ-37) | Committee | The design follows desktop-access-control section 6 | G1 and G4 |
| Named desk users and their grants | Owners | Synthetic members on the test environment | G4 |

## Part E. What the plan says it could not verify

The master plan ends with 24 unverified points. They are not copied here. Checked since, on 2026-12-19: the Expo SDK facts (confirmed); Google Play's one-time fee (25 US dollars, from a secondary source); that iPhone simulator builds need no Apple account (confirmed). Still unverified and able to change a stage: the official number of taluks (S35, S36); Google Play's rules for an app that records caste, and whether the stores require an account-closing option (S27, S54); how the encrypted database and key store behave on low-cost Android phones across system updates (S06, S21); the India date for Android developer verification of directly installed apps (S29, S54); whether the chosen host offers write-once storage and a readable standby (S03, S44, S48).

## Part F. The open owner decisions, in detail

Each brief states the decision, what every answer shares, the options and what each means, what is built until it is answered, and which documents change afterwards. Nothing here chooses an answer. When the owner answers, the answer and who gave it go in the question's row in Part C, a row in `docs/plan-amendments.md` records any change, and the documents listed are updated.

### OQ-28. A member's database file on a phone cannot be opened

**Answered by the owner on 2026-12-22: option B (PA-47, [ADR-0052](decisions/0052-a-file-that-will-not-open-is-set-aside.md)).** The file is kept aside and collection carries on in a fresh file, the same for a missing key and a damaged file. The brief below is kept as the record of what was weighed; S06 is no longer waiting on it, and the placeholder route is not needed.

**The decision.** What the app does when a member's encrypted database file is on the phone but cannot be opened: (a) its key has gone from the phone's key store, for example after a system update or a security reset; or (b) the key is there but the file is damaged. Two architecture texts disagree. [sync-protocol.md](architecture/sync-protocol.md) section 9 says the app stops collection and reports. [security.md](architecture/security.md) section 5 and [ADR-0024](decisions/0024-local-store-per-member-database-key-handling-and-migration-runner.md) say the app keeps the file aside, untouched, opens a fresh file so collection continues, and reports; they do not cover case (b). The owner may give (a) and (b) the same answer or different ones.

**What every answer shares.** S06 builds and tests these now. They follow from PA-22 and the plan's first rule, never lose a saved record.

- The file is never deleted, overwritten or re-created. Its bytes stay exactly as they were.
- A key store that answers with an error is tried three times, then the member is asked to restart the phone. Nothing is created, renamed or deleted.
- The member is told, in plain words, that earlier work could not be opened and has been kept.
- The event is reported at the next check-in (S17) and listed by reconciliation, so the technical team and the leader know.
- At every start the app tries the file again with the keys it holds. If it opens, every record hash is verified and its records carry on as before.
- The household reference never repeats: its counter is kept outside the member's file, so a later file continues after it.
- Records in the file that were never sent are lost if the key never comes back, under either answer. The paper tally is the safeguard: those houses are visited again (master plan Part 8). No design removes this ([ADR-0024](decisions/0024-local-store-per-member-database-key-handling-and-migration-runner.md), "What follows from it").

**The options.**

| | A. Stop collection and report (sync-protocol section 9) | B. Keep the file aside and carry on in a fresh file (security.md section 5, ADR-0024) |
| --- | --- | --- |
| What the member sees | Earlier work could not be opened and has been kept; this phone cannot collect for them until it is solved; their leader has been told. Other members on the phone are not affected. | The same message, then "You can carry on". Collection continues at once in a new, empty file. |
| Can they collect | Not on this phone, until the key returns or they move to another phone by the new-phone path (S26). Starting fresh on the same phone is not possible, because nothing may delete the file. | Yes, at once. |
| If the key comes back | The file opens as before, and its unsent records are sent as usual. | The kept file opens beside the new one. Its unsent records must be sent from it, which needs a sender for re-opened files (an addition to S16) and their counts at check-in (S17). |
| Extra work | None beyond the shared parts. | The sender for re-opened files and its tests (S16). |
| Risk | A member can be unable to collect in the field for days; collection time is lost; the member may be tempted to uninstall, which destroys the kept file. | A member may not notice that earlier records are trapped; the message and the check-in report are the guard. One member has two files on one phone. |
| The plan's order of goals | Equal on "never lose a saved record"; fewer moving parts. | Equal on "never lose a saved record"; keeps collection simple for the person holding the phone. |

*(History: written before the answer of 2026-12-22. S06 no longer waits and the placeholder route is not needed.)* **When it is needed.** Before S06 is TESTED. S06 can start and build every shared part. Its one branch, the function called when a file cannot be opened, and one acceptance criterion wait for the answer. If the rest of S06 is finished first, S06 is BLOCKED (ROADMAP's word for work waiting on an owner decision) and every later stage waits. The owner may instead choose a third way to avoid that wait: S06 becomes TESTED with answer A as a development placeholder, and the final answer is given before gate G1, when real members first carry the app (IN-G1-14). If the final answer is A, nothing is undone. If it is B, the work listed under B below (S06's branch and criterion, S16's sender for re-opened files, S17's counts) is added after those stages are TESTED, and must be TESTED before G1.

**What changes once it is answered.** S06 activity 4b, its criterion 22, the gate's third message and its failure row. Under B also S16 (the sender for re-opened files) and S17 (their counts, and a file number in the key of `device_report`, which keeps only each file's latest report since PA-32). S53's seed and S57's iPhone step are written to suit either answer and stay. The text that loses, in sync-protocol section 9 or in security.md section 5 and ADR-0024, is corrected, and a row in plan-amendments.md records the answer.

### OQ-29. Correcting a synced household's village or its list of people

**Answered by the owner on 2026-12-21: option A (PA-39).** A household that has been sent is finished; a person found later is a new entry. The brief below is kept as the record of what was weighed; S38 is no longer waiting on it.

**The decision.** After a household record has reached the server, can its village and its list of people be corrected, and how? Master plan Part 7 describes a correction as choosing an answer and giving the right value. The place is not a question, and no correction adds a person who was missed or removes one entered by mistake. The census counts households and people by village and taluk, so these two are what the counts are made of.

**What exists today, and stays until this is answered.** A correction request can change any answer of the household or of a person already on the record (S38). A record that should not exist is withdrawn by two people (S39; OQ-25), and the household can then be entered again as a new record. Nothing new is built until the owner answers.

**Why it matters.**

- A household recorded in the wrong village is counted there, and the leader of the right village does not see it.
- A missed member is missing from the person counts; a person entered by mistake is counted.
- S40's verification call asks the family how many people they are and which village they live in. When either differs, "Request correction" cannot fix it.
- On the phone, a change made after a lost reply (sync-protocol section 8, `change_not_sent`) can be offered as a correction only if it changed answers. If it changed the village or the people, no correction can carry it today. Under every option such a record stays on the phone and never trims (section 8: only a signed statement releases record bytes), unless a rule is added that clears the flag once the server has applied the correction. That rule is a design point for whichever answer is chosen.

**The options.**

| | A. Keep the plan as written | B. Add three correction kinds | C. Add only the place correction |
| --- | --- | --- | --- |
| How a wrong village or list of people is fixed | A two-person withdrawal ("this record should not exist") and a new entry of the household | A correction of kind `place` (the four area IDs), `add_person` (a new person and their answers) or `remove_person` (kept in history, outside the counts), raised, approved and applied like any other correction | Place as in B; people as in A |
| Field work | Usually a visit again, with the notice read and consent asked again | None when a leader can confirm by phone | As B for place; as A for people |
| The family's household reference | Changes (a new slip) | Stays | Stays for place; changes for people |
| Counts in the meantime | Drop between the withdrawal and the new entry | Corrected at the next refresh | Mixed |
| People's time | Two approvers for each withdrawal, and a collector's time | The usual correction route (S38) | Between the two |
| A record whose unsent change touched the place or the people | The member raises "this record should not exist" and enters the household again | Sent as a pre-filled correction | Place changes are sent; people changes as in A |
| Whether that record leaves the phone | Never, under any option, unless the flag-clearing rule above is added | The same | The same |
| Work to build | None | S38: three kinds, their appliers and screens; S43: the rebuild replays them; S34: counts follow (its refresh already handles a changed place); S40 and S50: wording; a plan-amendments row | About half of B |
| Risk | Fixes that need a visit may not happen, so counts stay wrong | Moving a household between villages changes leaders' figures, so the usual approval and the audit trail apply. A correction made after a phone call carries no fresh notice, consent or "at the family's home" tick, so a leader and a data team member could add or move people without a visit; whether a person may be added that way is a question for the lawyer's review (D3) | Between the two: the phone-call point applies to place only |

**When it is needed.** Before S38 starts, so that S38 is built once. If S38 is reached without an answer, S38 is BLOCKED (ROADMAP), and the 18 stages that depend on it directly or through others (S39 to S47 and S49 to S57) wait, not READY; only S48 can go on. The owner may instead let S38 go ahead with what every option keeps (answer corrections and the withdrawal route, as S38 is written) and answer later: under A nothing is undone; under B or C, S38 gains the new kinds after it is TESTED, and S34, S40, S43 and S50 follow. Either way the answer is needed before gate G2, when the first districts open (IN-G2-11). The pilot runs before S38 and uses the families' request form of S30.

**What changes once it is answered.** Under A: the wording of S38, S40 and S50 says how to use the withdrawal and a new entry, and sync-protocol section 8 says what happens to a record whose unsent change touched the place or the people. Under B or C: a plan-amendments row; S38 gains the kinds and their appliers; S43, S34, S40 and S50 follow; sync-protocol section 8 says the pre-filled correction carries them.
