# Arya Idiga census application: master plan

Dec 19, 2026 · @Avi

> **Amendments.** This plan's text is kept as approved and is not rewritten. Changes made since, each with its reason, are recorded in [plan-amendments.md](plan-amendments.md). Where an amendment and this text differ, the amendment wins.

## The plan in one page

This is the single plan to build from. It replaces [Arya Idiga census app: final draft plan](https://claude.ai/artifact/LnYFcyVpG77NQAF4uXk1BZ), which stays unchanged for comparison. It was revised on 19 December 2026 after your instruction that detailed analysis belongs in a separate, later application.

**The first release.** One offline-first app for Android and iPhone that does one job very well: an invited member records a household, the phone keeps it safe, and the server proves it holds it. Around that job sit only the things a census cannot run without: roles and invitations, assigning people to areas on the district and taluk map, basic counts for leaders, text announcements, essential duplicate handling, and form changes by the data team. The first release has no web console.

**The backend.** Built once, for the whole system. Records, areas, roles, the ledger, the audit trail and the summary tables are designed so that the analytics application connects later without restructuring.

**Later.** A separate analytics application for about 50 authorised people: reports, filters, charts, detailed maps, record search, downloads and desk tools for data quality. Website or desktop is decided later.

**The numbers** (my estimates, low to medium confidence)

- First release: about 1,300 hours (range 1,100 to 1,550). Analytics application afterwards: about 470 hours.
- Two developers from 4 January 2027: pilot 8 to 21 March, first districts open on Android about 26 April, the whole state with the complete first release about 10 May.
- One developer: first districts about 16 August, the whole state about 20 September.
- Price of the first release with ten months of running, a security test and six months of support: about Rs 26 to 33 lakh plus GST. The analytics application adds about Rs 6 to 8 lakh.
- Moving analytics out takes about 250 hours off the first release. It does not by itself bring the opening forward, because the earlier schedule already opened before any report was built.
- A phone that is lost or dies before it syncs loses its unsent records. No design removes that risk. This plan shrinks it and says how.

**Five things that can sink the project** (opinion, high confidence)

1. Too much that must be ready before the opening, for the team and the date.
2. Named data reaching the wrong hands, through an insider or an informal extract.
3. No registered body to hold the store accounts and to answer under the privacy law.
4. Too many lightly trained collectors, producing duplicates and weak data.
5. A form that keeps changing after collection starts.

**How statements are labelled**

| Label | Meaning |
| --- | --- |
| Confirmed | Your decision, from your messages or carried forward as you asked |
| Recommendation | My technical recommendation, with a confidence level. It stands unless you say otherwise. |
| Assumption | Taken as true to make progress. Needs checking. |
| Needs your approval | A decision that is yours. Also written as Unresolved where a check is needed first. |
| Fact | Checked at a source that is linked or named |

**How the plan is organised**

| Section | Holds | Parts |
| --- | --- | --- |
| Front | This page, what your clarification changed, the gap analysis, where I disagree, vision, scope and priorities | 1 and 2 |
| A. First-release mobile application | Requirements, roles, screens, design system, collection, offline and sync, the map and basic overview, announcements | 3 to 8, 13, 14 |
| B. Backend and central infrastructure | Security and privacy, database and data lifecycle, architecture, administration without a console, backups and operations | 9 to 12, 15 |
| C. Future analytics application | What it does, who may use it, website or desktop, what is built for it now | 22 |
| D. Implementation roadmap | Testing, stages, acceptance criteria, launch, upkeep and cost | 16 to 20 |
| E. Risks and decisions | Failure analysis, risks, dependencies, decisions for you, next actions, what is unverified | 21 and after |

The parts keep the numbers of your 21-part list, so they are not in counting order everywhere. Every hour, date and price is my estimate. Nothing in this plan is application code.

## What your clarification changed

Nothing discussed so far has been dropped. Sixteen things moved, between the phone app, the backend and the later application.

| Topic | Before | Now | Label |
| --- | --- | --- | --- |
| Web console | Part of the release from Stage 4 | Not in the first release. Administrative work is done in the app by role. Desk tools come with the analytics application. | Confirmed, with my reading of the details |
| Reports, filters, charts | On the console | Analytics application | Confirmed |
| Named downloads | On the console, with approval | Analytics application. Until it exists, a written request route with two approvals. | Recommendation, high |
| The map | Console first, phone later | In the app from the first release, for assigning people and seeing active and inactive areas | Confirmed |
| Progress | Detailed, with quality columns | Basic counts only: households, people, active and inactive collectors, by district and taluk | Confirmed |
| Duplicate review, held records, corrections, approvals | Console and app | In the app, in an essential form. Desk tools later. | Recommendation, high |
| Form management | On the console | In the app, in an area only the data team sees | Needs your approval |
| iPhone | About three weeks after opening | In the first release. It never holds back the Android opening. | Confirmed, with my recommendation |
| Voice announcements | In the build | Deferred to Priority 3 | Confirmed |
| Announcements | Targeting, status lists and voice | Text, push, an inbox, an important flag, simple counts | Confirmed |
| Tablets | Their own layouts | One adaptive layout. Tablet-specific layouts later. | Recommendation, medium |
| Constituency links | Loaded before opening | Loaded with the analytics application. Village IDs and coordinates are stored from the first day. | Recommendation, high |
| Audit viewer and system pages | On the console | The audit trail is recorded in full from the first day. Owners get alerts, a daily digest and a status card. Search comes later. | Recommendation, high |
| Low-cost phones | One speed target | A reference phone, written speed limits, and Android 7 as the floor | Confirmed |
| Call-back list | Produced on the console | Leaders one level up verify a small random sample by phone call from the app | Recommendation, medium |
| Closure tools | Last build stage | Built during the count, before the closing date | Recommendation, high |

## Gap analysis of the final draft

The final draft was sound on purpose, roles and the no-delete rule, and weak on what happens between the phone and the server, on who may see what, and on everything after the build: testing, operations and closure. I read it end to end against your brief and found 34 gaps. Rows 1 to 12 change the design. Rows 13 to 34 add what was missing.

The analysis was made against your full brief of 19 December. Your clarification later that day moved some of the items in rows 13 to 34 into the analytics application. The part named in each row says where the item now sits.

**Gaps that change the design**

| # | Gap in the final draft | What this plan does |
| --- | --- | --- |
| 1 | A sync counted as done when a receipt and checksum came back. That proves an answer arrived, not that the record is safely stored. | A record is Received only when the server has committed it and the stored bytes hash to the same value as the phone’s. The receipt is signed by the server. Part 8. |
| 2 | The server kept only the tidy tables. A bad migration or a parsing bug could damage records with no original to return to. | The server keeps every submission exactly as received, for good. The tidy tables are built from it and can be rebuilt. Parts 8 and 10. |
| 3 | Access followed the chain of who added whom. With several admins in a district and several leaders in a taluk, that chain breaks. | Access comes from role plus area. A person can hold more than one assignment. Who added whom is kept only as history. Part 4. |
| 4 | One owner approved erasures and named downloads. A lost phone or one compromised account stops or exposes everything. | At least two owners. Every sensitive action needs a second eligible person, never one fixed individual. Parts 4 and 9. |
| 5 | With viewing switched on, a leader’s phone could hold full records for a whole area. | A phone stores only what its own member entered. Other people’s records are read online, a page at a time, and each read is logged. Part 9. |
| 6 | Records waiting on a switched-off member’s phone were accepted if the phone said they were collected earlier. A phone clock can be set back. | They are accepted into a held list and count only after the member’s leader reviews them. Part 8. |
| 7 | The phone trimmed a record’s details 7 days after sync. | The phone trims only after the server confirms the record is inside a verified off-site backup, and then waits 7 days. Part 8. |
| 8 | Location was always captured. | You asked for a configurable rule. Location is attempted on every record, the data team sets where it is required, and a missing location never blocks saving. Part 7. |
| 9 | A new member got an SMS with the app link. | An invitation is a record tied to one mobile number, with an expiry, and can be revoked. Its link can be shared on WhatsApp because the link alone opens nothing. Part 4. |
| 10 | Only super admins could broadcast, by push with an inbox. | Messages go down the chain within the sender’s area, to groups or to one member, as text with an in-app inbox, an important flag and delivery counts. Lists of who read what, and voice, are Priority 3. Part 14. |
| 11 | Stage 0 ended with an empty app, and four large stages hid too much risk. | Six stages and a pilot in the first release. Each ends with something a tester can install and use, with written acceptance tests. Parts 17 and 18. |
| 12 | The draft said a parent gives children’s details and stopped there. One adult answering for every family member was not examined. | Each household stores who answered and that they confirmed the family’s agreement. A lawyer must settle whether that is enough. Part 9. |

**Gaps that add what was missing**

| # | Missing from the final draft | Where it is now |
| --- | --- | --- |
| 13 | Welcome screen, onboarding and a member profile with an optional photo | Part 5 |
| 14 | A design system, light and dark themes, text size, tablets | Part 6 |
| 15 | A way for a collector to ask for a correction after sync | Part 7 |
| 16 | Progress that separates records the server holds from records still on phones | Part 13 |
| 17 | A view of sync, backups and system health that a non-developer can read | Parts 12 and 15 |
| 18 | A procedure for closing the census | Part 15 |
| 19 | Replacing a member, moving them, changing a number, a lost phone | Part 4 |
| 20 | A testing strategy. The draft had one exit test per stage. | Part 16 |
| 21 | Failure analysis with prevention, detection, recovery and an owner | Part 21 |
| 22 | Totals for small places can identify a family | Part 22 |
| 23 | Stopping two members entering the same family at the door, not only afterwards on the server | Part 7 |
| 24 | No answer for a family whose sub-community is not on the list, or for a member who lives elsewhere | Part 7 |
| 25 | Counts with no target. Nobody could tell 400 households from a taluk was good or poor. | Part 13 |
| 26 | Rules for OTP abuse, sessions and wrong PINs | Part 9 |
| 27 | Alerts to owners when sensitive things happen, and an alarm for someone reading many records one by one | Part 9 |
| 28 | What to do in a data breach, and how long logs are kept | Part 9 |
| 29 | Erased details live on in old backups | Part 15 |
| 30 | Store accounts need a registered body, a D-U-N-S number and a website, and the store listing must not look like the government census | Parts 19 and 21 |
| 31 | The date the privacy duties start: 13 May 2027, in the middle of the count | Part 9 |
| 32 | The phone database can silently stay unencrypted, and its key can be lost when a fingerprint changes | Part 8 |
| 33 | Rules for app updates, and the yearly upkeep nobody budgeted | Parts 11 and 20 |
| 34 | Scale. The draft sized for 2,000 to 5,000 members. You now say 5,000 to 10,000. | Parts 19 and 20 |

What the review did not change: members only, no public link, no deletion by any admin, the erasure path, controlled access to named data, constituency from the village, no health questions in phase one, organisations as a name over real people, and the map drawn from your boundary files. The final draft’s small web console has since given way to the later analytics application, at your instruction.

## Where I disagree with you

Your clarification settles several of my earlier objections: voice is deferred, analysis leaves the phone, and the app keeps to one job. Eighteen points remain, nine new and nine carried forward. None reverses a decision of yours, and you can overrule any of them.

**New, from your clarification**

| # | Your point | The problem | What this plan does | Label |
| --- | --- | --- | --- | --- |
| 1 | Analytics features would make the app lag | A screen that a member’s role never opens costs that member’s phone nothing. What slows a phone is loading data. The real costs of analytics inside the app are build time, testing and more ways for named data to leak. | The decision is right. The reason matters, because the same worry should not strip out the map and team screens that leaders need. Those load only when opened. | Recommendation, high |
| 2 | Moving analytics later gets the app out sooner | The earlier schedule already opened before any report was built. What sets the opening date is how much must be ready first, and iPhone, announcements and form management before opening add about two weeks. | First districts open on Android once collection, access, the map and hardening are proven. Announcements, form management and iPhone finish in the two weeks after, and the whole state opens with the complete release. | Recommendation, medium |
| 3 | Android and iPhone in the first release | Apple enrols only a registered body with a D-U-N-S number, and its review can take weeks or refuse. Most members are probably on Android (assumption, medium). | Both are built and tested from the first day. The Android opening never waits for Apple. | Recommendation, high |
| 4 | Downloads only in the later application | Within weeks of opening, leaders will ask for lists. With no tool, the pressure lands on whoever can reach the database, and that informal route is the most dangerous one of all. | A written route from the first day: a super admin asks, a second approves, one district at most, watermarked, logged, produced by the technical team. A weekly sheet of totals without names goes to owners and super admins. | Recommendation, high |
| 5 | Duplicate review and data quality tools in the later application | Duplicates and doubtful entries cannot wait months. They pile up, and leaders lose the chance to correct a collector while that collector is still in the field. | The essential review is in the app from the first release. The desk tools for bulk work come later. I read your “essential duplicate handling” this way. | Recommendation, high |
| 6 | No console, yet the data team must manage the form | It has to live somewhere in the first release. | In the app, in a Forms area only the data team sees. Kannada is easier to type on a phone than on most office computers, and the preview is the real form on a real phone. The alternative is one small web page. | Needs your approval |
| 7 | The backend should never need migrating again | No backend avoids all change. The realistic aim is that later needs are met by adding tables and columns, never by restructuring. | That is the rule in Part 10. And because every submission is kept exactly as received, even a restructuring could not damage a record. | Recommendation, high |
| 8 | Website or Electron, decided later | Agreed. I record my leaning so it is on the table when you decide. | A website. A desktop application puts installers, updates and possibly stored named data on fifty personal computers. Part 22 compares them. | Recommendation, medium |
| 9 | The later application shows what is happening in real time | It can only show what has synced. A collector offline for three days looks inactive until their phone finds network. | Every figure, in the app and later, carries the time it was last refreshed | Fact, high |

**Carried forward**

| # | Your requirement | The problem | What this plan does | Label |
| --- | --- | --- | --- | --- |
| 10 | Protect every collected record | A phone that is stolen, broken or reset before it syncs takes its unsent records with it. No software fixes that. | Evening sync, nudges at 24 and 48 hours, a flag to the leader, a paper tally of houses visited, and re-collection. Part 8 states the remaining risk. | Fact, high |
| 11 | The data team changes fields and mandatory settings without a developer | Free changes during collection break comparison between early and late records. A wrongly built condition can hide a question from every phone. | A bounded builder: add questions and options, mandatory for new records only, one simple condition per question, two people to publish, a test group first. Core questions change only with an owner’s approval. | Recommendation, high |
| 12 | Location with configurable mandatory rules | A hard requirement stops collection inside concrete houses and in valleys, where phones get no fix. | Required means the app must try and the collector must give a reason when it fails. Saving is never blocked. | Recommendation, high |
| 13 | 5,000 to 10,000 members collecting | More collectors is not more accuracy. Each one needs training, makes their own mistakes and overlaps with neighbours. | Members are brought in taluk by taluk in waves, each after its leader is trained. A quality marker applies to everyone. | Recommendation, medium |
| 14 | Every member collects, whatever their rank | A super admin who collects and also approves can approve their own work. | Nobody approves a correction, duplicate, withdrawal or data request that involves their own records or their own request. | Recommendation, high |
| 15 | Invitation links shared on WhatsApp | A link gets forwarded. If the link itself lets someone in, the member list is open to anyone who receives it. | The link only opens the store page or the app. Entry still needs the invited mobile number and its OTP. | Recommendation, high |
| 16 | OTP through MSG91 | One SMS route failing on an onboarding day leaves hundreds of new members outside. | A second route for OTP, set up before the pilot. After first sign-in the offline PIN removes the daily dependence. | Recommendation, medium |
| 17 | Administrators manage everything without a developer | True for daily work. Not true for app releases, server incidents, restores, database changes, new place lists and, until the analytics application exists, any named extract. | Part 12 lists what administrators do alone and what needs the technical team. A support retainer covers the second list. | Recommendation, high |
| 18 | A census app, in the stores, in early 2027 | The national census counts caste from 9 to 28 February 2027. An app called a census can be mistaken for it by families and by store reviewers. | The name, listing and welcome screen say whose count this is. No government emblem or wording. No field work during those weeks. | Recommendation, medium |

## 1. Product vision and objectives

The application exists to produce one trusted count of the Arya Idiga community in Karnataka, household by household, collected by the organisation’s own members, including in places with no network. Roles, the map, basic counts, announcements and the later reports are there to serve that count.

**Objectives and how each is measured**

| Objective | Measure | Target | Label |
| --- | --- | --- | --- |
| Count every household and person by district, taluk, hobli, village and constituency | Synced households that carry a village or ward from the agreed list | 100 percent | Confirmed |
| Record the social and economic profile | Records with every mandatory core answer | 98 percent or more | Assumption, medium |
| Simple for ordinary people | Time for a trained member to enrol a family of five | 5 to 8 minutes, measured in the pilot | Assumption, medium |
| Works without internet | Households enrolled with the network off that later reach the register | All of them, short of losing the phone | Confirmed |
| No record lost after it leaves a working phone | Daily check: records the phones say were sent equal records the register holds | Difference of zero | Recommendation, high |
| Traceable | Records that carry collector, phone, form version, times and consent | 100 percent | Confirmed |
| Accurate | Call-back sample that agrees with the record on family size and village | 95 percent or more, set after the pilot | Assumption, low |
| Manageable without a developer | Routine tasks in Part 12 done by administrators alone | All of that list | Confirmed |
| Lawful | Households with a recorded consent and a named respondent | 100 percent | Recommendation, high |
| Runs well on low-cost phones | The speed limits in Part 11, timed on the reference phone | All met at every stage | Confirmed |

**When goals conflict, this order decides** (recommendation, high confidence)

1. Never lose a saved record.
2. Keep collection simple for the person holding the phone.
3. Give each person the least access their work needs.
4. Make every action traceable to a person.
5. Use the fewest moving parts that do the job.

It is a census tool. It is not a tool for running the organisation, a member directory, a welfare app or an analytics product.

## 2. Scope and priorities

The first release is a complete census operation on the phone, backed by a server built for the whole system. Detailed analysis is a separate application, later. A simple app is not an incomplete one: Priority 1 is substantial.

**Priority 1: the first release** (confirmed, from your clarification)

| Area | Included |
| --- | --- |
| Mobile apps | Android and iPhone, Kannada and English, light and dark, adjustable text, built to run well on low-cost phones |
| Sign-in and profile | OTP sign-in, invitation links, a profile with photo, the member’s assigned area |
| Organisation | Seven roles, several people at each level, organisations as admins, inviting, assigning, deactivating, replacing, the viewing switch |
| Map | Districts and taluks drawn from your boundary files: assign people, see staffed and unstaffed areas, active and inactive areas, basic counts |
| Collection | The household and member form, drafts, checks, review, the location rule |
| Offline and sync | Encrypted storage, a waiting queue, verified receipts, nothing unsent ever discarded |
| Forms | Versioned forms. The data team adds questions and options and sets what is mandatory. |
| Quality essentials | The on-phone duplicate warning, duplicate suggestions with review in the app, held records, corrections, a quality marker, verification calls |
| Ledger and protection | No deletion, versions, erasure on a family’s request, the audit trail, two-person approvals |
| Basic overview | Households, people, active and inactive collectors, progress by district and taluk, records waiting on phones. Numbers only. |
| Announcements | Text messages down the chain, push alerts, an inbox, an important flag |
| Backend and operations | The central database designed for the whole system, backups and restore drills, monitoring, production deployment, the controlled route for data requests |

**Later, and outside**

| Priority | What | When |
| --- | --- | --- |
| 2. Analytics application | Dashboards, reports with filters, charts, detailed maps, record search, downloads, desk tools for duplicates and quality, audit search, invitations from a list, constituency views, system pages | After the first release is in the field |
| 2. Closure tools | Freeze, final sweep, reconciliation, final outputs | During the count, before the closing date |
| 3. Optional | Voice announcements, per-member delivery lists, tablet-specific layouts, a wording editor for the data team | Only if you judge each worth its cost |
| Designed for, not built | Scheme eligibility, a members’ own app, guidance from community professionals, a second round of the count. The data is stored so none of them needs collection again. | Not planned |
| Out of scope | Any app, sign-in or profile for families. Scheme applications or payments. A public link or self-registration. Aadhaar, documents or OTP from families. Health questions. More than one organisation. Household dots on any map. Chat, attendance, tasks, events, fund collection. Messages to families. Photographs of families, houses or documents. Tracking a collector between households. | Never in this product |

Future expansion is not permission to collect more. The first release asks only the questions in Part 7, and nothing in the later application shows a person more than their role and area allow (confirmed).

## A. First-release mobile application

For ninety-nine members in a hundred the app is six things: sign in, see your profile and area, add a household and its people, keep working with no network, let it sync, and read the occasional announcement. Everything in this section either is that, or is the organisational work that decides who collects where.

### 3. Functional requirements

The first release has 67 requirements in ten groups. Each has a code that the stages in Part 18 refer to. C means confirmed by you, R means my recommendation.

**EN. Entry and profile**

- EN1. Welcome screen with the organisation’s logo and name, and the language choice first. Placeholders until the committee supplies them. (C)
- EN2. Sign-in by OTP, only for a mobile number that holds a live invitation or membership. (C)
- EN3. Invitations: made by an authorised member for one number, one role and one area. They expire, can be revoked, and carry a link that can be shared on WhatsApp. (C)
- EN4. Onboarding in four steps: language, OTP, profile with name and optional photo, app PIN. (R)
- EN5. After the first sign-in the app unlocks offline with the PIN or a fingerprint. (C)
- EN6. One active phone per member. A second phone needs a fresh OTP and tells the member’s leader. (C)
- EN7. A demonstration sign-in for store reviewers that reaches sample data only. (C)
- EN8. Home shows the member’s name, photo, role and assigned area. (C)

**CO. Collection**

- CO1. Every active member can enrol households, whatever their role. (C)
- CO2. Entries outside the member’s own area are allowed and flagged for review. (R)
- CO3. The form runs in short steps: consent, place, household, members, review. (R)
- CO4. Family members are added one at a time, with a running list that can be edited before saving. (C)
- CO5. A draft is saved at every step and reopens after a crash or restart. (C)
- CO6. Questions can depend on earlier answers. (C)
- CO7. Mistakes are explained in plain words beside the question, and a review screen comes before Save. (C)
- CO8. Location is attempted on every record under the rule the data team has set. (C)
- CO9. The phone warns when a new household looks like one it already holds, and can ask the server “already counted?” when online. (R)
- CO10. After Save the app shows a short household reference and a button for the next household, with the place kept. (R)
- CO11. A collector can change their own record until it has synced. Afterwards they raise a correction request. (C)

**SY. Offline and sync**

- SY1. Everything needed to collect works with no network. (C)
- SY2. A saved record goes straight into encrypted storage on the phone. (C)
- SY3. The app never deletes, overwrites or discards an unsent record. (C)
- SY4. Sync runs when the app is open with network, on the member’s tap, and in the background when the phone allows. (R)
- SY5. A record counts as synced only on a verified, signed receipt from the server. (C)
- SY6. Sending the same record twice is harmless. (C)
- SY7. The member always sees how many records are waiting, when the last sync was, and the state of each record. (C)
- SY8. Every released app version and form version can upload for the whole census. (R)
- SY9. The app nudges at 24 hours without sync and warns at 48 hours. (R)

**PE. People and roles**

- PE1. Roles: Owner, Super admin, Admin, Taluk leader, Hobli leader (optional), Sanchalaka, Data management team. (C)
- PE2. Several people at every level. An assignment is a role plus an area, and a person can hold more than one. (C)
- PE3. Each level invites and manages the levels below it, inside its own area. (C)
- PE4. An organisation can be an admin, under its own name, with a named lead. (C)
- PE5. Members can be deactivated, reactivated, replaced, moved to another area, given a new number, and marked as having lost their phone. (C)
- PE6. An admin switches data viewing on or off for members below. (C)
- PE7. The server enforces access by role and area on every request. (C)
- PE8. Owners’ and super admins’ phone numbers are never sent to lower levels. (C)
- PE9. Each member has a profile and a short activity history. (C)

**MA. Map and basic overview**

- MA1. A map of Karnataka’s districts and taluks in the app for admins and above, with a staffing view and an activity view. (C)
- MA2. From a district or taluk on the map, an authorised person assigns admins, leaders and sanchalakas to it. (C)
- MA3. Basic counts within the viewer’s own area: households, people, active and inactive collectors, by district and taluk. (C)
- MA4. Counts separate what the server holds from what phones last reported as waiting, and list phones not seen. (C)
- MA5. Leaders can enter an expected number of households for a taluk, to give a rough coverage figure. (R)

**QL. Ledger and quality essentials**

- QL1. No role can delete a record. Every change adds a version. (C)
- QL2. A duplicate is marked with a reason by one person and confirmed by a second. (C)
- QL3. A made-up record is withdrawn with a reason, by two people. (C)
- QL4. A family’s details are erased at its own request, by two people. (C)
- QL5. Corrections are applied by the data team on an approved request. (C)
- QL6. The server suggests likely duplicates. A leader reviews them in the app and decides. (C)
- QL7. Quality checks run on the server for every collector, owners included. The app shows a simple “needs a look” marker with its reason. (R)
- QL8. Leaders one level up verify a small random sample of households by phone call from the app. (R)
- QL9. Every important action is written to the audit trail. Owners get alerts and a daily digest. (C)

**AN. Announcements**

- AN1. Text announcements go to an area, a role or one member, downward within the sender’s area. (C)
- AN2. Every announcement lands in an inbox in the app. Push is the alert, not the delivery. (C)
- AN3. Important announcements stay pinned until acknowledged. The sender sees simple counts. (C)
- AN4. Members can mute ordinary alerts. Important and security alerts cannot be muted. (C)

**FM. Form management**

- FM1. The data team adds questions and options and sets what is mandatory, in a Forms area of the app that only they see. (C, placement is my recommendation)
- FM2. A change is published by two people, to a test group first, with a start date. (R)
- FM3. Records made on older form versions are always accepted. (C)
- FM4. The data team sets where location is required. (C)

**OP. Operations**

- OP1. Continuous backup, a nightly write-once copy elsewhere, a monthly offline copy, and a monthly restore drill. (C)
- OP2. A status card in the app for owners and one named super admin: sync health, backups, the last restore drill. (R)
- OP3. A controlled route for data requests until the analytics application exists: two approvals, one district at most, watermarked, logged. A weekly sheet of totals without names. (R)
- OP4. Monitoring and alerts for the technical team, and production deployment in India. (C)

**LA. Language, access and phones**

- LA1. Kannada and English on every screen, switchable at any time. (C)
- LA2. Light and dark themes, adjustable text size, and respect for the phone’s accessibility settings. (C)
- LA3. One adaptive layout from small phones to tablets. (C)
- LA4. Written speed limits met on a low-cost reference phone. (C)

**Not in the first release**

| Code | Requirement | Priority |
| --- | --- | --- |
| RP1 | Totals with filters for place, sub-community, ration card type, age, gender, education, occupation and economic status | 2, analytics application |
| RP2 | Named downloads with a second approver, a stated purpose, a watermark and a log | 2, analytics application |
| RP3 | Collector reports, record search, charts and comparisons | 2, analytics application |
| RP4 | Detailed maps of progress and population | 2, analytics application |
| RP5 | Desk tools for duplicates and quality, audit search, invitations from a list, system pages | 2, analytics application |
| RP6 | The small-number rule in totals below taluk level | 2, analytics application |
| RP7 | Closure tools | 2, during the count |
| RP8 | Voice announcements, per-member delivery lists, tablet-specific layouts, a wording editor | 3, optional |

### 4. User types, roles and permission matrix

Seven roles, several people in each, and access decided by two things only: the role a person holds and the area it covers. The server checks both on every request. Hiding a screen is never the protection.

```mermaid
flowchart TD
  O[Owners: two or three] --> SA[Super admins: whole state]
  SA --> A[Admins: people or organisations, by district or taluk]
  A --> T[Taluk leaders]
  T --> H[Hobli leaders, optional]
  T --> S[Sanchalakas]
  H --> S
  O -.appoint.-> D[Data management team]
```

**The roles**

| Role | Area | How many | Invited by | Label |
| --- | --- | --- | --- | --- |
| Owner | State | Two or three, never one | Set up at launch on the committee’s written word. A new owner needs two existing owners. | Recommendation, high |
| Super admin | State | Several | Owner | Confirmed |
| Admin | One or more districts, or a taluk for an organisation | Several per district | Owner or super admin | Confirmed |
| Taluk leader | One or more taluks | Several per taluk | Admin or above | Confirmed |
| Hobli leader | One or more hoblis | Optional, where a taluk wants it | Taluk leader or above | Confirmed |
| Sanchalaka | A taluk or hobli | Most of the 5,000 to 10,000 members | Taluk or hobli leader or above | Confirmed |
| Data management team | State, outside the chain | Three to six | Owner | Confirmed |

**District level.** An admin assigned to a district is the district-level leader. I read “district-level leadership” in your clarification as this, and not as an eighth role. If you mean a separate level between admin and taluk leader, the role-and-area model takes one without restructuring (needs your approval).

**Rules that hold for every role**

- An assignment is one role over one area, with start and end dates, and an organisation if there is one. A person can hold several, for example admin of two districts.
- Access follows the area, not the person who sent the invitation. When a leader is replaced, nobody below loses anything.
- Every person has their own account on their own mobile number. An organisation is a name over real people with one named lead. There are no shared sign-ins.
- Nobody sees the statewide picture except owners, super admins and the data team’s totals.
- Nobody approves an action on their own records or their own request.
- The technical team is not a role in the app. Its server access is covered in Part 9.

**Delegation and approvals.** Each level delegates by inviting and managing the level below it. Nobody can lend their own powers to another person in phase one. Because every level has several people, an absent person’s approvals are given by a peer (recommendation, medium confidence). The two-person approvals are listed in Part 9.

**Permission matrix.** Yes means the whole state. Area means inside the person’s own area. Own means their own entries. 2 means a second eligible person must confirm.

| Action | Owner | Super admin | Admin | Taluk leader | Hobli leader | Sanchalaka | Data team |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Enrol households | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Change own record before sync | Own | Own | Own | Own | Own | Own | Own |
| Raise a correction request | Yes | Yes | Area | Area | Area | Own | No |
| Add an owner | 2 | No | No | No | No | No | No |
| Invite super admins and data team | Yes | No | No | No | No | No | No |
| Invite admins, add organisations | Yes | Yes | No | No | No | No | No |
| Invite taluk leaders | Yes | Yes | Area | No | No | No | No |
| Invite hobli leaders | Yes | Yes | Area | Area | No | No | No |
| Invite sanchalakas | Yes | Yes | Area | Area | Area | No | No |
| Deactivate, replace or move a member below | Yes | Yes | Area | Area | Area | No | No |
| Switch data viewing on or off below | Yes | Yes | Area | No | No | No | No |
| See own entries and their sync state | Own | Own | Own | Own | Own | Own | Own |
| See basic counts | Yes | Yes | Area | Area | Area | Own count | Yes |
| Read named household records, online and logged | Yes | Yes | Area, if switched on | Area, if switched on | Area, if switched on | Own, if switched on | Only the record in an approved correction |
| See team lists and the quality marker | Yes | Yes | Area | Area | Area | No | No |
| Use the map | State | State | Own districts | Own taluks | No | No | No |
| Assign people from the map | Yes | Yes | Area | Area | No | No | No |
| Propose a duplicate | Yes | Yes | Area | Area | No | No | No |
| Confirm a duplicate | 2 | 2 | 2, Area | 2, Area | No | No | No |
| Verify a sample by phone call | Yes | Yes | Area | Area | No | No | No |
| Propose a withdrawal | Yes | Yes | Area | No | No | No | No |
| Confirm a withdrawal | 2 | 2 | No | No | No | No | No |
| Approve a correction request | Yes | Yes | Area | Area | No | No | No |
| Apply an approved correction | No | No | No | No | No | No | Yes |
| Review held records of a deactivated member | Yes | Yes | Area | Area | No | No | No |
| Approve an erasure | 2 | 2, with an owner | No | No | No | No | No |
| Raise a named data request | Yes | Yes | No | No | No | No | No |
| Approve a named data request | 2 | 2 | No | No | No | No | No |
| Send an announcement downward | Yes | Yes | Area | Area | Area | No | No |
| Draft a form change | No | No | No | No | No | No | Yes |
| Publish a form change | Core questions only, with the data team | No | No | No | No | No | 2 |
| See the status card | Yes | One named person | No | No | No | No | No |
| Close the census | 2 | No | No | No | No | No | No |
| Delete a record | No | No | No | No | No | No | No |

**Reserved for the analytics application.** These permissions exist in the server’s model from the first day and are switched on when that application is built. The defaults are my recommendation, to be confirmed when it is specified.

| Action | Default |
| --- | --- |
| Reports with filters | Owners and super admins for the state, admins for their districts, the data team for totals |
| Record search | Owners and super admins. Admins in their districts when viewing is switched on. |
| Named download | Asked for by an owner or super admin, approved by a different one |
| Audit search and system pages | Owners and super admins |

**A member’s life in the system**

| Event | Who does it | What happens |
| --- | --- | --- |
| Invite | A level above, inside its area | An invitation for one mobile number, role and area. Valid 7 days, can be resent or revoked. |
| First sign-in | The member | OTP, profile, PIN. The phone is tied to the member. |
| New phone | The member | Fresh OTP on the new phone. The leader is told. The old phone can still upload what it holds, into the held list. |
| New mobile number | A leader above | The number is changed with a reason. The next sign-in needs an OTP to the new number. |
| Lost phone | The member’s leader, or any level above | Access from that phone ends at once. Unsent records on it are lost and re-collected from the paper tally. |
| Move to another area, or a new role | A level above both areas | The old assignment ends and a new one starts. Records keep the area they were collected in. |
| Replace a leader | A level above | The new person receives the assignment. Members below are untouched. |
| Leaves the organisation | A leader above | Deactivated, never removed. Their records and history stay. Unsent records go to the held list. |
| Quiet for 30 days | The system | Flagged to the leader. The next use needs an OTP. |

**Invitation links** (recommendation, high confidence). The link opens a short page in Kannada and English with the store buttons and two lines of instructions. It carries no secret. Entry depends on the invited mobile number receiving its OTP, so a forwarded link is harmless. An invitation can be used once.

### 5. Screens, navigation and role-specific experiences

A collector sees three tabs and one large button, Add household. A leader gets a fourth tab, Team, where all organisational work lives. Nothing for analysis exists anywhere in the app.

```mermaid
flowchart LR
  W[Welcome and language] --> M[Mobile number]
  M --> OTP[OTP]
  OTP --> P[Profile]
  P --> PIN[Set PIN]
  PIN --> PR[Why we ask for location and alerts]
  PR --> H[Home]
  H --> T1[Tab: Home]
  H --> T2[Tab: My entries]
  H --> T3[Tab: Team, leaders only]
  H --> T4[Tab: Announcements]
```

**What each role sees**

| Role | Home | Tabs | Extra |
| --- | --- | --- | --- |
| Sanchalaka | Name, photo, assigned area, Add household, “3 families not yet sent” or “All sent”, own count, any important announcement | Home, My entries, Announcements | Nothing else |
| Hobli or taluk leader | The same, plus “reviews waiting” | Adds Team: members, invite, basic counts for the area, reviews | Compose in Announcements |
| Admin, or an organisation’s lead | The same | Team adds the map for their districts, and organisations | Verification calls |
| Super admin, owner | The same | Team covers the state on the map | Approvals. The status card for owners and one named super admin. |
| Data team | The same | Home, My entries, Announcements | A Forms area, reached from their profile |

A collector never passes through a leader’s screens to reach Add household, and never sees a menu item for something their role cannot do.

**Screen list**

| Area | Screens | Count |
| --- | --- | --- |
| Entry | Welcome with logo and name, language, mobile number, OTP, “this number is not invited”, profile, set PIN, permissions explained, unlock | 9 |
| Home | Home, sync details, update available or required | 3 |
| Collection | Consent notice, place, household questions, members list, member form, added questions, location status, review, saved, possible duplicate, resume draft | 11 |
| My entries | List with filters, record view, correction request, held or returned record | 4 |
| Announcements | Inbox, announcement, compose, sent with counts | 4 |
| Settings | Profile, language, theme and text size, app lock, alert preferences, help, privacy notice and about, sign out | 8 |
| Team, leaders only | Area overview with basic counts, drill-down by area, members list, member profile and activity, invite, pending invitations, organisations, the map, duplicate review, held records, corrections and requests, approvals | 12 |
| Forms, data team only | Questions list, question editor, preview, publish and approve, versions | 5 |
| Status, owners only | One card: sync health, backups, last restore drill | 1 |

That is 57 screens. A collector can reach 37 of them and on a normal day uses about six.

**Navigation rules** (recommendation, high confidence)

- Never more than four tabs, each with an icon and a word. No side menu, and nothing that works only by swiping.
- One main action per screen, as a full-width button at the bottom where a thumb reaches it.
- A Back button on every screen, and no screen more than three steps from its tab.
- Form steps show “Step 2 of 5”. Leaving a form never asks a question, because the draft is already saved.
- Sign out is guarded. With records waiting, the app offers Sync now first and explains what would be lost.
- Screens for a role are loaded only when that role opens them. Leaders’ features add nothing to a collector’s phone.
- The server checks every request, whatever the app shows.

**Every screen defines five states**

| State | What the member sees |
| --- | --- |
| Loading | A shape of the content, never a blank screen. A message after 5 seconds. |
| Empty | One sentence on what will appear here and the button that fills it |
| Offline | A quiet strip, “No network. You can keep adding families.” Collection is never blocked. |
| Error | What went wrong in plain words, what was kept safe, and one button to try again |
| Success | A clear tick, the household reference, and the next action |

**Record states in the member’s words**

| Shown as | Meaning |
| --- | --- |
| Draft | Started, not finished |
| On this phone | Saved, waiting to be sent |
| Sent | The server has confirmed it holds an identical copy |
| Needs attention | Held or returned, with the reason and what to do |

**Screen sizes.** One layout adapts from a small phone to a tablet: the form stays in a centred column so lines do not stretch, and buttons keep their size. Layouts made specially for tablets are Priority 3.

### 6. Design system and accessibility standards

The design system is settled and built before any screen: a small set of named values and about 25 components, each working in Kannada and English, in light and dark, at three text sizes. No screen may use a colour, size or gap that is not in the set.

**Foundations**

| Element | Rule | Label |
| --- | --- | --- |
| Colour | Named by job, not by shade: brand, surface, text, border, success, waiting, error, information. Brand colours come from the committee’s logo. | Recommendation, high |
| Contrast | Text against its background at 4.5 to 1 or better, large text and icons at 3 to 1 or better | Recommendation, high |
| Status | Never by colour alone. Every status has an icon and a word. | Recommendation, high |
| Typefaces | Noto Sans Kannada and Noto Sans, shipped inside the app so every phone shows the same letters | Recommendation, medium |
| Text sizes | Title 22, heading 18, reading text 16, labels 14. Nothing smaller than 14. Line height 1.5, because Kannada letters stack taller. | Recommendation, high |
| Text scaling | Follows the phone’s setting up to double size without clipping, plus an in-app choice of Normal, Large and Extra large | Confirmed |
| Spacing | Steps of 4: 4, 8, 12, 16, 24, 32. Screen edge 16. Between questions 24. | Recommendation, high |
| Touch targets | At least 48 by 48, with 8 between them. Choice rows 56 high. | Recommendation, high |
| Shape | One corner radius for buttons and cards. Flat surfaces, thin borders, almost no shadow. | Recommendation, medium |
| Icons | One outline family, one size, always beside a word | Recommendation, high |
| Motion | Short, and only to show that something was saved, sent or missed. Off when the phone asks for reduced motion. | Recommendation, high |
| Themes | Light by default, built for sunlight. Dark follows the phone or the member’s choice. Both come from the same named values. | Confirmed |

**Components, each with a stated purpose**

| Group | Components |
| --- | --- |
| Actions | Main button, secondary button, text button, warning button |
| Choices | Choice row for one answer, tick row for several, short chips, searchable picker for long lists |
| Entry | Text field, number field with stepper, date or age field |
| Structure | Top bar, tab bar, step header, card, list row, bottom sheet, dialog |
| Feedback | Status pill, banner, short notice, empty state, loading shape, counter |
| People | Photo or initials |

**Form rules**

- The label sits above the field and stays visible. Hint text inside a field is never the label.
- Up to seven choices show as large rows. Longer lists use the searchable picker with recent picks on top.
- Number questions open the number keypad. Names are the only free typing in the core form.
- A required question says “required” in words. An error appears beside its question, in words, with an icon.
- Text wraps to a second line. It is never cut with dots, because a cut Kannada word can change meaning.

**Language rules**

- No text is written inside a screen. Every word comes from the Kannada and English files, which the technical team can correct without a store release.
- Kannada is written first, by a native speaker, in everyday spoken words. It is not machine translated.
- Dates show as day, month, year. Large numbers group as lakh and crore.

**Accessibility standard** (recommendation, high confidence). The bar is the international WCAG 2.1 level AA guideline, applied to the whole collection flow:

- Every control has a spoken name for TalkBack and VoiceOver, in both languages.
- Reading order follows the screen from top to bottom.
- Nothing times out while a form is open.
- The app works one-handed and in portrait, and does not depend on sound or on colour.
- Before the form is frozen, five to eight older members who rarely use apps try the collection flow in Kannada. Their trouble spots are fixed before the pilot.

**What is delivered.** A file of the named values, the component set, and a gallery screen inside the test build that shows every component in both languages, both themes and three text sizes. That gallery is how the design system is tested.

A visual designer for about two weeks at the start would raise the quality more than any later polish (recommendation, medium confidence). It is not in the hours in Part 17.

### 7. Household and individual data-collection workflows

A household is enrolled in five short steps with almost no typing, the draft is saved at every tap, and the collector can start the next family with one button. Target: a family of five in 5 to 8 minutes (assumption, medium confidence, measured in the pilot).

**The five steps**

| Step | What the collector does | Typing |
| --- | --- | --- |
| 1. Consent | Reads the short notice aloud in Kannada. Taps whether the family agrees to be counted, and separately whether it agrees to be contacted later about schemes. | None |
| 2. Place | Confirms district, taluk, hobli and village or ward. They are remembered from the last household. The location attempt starts quietly here. | None, or a search |
| 3. Household | Sub-community, head of family, one mobile number, ration card type, income band, house, land | A name and a number |
| 4. Members | Adds each family member on one repeated screen, with a running list | One name each |
| 5. Review | Sees every answer on one screen, taps any line to change it, confirms “I am at the family’s home”, and saves | None |

After Save the app shows a tick, a short household reference, and Add next household with the place kept.

If the family does not agree to be counted, nothing about it is stored. The app only adds one to a “declined” tally for that village (recommendation, high confidence).

**Core questions about the household** (confirmed from the final draft, to be frozen by the committee)

| Question | Answered by | Mandatory |
| --- | --- | --- |
| District, taluk, hobli, village or town ward | Lists stored in the app | Yes |
| Sub-community | One of the 26 names, or “Other” with the name typed | Yes |
| Head of the family, and one mobile number | Typed | Yes |
| Ration card type | Antyodaya, BPL, APL, none, not said. No card number. | Yes |
| Family income in a year | A band, or not said | No |
| House | Own or rented, and type of house | No |
| Farm land | None, or a size band | No |
| Who is answering | Picked from the members list | Yes |
| Agrees to be contacted about schemes and community help | Yes or no | Yes |

**Core questions about each member**

| Question | Answered by | Asked when |
| --- | --- | --- |
| Name | Typed, in Kannada or English | Always |
| Relation to the head | List | Always |
| Gender | List | Always |
| Date of birth, or age | Date picker or number | Always |
| Where this member lives now | Here, elsewhere in Karnataka, outside Karnataka | Always |
| Marital status | List | Age 18 and over |
| Education level | List | Age 6 and over |
| Studying now, and class | List | Age 3 to 25 |
| Main work | List | Age 15 and over |
| Own mobile number | Typed | Optional |

Three of these are my additions for the committee to accept or drop at the form freeze: “Other” for sub-community, so no family is forced into a wrong name; “Who is answering”, for the consent record; and “Where this member lives now”, so a son working in Bengaluru is not counted twice (recommendation, medium confidence).

**Checks while typing**

| Kind | Examples | Effect |
| --- | --- | --- |
| Hard | A mandatory answer missing, an age over 120, a date in the future, a mobile number that is not ten digits, no member marked as head | Next is blocked, with the reason beside the question |
| Soft | A family larger than 15, a head under 18, two members with the same name, a mobile number already used on this phone | A warning the collector can pass with one tap. The record is flagged. |

**Drafts.** Every answer is written to the phone’s storage as it is given. A crash, a call or a dead battery loses at most the answer being typed. Drafts sit in My entries, are highlighted after 7 days, and are never removed by the app.

**Location**

- The app asks for location permission once, after a screen that explains in Kannada why it is wanted.
- The attempt runs only while a form is open, for up to a minute, and keeps the best reading and its accuracy.
- The data team sets the rule, for the state or per district: Off, Try (the default), or Required.
- Required means that when no reading comes, the collector picks a reason: no signal indoors, permission refused, or entered later from notes. The record saves and is flagged.
- The app never tracks a collector between households.

**Stopping the same family being entered twice**

| Layer | How | Label |
| --- | --- | --- |
| On the phone | A new household whose mobile number or head’s name matches one already on this phone raises a warning with both shown | Recommendation, high |
| Online, when there is network | After the mobile number is typed, the app asks the server whether that number is already on a household. The answer is yes or no with a taluk and a date, never the record. Limited to a set number of checks a day. | Recommendation, medium |
| At the door | The family keeps a small slip or door sticker with the household reference. The next collector sees it. A printing cost for the committee. | Recommendation, medium |
| On the server | Likely matches are suggested to a leader, who decides. Part 10. | Confirmed |

**Corrections after sync.** The collector opens their own record, taps Request correction, picks the answer, gives the right value and a reason. A taluk leader or admin approves, the data team applies it, and the record gains a new version. The collector is told the result.

**Questions added by the data team**

| Rule | Detail |
| --- | --- |
| Types | One choice, several choices, number, short text, date, yes or no |
| Where | Attached to the household step or to the member screen |
| Languages | A Kannada and an English label are both required before it can be published |
| Condition | Show only when one earlier question has, or does not have, a chosen answer. One condition per question. |
| Mandatory | Applies only to households started after the change takes effect |
| Options | Can be added, reordered and retired. A retired option stays in old records. |
| Never allowed | Deleting a question, changing its type, or reusing its code for a new meaning |
| How many | The Forms area warns past eight added questions. Each one adds seconds across lakhs of households. |

**Publishing a form change safely**

1. A data team member drafts the change in the app’s Forms area.
2. It goes to a test group of phones and is tried on a real device.
3. A second data team member approves it. A change to a core question also needs an owner.
4. It is published with a start date at least 48 hours ahead, so phones have time to fetch it.
5. A form already open on a phone finishes on the version it started with.
6. The server accepts every version for the whole census. Each record keeps its version, and reports show “not asked” apart from “not answered”.
7. A version can be withdrawn from new use. It is never deleted.

Because a question’s code and type can never change, a record made on an old version always means what it meant on the day it was collected.

### 8. Offline storage and synchronisation architecture

A record is written to encrypted storage on the phone the moment Save is tapped. It stays there, byte for byte, until the server proves it holds an identical copy and that copy is inside a verified backup. A successful network reply is not proof of anything.

```mermaid
flowchart LR
  D[Draft] -->|Save| S[Saved on this phone]
  S -->|network found| T[Sending]
  T -->|no reply or an error| S
  T -->|signed receipt and the hash matches| R[Received]
  T -->|member switched off| X[Held for the leader]
  R -->|server confirms: inside a verified backup| K[Secured]
  K -->|7 days later| A[Trimmed to name, reference and receipt]
```

**On the phone**

| Part | Design | Label |
| --- | --- | --- |
| Storage | An encrypted SQLite database. Fact: Expo’s SQLite library supports SQLCipher encryption on Android and iPhone ([Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)). | Recommendation, high |
| Encryption check | Fact: if the build lacks SQLCipher, the instruction that sets the key silently does nothing and the data sits unencrypted (same source). At every start the app asks the database for its cipher version and refuses to open collection without one. | Recommendation, high |
| The key | A random key made on the phone at first sign-in and held in the phone’s secure key store. It is not tied to a fingerprint. Fact: values tied to biometrics become unreadable when a fingerprint is added or removed ([Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)). That would destroy unsent records. | Recommendation, high |
| App lock | PIN or fingerprint, separate from the key. Five wrong PINs bring a growing wait. Ten bring a request for an OTP. Wrong PINs never wipe data. | Recommendation, high |
| Saving | On Save the record is turned once into its final bytes, a SHA-256 hash is worked out, and both are written in one transaction that is flushed to storage before the tick appears. Those bytes are never changed again. | Recommendation, high |
| Space | A household is about 5 to 10 KB, so a thousand households need about 10 MB (assumption, medium). The app checks free space before a form opens and warns when it is low. | Assumption, medium |
| Phone backups | The app’s data is kept out of the phone’s cloud backup, because the key cannot be restored with it. A reinstalled app starts empty. | Fact, medium |

**What counts as a successful sync.** All four must be true:

1. The server received the exact bytes, hashed them itself, and got the same hash the phone sent.
2. The server wrote the submission and its ledger entry in one database transaction, and the database confirmed the commit on durable storage.
3. Only then did the server issue a receipt: record ID, hash, ledger number, server time, and the server’s signature.
4. The phone checked that the ID and hash are its own and that the signature is genuine, then stored the receipt and marked the record Received in one local transaction.

If any step is missing, the record stays Saved and is sent again.

**When the phone may let go of a record**

- Each night, after the off-site backup has been written and its checksum confirmed, the server publishes “secured up to ledger number N”.
- At its next contact a phone marks its records up to N as Secured.
- Seven days after that, the phone trims the record to the head’s name, the village, the reference and the receipt.
- Until then the full bytes stay on the phone. If the server ever loses recent data, it asks phones to send again everything after a given ledger number, and they can.

**How sending works**

| Rule | Detail |
| --- | --- |
| Identity | The phone gives each household and person a unique ID at Save. That ID is the key for everything after. |
| Batches | Up to 20 records at a time, oldest first, one request at a time |
| Partial failure | Every record in a batch gets its own answer: receipt, try later, or held. One bad record never fails the rest. |
| Sent twice | The server recognises the ID and returns the same receipt. If the same ID arrives with different bytes, the first copy stands and an alert is raised. |
| Retry | Waits of 30 seconds, 2 minutes, 10 minutes, then hourly while the app is open, each with a random offset so thousands of phones do not return at once. A tap on Sync now or a change of network retries at once. |
| Triggers | App opened, a record saved, network returned, Sync now, and the phone’s background slot when it grants one |
| Background | Fact: Expo’s background task runs at the phone’s discretion, at least 15 minutes apart on Android and often only overnight on iPhone, and stops when the app is swiped away ([Expo BackgroundTask](https://docs.expo.dev/versions/latest/sdk/background-task/)). It is a bonus. The design does not depend on it. |
| Sign-in expired | Records stay on the phone. The member signs in again with an OTP and sending resumes. |
| Accept and flag | The server stores every authentic submission, even one with odd values, and flags it for review. It never throws data away for failing a rule. |
| Old versions | A minimum app version can be required for new collection. It is never required for uploading what a phone already holds. |

**Changes and conflicts**

- A collector’s change before sync creates a new revision on the phone. The older bytes stay until the newer revision is Received.
- After sync nobody edits a record from a phone. Changes go through correction requests that the server applies one at a time, each naming the version it was made against. If the record changed in between, the data team sees both and decides.
- Two phones can never edit the same record, so there is nothing to merge.

**Daily reconciliation**

- Each phone reports at every contact how many records it holds in each state and its newest receipt.
- Each night the server checks that receipts issued, submissions stored and ledger entries are equal, per phone and in total.
- Any difference shows on the owners’ status card and alerts the technical team.

**Failure cases**

| Case | What happens |
| --- | --- |
| App crashes during a form | The draft reopens with every answer but the one being typed |
| App crashes during Save | The transaction either completed or did not. The member sees the saved record or the draft, never half of one. |
| Network drops or switches during upload | No valid receipt arrives. The record stays Saved and goes again. |
| The same batch is sent twice | Same receipts are returned. Nothing is stored twice. |
| The server is down | Phones keep collecting. Waits lengthen. When it returns, the random offsets spread the load. |
| The server commits but the reply is lost | The phone sends again and gets the receipt that already exists |
| The database is restored to an earlier point | Phones still hold everything not yet Secured. The server asks for it again. |
| The phone restarts or the battery dies | The queue is in storage, not in memory. It is still there. |
| The app is updated with records waiting | Stored record bytes are never converted. The database file is copied before any change to its structure, and restored if the change fails. Tested from every released version. |
| The phone is full | The app warns before a form opens. A failed write leaves the draft intact and says so. |
| The phone’s clock is wrong | The server stamps its own time and keeps both |
| The member signs out | Waiting records stay on the phone, encrypted, and upload when that member next signs in |
| The member is switched off with records waiting | The phone can still upload. The records go to the held list for the leader. |
| The app is uninstalled or its data cleared | Unsent records are destroyed. No app can prevent this. Training says so, and the sign-out screen says so. |
| The phone is lost, stolen or broken before sync | Unsent records and drafts are lost. See below. |

**The loss that cannot be designed away**

A record that exists only on one phone dies with that phone. The plan reduces how many such records exist at any moment:

| Safeguard | How |
| --- | --- |
| Sync every evening | A written rule for every member, taught in training |
| Nudges | A reminder at 24 hours without sync, a warning at 48 |
| Leader’s view | Each leader sees when every member’s phone was last seen and how many records it then held unsent. Three days unseen raises a flag. |
| A sync point | Taluk meetings and sangha offices with Wi-Fi are named as places to sync |
| Paper tally | Each collector keeps a one-line note per house visited: village, head’s name, household reference. If a phone is lost, exactly those houses are visited again. |
| No side copies | The app does not export unsent records to files, WhatsApp or another phone. A copy outside the encrypted store is a leak waiting to happen. |

An illustration of the arithmetic, not a forecast: if 1 phone in 200 is lost or broken in a month while holding 15 unsent households, 10,000 members lose 750 households a month. With evening sync and 3 unsent on average, that falls to 150, and the paper tally says which ones.

### 13. The map and the basic overview

Admins and above staff the state from a map of districts and taluks inside the app, and every leader sees a handful of plain numbers for their own area. That is all the progress information the app carries.

**The map** (confirmed)

- The state opens as 31 districts. A tap on a district shows its taluks. A tap on a taluk opens a card.
- The card lists the admins, organisations and taluk leaders there, sanchalakas invited and active, households the server holds, records phones last reported as waiting, and the last entry.
- From the card an authorised person assigns or invites an admin, taluk leader or sanchalaka for that taluk, or sends its members an announcement.
- A staffing view colours taluks with no admin, no taluk leader or no sanchalakas. An activity view colours entries in the last 7 days, quiet for 7 to 14 days, quiet for more than 14 days, and not started.
- A searchable list beside the map does everything the map does, for small taluks and for people who prefer lists.
- Owners and super admins see the state. An admin sees their own districts. A taluk leader sees the card for their own taluk only.
- It shows areas, never a dot for one household.
- It is drawn from simplified shapes stored inside the app. There is no Google Maps and no map service, and no network is needed to draw it. The counts on it are the ones last fetched, shown with their time.
- It stays light on a low-cost phone: the screen never holds more than the 31 districts, or the taluks of one district.

Facts about the supplied files, checked by opening them on 19 December 2026 (high confidence): 31 districts and 240 taluks, every taluk tied to its district, coordinates in degrees. They lack Kannada names, hoblis, villages, constituencies and any stated terms of use. Seven taluk shapes were rebuilt or drawn by whoever prepared the files.

**The basic overview**

| Figure | Source | Rule |
| --- | --- | --- |
| Households and people counted | Records the server holds with status Active | The only figure ever called the count |
| Active collectors | Members with at least one household in the last 7 days | Shown with inactive collectors beside it |
| By district and taluk | The same figures for each area the viewer covers | A leader never sees outside their area |
| Waiting on phones | What each phone reported at its last contact | Always “as last reported”, never added into the count |
| Phones not seen | Members whose phone has not reached the server for 3 days or more | A list for the leader to chase |
| Coverage | Households counted against an expected number a leader entered | Labelled an estimate |

The server does all the counting and sends a phone a few numbers, never the records behind them. Every figure shows when it was last refreshed. Nothing is called real time.

**Team list.** Each leader sees their members with households entered, the last active day, when the phone was last seen, and a “needs a look” marker when the server’s quality checks raise something. There is no ranking, no prize and no pay per entry.

**What raises the marker**, for every member, owners included: location missing or far from the village picked, forms finished too fast, too many forms in a day, one mobile number across several households, many households at one exact spot, a high share of duplicates, and verification calls that disagree.

**Verification calls** (recommendation, medium confidence). Each week the app gives a leader one level up a few randomly chosen households from the area below: the head’s name, the village and a button to call. Three questions are asked: was your family visited, how many members, which village. The result is recorded against the record. The aim is 3 to 5 households in every hundred.

**Deliberately not in the app** (confirmed): demographic breakdowns, filters, data tables, sub-community analysis, charts, comparisons, report generation, downloads and population maps. They belong to the analytics application in Part 22.

### 14. Announcements

Leaders send short text instructions down the chain, and every one is kept in an inbox inside the app. The push alert is only the bell that says something has arrived, so a missed push loses nothing.

**Who can send to whom**

| Sender | Audience |
| --- | --- |
| Owner, super admin | The whole state, any district or taluk, one role, or one member |
| Admin, as district-level leader | Inside their districts: everyone, one taluk, the taluk leaders, or one member |
| Taluk leader | Inside their taluk: everyone, one hobli, or one member |
| Hobli leader | Their sanchalakas, together or one |
| The system | One member: correction decided, record held, sync reminder, new form version, security alerts |

Announcements only travel downward inside the sender’s area. There are no replies, no chat, no groups and no messages to families.

**Kinds**

| Kind | Behaviour |
| --- | --- |
| Ordinary | Appears in the inbox with an alert. Can be muted. |
| Important | Pinned to the top of Home until the member taps “I have read this”. Cannot be muted. Admins and above only. |
| System | Short, automatic, about the member’s own work or account |

An announcement has a title, a body in Kannada, English or both, and an optional end date.

**How one travels**

1. The server stores it and works out who receives it from area and role at that moment.
2. A push alert goes out with the title only.
3. The app fetches the inbox when it opens or when the alert arrives.
4. Opening it marks it read. Tapping the button on an important one marks it acknowledged.
5. The sender sees three counts: sent, read, acknowledged.

Read means it was opened. It does not prove a person took it in, and the screen uses that exact word.

**Permissions and battery**

- The app asks for alert permission once, after a screen that explains why in Kannada. If refused, the inbox still works and Home shows a count of unread announcements.
- The app does no checking in the background. It fetches only when opened or when a push arrives. Sync reminders are set on the phone itself and need no network.
- A sender is limited to a few broadcasts a day, so members do not learn to ignore alerts.

**When push does not arrive.** Some Android phones stop alerts for apps that have not been opened recently (assumption from field experience, medium confidence). The design expects this: the inbox catches up at the next open.

**Voice announcements are Priority 3** (confirmed as deferrable). An announcement record has room for an attached audio clip, so voice can be added later without changing what exists. Lists of which member has read what are Priority 3 too.

## B. Backend and central infrastructure

The app is kept simple. The backend is not. It is built once for the complete system: the first-release app now, the analytics application later, with one database, one set of permissions and one audit trail serving both.

### 9. Security, privacy and audit requirements

The register will hold names, mobile numbers, sub-community, location and ration card type for lakhs of families. It is protected at nine layers, the most dangerous actions need two people, and every sensitive action leaves a trace the owners can read.

**Protection by layer**

| Layer | Main threat | Controls |
| --- | --- | --- |
| Phone storage | A lost or stolen phone | Encrypted database, key in the phone’s secure store, app lock, only the member’s own records on the phone, records trimmed after they are Secured, no personal data in crash reports, screenshots blocked on record screens where the phone allows |
| Sign-in | OTP flooding, a guessed OTP, a swapped SIM | OTP is sent only to invited or member numbers. Six digits, valid 5 minutes, five tries. Limits per number, per phone and per network address. A second OTP route. A sign-in on a new phone tells the leader. |
| Sessions | A stolen sign-in token | A short-lived token plus a renewing one tied to the phone. One phone per member. All tokens die on deactivation or a lost-phone report. |
| Connection | Interception, a fake server | Encrypted connection only. The app accepts the census server’s key and one spare key, so a key can be changed without locking phones out. |
| Server rules | Reading or changing data outside one’s role or area | One permission check, by role, area and action, used by every request and closed by default. The area limit is part of the database query itself. Every route is tested against every role. |
| Database | Injection, a stolen server login, quiet alteration | The server’s database login cannot delete rows, empty tables or change structure. History and ledger tables accept additions only. A separate login is used for releases. Private network, encrypted disks. |
| Administrative actions | A leader’s phone in the wrong hands, a taken-over account | In the app, every approval and every change to people or forms asks for the PIN or fingerprint again. A sign-in on a new phone by an owner or super admin raises an alert. Any owner can freeze any account at once. The later analytics application adds an authenticator code and short sessions. |
| Data leaving the system | A named list leaking | In the first release nobody can download anything themselves. A named extract exists only through the request route in Part 12: two approvals, a stated purpose, one district at most, the requester’s name and a number on every row, a 72-hour expiry, a log entry. The analytics application keeps the same controls. |
| Backups | A stolen or spoiled backup | Encrypted with a key kept apart from the database, stored write-once, key held by two named people, restored in a drill every month |

**Insiders.** Most real leaks come from people with permission, so each role is examined in turn.

| Who | What they could do | What limits it |
| --- | --- | --- |
| A collector | Invent households, keep notes of names | Quality flags and call-backs for everyone. The phone holds only their own entries. |
| A leader | Browse records in their area, photograph the screen | The viewing switch, a log of every record read, and an alarm when one account reads unusually many records |
| A super admin | Take named lists for political or private use | A second approver, a stated purpose, a watermark, an alert to every owner, and a written no-misuse rule each super admin signs |
| The data team | Change answers quietly | Every correction is tied to an approved request. Old versions stay. Nobody applies a correction they asked for. |
| An owner | Almost anything | Sensitive actions need a second person. Each owner’s actions appear in the other owners’ daily digest. |
| The technical team | Read or alter the database directly | Named personal accounts, access only through a logged route, the hosting provider’s own access log, and the daily ledger checksum sent to the owners, which makes a silent change detectable. This is detection and contract, not prevention. A person with server access can read the data. |

**Actions that need two people**

| Action | Asked by | Confirmed by |
| --- | --- | --- |
| Named data request, and later a named download | A super admin or owner | A different super admin or owner |
| Erasure at a family’s request | Any leader, for the family | An owner and one more owner or super admin |
| Duplicate mark | A leader in the area | A second leader in the area or above |
| Withdrawal of a made-up record | An admin | A super admin |
| Form change | A data team member | A second data team member, and an owner for core questions |
| New owner | An owner | A second owner |
| Closing the census | An owner | A second owner |

All seven run through one approvals mechanism, with one screen, one log and one expiry rule.

**Alerts to owners**, by push and in a daily digest: a new owner or super admin, a named download asked for or approved, an erasure, a form change, more than 20 members switched off in an hour, a sign-in on a new phone by an owner or super admin, the reading alarm, a failed ledger check, a failed backup.

**The audit trail** records sign-ins, invitations, role and area changes, every read of a named record, every record version, every decision on duplicates, withdrawals and erasures, every download from request to file, form changes, messages sent and settings changed. It stores who, what, when and from which device, with record IDs and no personal details. It is append-only, chained to the ledger, copied off-site each night and kept for at least a year.

**The privacy law**

Facts, from a law firm’s summary of the Digital Personal Data Protection Act and Rules ([AZB and Partners, November 2025](https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/), medium to high confidence):

- The main duties take effect on 13 May 2027: notice and consent, security safeguards, children’s data, people’s rights, and breach notices. That date falls inside the count on every timeline in this plan.
- A breach must be reported to the Data Protection Board without delay, with details within 72 hours, and to the people affected without delay. A separate duty to report to CERT-In within 6 hours also applies.
- Requests from people about their data must be answered within a stated time, 90 days at most.
- Logs must be kept for a year.
- Processing a child’s data needs verifiable consent from a parent who is an identifiable adult.

What this plan does about it:

| Topic | Design | Label |
| --- | --- | --- |
| Who answers to the law | The organisation decides the purpose, so it is the responsible body. The developer works for it under a written contract. | Assumption, medium. For the lawyer. |
| Notice | A short notice in plain Kannada, read aloud before the first question: who is collecting, why, what is recorded, who will see names, how to have a record corrected or erased, and a phone number. The slip left with the family repeats the phone number. | Recommendation, high |
| Consent record | Stored with each household: time, the notice version, the two answers, the adult who answered, the collector | Recommendation, high |
| One adult answering for the family | The person answering confirms they have the family’s agreement. Any member can later ask for correction or erasure. Whether this is enough for adults who were not present is the largest open legal question in the project. | Unresolved |
| Children | The answering parent or guardian is recorded as consenting for each child. Nothing is ever sent to or aimed at a child. Whether this meets “verifiable” is for the lawyer. | Unresolved |
| Purpose | Counting, and contact about schemes where agreed. Any other use, political campaigning included, is outside what families agreed to. | Recommendation, high |
| Least data | No Aadhaar, no card numbers, no health, no photographs of families. A member’s own mobile number is optional. | Confirmed |
| People’s requests | A family phones the named person. A leader logs the request in the app with a due date and tracked to closure. Target 15 days, limit 90. | Recommendation, high |
| Retention | A date after which names are blanked and only totals remain, unless the family agreed to contact. The committee must choose it. | Unresolved |
| Breach plan | One page: who decides, the 6-hour and 72-hour reports, how families are told, the freeze switch for downloads and accounts | Recommendation, high |
| Where data sits | Servers and backups in India. OTP through an Indian provider. Push alerts carry no family data. Error reports are stripped of personal details. | Recommendation, high |

A lawyer should review the notice, the two unresolved rows, erasure by blanking, retention and the contract before the pilot. I am not a lawyer. This part is a design, not legal advice.

### 10. Database and data lifecycle

One PostgreSQL database holds everything. Two parts of it are never altered, the submissions as received and the ledger, and the working register is built from them and can be rebuilt from them.

**What is stored, and the rule for changing it**

| Kind | Holds | Rule |
| --- | --- | --- |
| Submissions | Each record exactly as the phone sent it: bytes, hash, phone, member, form version, time received | Added, never changed |
| Ledger | One numbered entry per event, each carrying the hash of the entry before it | Added, never changed |
| Register | The current household and person rows, answers to added questions, and a status | Changed only by applying a ledger event. Can be rebuilt. |
| History | Every earlier version of every household and person | Added, never changed |
| People and access | Members, assignments, organisations, invitations, phones, sessions | Changes are logged |
| Reference | Areas with codes, Kannada and English names, shapes and constituency links. Sub-communities. Form versions, questions, options. | Versioned. Retired, never removed. |
| Workflows | Approval requests, correction requests, duplicate candidates, privacy requests, download jobs | Each step logged |
| Messages | Announcements and per-member status | Kept to closure |
| Operations | Audit events, phone check-ins, daily totals per area, backup runs | Added. Audit kept a year or more. |

A sketch of the central tables, to show the shape only:

```
submission      (id, member_id, device_id, form_version_id, payload_bytes,
                 payload_hash, received_at, ledger_no)
ledger_entry    (ledger_no, event_type, subject_id, content_hash,
                 previous_hash, actor_id, at)
household       (id, status, version, village_id, hobli_id, taluk_id, district_id,
                 sub_community_id, head_name, name_key, mobile,
                 ration_card_type, income_band, location, location_accuracy,
                 collected_by, organisation_id, collected_at, consent_contact,
                 respondent_person_id, form_version_id)
person          (id, household_id, status, version, name, name_key, relation,
                 gender, birth_date, age_stated, lives_where, education, work)
assignment      (id, member_id, role, area_id, organisation_id,
                 starts_at, ends_at, granted_by)
area            (id, level, parent_id, name_kn, name_en, former_name,
                 lgd_code, kgis_code, shape, assembly_id, lok_sabha_id)
approval_request(id, kind, subject_id, requested_by, reason,
                 decided_by, decision, decided_at, expires_at)
```

**Design choices** (recommendation, high confidence unless noted)

- Household and person IDs come from the phone and stay for life. Later products and later rounds of the count hang on them.
- Every household row carries its village, hobli, taluk and district, so “inside my area” is a simple, indexed filter.
- Names are kept as typed, plus a sound-alike key that brings Kannada and English spellings together for search and duplicate checks (medium confidence, needs testing on real names).
- Mobile numbers are stored in full, since call-backs and later contact need them. Most screens show only the last four digits.
- Indexes cover area and status, collector and date, mobile number, the name key, and the ledger number.
- Expected size: 4 to 7 lakh households, 18 to 30 lakh people, 10,000 members, some tens of millions of audit rows. That is a few tens of gigabytes (assumption, medium). One database server is enough, with no splitting of tables.

**Statuses of a household**

| Status | Meaning | In the counts |
| --- | --- | --- |
| Active | Received and standing | Yes |
| Held | Came from a switched-off member or failed a serious check. Waiting for a leader. | No, until released |
| Duplicate | The same family as another record, which is linked | No |
| Withdrawn | Found to be made up | No |
| Erased | Details blanked at the family’s request. An empty numbered entry remains. | No |

**Duplicates.** The server scores each new household against others nearby: the same mobile number, or a close name key with the same village and a similar family size. Likely pairs go to the area’s review list. The first valid entry stays by default, and the reviewer can keep the other with a reason. The set-aside record is linked to the one that stays.

**Life of a record**

| Stage | Where it lives | Who can act |
| --- | --- | --- |
| Draft | The phone | The collector |
| Saved | The phone | The collector can revise |
| Received | Submissions, ledger and register | Nobody edits. Checks run. |
| Reviewed | Register | Leaders decide duplicates and held records |
| Corrected | Register and history | The data team, on an approved request |
| Set aside | Register, outside the counts | Two people, with a reason |
| Erased | An empty entry | Two people, at the family’s request |
| Frozen | Read-only register | After closure, nobody |
| Retained | Archive | Names blanked on the retention date. Totals kept. |

**Erasure in practice.** Personal fields are blanked in the register and its history. The stored submission is replaced by a marker that keeps its hash, so the ledger chain still checks out. The ID goes on an erasure list that is applied again after any restore, because old backups still hold the details until they expire.

**Changing the database’s structure**

- Changes go forward only, are reviewed, and run with the release login.
- Any release that touches tables is first run against last night’s backup restored on a test server.
- A restore point is marked just before the change runs live.
- If the register is ever damaged, it is rebuilt from submissions and ledger. That rebuild is itself tested in Stage 4.

**Built now, so the analytics application needs no restructuring** (the requirement is confirmed, the design is my recommendation)

| Later need | What the first release already stores or builds |
| --- | --- |
| Filters by place | Every household row carries village, hobli, taluk and district IDs. Constituency IDs sit on the village and are filled in later. |
| Filters by sub-community, ration card type, age, gender, education, occupation, economic status | Each is its own coded column from the first day, with one list of codes. Indexes are added when the reports are built, which changes no data. |
| Filters on questions the data team added | Answers are stored by question code in a searchable form, so a new question can be filtered without a new column |
| Fast totals | A table of daily totals per area serves the basic overview. Report summaries are added beside it and filled from the register. |
| Record search | The name key and the mobile number index that duplicate matching already uses |
| Downloads | The job queue, the approvals mechanism, the audit trail and the file store are all in use from the first release |
| Detailed maps | The area table takes a shape at any level, and each household keeps its coordinates |
| Who may see what | The same role-and-area check. The analytics permissions are already in the model, switched off. |
| Heavy reports that never slow sync | Reports read from summaries and from a read-only copy of the database, not from the tables phones write to (assumption: the chosen host offers a readable standby) |
| Trust in the numbers | Every figure traces back to submissions and the ledger |

**The rule for change.** Later needs are met by adding tables, columns, indexes and summaries. Existing tables are not reshaped. If a reshaping ever became unavoidable, the submissions as received make it safe, because the register can always be rebuilt from them.

**Proof before the opening.** In Stage 5 the queries the analytics application will need are run against 30 lakh made-up people on the test server. They must answer in a few seconds from summaries and must not slow sync. The interface for reports and downloads is written down at the same time, so the later application is built against an agreed contract.

### 11. Backend and mobile architecture

The stack you named is right for this job and stays: React Native with Expo and TypeScript, FastAPI, PostgreSQL with PostGIS, encrypted SQLite, Firebase for push and MSG91 for OTP. The architecture is one app, one server program, one database and one worker, which one person or a small team can run. The analytics application joins the same server later.

```mermaid
flowchart TD
  P[Phone app: React Native, Expo, TypeScript] -->|encrypted sync| G[API server: FastAPI]
  AA[Later: analytics application, website or desktop] -.same interface.-> G
  G --> DB[(PostgreSQL with PostGIS, in India)]
  G --> Q[Job queue, kept in the same database]
  Q --> J[Worker: duplicates, daily totals, nightly checks]
  J --> DB
  J --> F[File store: profile photos, later downloads]
  DB --> B[Continuous backup, nightly copy elsewhere, monthly offline copy]
  G --> X[OTP by SMS and push alerts]
```

**Each choice, checked**

| Part | Verdict | Reason and caveat | Label |
| --- | --- | --- | --- |
| React Native with Expo, TypeScript | Keep | One code base for Android and iPhone. Fact: the current release, SDK 58, supports Android 7 and later and iOS 16.4 and later ([Expo SDK reference](https://docs.expo.dev/versions/latest/)). Caveat, fact: the encrypted database does not work in the Expo Go test app, so the team works with its own development builds from the first day ([Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/)). | Recommendation, high |
| Encrypted SQLite on the phone | Keep | With the start-up check and key rule in Part 8 | Recommendation, high |
| A ready-made sync framework | Do not add | Records travel one way and are never merged. A purpose-built send-and-receipt engine of a few hundred lines is easier to prove correct than a general engine. | Recommendation, high |
| FastAPI | Keep | One program divided into modules: sign-in, people, forms, sync, ledger, quality, overview, announcements, and a reports module that stays empty until the analytics application. No separate services. | Recommendation, high |
| PostgreSQL with PostGIS | Keep | PostGIS holds the boundary shapes, checks a location against the village picked, and later finds constituencies | Recommendation, high |
| Background jobs | A queue kept in PostgreSQL itself | The workload is small. This avoids running a separate queue server. | Recommendation, medium |
| Caching | Almost none | A table of daily totals per area, refreshed every few minutes, serves the basic overview and the map. Reference lists carry a version so phones fetch only changes. | Recommendation, high |
| File store | Add | A private store in India for profile photos now and download files later, reached through links that expire in minutes | Recommendation, high |
| Firebase | Keep, for push only | No other Firebase product is used, so no census data sits there | Recommendation, high |
| MSG91 | Keep, plus a second OTP route | One route failing should not stop onboarding | Recommendation, medium |
| Web console | Not in the first release | Administration is in the app. The server’s interface is ready for the analytics application. | Confirmed |
| App updates | Store releases, plus over-the-air updates for wording and small fixes | Over-the-air updates go to a pilot group first, then everyone, and can be rolled back. They never change the phone database’s structure without the full upgrade tests. | Recommendation, medium |
| Hosting | A managed PostgreSQL with a standby copy, one or two small app servers, one worker, and a smaller test copy of the whole thing, all in India | Data loss is the top risk. A managed database brings tested point-in-time restore. | Recommendation, high |
| Monitoring | Error reports from app and server with personal details stripped, an outside uptime check, and measures of sync success, queue length, response time and database health | The essentials reach owners as the status card | Recommendation, high |

**Deliberately left out**: microservices, container orchestration, a message broker, a second database for analytics, live sockets. Each can be added later if a measured need appears. None is needed at this size.

**Inside the phone app**

| Layer | Holds |
| --- | --- |
| Components | The design system of Part 6 |
| Screens | Entry, collection, my entries, announcements, settings for everyone. Team, forms and status loaded only for the roles that have them. |
| Services | Form engine, record store, sync engine, sign-in, announcements |
| Storage and network | The encrypted database, the secure key store, one network client |

The sync engine is one module with a written state machine, and it has the heaviest automated tests in the project.

**Built for low-cost phones** (confirmed as a requirement)

| Topic | Rule | Label |
| --- | --- | --- |
| Reference phone | An entry-level Android phone with 2 GB of memory, several years old, running Android 7 or later. One is bought for testing. The pilot records which phones members actually carry. | Assumption, medium |
| Speed limits | The app opens in under 3 seconds. Add household opens in under 1 second. A step changes in under a third of a second. Save completes in under 1 second. All timed on the reference phone. | Recommendation, medium |
| Size | The download stays under about 40 MB | Assumption, low |
| A long day | Memory does not grow across 200 households entered in one sitting | Recommendation, medium |
| What is kept off the phone | All counting is done on the server. A phone receives a few numbers, a page of a list, or one record, never a data set. | Confirmed |
| Lists and places | Long lists draw only the rows on screen. Villages are searched inside the phone’s database, not held in memory. | Recommendation, high |
| Pictures and the map | A profile photo is shrunk on the phone to a few tens of KB before upload. Map shapes are simplified, and at most one district’s taluks are drawn at a time. | Recommendation, high |
| Idle work | Nothing runs in the background except the sync slot the phone grants | Recommendation, high |
| iPhone | iOS 16.4 means iPhone 8 and newer (from memory, medium confidence) | Assumption, medium |

**Interface rules between the app, the later application and the server**

- One versioned interface. Version 1 stays alive for the whole census.
- Every write carries a unique key, so a repeat is harmless.
- Lists come in pages. The server applies the area limit before anything is returned.
- Errors carry a code for the app and a sentence for the person, in both languages.
- Phones fetch only what changed since their last contact: forms, place lists, announcements, the secured ledger number.
- The paths for reports and downloads are reserved and described in the contract written in Stage 5. Only the basic overview is built behind them now.

**Size and load**

| Measure | Figure | Label |
| --- | --- | --- |
| Busy day | 10,000 members at 5 households each is 50,000 submissions, under one a second on average, with evening bursts | Assumption, medium |
| Server target | 100 submissions a second held for 10 minutes without errors | Recommendation, medium |
| Place lists | About 30,000 villages and wards shipped inside the app in both languages, a few megabytes | Assumption, low |

### 12. Administration in the first release, without a console

In the first release every administrative job is done in the app by the person whose role allows it, and no web console exists. Four jobs that need a desk go through the technical team by a written route until the analytics application arrives.

**Where each job is done**

| Job | In the first release | Who | With the analytics application |
| --- | --- | --- | --- |
| Invite, assign, deactivate, replace, move | The Team tab and the map | Each level, for the levels below | Invitations from an uploaded list |
| Organisations as admins | The Team tab | Owners, super admins |  |
| Basic counts, active and inactive areas | The Team tab and the map | Leaders, for their area | Reports with filters |
| Duplicate review and held records | Reviews, in the Team tab: two records side by side, a decision, a second person to confirm | Taluk leaders, admins | Desk tools with search and bulk handling |
| Corrections | Raised in My entries, approved in the Team tab, applied by the data team | Collectors, leaders, data team |  |
| Withdrawals, erasure, families’ requests | Approvals, in the Team tab | Two people, as Part 9 sets out | A register with due dates |
| Form questions, options, mandatory settings, the location rule | The Forms area | Data team |  |
| Announcements | The Announcements tab | Leaders |  |
| Sync health, backups, the restore drill | The status card | Owners, one named super admin | System pages |
| Totals for the committee | A one-page sheet each week: households and people by district and taluk, no names, delivered to the inbox of owners and super admins | Automatic | Reports with filters |
| A named extract | The request route below | A super admin asks, a second approves, the technical team produces it | Downloads with the same controls |
| The audit trail | Recorded in full from the first day. Owners get alerts and a daily digest. A search is run by the technical team on an owner’s written request. | Owners | Audit search |
| Kannada and English wording | Corrected by the technical team without a store release | Technical team | A wording editor, Priority 3 |

**The request route for named data** (recommendation, high confidence). It exists so that the absence of a download screen does not become an informal favour.

1. A super admin or owner raises the request in the app: which district, which fields, and the purpose.
2. A different super admin or owner approves it in the app.
3. The technical team runs one standard, tested script. It refuses more than one district, writes the requester’s name and a request number on every row, and logs the run.
4. The file reaches the requester through a link that expires in 72 hours.
5. Every owner sees the request, the approval and the delivery in that day’s digest.

No request, no extract. There are no exceptions for rank.

**What administrators do alone, and what needs the technical team**

| Administrators alone, in the app | Needs the technical team |
| --- | --- |
| Invite, add and remove access | A new app release and store submission |
| Change roles and areas, replace leaders | A server incident, or a restore from backup |
| Manage organisations | A change to the database’s structure |
| Add questions and options, set mandatory | Changing the type of a core question |
| Review duplicates and held records | Loading new place lists or boundary files |
| Approve and apply corrections | Investigating a reconciliation that does not balance |
| Watch the status card | Changing keys or certificates |
| Send announcements | SMS sender and template registration |
| Approve withdrawals, erasures and data requests | Producing a named extract or an audit search, until the analytics application |
| Enter expected households | Store account renewals, yearly platform upgrades |
|  | Correcting wording, rebuilding the register |

**Guard rails in the app**

- A risky action asks for a reason, shows exactly what will change, and asks for the PIN or fingerprint again.
- Bulk actions are capped. Switching off more than 20 members at once needs a second person.
- Whatever can be undone has an undo: reactivate a member, release a held record, reverse a duplicate mark.
- Nothing in the app can delete a record, edit the ledger or switch off logging.

### 15. Backup, disaster recovery and operational procedures

The register is held in five independent places and the restore is rehearsed every month, because a backup that has never been restored is a hope and not a backup. Targets: lose no more than 5 minutes of data if the server fails, and be running again within 4 hours (confirmed, from the final draft).

**Where the data lives**

| Layer | What it is | Protects against |
| --- | --- | --- |
| 1. Standby database | A live second copy in another data centre of the same provider, which takes over by itself | Hardware failure |
| 2. Continuous backup | The provider records every change and can restore to any minute of recent weeks | A bad release, a wrong change, corruption noticed in time |
| 3. Nightly copy elsewhere | An encrypted full copy in a separate account, stored so that nobody can change or remove it for 90 days | Loss or takeover of the main account |
| 4. Monthly offline copy | An encrypted copy on a drive, handed to an owner. The key is held by someone else. | Loss of every online copy |
| 5. Phones | Each phone keeps full records until they are Secured, and 7 days more | The most recent hours or days, if all else fails |

**Also backed up, because losing them stops the project**: the app’s signing keys, access to both store accounts, the domain, the SMS account, and the hosting account’s recovery details. Each is held by two named people.

**The monthly restore drill**

1. Last night’s off-site copy is restored to a fresh test server.
2. Household count, the last ledger number and its hash are compared with the live system at the same moment.
3. The whole ledger chain is verified on the restored copy.
4. The time taken and the result go on the owners’ status card.

A drill that fails is treated as an incident, the same day.

**Written procedures, one page each**: server down, database failover, restore to a point in time, full rebuild from the off-site copy, both primary and latest backup unusable, admin account taken over, data breach, lost signing key or store account, OTP provider down, a bad app release. Each states the trigger, the first fifteen minutes, the steps, who decides, who is told, and how recovery is confirmed.

**Who is responsible**

| Person | Duty |
| --- | --- |
| Owners | Decisions, and telling the committee and members |
| A named super admin | Looks at the status card every day, five minutes |
| Technical lead | Carries out recovery, runs the drills, makes releases |
| A second technical person | Holds access and the procedures, and has personally run one restore drill |

A project with one developer has one point of failure that no backup covers: the developer. The second technical person is the fix (recommendation, high confidence).

**Routine**

| When | What |
| --- | --- |
| Every night, automatic | Off-site copy, reconciliation, ledger chain check, the ledger checksum and a digest sent to the owners |
| Every day, a person | A glance at sync health, backups and status |
| Every week | Quality review, chasing phones not seen, at most one planned release, never on the busiest collection day |
| Every month | Restore drill, offline copy, a review of who holds which role, a check that key holders are still the right people |

**Closing the census**

| Step | What happens |
| --- | --- |
| 1. Notice | The closing date is announced four weeks ahead, with reminders |
| 2. Final sweep | Every member opens the app and syncs. Leaders work the waiting and not-seen lists down to zero. Drafts are finished or left. |
| 3. Collection ends | The server stops taking households collected after the closing time. Earlier ones still upload for 30 days. |
| 4. Quality close | Every duplicate candidate, held record, correction and call-back is decided. The village re-visit sample is done. |
| 5. Reconcile | Receipts, submissions and ledger entries balance. The chain is verified. A restore drill is run on the final state. |
| 6. Freeze | Two owners close the census. The register becomes read-only. The final ledger checksum is recorded and signed by the committee. |
| 7. Final outputs | Totals by place and profile, and a method note: dates, members, duplicates set aside, call-back agreement, known limits. The note is what makes the numbers credible to officials. |
| 8. Access ends | Collectors’ access stops. Phones trim their records after the final Secured confirmation and show “census closed”. |
| 9. Archive | Final encrypted copies in three places. The retention date is applied. Hosting shrinks to the minimum. |
| 10. Hand-over | Accounts, keys and documents pass to the organisation |

## C. Future analytics application

### 22. The analytics application

A separate application gives about 50 authorised people the detailed view of the census: reports, filters, charts, maps, record search, downloads and desk tools. It is built after the first release is in the field, on the same server and database, and nothing in the first release waits for it.

**What it may provide** (your list, with the control each needs)

| Area | Functions | Control |
| --- | --- | --- |
| Dashboards | Progress and totals for the state, a district, a taluk, with trends over time | Limited to the viewer’s area |
| Reports and filters | Counts by district, taluk, hobli, village, constituency, sub-community, ration card type, age, gender, education, occupation, economic status, collector, date. Any two crossed into a table. Charts and comparisons. | Below taluk level, a cell under 5 is hidden for viewers without named-data rights |
| Record search | Find a household or person by name, mobile number, village or reference | Named-data rights only. Every record opened is logged. |
| Detailed maps | Progress and population by district and taluk, and by hobli and village once those boundaries have a source | Areas only. A map of single households would need its own decision and rules. |
| Downloads | Totals, collector reports and named lists, built in the background in parts that can resume | Named lists: a second approver, a stated purpose, one district at most, a watermark, a 72-hour expiry, a log |
| Data quality | Desk versions of duplicate review, held records, the quality checks behind the marker, verification results | Two people for every set-aside, as in the app |
| Administration | Invitations from a list, audit search, system pages, families’ requests with due dates, constituency links | Owners and super admins |
| Closing | Final totals and the method note | Owners |

Formats are Excel and CSV for rows and PDF for summaries. Fact: one Excel sheet holds 1,048,576 rows, so large lists are split or delivered as CSV. A file cannot be made uneditable. The watermark and the checksum kept on the server exist to trace a leak and to prove what the original said.

**Who gets in**

- Only a person an owner has assigned, checked by the same role-and-area rule as the app.
- Sign-in by OTP plus an authenticator code, with sessions that end after 30 idle minutes.
- The expected users are owners, super admins, admins for their districts, and the data team. Whether to add a read-only analyst role is decided when the application is specified (needs your approval, later).
- Nobody reaches statewide named data by default, including through this application.

**Website or desktop application**

| Question | Website | Desktop application (Electron) |
| --- | --- | --- |
| Reaching 50 people | A link | Installers for Windows and Mac, signing certificates, updates |
| Where the data sits | On the server. The computer holds only a file someone downloaded. | It can store data on the computer, which is faster and leaves named data on personal machines |
| Removing a person’s access | Immediate | Immediate for the server. Whatever was stored on their computer stays there. |
| Working without internet | No | Possible |
| Charts, tables and maps at this size | Comfortable in a modern browser | Comfortable |
| Extra work | None beyond the application itself | About 60 to 100 hours more, then upkeep for each operating system (assumption, low confidence) |
| Skills | React, the same as the app’s components | React inside Electron, which you already use |

My leaning is a website, because the people who use it sit at desks with internet and the data is safer staying on the server. A desktop application earns its cost only if offline desk work turns out to be needed. The choice is yours and is not needed now (recommendation, medium confidence).

**Keeping it fast without touching the phones**

- Reports read from summary tables and from a read-only copy of the database, so a heavy report cannot slow a phone’s sync.
- Tables arrive a page at a time. Counting is done on the server.
- Large downloads run in the background and tell the person when the file is ready.
- Figures carry the time they were last refreshed. Nothing is called real time.

**Size and timing** (my estimates, low confidence, because its requirements are not written yet)

| Piece | Hours |
| --- | --- |
| First version: sign-in, totals with filters, controlled downloads, desk review tools | About 250 |
| The rest: charts and comparisons, detailed maps, record search, audit search, system pages, constituency links | About 220 |
| Total | About 470, range 400 to 550 |

Work starts after the statewide opening. With one developer on it while the other supports the count, the first version takes about seven weeks. Part 10 lists what the first release already builds for it.

## D. Implementation roadmap

### 16. Testing and quality assurance strategy

Testing is weighted toward the three things that must never go wrong: saving, syncing and access. No release leaves without passing an automated gate, and the product meets real members and real villages before it meets the state.

| # | Test | What it proves | How | When |
| --- | --- | --- | --- | --- |
| 1 | Unit tests | Form rules, checks, hashing, the permission check and the record state machine behave as written | Automated | Every change |
| 2 | Interface tests | Every server route handles good input, bad input and repeats | Automated | Every change |
| 3 | Permission matrix test | Every route against every role, inside and outside the area, matches the table in Part 4. A new route with no entry in the table fails the build. | Automated, generated from the table | Every change |
| 4 | Sync failure tests | No scenario loses or doubles a record | Scripted on real phones with faults injected at the server: app killed during Save and during upload, network cut and switched, server error after commit, the same batch twice, database restored to an earlier point, clock changed, sign-in expired mid-batch, storage full | Every release |
| 5 | Soak test | A phone can hold a long stretch of offline work | 2,000 households entered offline across restarts, then synced over a poor connection | Stages 2 and 5 |
| 6 | Upgrade tests | An update never harms what a phone holds | From every released version, with drafts and waiting records, to the new one | Every release |
| 7 | Device set | It works on the phones members own | At least eight real devices: low-cost and mid-range Android from the brands common in Karnataka, a current Android, a small and a current iPhone, an Android tablet and an iPad | Stages 2, 5 and 6 |
| 8 | Load test | The server holds at 10,000 members | 100 submissions a second for 10 minutes, 10,000 phones checking in within an hour, the future report queries on 30 lakh made-up people, the basic overview under load | Stage 5 |
| 9 | Security tests | Controls hold against a deliberate attacker | Automated scans of code and libraries, OTP flooding, attempts to read another area, an attempted delete with the server’s own database login, and a test by an outside security firm | Scans always. Outside test in Stage 5, repeated when the analytics application is built. |
| 10 | Accessibility | Older and disabled members can use it | The collection flow with TalkBack and VoiceOver, at the largest text size, in both themes and both languages, with a contrast check | Stages 1, 2 and 6 |
| 11 | Usability with real members | Ordinary people can do the job | Five to eight older members sign in, enrol a family of five, find unsent records and sync. Time and mistakes are recorded. | Before the form freeze and before opening |
| 12 | Duplicate matcher | It finds the same family across Kannada and English spellings | A prepared set of name pairs. Target: nine in ten real duplicates found, fewer than one false alarm in ten (assumption, low). | Stage 4 |
| 13 | Recovery tests | Backups and the ledger do what is claimed | A restore drill, a point-in-time restore, a rebuild of the register from submissions, and a deliberate change to an old ledger row that the nightly check must catch | Stage 4, then monthly |
| 14 | Field pilot | The whole system works in villages | Two taluks, one with poor network and one urban, 20 to 40 members, one to two weeks, 500 to 1,500 households, a daily debrief | After Stage 3 |
| 15 | Low-cost phone speed | The speed limits in Part 11 hold on the phones members carry | Timed runs on the reference phone. The pilot records phone models and the slowest timings. | Every stage |

**A feature is done only when** it works offline where it should, in both languages, both themes and the largest text size, has its permission test, writes its audit entry, and has its loading, empty and error states.

**The release gate.** Nothing is released without all automated tests passing, the upgrade test, any database change run against a restored backup, a staged rollout and a written way back.

**Severity**

| Level | Meaning | Response |
| --- | --- | --- |
| 1 | A record lost, or data seen by someone who should not see it | Release stopped or fixed the same day. Owners told. |
| 2 | Collection or sync blocked for many members | Fixed within a day |
| 3 | Anything else | Next weekly release |

Test servers never hold real family data. A generator produces Kannada and English names and households for testing.

### 17. Phased development roadmap

The first release is six stages and a pilot, about 1,300 hours in all (range 1,100 to 1,550, low to medium confidence). The analytics application follows as its own piece of work and delays nothing.

**The first release**

| Phase | Stage | What it adds | Why it is required | Hours |
| --- | --- | --- | --- | --- |
| Collect | 1. First record end to end | Design system, sign-in, one household saved offline and proven on the server | The riskiest path is proven first | 170 |
| Collect | 2. Complete collection, offline hardened | The full form, drafts, places, location, the full sync engine and its failure tests, speed on the reference phone | This is the whole product for most members | 270 |
| Collect | 3. People, roles and access | Invitations, onboarding, profile and photo, roles by area, organisations, member lifecycle | It decides who collects, and where | 210 |
|  | Pilot in two taluks, and its fixes | Real villages on the Stage 3 build | Field problems are found before more is built on top | 60 |
| Organise and trust | 4. Map, basic overview and quality essentials | The map with assignment, basic counts, duplicate review, held records, corrections, approvals, verification calls, the audit trail and alerts, the status card | Leaders must staff the state and catch bad data while it is fresh | 250 |
| Organise and trust | 5. Hardening and launch readiness | Load, security, upgrade and device tests, the proof for later analytics, training, procedures, the Android store release | Nothing opens untested | 185 |
|  | First districts open on Android |  |  |  |
| Complete | 6. Announcements, form management and iPhone | Text announcements, the Forms area for the data team, the iPhone release | It completes Priority 1 | 155 |
|  | The whole state opens with the complete first release |  |  |  |
|  | Total |  |  | 1,300 |

**After the first release**

| Work | Hours | When |
| --- | --- | --- |
| Analytics application, first version | About 250 | Starts after the statewide opening |
| Analytics application, the rest | About 220 | After its first version is in use |
| Closure tools | 40 | During the count, before the closing date |
| Priority 3: voice, per-member delivery lists, tablet layouts, a wording editor | About 80 | Only if you decide each is worth it |

**How the earlier 1,550 hours became 1,300**

| Change | Hours |
| --- | --- |
| Reports, downloads, the console and its system pages, moved to the analytics application | 170 fewer |
| Voice, tablet layouts and per-member delivery lists, moved to Priority 3 | 65 fewer |
| Closure tools and constituency links, moved later | 60 fewer |
| iPhone before the opening, the proof for later analytics, work for low-cost phones | 45 more |
| Net | 250 fewer |

The analytics application you describe is larger than the console’s reports were. So the first release is smaller, and the whole programme, at about 1,890 hours, is larger than before.

**Dates.** A full-time developer is taken as 36 productive hours a week. Both tracks start on 4 January 2027 and include no spare weeks.

| Track | Pilot | First districts open, Android | Whole state, complete first release | A six-month count ends |
| --- | --- | --- | --- | --- |
| Two developers | 8 to 21 March | About 26 April 2027 | About 10 May 2027 | Mid-November 2027 |
| One developer | 10 to 23 May | About 16 August 2027 | About 20 September 2027 | Late March 2028 |

The two-developer track, drawn:

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section First release
  Stage 1 First record end to end :s1, 2027-01-04, 17d
  Stage 2 Complete collection :s2, after s1, 26d
  Stage 3 People, roles, access :s3, after s2, 20d
  Stage 4 Map, overview, quality :s4, 2027-03-08, 30d
  Stage 5 Hardening :s5, after s4, 18d
  Stage 6 Announcements, forms, iPhone :s6, 2027-04-26, 15d
  section Field
  National census, no field work :crit, 2027-02-09, 20d
  Pilot in two taluks :p, 2027-03-08, 14d
  First districts open :milestone, 2027-04-26, 0d
  Whole state opens :milestone, 2027-05-11, 0d
  Privacy duties begin :milestone, 2027-05-13, 0d
  section Later
  Analytics application, first version :a1, 2027-05-12, 49d
```

- Your code from earlier apps for sign-in, roles, push and translation, and building with AI assistance, could cut the hours by a third (assumption, low confidence). With two developers that moves the first districts to about the start of April and the whole state to about mid-April. Plan on the full figure and treat any saving as spare time.
- A developer working evenings and weekends only should roughly double the one-developer track.
- No field work is planned from 9 to 28 February 2027, while the national census counts.
- If Apple’s account or review runs late, Android opens the whole state on its date and iPhone follows.

**Work that runs beside the build and does not wait for it**

| Item | Needed by | Who |
| --- | --- | --- |
| The registered body, its D-U-N-S number, a website on its own domain | Start now. Both store accounts depend on it. | Committee |
| Google and Apple developer accounts | Before the pilot | Committee, with Avi |
| SMS sender and OTP template registration | Before Stage 1 ends | Avi |
| Form freeze: questions, the 26 names, ration card wording | Before Stage 2 ends | Committee |
| A source for hobli, village and ward lists, and Kannada names for districts and taluks | Before Stage 2 ends | Avi, then the committee |
| Lawyer’s review of the notice, consent, children, erasure, retention, contract | Before the pilot | Committee |
| Name, logo and colours | Before Stage 1 ends | Committee |
| A low-cost reference phone for testing | Before Stage 1 ends | Avi |
| Pilot taluks, their leaders and trainers | Before Stage 3 ends | Committee |
| Slips or stickers for counted households | Before the pilot | Committee |
| A quote for the outside security test | Before Stage 4 ends | Avi |

**Rough price** (opinion, low confidence, not checked against market quotes)

| Part | Rs lakh, before GST |
| --- | --- |
| Build of the first release, 1,300 hours at the Rs 1,500 an hour used in the earlier estimates | 18 to 22 |
| Running for about ten months: servers, backups, file store, stores, domain, monitoring | 2 to 3 |
| Outside security test | 0.75 to 1.5 |
| Support through a six-month count | 5 to 6 |
| The first release and its operation | 26 to 33 |
| Analytics application, about 470 hours | 6 to 8 |
| Closure tools | About 0.6 |
| The whole programme | 32 to 41 |

Not in these figures: Priority 3, a visual designer, the lawyer, SMS at cost, printing, and the committee’s field costs. The Rs 11 lakh in the pitch decks and the price PDF described a much smaller design. If the committee has heard that number, the change of scope should be raised before work starts.

**If the whole state must open sooner, defer in this order**

| Defer until after the opening | Hours | What it means meanwhile |
| --- | --- | --- |
| The Forms area | 60 | The technical team publishes form changes on the data team’s instruction |
| iPhone | 50 | iPhone members wait a few weeks |
| Announcements | 45 | Leaders keep using the channels they use today |
| Verification calls in the app | 15 | Leaders phone a sample by hand |
| Dark theme | 10 | Light only |
| Profile photo | 8 | Initials only |

Deferring all of Stage 6 lets the whole state open on Android about 26 April. I do not recommend deferring anything in Stages 1 to 5: saving, syncing, access, the map, quality and testing are the census.

### 18. Stage-wise deliverables and acceptance criteria

Every stage ends with a build that a tester installs and uses, and with acceptance tests that either pass or do not. A stage that has not passed does not hand over to the next. Why each stage is required is in the table in Part 17.

**Stage 1. First record end to end (170 hours)**

| Item | Detail |
| --- | --- |
| Implements | Project set-up with automatic builds and tests for Android and iPhone. Test and live servers in India, backups on from the first day. The design system and its gallery. Welcome, language and OTP sign-in for members entered by the technical team. The core form as fixed screens. Encrypted storage with the start-up check. Save, send and verified receipt. Submissions and ledger on the server. Requirements EN1, EN2, SY1 to SY6, QL1, LA1, LA2. |
| Depends on | The team and start date. A hosting account. SMS sender registration under way. The draft core form. The reference phone. |
| Delivers | Test builds for Android and iPhone, the server, the component gallery |
| Tests | Unit and interface tests. The first sync failure tests. An accessibility check of the gallery. First timings on the reference phone. |
| Failure scenarios | App killed during Save and during upload, network lost, the same record sent twice, a build without encryption |
| Accepted when | A tester signs in by OTP on a real phone, enrols 20 households with the network off, restarts the phone and reconnects, and all 20 are on the server with matching hashes and none twice. Killing the app during upload ten times loses nothing. The app refuses to collect when encryption is absent. Every component shows correctly in both languages, both themes and three text sizes. One backup has been restored. |
| Before moving on | The receipt design is reviewed line by line. No known way to lose a saved record. |

**Stage 2. Complete collection, offline hardened (270 hours)**

| Item | Detail |
| --- | --- |
| Implements | The form drawn from a versioned definition, with conditions and checks. Household and member entry, drafts, review, the saved screen. Place lists and pickers. Location with its rule. The on-phone duplicate warning. App lock. The full sync engine: batches, retries, Secured, trimming, check-ins. My entries and sync details. Nudges. The speed work for low-cost phones. Requirements EN5, EN8, CO1 to CO10, SY7 to SY9, FM3, LA3, LA4. |
| Depends on | Stage 1. The form frozen by the committee. A source for place lists. Kannada wording. |
| Delivers | A build a collector can use for a full day with no network, on a low-cost phone |
| Tests | The full sync failure suite. The soak test. The upgrade test from the Stage 1 build. The device set. Usability with five to eight older members. Accessibility. Speed on the reference phone. |
| Failure scenarios | Every row of the failure table in Part 8 except a lost phone and a switched-off member |
| Accepted when | The sync failure suite passes on every phone in the device set. 2,000 households entered offline all arrive. An older first-time user enrols a family of five in under 10 minutes after one demonstration. A new form version reaches a test phone, and a record made on the old version is still accepted. Off, Try and Required behave as written. An upgrade from the Stage 1 build keeps drafts and waiting records. Every speed limit in Part 11 is met on the reference phone. |
| Before moving on | The committee signs the form as frozen. The usability problems found are fixed. |

**Stage 3. People, roles and access (210 hours)**

| Item | Detail |
| --- | --- |
| Implements | Assignments by role and area. The permission check on every route, with its generated tests. Invitations and their links. Onboarding, profile and photo. Member lifecycle. Organisations. Phone binding. Home and Team by role. Team lists. The viewing switch. The held list. Requirements EN3, EN4, EN6, EN7, CO2, PE1 to PE9. |
| Depends on | Stage 2. The pilot taluks and their leaders named. A Google developer account. |
| Delivers | The pilot build, in a closed test on Google Play, and on Apple’s test channel if the Apple account is ready. The invitation page. |
| Tests | The permission matrix test. Lifecycle cases: lost phone, new phone, switch-off with waiting records, a replaced leader. Invitation expiry and revoking. OTP limits. A restore drill. |
| Failure scenarios | A member leaves. Someone tries to read another area. A phone is lost. An invitation link is forwarded. |
| Accepted when | The generated permission tests pass for every route. A sanchalaka’s phone, examined directly, holds only their own records. A forwarded link does not admit another number, and an expired or revoked invitation is refused. A switched-off member’s waiting records arrive in the held list. Replacing a taluk leader changes nothing for the members below. No response to a lower role ever contains an owner’s or super admin’s number. The restore drill passes. |
| Before moving on | The lawyer’s review is in. Pilot members are invited through the app itself. Avi and the committee agree to start the pilot. |

**Pilot in two taluks, and its fixes (60 hours)**

| Item | Detail |
| --- | --- |
| What happens | 20 to 40 members in one taluk with poor network and one urban taluk collect for one to two weeks, with a daily debrief. The phone models they carry are recorded. |
| Accepted when | The nightly reconciliation balances every night. Nine in ten members complete their first sign-in without the technical team. The typical time for a family of five is 8 minutes or less by the end of the first week. No member’s phone fails the speed limits by a wide margin. No severity 1 problem is open. |
| Before moving on | Severity 1 and 2 problems are fixed. Any wording changes to the form are agreed, as the last changes before the freeze is final. |

**Stage 4. Map, basic overview and quality essentials (250 hours)**

| Item | Detail |
| --- | --- |
| Implements | The district and taluk map in the app, with staffing and activity views and assignment from the taluk card. Basic counts with synced and waiting shown apart. Duplicate finding on the server and review in the app. Held records. The quality checks and the marker. Verification calls. Correction requests and the approvals mechanism. Withdrawals, erasure and families’ requests. The audit trail in full, alerts and the daily digest to owners, the status card. Nightly reconciliation and ledger check. Rebuilding the register from submissions. Requirements CO11, MA1 to MA5, QL2 to QL9, OP2. |
| Depends on | Stage 3 and the pilot data. Kannada names for districts and taluks. A decision on the boundary files’ terms of use. |
| Delivers | The build leaders use to staff the state and watch it |
| Tests | The duplicate matcher on the prepared name set. Recovery tests, including the deliberate ledger change and the rebuild. Approval rules. The map against the list of 240 taluks, on the reference phone. |
| Failure scenarios | Two members enter the same household. A leader’s account is taken over. A ledger row is altered. The register is damaged. |
| Accepted when | A super admin assigns a taluk leader from the map on the reference phone, and the map responds within the speed limits. Counts match a manual count and never mix waiting records into the count. Duplicates planted in the pilot data are found at the target rate. A duplicate mark needs two different people and can be reversed. A changed ledger row is caught the same night. The rebuilt register equals the live one. An owner freezes a test account and its sessions end within a minute. Every sensitive action is in the audit trail and in the owners’ digest. |
| Before moving on | The committee’s own people, not the developer, review the pilot data in the app. |

**Stage 5. Hardening and launch readiness (185 hours)**

| Item | Detail |
| --- | --- |
| Implements | Fixes from testing. Speed work. The proof for later analytics, and the written interface for reports and downloads. The request route for named data, with its script. The weekly totals sheet. Training material in Kannada, practice mode, help inside the app. The written procedures of Part 15. The store listing and public release on Google Play. Full monitoring and alerts. The support process. Requirements OP1, OP3, OP4 and the whole of Part 16. |
| Depends on | Stage 4. The outside security tester booked. Trainers named. |
| Delivers | The production release for Android, and a signed go-live checklist |
| Tests | The load test. The outside security test. Upgrades from every earlier build. The device set. A timed full rebuild from the off-site copy. The future report queries on 30 lakh made-up people. |
| Failure scenarios | The server is unavailable. The database is corrupted. A backup is unusable. A database change goes wrong. A bad release. |
| Accepted when | The load targets are met. No serious finding from the outside test is open. A full rebuild from the off-site copy completes within 4 hours. The second technical person completes a restore alone. A staged over-the-air update reaches the pilot group, is rolled back, and nothing is lost. The report queries answer in a few seconds without slowing sync. A rehearsal of the request route produces a watermarked, logged file and refuses a second district. The training has been tried on one group of real members. |
| Before moving on | The committee decides to open the first districts. The order in which taluks are brought in is agreed. |

**Stage 6. Announcements, form management and iPhone (155 hours)**

| Item | Detail |
| --- | --- |
| Implements | Text announcements with inbox, push, targeting, the important flag, counts and muting. The Forms area for the data team, with two-person publishing, a test group and a start date. The iPhone release with a demonstration sign-in for Apple’s review. Requirements AN1 to AN4, FM1, FM2, FM4. |
| Depends on | Stage 5. An Apple developer account in the organisation’s name. The announcement rule signed by senders. |
| Delivers | The complete first release on both stores |
| Tests | The sync failure suite on iPhone. The device set with iPhones. Push switched off. A form change with phones offline. VoiceOver. |
| Failure scenarios | Push not delivered. The form changes while thousands of phones are offline. Apple’s review is slow or refuses. |
| Accepted when | The sync failure suite passes on iPhone. An announcement to one taluk reaches only that taluk’s members, and with push off it still appears at the next open. A data team member adds a question on their own phone, a second approves it, it reaches the test group and then all phones, and records from phones that were offline are accepted and shown as “not asked”. Apple approves the app. |
| Before moving on | The whole state opens. If Apple is late, Android opens the state on its date. |

**After the first release.** The analytics application is staged in the same way once its requirements are written: a first version with totals, filters, controlled downloads and desk review tools, then the rest. Closure tools are built during the count and accepted by a full closing rehearsal on a copy of the live data: after the freeze no route can change the register, late uploads of households collected before the close go to the held list, final totals equal the register, and the final ledger checksum verifies on a restored copy.

### 19. Deployment, training and launch strategy

The app reaches members through the two stores under the organisation’s own name, members are brought in taluk by taluk after their leaders are trained, and the state opens only when a signed checklist says it can.

**Store accounts: the dependency that can delay everything**

| Fact | Source |
| --- | --- |
| A Google organisation account needs a D-U-N-S number, an organisation website and verified contacts. The number is free and can take up to 30 days. | [Google Play Console help](https://support.google.com/googleplay/android-developer/answer/13628312) |
| A personal Google account created after 13 November 2023 must run a closed test with at least 12 testers for 14 days before it can publish. | [Google Play Console help](https://support.google.com/googleplay/android-developer/answer/14151465) |
| Apple enrols an organisation only if it is a legal entity with a D-U-N-S number, a working website on its own domain and an email on that domain. The fee is 99 US dollars a year. | [Apple enrolment help](https://developer.apple.com/support/enrollment/) |
| Apple can waive the fee for a recognised nonprofit. The page does not say whether Indian bodies qualify. | [Apple fee waiver](https://developer.apple.com/support/fee-waiver) |
| Apple offers unlisted distribution, reached only by a direct link. The app is still reviewed. | [Apple unlisted distribution](https://developer.apple.com/support/unlisted-app-distribution/) |

What follows from these (recommendation, high confidence):

- The committee confirms this week whether the federation is a registered legal body, and applies for its D-U-N-S number at once.
- If it is not registered, or the number is slow, the fallback is to publish under the developer’s company accounts, with a written agreement that the organisation owns the data and can move the app to its own account later.
- Both store listings name the organisation, carry its privacy policy, and say plainly that this is the community’s own count for invited members. No government emblem or wording.
- Reviewers get the demonstration sign-in. The app offers “ask to leave” inside Settings, since both stores expect a way to close an account (unverified for an invitation-only app).

**Releases**

| Step | Rule |
| --- | --- |
| Environments | Development, a test copy that mirrors the live set-up, and live. Real family data exists only on live. |
| Order | Internal testers, then the pilot group, then a share of members, then everyone |
| Timing | One planned release a week at most, never on the busiest collection day |
| Way back | Every release has a tested way to return to the one before. A phone’s stored records are never part of what is rolled back. |
| Old versions | Keep uploading for the whole census. A minimum version applies to new collection only. |

**Training, for 5,000 to 10,000 people**

| Level | Who trains them | Format |
| --- | --- | --- |
| Five to ten master trainers | Avi and the committee | One day, hands on |
| Admins and taluk leaders | Master trainers, district by district | Half a day, with the app on their own phones |
| Sanchalakas | Their taluk leader, in groups of 20 to 30 | 90 minutes: install, sign in, enrol two practice families, sync, what to do if the phone is lost |

- Material: six Kannada videos of two to three minutes, a one-page picture guide, and help inside the app. Topics: install and sign in, enrol a family, unsent records and sync, mistakes and corrections, the notice and consent, a lost phone.
- A practice mode lets a new member enrol make-believe families that never reach the register. It is part of Stage 5 (recommendation, high confidence).
- Every member hears three rules: sync every evening, keep the paper tally, never share your sign-in.

**Support**

| Line | Who | Handles |
| --- | --- | --- |
| First | The member’s taluk or hobli leader | How to use the app |
| Second | Two or three Kannada-speaking people at the committee with admin rights in the app | Invitations, numbers, lost phones, held records |
| Third | The technical team | Faults |

If one member in ten needs help at first sign-in (assumption, low confidence), 10,000 members mean a thousand calls. That is the reason for opening in waves.

**Opening in waves** (recommendation, medium confidence)

| Wave | Area | Opens when |
| --- | --- | --- |
| 0 | The two pilot taluks | Stage 3 is accepted |
| 1 | Three or four districts | Stage 5 is accepted and the checklist is signed |
| 2 | About half the state | Two weeks of balanced reconciliation and a support backlog under a day |
| 3 | The rest | The same test again |

Wave 1 opens on Android when Stage 5 is accepted. Waves 2 and 3 open with the complete first release, iPhone included, once Stage 6 is accepted.

**Go-live checklist**

- [ ] Stage 5 accepted, with no serious security finding open
- [ ] The lawyer’s review received and the notice final
- [ ] At least two owners, the super admins and the data team named, trained and signed to the no-misuse rule
- [ ] Backups running, a restore drill passed, the second technical person proven
- [ ] The store listing live in the agreed account
- [ ] The second OTP route working
- [ ] Support lines staffed, trainers ready, slips and notices printed
- [ ] The order of waves agreed, and a provisional closing date set

### 20. Maintenance, monitoring and cost management

While collection is live the services cost roughly Rs 16,000 to 32,000 a month (assumption, low to medium confidence, prices not checked this month). The larger and less visible cost is people’s time on upkeep, and each recurring job needs a named owner.

**What is watched, and who is told**

| Watched | Alert when | Goes to |
| --- | --- | --- |
| The server, from outside | Down for 2 minutes | Technical team |
| Sync | Fewer than 98 in 100 attempts succeed over 15 minutes | Technical team |
| Phones | Not-seen phones or reported waiting records keep rising | Leaders, the named super admin |
| Reconciliation and the ledger chain | Any difference, any break | Technical team and owners |
| Backups | More than 26 hours since the last off-site copy, or a drill overdue | Technical team and owners |
| Database | Storage, connections or slow requests near their limits | Technical team |
| OTP | Fewer than 9 in 10 delivered | Technical team |
| App | Crashes in more than 1 session in 100 | Technical team |
| Security | New-phone sign-ins by owners and super admins, the reading alarm, mass switch-offs | Owners |
| Spend | The month running a fifth over budget | Avi |

**Monthly running cost while collecting** (my estimates)

| Item | Rs a month |
| --- | --- |
| Managed PostgreSQL with standby and continuous backup | 9,000 to 14,000 |
| App servers and worker | 4,000 to 7,000 |
| Test copy of the system | 2,000 to 3,000 |
| File store, off-site copies, data transfer | 500 to 1,500 |
| Monitoring and error reports | 0 to 3,000 |
| App build and update service | 0 to 2,500 |
| Domain and email | 300 to 800 |
| Total | About 16,000 to 32,000 |

**Other costs**

| Item | Figure | Label |
| --- | --- | --- |
| Apple developer programme | 99 US dollars a year | Fact, Apple |
| Google Play registration | A one-time fee. The page read does not give the amount. | Unresolved |
| OTP SMS | About 80,000 messages for 10,000 members over the census. At the unconfirmed Rs 0.18 to 0.25 each, Rs 15,000 to 20,000. | Assumption, low |
| Push alerts | No charge from Firebase | Assumption, high |
| Outside security test | Rs 0.75 to 1.5 lakh. A quote is needed. | Assumption, low |
| After closure | Rs 3,000 to 6,000 a month for a small always-on copy, or archive and switch off | Assumption, low |

**Keeping cost down without adding risk**

- OTP goes only to invited numbers, so nobody can run up an SMS bill.
- Server sizes are set after the pilot measures real load, and reviewed monthly.
- A file made for a named data request expires after 72 hours.
- The standby database and the off-site copy are never cost-cutting targets.

**Upkeep that the final draft did not budget**

| Job | How often | Owner | Time |
| --- | --- | --- | --- |
| Planned release, fixes, questions from the committee | Weekly during the count | Technical team | 12 to 15 hours a week |
| Restore drill, offline copy, role review, security updates to libraries | Monthly | Technical team, with an owner | Half a day |
| A platform upgrade. Expo and the stores raise their minimum versions through the year. | Once during a six-month count, away from the peak | Technical team | 20 to 30 hours |
| Place lists when the government creates or renames a taluk or village | As it happens | Technical team | A few hours each |
| Fees, domain, keys, SMS registration renewals | Yearly | Committee, with the technical team | Small, but a missed renewal stops the app |
| Privacy review and a repeat security test | Yearly, if the system lives on | Committee | A fresh quote |

**Documents handed over with the system**: an architecture note, the written procedures, a data dictionary, the administrators’ guide in Kannada, the release checklist, and the source code in a repository the organisation can reach. Who owns the code is for the contract between you and the committee (unresolved).

## E. Risks and decisions

### 21. Risks, dependencies and unresolved decisions

Eighteen failures are analysed below, the fourteen you named and four I added, each with how it is prevented, how it is noticed, how it is recovered and who answers for it. The risks most likely to hurt the project are not technical.

**Failure-mode analysis**

| # | Failure | Prevention | Detection | Recovery | Responsible |
| --- | --- | --- | --- | --- | --- |
| 1 | A member loses their phone | Evening sync, nudges, the paper tally, an encrypted database behind an app lock | The member reports it, or the phone is unseen for 3 days | The leader marks it lost and access ends. A new phone signs in by OTP. The houses on the tally are visited again. | Member and taluk leader |
| 2 | The app crashes during submission | Every answer is saved as a draft. Save is one transaction. | A crash report, and the draft waiting at the next open | The member reopens and continues | Technical team, for the fix |
| 3 | Internet disappears during sync | A receipt per record. Repeats are harmless. | No receipt arrives, and the record still reads “On this phone” | Automatic retry | Automatic. The technical team watches the rate. |
| 4 | The server becomes unavailable | A standby database, more than one app server, the load test. Phones do not need the server to collect. | The outside check, within 2 minutes | Restart or failover by the written procedure. Phones return spread over time. | Technical lead. Owners are told after an hour. |
| 5 | The primary database is corrupted | A managed database, a separate release login, tested structure changes | Nightly reconciliation and ledger check, and error alerts | Restore to the minute before. Phones send again whatever was not Secured. The register is rebuilt from submissions if needed. | Technical lead. Owners decide what members are told. |
| 6 | A backup is found to be unusable | The monthly drill, a checksum on every nightly copy, five independent layers | The drill fails | Fall back to the next layer. Find the cause the same day. Run an extra drill. | Technical lead and one owner |
| 7 | An administrator account is compromised | The PIN or fingerprint asked again for every approval, one bound phone, two-person rules, new-phone alerts | The alert, the reading alarm, odd entries in the audit trail | Any owner freezes the account. The audit trail shows what was seen and done. The breach procedure starts if data left. | Owners, with the technical team |
| 8 | A member leaves the organisation | Access rests on an assignment that any leader above can end | The leader knows, the 30-day quiet flag, the monthly role review | Deactivate. Waiting records go to the held list. A replacement is invited. | The leader above |
| 9 | The form changes while thousands of phones are offline | Versions, every version accepted, 48 hours’ notice, mandatory never applied backwards, two people to publish, a test group | The Forms area’s count of phones on each version, and “not asked” in reports | Nothing needs repair. A faulty version is withdrawn and a corrected one published. | Data team, and an owner for core questions |
| 10 | Two members enter the same household | The phone’s warning, the online check, the door slip, areas assigned to members | Matching on the server | A leader reviews. One record is set aside and linked. The decision can be reversed. | Taluk leaders |
| 11 | An unauthorised person tries to reach statewide data | Server checks by role and area, no bulk data on phones, no self-service downloads, request limits | Refusals are logged, repeated refusals raise an alarm, and so does heavy reading | Freeze the account. Review the audit trail. Close any hole found. Breach procedure if needed. | Owners and the technical team |
| 12 | A large export fails halfway, in the later analytics application | Built in the background in parts that can resume | The job’s status, and an alert on failure | It resumes from the last finished part. A partial file is never offered. | Automatic. Technical team if it repeats. |
| 13 | Push notifications are not delivered | The inbox is the delivery. The app fetches at every open. | Delivered counts, and the follow-up list for important messages | The leader phones those who have not acknowledged | The sender and the leader |
| 14 | A database migration goes wrong | Forward-only changes, run first on a restored backup, a restore point marked, submissions never altered | Checks straight after release, and that night’s reconciliation | Restore to the marked point or rebuild the register. Phones send again. | Technical lead |
| 15 | The developer becomes unavailable | A second technical person with access, the procedures and one restore done | Absence | The second person takes over from the documents | Avi, to arrange now |
| 16 | A named list leaks | Second approver, purpose, one district per file, watermark, signed no-misuse rule | A report from outside, or the file turning up | The watermark names the download. Breach procedure. The person’s access ends. | Owners |
| 17 | The OTP provider is down | A second route. The offline PIN means only new sign-ins are affected. | The OTP delivery alert | Switch route | Technical team |
| 18 | A store rejects or removes the app | Honest listing, demonstration sign-in, privacy policy, early submission | The store’s notice | Fix and resubmit, or appeal. Members who already have the app keep working. | Technical team and the committee |

**The risks that matter most**

| Risk | Likelihood | Impact | Response |
| --- | --- | --- | --- |
| Scope outruns the team and the date | High | High | Choose a track in Part 17 with open eyes. Use the cut list. |
| Weak data from many lightly trained collectors | High | High | Waves, training, quality flags on everyone, call-backs |
| A named list is leaked or misused | Medium | Very high | Part 9’s controls and a signed rule before any super admin gets access |
| No registered body for the store accounts | Medium | High | Confirm this week. Keep the fallback ready. |
| The legal footing of one adult answering for a family, and of children’s details | Medium | High | A lawyer’s written view before the pilot |
| The form keeps changing | Medium | High | Freeze the core. The bounded builder for the rest. |
| No clean source for hobli, village and ward lists | Medium | High | Settle before Stage 2 ends. Without it the form cannot be finished. |
| Unsent records lost with phones | Certain, in small numbers | Medium | Evening sync and the paper tally |
| One developer | Depends on the track | High | A second technical person on any track |
| Confusion with the national census | Medium | Medium | Naming, wording, and no field work from 9 to 28 February |
| Terms of use of the boundary files | Low | Low | Confirm who prepared them. The map is representational. |
| Pressure for named lists before the analytics application exists | High | High | The written request route in Part 12, with no exceptions for rank |
| Members’ phones too slow or too old | Medium | Medium | The reference phone, the speed limits in Part 11, Android 7 as the floor, and phone models recorded in the pilot |
| Apple’s account or review delays the iPhone release | Medium | Low | Android opens on its date and iPhone follows |

**Dependencies outside the build**

| Dependency | Blocks | State |
| --- | --- | --- |
| The registered body and its D-U-N-S number | Store accounts in the organisation’s name | Not started, as far as I know |
| Google and Apple developer accounts | The pilot and the iPhone release | Not started |
| SMS sender and template registration | OTP | Not started |
| The frozen form, the 26 names, the ration card wording | Stage 2 | Open |
| Hobli, village and ward lists, Kannada names, constituency links | Stages 2 and 4 | No source chosen |
| The lawyer’s review | The pilot | Not started |
| Name, logo, colours | Stage 1’s welcome screen and the store listing | Placeholders until supplied |
| A second developer, or at least a second technical person | Tracks A and B, and recovery on any track | Undecided |
| Trainers and the committee’s support people | The opening | Not named |
| An outside security tester | Stage 5 | No quote yet |

The decisions that remain open are gathered in the next section.

### Decisions that need your approval

Seventeen decisions remain, in priority order. The first six block the build or the pilot. Nothing here repeats a question you have already answered.

**Taken as settled, and not asked again**: no deletion by any admin, with the erasure path for a family’s own request. Controlled access to named data. Detailed analysis in a separate, later application. No web console in the first release. Organisational management, the map and basic counts in the app. Android and iPhone both in the first release. Hobli leader as an optional level. Organisations as a name over real people with a named lead. Voice announcements deferred. No health questions.

| # | Decision | My recommendation | Who decides | Needed before |
| --- | --- | --- | --- | --- |
| 1 | Team and money: one developer or two, and the first release at about Rs 26 to 33 lakh | Two developers. Tell the committee the new figure before any work starts. | Avi, then the committee | Anything is built |
| 2 | The body that owns the data and both store accounts | The registered organisation, under its exact legal name. Apply for the D-U-N-S number now. Agree the fallback in writing. | Committee | The pilot |
| 3 | One adult answering for the whole family, children’s details, and the wording of the notice | Go ahead as designed only with a lawyer’s written view | Committee, with a lawyer | The pilot |
| 4 | The frozen form: the core questions, my three additions, the list of 26 names, the ration card wording | Accept the three additions | Committee | Stage 2 ends |
| 5 | The source for hobli, village and ward lists, and for Kannada names of districts and taluks | One official source, agreed and dated | Avi, then the committee | Stage 2 ends |
| 6 | Named people: two or three owners, the super admins, the data team. And the written no-misuse rule they sign. | At least two owners | Committee | The pilot |
| 7 | Where the data team manages the form | In the app’s Forms area. The alternative is one small web page, at about the same cost. | Avi | Stage 6 |
| 8 | The order of opening | First districts on Android about 26 April, the whole state with the complete release about 10 May. iPhone never holds Android back. | Avi, then the committee | Stage 5 |
| 9 | How named data leaves the system before the analytics application exists | Only by the request route in Part 12, plus the weekly totals sheet without names | Committee | Stage 5 |
| 10 | Quality essentials in the first release: duplicate review in the app, the quality marker, verification calls, the online “already counted” check, door slips | Yes to all five | Avi, then the committee | Stage 4 |
| 11 | The meaning of “district-level leadership” | The admin role assigned to a district, not an eighth role | Avi | Stage 3 |
| 12 | Three behaviours that differ from the final draft: other people’s records are read online only, a switched-off member’s waiting records are held for review, and phones trim only after Secured | Approve all three | Avi | Stage 2 |
| 13 | The default location rule | Try everywhere. Required only where a district asks for it. Never blocks saving. | Avi, then the committee | Stage 2 |
| 14 | Hosting provider, a monthly budget, and the outside security test | A managed PostgreSQL in India with a standby. Rs 16,000 to 32,000 a month. One quote for the test. | Avi | Stages 1 and 5 |
| 15 | How long named data is kept after closure, and a provisional closing date | A review date one year after closure, set with the lawyer | Committee | The whole state opens |
| 16 | The contract between you and the committee: who owns the code, your duties as the party handling their data, support after launch | In writing before work starts | Avi and the committee | Anything is built |
| 17 | The app’s name and store wording | The organisation’s name in front, and nothing that reads as the government census | Committee | Stage 5 |

**For later, not now**: website or desktop for the analytics application, whether it gets a read-only analyst role, and each Priority 3 item. A visual designer for two weeks at the start is one more small choice. I recommend it.

### Next three actions this week

1. **Choose the team.** Settle decision 1, and take the revised scope and price to the committee before anything is built. Every date in this plan follows from that choice.
2. **Start the two slow outside items.** The committee confirms the registered body and applies for its D-U-N-S number, which both store accounts now need for the first release. A lawyer is briefed on three questions: one adult answering for a family, children’s details, and erasure and retention.
3. **Hold the form-freeze meeting.** Core questions with the three additions, the 26 names, the ration card wording, the source for hobli and village lists, and the names of the owners, super admins and data team.

### What could not be verified

Twenty-four points in this plan rest on memory, on earlier research, on secondary sources or on my own estimates. Each should be checked before it is relied on.

**Still open from the final draft**

- The official list of the 26 names, the federation’s exact legal name, and whether it is a registered body.
- The ration card categories as worded in Karnataka today.
- A complete, current source for hobli, village and ward lists and for linking villages to constituencies.
- The terms of use of the constituency maps and of the supplied boundary files, and who prepared those files.
- The official number of taluks. The files hold 240.
- Whether constituency boundaries will be redrawn after the 2027 census.
- Google Play’s rules for an app that records caste.
- The price of an OTP SMS and the time to register the sender.

**New in this plan**

- The privacy law’s dates and duties come from a law firm’s summary and a government press note, not from the gazette text. The lawyer should confirm 13 May 2027 and each duty.
- Whether one adult’s agreement covers other adults in the household, and what counts as verifiable parental consent in a door-to-door count.
- Whether the law treats caste information as a special class. I did not check.
- Whether the stores require an account-closing option in an invitation-only app, and whether Google’s 12-tester rule spares organisation accounts. The page read speaks only of personal accounts.
- Whether Apple’s fee waiver is open to Indian nonprofits, and the amount of Google’s registration fee.
- What Expo’s build and update service costs.
- How the encrypted database and the secure key store behave on low-cost Android phones across system updates. Stages 1 and 2 test this on real devices.
- That some Android phones hold back push alerts. This is field experience, not a checked fact.
- This month’s hosting prices, the price of an outside security test, and a designer’s fee.
- The number of villages and wards, about 30,000, which is from memory.
- How well duplicate matching works on Kannada and English names. It has not been tried.
- Every hour, date, size and price in this plan, and the Rs 1,500 an hour carried from the earlier estimates.

* How many members use iPhones, and how many carry phones below Android 7 or with less than 2 GB of memory. The pilot records this.
* The size of the analytics application. Its 470 hours are a guess until its requirements are written.
* Whether the chosen host offers a read-only copy of the database for reports.
* That iOS 16.4 means iPhone 8 and newer, which is from memory.

**Sources opened for this plan on 19 December 2026**

- [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) and [BackgroundTask](https://docs.expo.dev/versions/latest/sdk/background-task/), Expo documentation for SDK 58
- [Required information to create a Play Console developer account](https://support.google.com/googleplay/android-developer/answer/13628312) and [the help page on the testing rule for personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465), Google
- [Enrolment help](https://developer.apple.com/support/enrollment/), [Fee waivers](https://developer.apple.com/support/fee-waiver) and [Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution), Apple
- [Update on India’s data protection framework, November 2025](https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/), AZB and Partners
- [Digital Personal Data Protection Rules, 2025: government summary](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), Press Information Bureau
- [Karnataka and Bengaluru assembly constituency maps](https://data.opencity.in/dataset/karnataka-and-bengaluru-assembly-constituency-maps), OpenCity
- [List of taluks of Karnataka](https://en.wikipedia.org/wiki/List_of_taluks_of_Karnataka), Wikipedia
- [KSRSAC boundary data](https://source.coop/krishnaglodha/ksrsac-gis/README.md), Source Cooperative

* [Expo SDK reference](https://docs.expo.dev/versions/latest/), for the Android and iOS versions SDK 58 supports

**Earlier documents**

- [Arya Idiga census app: final draft plan](https://claude.ai/artifact/LnYFcyVpG77NQAF4uXk1BZ), which this plan replaces
- [Arya Idiga community census: plan and pitch](https://claude.ai/artifact/4Qnvi5pQSakjJzuZ4qK5HB), for the research on past surveys, the national census dates and field costs
- [Arya Idiga census: panel debate, vote and top two architectures](https://claude.ai/artifact/FXwjJF6PzsM3Pak79giMRS), for the earlier comparison of designs
