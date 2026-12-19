# Arya Idiga census app: final draft plan

Dec 19, 2026 · @Avi

## Summary

The product is one offline-first phone app for Android and iPhone, used only by invited members of the organisation, feeding a central register in which no admin can delete a record.

**What the app does in phase one**

- Members at every level, from owner to sanchalaka, enrol households on their phones, with or without network.
- Nothing leaves a phone’s storage until the server confirms it holds that record.
- Each member is added by the level above and signs in with an OTP. A number that was not added cannot enter.
- Records are never deleted. Edits need special access. A duplicate is marked, given a reason and set aside.
- Admins see daily progress by district, taluk and hobli, and how many households each member added.
- Super admins download data, filtered by place, sub-community, ration card type, age, gender and economic status.
- A data management team can add questions to the form, and the change reaches every phone.

* Super admins work from a map of Karnataka’s districts and taluks. They tap a taluk to add admins and sanchalakas there, and the same map shows which areas are active.
* An admin can be a person or an organisation, such as a taluk sangha, with one named person leading for it.

**My recommendation** (opinion, high confidence): build it this way, with six changes.

1. Add a small web console for downloads and form management. A phone cannot handle a download of 10 lakh rows.
2. Make the rule “no admin can delete”, not “can never be deleted”. The privacy law gives a family the right to have its details erased, so a controlled erasure path is needed.
3. Treat named downloads as the main risk. Totals by default. Named lists need a second approval, carry the downloader’s name on every page and are logged.
4. Freeze the core form before launch. The data team adds optional questions only, and no health questions in phase one.
5. Work out the constituency from the village picked in the form, with GPS as a cross-check.
6. Ask every family now for consent to be contacted later about schemes. Without it the later phases have no lawful footing.

**Time** (my estimate, low to medium confidence): about 1,000 hours of build work. That is about six months for one full-time developer, or about thirteen weeks for two. A statewide opening on 1 March 2027 needs two developers and leaves no spare week, with iPhone, added questions and broadcasts arriving during March. With one developer the honest opening date is about mid-June 2027.

Statements in this plan are labelled fact, assumption or opinion, with a confidence level. Facts I could not check are listed at the end.

## What is being built

A community organisation runs a proper end-to-end census of the Arya Idiga community across Karnataka, with its own trusted people collecting every record on a phone app.

**The purpose, in order**

1. Know how many people there are and where they live: district, taluk, hobli, village and constituency.
2. Know their social and economic position: ration card type, income, education, work, children.
3. Use checked numbers to ask the government for fair representation and funds.
4. Later, use the same data to bring government schemes and community help to the families who qualify.

**What Avi has decided**

| Topic | Decision |
| --- | --- |
| Who collects | Only members of the organisation. Families do not register themselves, and there is no public link. |
| Why no public link | Few people register on their own, nobody can tell who filled a form, and nobody can show the person is from the community. |
| The product | One phone app for Android and iPhone from a single React Native code base, with a FastAPI server behind it. |
| Network | Offline first. Collection happens in remote places. Data waits on the phone and syncs when network returns. |
| Members | Owner creates super admins, super admins create admins, admins create taluk leaders, taluk leaders add sanchalakas. |
| Who may enrol | Every member at every level, not only sanchalakas. |
| Sign-in | OTP to the member’s mobile number. A number that was not added is refused. |
| Deleting | Never. A wrong or repeated record is marked as a duplicate with a reason and set aside. |
| Editing | Only with special access. |
| Seeing data | Each member sees only their own level, and only when an admin switches viewing on for them. |
| Downloading | Super admins only, filtered and sorted, by district, taluk or hobli. |
| Changing the form | A separate data management team adds questions and sets which are mandatory. Phones pick up the change. |
| Location | Captured at collection, so the constituency is worked out and never asked. |
| Oversight | Daily progress by area, and a count of households per member. |
| Messages | Super admins broadcast by push notification to chosen leaders or to everyone. |
| Privacy inside the app | Super admins’ phone numbers are hidden. Only their names show. |
| Language and ease | Every screen in Kannada and English. Usable by older people and people new to phones. |
| Quality bar | Production grade, with a modern, consistent design. |
| Map screen | Super admins work from a map drawn from Karnataka’s district and taluk boundaries. They tap a taluk to add admins and sanchalakas there, and the map shows which areas are active and how much has come in. It is a drawing of boundaries, not Google Maps. |
| Organisations | An admin can be a person or an organisation, such as a taluk sangha. It is the same admin role under the organisation’s name, and activity is shown per organisation. |

**What this changes from the two earlier plans**

| Earlier plan | This plan |
| --- | --- |
| Hybrid: sanchalakas plus a web form for families | Members only. The family web form is dropped. |
| Android app, with a web app as fallback | One app for Android and iPhone |
| No OTP anywhere | OTP for members. Still no OTP, Aadhaar or documents for families. |
| Roles: committee, district, taluk, sanchalaka | Owner, super admin, admin, taluk leader, sanchalaka, plus a data management team |
| A fixed short form | A core form plus questions the data team can add |
| Count open for 12 weeks | Avi now speaks of about six months |
| Taluk sangha confirms each self-registered family | Not needed. Trust comes from who entered the record, plus checks on every collector. |

The earlier research still holds: the national census counts caste from 9 to 28 February 2027, past surveys point to 18 to 30 lakh people, and the list of 26 names and the federation’s exact name are still to be confirmed.

## Where I would push back

Sixteen points in the plan carry a risk that has not been named, and three of them can damage the whole project: named downloads, the never-delete rule, and the timeline.

| # | The risk | Why it matters | What I would do | Label |
| --- | --- | --- | --- | --- |
| 1 | **Named data in the hands of politically active super admins.** The register holds names, phones, sub-community, location, ration card type and constituency. | That is a voter list sorted by caste and need. One leaked file ends the community’s trust in the census, and the law limits use to the purpose the family agreed to. | Two kinds of download. Totals and tables for everyone at super admin level. Named lists need a second approver, carry the downloader’s name and time on every page, and are logged. Put a written no-misuse rule in place before the pilot. | Opinion, high |
| 2 | **“It can never be deleted.”** | Fact: the privacy law gives a person the right to have personal data corrected and erased, and requests must be handled within 90 days at most ([government summary of the rules](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655)). A system that cannot erase is not lawful. | Keep the rule that no admin can delete. Add one narrow path: a family’s request, approved by two named people, blanks the personal details and keeps an empty, numbered entry so the history stays whole. | Fact plus opinion, high |
| 3 | **“If a member entered it, it is legitimate.”** | Members can inflate numbers too, and the stronger the member, the harder it is to question. Officials will ask who checked. | Check every collector the same way, owner included: location present, time taken per form, too many forms in a day, one phone number across many households, a 3 to 5 percent call-back by a separate team, and a re-visit of sample villages at the end. | Opinion, high |
| 4 | **One developer and a fixed date.** | The scope is about double the earlier build: iPhone, OTP, a five-level hierarchy, a form that changes, broadcasts and downloads. | Stage it. Android and the core for the pilot. iPhone, added questions and broadcasts before the statewide opening. Or add a second developer. | Opinion, high |
| 5 | **A form that anyone on the data team can change at any time.** | Questions added halfway are missing for every family counted earlier. A question made mandatory halfway makes earlier records look incomplete. | Freeze the core form before launch. Added questions are optional by default, need two people to publish, and are retired, never removed. Keep the extra questions to about eight. | Opinion, high |
| 6 | **Health questions**, such as heart attacks in the family. | Health data about named people is the most sensitive kind, and it has no use in a population count. | Keep health out of phase one. If a later scheme needs it, ask then, with its own consent. | Opinion, medium |
| 7 | **Admin work on a phone only.** | Filtering and downloading lakhs of rows, building form questions and reviewing duplicates are desk jobs. | A small web console in phase one for super admins and the data team. The map dashboard stays for later. | Opinion, high |
| 8 | **“Non-editable Excel.”** | It does not exist. A locked sheet can be unlocked in minutes. | Offer a signed PDF for totals and CSV or Excel for rows, each with a watermark and a checksum kept on the server. The aim is to trace a leak and prove the original, not to stop editing. | Fact, high |
| 9 | **Constituency from GPS alone.** | The phone is where the collector stands, which is not always the family’s home: camps, offices, a leader entering from a desk. Boundaries may also be redrawn after the 2027 census. | Take the constituency from the village or ward picked in the form. Use GPS as a cross-check. Store the coordinates, so the constituency can be worked out again if boundaries change. | Opinion, high. Redrawing after the census is an assumption, medium. |
| 10 | **Dropping the family link.** | Coverage in cities and among families away from their village will be lower, because no sanchalaka knows them. | The decision stands. Cover the gap with sanchalakas for city wards, camps at community events, and a separate watch on urban numbers. | Opinion, medium |
| 11 | **iPhone at launch.** | A second store, a second review and a yearly fee. Fact: Apple offers [unlisted distribution](https://developer.apple.com/support/unlisted-app-distribution) for apps meant for a limited audience, reached only by a direct link, and the app still goes through review. | Pilot on Android. Ship iPhone before the statewide opening. Start the Apple account now, in the organisation’s name. | Fact plus opinion, medium |
| 12 | **Counts per member shown as a ranking.** | A leaderboard rewards the biggest number, which invites padding. | Show each member’s count next to their quality flags. No prizes and no payment per entry. | Opinion, medium |
| 13 | “Real time” on the map. | The map shows what has synced. A sanchalaka working offline for three days looks inactive until their phone finds network. | Call the colours activity as of the last sync, show when the map was last updated, and refresh every few minutes. | Fact, high |
| 14 | All 240 taluks on one phone screen. | Many taluks are too small to tap, and the detailed taluk file is 5.6 MB. | Tap a district first, then its taluks. Use the light files, made smaller again for phones. Keep a searchable list beside the map. | Opinion, high |
| 15 | An organisation with one shared sign-in. | If several office-bearers use one number, nobody can say who entered a record, and traceability is lost. | An organisation is a name over real people. One named person leads it with their own mobile number, and every other member has their own. | Opinion, high |
| 16 | Organisations compared by count. | Showing which sangha is ahead turns the census into a contest. Two sanghas in one taluk will also enter some of the same families. | Show each organisation’s activity with its quality flags. The first valid entry of a family stays, and the second is set aside as a duplicate without blame. | Opinion, medium |

Two smaller points. OTP sign-in needs network, so a member signs in once with network and then unlocks the app offline with a PIN or fingerprint. And SMS for OTP needs the sender registered in the organisation’s name, which the first plan put at one to two weeks.

## Scope

Phase one is collection only: the phone app, the server and register, and a small web console. Everything that uses the data afterwards waits, but the data is stored so that it can be built later.

| In phase one | Designed for now, built later | Not planned |
| --- | --- | --- |
| Phone app for Android and iPhone, offline first | Telling families which government schemes they may qualify for | A public link or family self-registration |
| OTP sign-in and the member hierarchy | A members’ app where a person sees their own record | Aadhaar, documents or OTP from families |
| The household form, in Kannada and English | Guidance from community professionals | More than one organisation on one system |
| Sync, the no-delete ledger and the audit trail | A map dashboard of where the population is dense or sparse | Health records |
| Duplicate handling and collector checks | A desktop application |  |
| Progress and per-member counts |  |  |
| Added questions by the data team |  |  |
| Broadcasts by push notification |  |  |
| Filtered downloads, on a web console |  |  |
| Backups and a tested restore |  |  |
| A map of districts and taluks for admins |  |  |
| Organisations as admins |  |  |

## People and roles

Six roles sit in one chain, each added by the level above, and a seventh, the data management team, sits beside the chain.

```mermaid
flowchart TD
  O[Owner] --> SA[Super admins]
  SA --> A[Admins, one or more per district]
  A --> T[Taluk leaders]
  T --> H[Hobli leaders, optional]
  H --> S[Sanchalakas]
  T --> S
  SA -.appoints.-> D[Data management team]
```

| Role | Added by | Can add | Sees, when viewing is switched on | Extra powers |
| --- | --- | --- | --- | --- |
| Owner | Set up at launch | Super admins | Whole state | Approves erasure requests and named downloads |
| Super admin | Owner | Admins, data team | Whole state | Downloads, broadcasts, second approval |
| Admin | Super admin | Taluk leaders | Own district | Reviews duplicates, switches viewing on or off below |
| Taluk leader | Admin | Hobli leaders, sanchalakas | Own taluk | Reviews duplicates in the taluk |
| Hobli leader | Taluk leader | Sanchalakas | Own hobli | None |
| Sanchalaka | Taluk or hobli leader | Nobody | Only what they entered | None |
| Data management team | Super admin | Nobody | Form questions, not family records | Adds questions, sets mandatory, corrects records on request |

**Rules that hold for every role**

- Every member can enrol households. Each record carries the member who entered it, for good.
- With viewing switched off, a member can only add. They still see a short list of the households they entered and whether each has synced, without the details. With viewing switched on, they see full records for their own level.
- Limits are enforced on the server. A sanchalaka’s phone never receives records outside their own, so a modified app cannot show more.
- Phone numbers of super admins and the owner are never sent to lower levels. Only names are.
- A member who leaves is switched off, not removed. Their records and their history stay.
- Adding a member means typing a name and a mobile number and choosing the area. The new member gets an SMS with the app link.

The hobli leader level is my reading of the broadcast request, which names hobli leaders. It can be left out without changing anything else (assumption, medium confidence).

**Organisations as admins**

- A super admin can add an organisation, such as a taluk sangha, as the admin for a district or a taluk. It is the same admin role, shown under the organisation’s name.
- Every organisation has one named person who leads for it and signs in with their own mobile number. A committee cannot share the app on one number.
- Members that the lead adds belong to the organisation. Each household they enter carries both the member and the organisation.
- The lead sees which of their members are active. Whoever added the organisations sees which organisations are active and which are not, with households per organisation.
- Active means at least one household entered in the last 7 days.
- When a sangha changes its office-bearers, the lead is replaced. The organisation, its members and its history stay.
- Two organisations can work in the same taluk. A family entered by both is caught by the duplicate check, and the first valid entry stays.

Who sees the activity of organisations is my reading of the request (assumption, medium confidence).

## What we collect

The unit is the household, with one row for each family member, and every answer is a choice from a list wherever possible so that the data sorts and filters cleanly.

**About the household**

| Question | How it is answered | Mandatory | Used for |
| --- | --- | --- | --- |
| District, taluk, hobli, village or town ward | Picked from lists stored in the app | Yes | Counts by place, constituency, downloads |
| Sub-community | One of the 26 names | Yes | Counts by sub-community |
| Head of the family, and one mobile number | Typed | Yes | Duplicate check, call-backs, later contact |
| Ration card type | Antyodaya, BPL, APL, none, not said. No card number. | Yes | The APL and BPL split, scheme eligibility |
| Family income in a year | A band, or “not said” | No | Economic status |
| House | Own or rented, and the type of house | No | Housing schemes |
| Farm land | None, or a size band | No | Farmer schemes |
| May we contact you about schemes and community help? | Yes or no | Yes | The lawful basis for the later phases |

**About each family member**

| Question | How it is answered | Mandatory |
| --- | --- | --- |
| Name | Typed | Yes |
| Relation to the head of the family | List | Yes |
| Gender | List | Yes |
| Date of birth, or age when the date is not known | Date picker or number | Yes |
| Marital status | List | No |
| Education level | List | Yes, from age 6 |
| Studying now, and in which class | List | For children |
| Main work | List | Yes, from age 15 |
| Own mobile number | Typed | No |

**Recorded by the app, never asked**

- Who entered the record, on which phone, and with which version of the form.
- When it was collected and when the server received it.
- The location and how accurate it was, plus one tap: “I am at the family’s home”, yes or no.
- How long the form took.

**Places and constituencies**

- The lists of districts, taluks, hoblis, villages and wards ship inside the app, in Kannada and English, so they work offline. They need one agreed source before the form is frozen.
- Each village and ward is linked once to its assembly and Lok Sabha constituency. The form then knows the constituency from the village. Fact: Karnataka has 224 assembly constituencies, and boundary maps are available as open data ([Karnataka assembly constituency maps](https://data.opencity.in/dataset/karnataka-and-bengaluru-assembly-constituency-maps), high confidence on the count, licence not stated on the page).
- The server compares the phone’s location with the village picked. A record taken far from its village is flagged, not blocked.

* District and taluk names, codes and shapes come from the boundary files described under the map screen. Hoblis, villages and wards still need a source.

**Questions added later by the data team**

- Each added question has a type (choice, number, text, date, yes or no), a Kannada and an English label, and a mandatory switch.
- Every published change makes a new form version. Each record keeps the version it was collected with.
- A phone that is offline keeps using its version. The server accepts it, and reports show which records lack the newer question.

**A sketch of the tables**, to show the shape and not as a final design:

```
member        id, name, mobile, role, area_id, organisation_id, added_by,
              active, can_view
organisation  id, name_kn, name_en, kind, area_id, lead_member_id,
              added_by, active
area          id, kind (district|taluk|hobli|village|ward), parent_id,
              name_kn, name_en, former_name, lgd_code, kgis_code,
              shape (districts and taluks), assembly_id, loksabha_id
household     id (made on the phone), village_id, sub_community_id,
              ration_card_type, income_band, house, land_band,
              consent_contact, extra (added answers),
              status (active|duplicate|withdrawn), duplicate_of,
              collected_by, organisation_id, collected_at, location,
              at_home, form_version
person        id (made on the phone), household_id, name, relation, gender,
              birth_date, birth_year, marital, education, studying_class,
              work, mobile, extra (added answers)
record_history  entity, entity_id, version_no, full copy, changed_by,
              reason, changed_at, previous_hash, hash
form_question id, key, label_kn, label_en, type, options, mandatory,
              applies_to (household|person), retired
form_version  id, published_by, approved_by, published_at
audit_event   who, did what, to what, when, from which device
export_job    who, filters, kind (totals|named), approved_by, rows,
              file_checksum, when
broadcast     sender, audience, text_kn, text_en, sent_at
```

## Offline first

A record is saved on the phone the moment the member presses Save, and it stays there until the server answers that it holds an identical copy.

```mermaid
flowchart LR
  F[Form filled] --> L[Saved in the phone's encrypted store]
  L --> Q[Waiting list on the phone]
  Q -->|network found| U[Sent to the server]
  U --> C{Server stored it and the checksum matches?}
  C -->|yes| R[Receipt saved, record marked Synced]
  C -->|no or no answer| Q
```

**How it works**

1. The phone gives each household and person a unique ID when the form is saved. The server never has to invent one.
2. The record goes into an encrypted store on the phone and joins a waiting list.
3. When the app is open and has network, it sends the waiting records in small batches, oldest first.
4. For each record the server stores it, then replies with a receipt and a checksum.
5. The phone compares the checksum with its own. Only on a match is the record marked Synced.
6. Sending the same record twice is harmless. The server recognises the ID and replies with the same receipt.
7. A synced record keeps its full details on the phone for seven more days, then shrinks to name, ID and receipt.

**What the member sees**

- A counter on the home screen: “3 families not yet sent”, and “All sent” in green when the list is empty.
- A Sync now button, and automatic sync each time the app opens.
- A warning before signing out or removing the app while records are waiting.

**The cases that lose data in other apps, and the answer here**

| Case | Answer |
| --- | --- |
| Network drops halfway through sending | No receipt arrives, so the record stays on the waiting list and is sent again. |
| The app is closed or the phone restarts | The waiting list is in storage, not in memory. It is still there. |
| The phone is lost or broken before syncing | Those unsent records are lost. The home screen counter and a reminder after 48 hours without sync keep that number small. |
| A member is switched off while records are waiting | The server still accepts records collected before the switch-off time. |
| The phone’s clock is wrong | The server stamps its own time on arrival and keeps both times. |
| The app is updated while records are waiting | An update never clears the store. This is a release test. |

Background sync while the app is closed is not dependable, especially on iPhones, so the design does not rely on it (opinion, medium confidence). Sync happens when the app is open.

## The ledger

No screen, no role and no admin can delete a record. Every change adds a new version on top of the old one, and the old one stays readable.

| What someone wants to do | Who can | What happens | What is kept |
| --- | --- | --- | --- |
| Fix a spelling or a wrong answer | The member who entered it, until the record has synced. After that, only the data management team, on a logged request. | A new version is saved with the reason. | Every earlier version, who changed it and when |
| Remove a repeated family | Taluk leader or admin proposes, a second person confirms | The record is marked duplicate, linked to the record that stays, and leaves the counts. | The full record, in a separate duplicates list |
| Undo a wrong duplicate mark | Admin | The record returns to active. | Both decisions |
| Remove a made-up record | Admin proposes, super admin confirms | Marked withdrawn, with a reason. Counted against the collector’s quality. | The full record |
| Erase a family at its own request | Owner plus one super admin | Personal details are blanked. An empty numbered entry remains. | The entry, the request and the two approvals |
| Delete anything outright | Nobody | Not possible from the app, the console or the server’s own login. |  |

**How the server enforces it**

- The server’s database login has no permission to delete rows or to change history. A bug or a stolen admin login cannot delete.
- Each history entry carries a checksum of the entry before it. Changing or removing an old entry breaks the chain, and a nightly check reports it.
- The night’s last checksum is sent to the owner each day. It proves later that the register was not altered behind anyone’s back.
- Database administration, which could bypass these rules, sits with one named person and is logged by the hosting provider.

**Finding duplicates**

- On arrival the server compares head’s name, mobile number, village and family size with nearby records, allowing for spelling differences in Kannada and English.
- Likely matches go to the taluk leader’s review list. The system suggests, and a person decides.
- The same mobile number on many households, and many households at one exact location, are flagged for the admin.

## Sign-in, security and the privacy law

Only a mobile number that a higher level has added can sign in, and the phone, the connection and the server each keep the data locked.

**Sign-in**

- A member types their mobile number. If it is on the members list, an OTP is sent by SMS. If it is not, the app says so and sends nothing.
- After the first sign-in the member sets a PIN or uses a fingerprint. That unlocks the app offline, so collection never waits for an OTP.
- The phone is tied to the member. A sign-in on a second phone asks for a fresh OTP and tells the member’s leader.
- A member who is switched off loses access at the next contact with the server. Records they collected before that are still accepted.
- The store reviewers get a demonstration sign-in that reaches sample data only.

**Protection**

| Where | Protection |
| --- | --- |
| On the phone | Encrypted store, app lock by PIN or fingerprint, full details removed seven days after sync |
| On the way | Encrypted connection, and the app trusts only the census server |
| On the server | Hosted in India, encrypted disks, access by role, every read of a named record logged |
| In downloads | Watermark with the downloader’s name and time, checksum kept, second approval for named lists |
| For admins | The web console needs OTP plus a second factor for super admins |

**The privacy law**

- Fact: the Digital Personal Data Protection Rules were notified on 14 November 2025, with an eighteen-month period for phased compliance ([government summary](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), high confidence). The census will run as those duties come into force, so it should meet them from the first day (opinion, high).
- Fact: the rules require a separate consent notice that is clear, easy to understand and states the specific purpose (same source).
- The collector reads a short notice in Kannada before the first question. It names the organisation, the purposes, who will see names, and how to get a record corrected or erased.
- Two purposes are asked separately: being counted, and being contacted later about schemes and community help. A family can agree to the first and refuse the second.
- Children’s details are given by a parent or guardian, and the notice says so.
- A named person at the organisation handles requests and complaints. The notice carries a phone number.
- A lawyer should review the notice and the erasure process before the pilot. I am not a lawyer, and this section is a design, not legal advice.

## Progress, traceability, downloads and broadcasts

Admins watch the count grow every day in the app, every record traces back to the member who entered it, and downloads happen on the web console.

**Progress, in the app**

- Today, this week and in total: households and people, for the state, each district, each taluk and each hobli, within the viewer’s own level.
- A colour per area: entries this week, quiet for 7 days, quiet for 14 days, not started.
- A member’s own screen shows what they entered, what has synced and what is still waiting.

**Traceability**

- Every household shows who entered it, when, where and on which form version.
- Each leader sees a list of their members with households entered, last active day, share flagged as duplicate, and share collected at the family’s home.
- The same list exists for every level, so a super admin can see how much each admin’s area has brought in.

**Downloads, on the web console, super admins only**

| Kind | Contents | Control |
| --- | --- | --- |
| Totals and tables | Counts by place, sub-community, ration card type, age group, gender, education, work and income band. No names. | Any super admin, logged |
| Named list | Household and person rows for the chosen filter | Second approver, a stated purpose, watermark, logged |
| Collector report | Households per member and per area, with quality flags | Any super admin, logged |

- Filters: district, taluk, hobli, village, constituency, sub-community, ration card type, age group, gender, income band, education, work, collector and date range.
- A district download contains every taluk in it. A taluk download contains every hobli in it.
- Formats: Excel and CSV for rows, PDF for summaries. Fact: one Excel sheet holds 1,048,576 rows, so a statewide list of people is split by district or delivered as CSV (high confidence).
- Large downloads are prepared in the background, and the super admin is told when the file is ready.

**Broadcasts**

- A super admin writes a message in Kannada and English and picks the audience: everyone, one district, one taluk, or one role such as hobli leaders.
- It arrives as a push notification and stays in an inbox inside the app, because a push can be missed.
- The sender sees how many members have opened it.

## The map screen

Super admins and admins manage people and watch progress on a map of Karnataka drawn from the district and taluk boundary files, with no Google Maps underneath.

**What the screen does**

- The state opens as 31 districts. Tapping a district zooms in to its taluks. Tapping a taluk opens a card.
- The card shows the admin and taluk leader there, the organisation if there is one, sanchalakas added and active, households counted and the last entry.
- From the card a super admin adds an admin, a taluk leader or a sanchalaka for that taluk, or sends a message to its members.
- One colour view shows activity: entries in the last 7 days, quiet for 7 to 14 days, quiet for more than 14 days, no members added yet.
- A second colour view shows staffing: taluks with no admin, no taluk leader or no sanchalakas. This is the view for setting up the census.
- A searchable list sits beside the map and does everything the map does.
- Each role sees its own area: a super admin the state, an admin their district, a taluk leader their taluk.
- The screen comes on the web console first, and in the phone app for super admins and admins in Stage 3.

**What the supplied files hold**, checked by opening them on 19 December 2026

| File | Contents | Size | Use |
| --- | --- | --- | --- |
| karnataka\_districts.geojson | 31 districts, each with name, former name, LGD code, KGIS code, division, taluk count and area | 2.3 MB | Source of record |
| karnataka\_taluks.geojson | 240 taluks, each with its district, LGD code, KGIS code, division, area and a note on how its shape was made | 5.6 MB | Source of record |
| Light versions, in the zip | The same districts and taluks, simplified | 0.5 MB and 1.3 MB | The map on the web console |
| State outline, in the zip | One shape, detailed and light | 0.5 MB and 0.1 MB | Background outline |
| Taluk list as CSV, in the zip | The 240 taluks as a table | 19 KB | Starting list of taluks for the database |
| README and two pictures | How the files were made |  | Reference |

- Fact (high confidence): the files hold 31 districts and 240 taluks. Every taluk names its district, the taluk counts agree between the two files, and no taluk name repeats.
- Fact (high confidence): coordinates are longitude and latitude in degrees, the form that PostGIS and web maps expect.
- The two main files in the zip are identical to the two sent separately.

**What is missing from them**

- Kannada names for the 31 districts and 240 taluks. They have to be added.
- Hoblis, villages, wards and assembly constituencies. The map stops at the taluk, and hoblis appear as a list inside the taluk card.
- LGD codes for two taluks, Cheluru and Manchenahalli, and KGIS codes for the four newest: Teradal, Arakera, Manchenahalli and Cheluru. The app gives every area its own ID and keeps these codes as extra fields.
- Terms of use. The README names the Karnataka government’s KGIS as the origin, through a copy on GitHub, and states no licence. A public mirror of the same government data states none either ([KSRSAC boundary data on Source Cooperative](https://source.coop/krishnaglodha/ksrsac-gis/README.md)).

**Points to know**

- Seven of the 240 shapes were rebuilt or drawn by whoever prepared the files: three that were missing from the government taluk layer, and the four newest taluks. The README says the boundaries are for mapping and not for legal use. That fits a representational map (opinion, high confidence).
- The official number of taluks could not be confirmed as 240. One public list says “about 239” and does not show Arakera or Teradal ([List of taluks of Karnataka](https://en.wikipedia.org/wiki/List_of_taluks_of_Karnataka)). The committee should accept the list of 240 or correct it before the form is frozen.
- District names in the files are the current ones: Bengaluru North for the former Bengaluru Rural, and Bengaluru South for the former Ramanagara. Members may know the old names, so the app finds a district by either.
- The light taluk file is still heavy for a phone. Converting it once to a compact drawing format should bring it to a few hundred KB (assumption, medium confidence).
- The map shows areas, never a dot for a single household. Household locations on a map belong to the later map dashboard, with its own access rules.

A sample picture of this screen, drawn from these boundaries with made-up numbers, is saved with the project files as Arya-Idiga-census-map-screen-sample.png.

## The app experience

The form is built for a person of any age who has never used an app like this: one question or one small group per screen, large buttons, and almost no typing.

**Ease of use**

- Choices are large buttons or lists. Typing is needed only for names and mobile numbers.
- District and taluk are remembered from the last household, since a collector usually stays in one area.
- Adding a family member is one screen repeated, with a running list of who has been added.
- Mandatory questions block the Next button and say what is missing in plain words.
- A half-finished form is saved as a draft and can be resumed.
- A review screen shows the whole household before Save.
- Text size follows the phone’s setting, and colours pass contrast checks for older eyes.

**Kannada and English**

- Every label, button, message and list item exists in both languages and switches in one tap. No screen is left half in English.
- Names can be typed in Kannada or English. The server keeps what was typed and adds a matching form for search.
- Place names, sub-community names and added questions carry both languages in the data itself.

**Look and feel**

- One set of colours, type sizes, spacing and components is defined before the first screen is built, and every screen uses only that set.
- Small animations are used only where they tell the member something: a record saved, a record synced, a mandatory field missed.
- Target: a household of five entered in 5 to 8 minutes. The pilot measures the real time (assumption, medium confidence).

## Technology choices

The stack Avi named fits the job: React Native for the phone, FastAPI and PostgreSQL for the server, with a small web console added.

```mermaid
flowchart LR
  P[Phone app, Android and iPhone] -->|encrypted sync| API[FastAPI server]
  W[Web console for super admins and data team] --> API
  API --> DB[(PostgreSQL with PostGIS, in India)]
  API --> J[Background jobs: duplicates, downloads, nightly checks]
  J --> DB
  DB --> B[Continuous backup, plus a nightly copy held elsewhere]
  API --> N[Push notifications and OTP SMS]
```

| Part | Choice | Why | Label |
| --- | --- | --- | --- |
| Phone app | React Native with Expo, in TypeScript | One code base for both stores, and Avi knows it | Opinion, high |
| Storage on the phone | Encrypted SQLite, with the waiting list as a table | Survives restarts and updates, and protects named data on a lost phone | Opinion, high |
| Sync | Written for this app, not a general sync library | Records travel one way and are never merged, so a simple send-and-receipt design is safer than a general engine | Opinion, medium |
| Form screens | Drawn from a form definition sent by the server and cached on the phone | Lets the data team add questions without a new app release | Opinion, high |
| Languages | One translation file per language, and no text written inside screens | Guarantees every word switches | Opinion, high |
| Server | FastAPI and PostgreSQL with PostGIS | Avi’s stack. PostGIS answers which constituency a location falls in. | Opinion, high |
| History and no-delete | History tables filled by the database itself, and a database login without delete rights | The rule holds even if the app code has a bug | Opinion, high |
| Name matching | PostgreSQL’s fuzzy text matching, on names converted to one script | Finds likely duplicates across Kannada and English spellings | Opinion, medium |
| Web console | A small React site on the same server | Downloads, form questions, duplicate review, member management | Opinion, high |
| Push and OTP | Firebase for push, MSG91 for OTP SMS | Already in Avi’s stack | Opinion, medium |
| Hosting | A managed PostgreSQL service in an Indian region, and a small app server | Data loss is the top risk, and a managed service brings tested backups | Opinion, high |
| Updates | Store releases for app changes, and over-the-air updates for text and small fixes | Fixes reach phones in the field within a day | Opinion, medium |
| Watching it run | Error reports from app and server, an uptime check, an alert when sync failures rise | Problems show before members report them | Opinion, high |
| Map screen | District and taluk boundaries drawn as shapes from the supplied files. No Google Maps, no map tiles, no map key. | Works without network, costs nothing to run, and sends nothing to a map company | Opinion, high |

Size (assumption, medium confidence): 4 to 7 lakh households, 18 to 30 lakh people and 2,000 to 5,000 members. On a busy day that is tens of thousands of households, which one modest PostgreSQL server handles with room to spare. Nothing here needs complex infrastructure.

## Backups and recovery

The register is kept in three independent places, and the restore is rehearsed every month, because a backup that has never been restored cannot be trusted.

Proposed targets: lose no more than 5 minutes of data if the server fails, and be running again within 4 hours.

| Layer | What it is | What it protects against |
| --- | --- | --- |
| 1. Continuous backup | The hosting service records every change and can restore the database to any minute of the past week or more | Server failure, a bad release, an accidental change |
| 2. Nightly copy elsewhere | An encrypted full copy sent each night to a second provider, stored so that it cannot be changed or removed for a set period | Loss of the main hosting account, a compromised admin login |
| 3. Monthly offline copy | An encrypted copy handed to the owner on a drive | Loss of both online copies |
| 4. Phones | Each phone keeps full details for seven days after sync | The most recent days, if everything else fails |

- Once a month the nightly copy is restored to a scratch server. Household counts and the last ledger checksum are compared with the live system, and the result is written down.
- A one-page recovery guide names who does what, in which order, and who is told.
- The passwords and keys for backups are held by two named people, not one.

## Later phases the data must allow

Four later products are planned, and each depends on something phase one must store from the first day.

| Later product | What it does | What phase one must store now |
| --- | --- | --- |
| Scheme eligibility | Tells a family which government schemes it may qualify for | Ration card type, income band, age, gender, education, work, land, house, and the family’s consent to be contacted |
| Members’ app | A person enters their mobile number and sees their own record and schemes | A stable ID for every person, mobile numbers stored per person, and consent. Sign-in must be by OTP, since numbers get reassigned. |
| Guidance from community professionals | Connects families with people who can advise them | Work and education per person, and a separate opt-in for professionals who agree to be listed |
| Map dashboard | Shows where the population is dense or sparse, with filters for education and economic status | Village and ward IDs, coordinates of each household, and constituency links |

- All four reuse the same register. None needs the phase one data to be collected again, provided the lists are clean and the consent was asked.
- Scheme rules change. Eligibility should be worked out later from the stored answers, never stored as a fixed yes or no.
- Each later product is a new purpose under the privacy law. A family that said no to contact is counted but not messaged.

## Stages

The build runs in four stages, each ending in something that can be installed and used, followed by the census itself and the close.

| Stage | What is built | What can be deployed at the end | Exit test | Hours |
| --- | --- | --- | --- | --- |
| 0. Foundations | Design set, test and live servers, backups switched on, place lists chosen, form frozen, store accounts and SMS sender started | A server and an empty app that opens | The form and the lists are signed off | 60 |
| 1. Collect and sync | OTP sign-in with offline PIN, adding members and organisations down the chain, the household form in both languages, encrypted store, sync with receipts, the ledger | An Android test build. Real households reach the register. | 50 households entered with network off all arrive. Closing the app mid-sync loses nothing. | 400 |
| 2. Trust and oversight | Duplicate review, collector checks, progress and per-member screens, the viewing switch, web console with the map screen, members, organisations, duplicates and totals, constituency links, first restore drill | The pilot build | A two-taluk pilot runs for a week with no lost record, and a restore from backup matches | 325 |
| 3. Full features | iPhone release, the map in the phone app, added questions, broadcasts, named downloads with second approval, training material | Production release on both stores | A question added on the console appears on test phones. A named download is refused without its second approval. | 230 |
| 4. Run | Weekly fixes, quality watch, call-back support, monthly restore drill | Continuous | Mid-point review of coverage and quality | Support, not build |
| 5. Close | Final checks, village re-visits, freeze, reports | The final register and report | Counts reconcile with the ledger | Support, not build |

The hours are my estimates (low to medium confidence) and total about 1,015.

**Three ways to set the dates**

| Track | Pilot | Statewide opening | A six-month count ends |
| --- | --- | --- | --- |
| Two developers full time, Stage 3 lands in March | 1 to 7 February | 1 March 2027 | End of August |
| Two developers full time, everything before opening | 1 to 7 February, and again in early March | About 29 March 2027 | End of September |
| One developer full time | Late March to April | About 15 June 2027 | Mid-December |

The first track, drawn:

```mermaid
gantt
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Build
  Stage 0 Foundations :s0, 2026-12-21, 7d
  Stage 1 Collect and sync :s1, 2026-12-28, 35d
  Stage 2 Trust and oversight :s2, 2027-02-01, 28d
  Stage 3 Full features :s3, 2027-03-01, 21d
  section Field
  Pilot in two taluks :p, 2027-02-01, 7d
  National census counts, no field work :n, 2027-02-09, 20d
  Statewide census opens :c, 2027-03-01, 28d
```

- The pilot uses the Stage 1 build on purpose. Collection and sync are the riskiest parts, so they meet real villages first.
- No field work is planned from 9 to 28 February 2027, when the national census is counting.
- On the first track the count opens on Android with the frozen form. iPhone, added questions and broadcasts follow within three weeks.
- A developer working evenings and weekends only should roughly double the one-developer dates (opinion, medium confidence).
- All dates are proposed and assume a start on 21 December 2026.

* On the first track Stage 2 fills all of February, so training and the store release share its last week and there is no spare week before 1 March.

## Effort and price

The build is about 1,000 hours, more than double the earlier design, so the price discussed so far no longer fits.

| Work | Hours |
| --- | --- |
| App frame, design set and both languages | 50 |
| OTP sign-in, offline PIN, phone binding | 35 |
| Member chain: adding, switching off, viewing switch | 50 |
| Organisations as admins: adding, replacing the lead, activity per organisation | 35 |
| Household form drawn from a form definition, drafts, review | 90 |
| Encrypted store and sync with receipts, with failure tests | 70 |
| Server: data model, ledger, history, permissions | 90 |
| Duplicate finding and collector checks | 50 |
| Progress and per-member screens | 40 |
| Map screen for admins, on the web console and in the phone app | 65 |
| Web console: members, duplicates, downloads, form questions | 90 |
| Added questions and form versions, end to end | 50 |
| Broadcasts and in-app inbox | 25 |
| Place lists, map files with Kannada names, constituency links | 50 |
| Downloads: filters, background jobs, watermark, approval | 45 |
| Hosting, backups, monitoring, security hardening | 40 |
| iPhone build and both store releases | 35 |
| Testing, pilot fixes, training material | 105 |
| **Total** | **1,015** |

These are my estimates (low to medium confidence). Reusing sign-in, roles, push and translation code from earlier apps, and building with AI assistance, could cut the total by a third or more (assumption, low confidence).

**What this does to the price**

- The earlier figure, about Rs 11 lakh plus GST, was for an Android app, a family web form and a dashboard, with support for four months. The pitch decks and the price estimate PDF describe that design.
- For this design my rough figure is Rs 20 to 24 lakh plus GST (opinion, low confidence): about Rs 14 to 17 lakh to build, about Rs 2 lakh to run for nine months, and about Rs 4.5 lakh to support a six-month count.
- This needs a proper re-estimate once the decisions below are made. If the committee has already heard Rs 11 lakh, raise the change of scope with them before work starts.

## Decisions and open questions

Eleven decisions are needed, and the first five block the build.

| # | Decision | My recommendation | Who decides |
| --- | --- | --- | --- |
| 1 | The opening date, and how many developers | Pick the date from the capacity. 1 March 2027 needs two developers from this week. | Avi, then the committee |
| 2 | Named downloads | Totals by default. Named lists with a second approver, a stated purpose, a watermark and a log. A written no-misuse rule. | Committee |
| 3 | The meaning of “never deleted” | No admin can delete. A family’s own erasure request, approved by two people, blanks its details. | Committee, with a lawyer |
| 4 | The frozen form | The questions in this plan, the confirmed list of 26 names, and the ration card wording used in Karnataka | Committee |
| 5 | A web console in phase one | Yes, small: members, duplicates, downloads, form questions | Avi |
| 6 | iPhone at opening or three weeks later | Three weeks later, unless many members use iPhones | Avi |
| 7 | The body that owns the data and the store accounts | The registered organisation, under its exact legal name | Committee |
| 8 | A hobli leader level | Include it as optional | Committee |
| 9 | Health questions | Not in phase one | Committee |
| 10 | Use of the supplied boundary files | Use them for the map. Add Kannada names, confirm the list of 240 taluks, and find out who prepared the files and on what terms. | Avi, then the committee |
| 11 | Rules for organisations | One named lead per organisation with their own number, no shared sign-ins, and the lead is replaced when office-bearers change. | Committee |

**Questions only Avi or the committee can answer**

- [ ] How many members are expected to collect, and how many of them use iPhones?
- [ ] Is the six-month count fixed, and is there a date by which the numbers are needed?
- [ ] Who are the owner, the first super admins and the data management team, by name?
- [ ] Which source will be used for the lists of hoblis, villages and wards?
- [ ] Has the committee been told a price for the earlier design?

## Next three actions this week

1. **Settle decisions 1 to 5.** They fix the date, the team and the shape of the first stage. Nothing should be built before them.
2. **Start the slow outside items in the organisation’s name.** The Apple and Google developer accounts and the SMS sender registration each take days to weeks and need the registered body’s details.
3. **Freeze the form with the committee.** Confirm the 26 names, the ration card wording, the mandatory questions and the source of the place lists, and have a lawyer read the consent notice.

## What could not be verified

Fourteen points in this plan rest on memory, on earlier research or on my own estimates, and should be checked before they are relied on.

- The official list of the 26 names, and the federation’s exact legal name.
- The ration card categories as worded in Karnataka today.
- A complete, current source for hobli, village and ward lists, and for linking each village to its constituency.
- The licence of the open constituency maps, which the page does not state.
- Whether and when constituency boundaries will be redrawn after the 2027 census.
- Apple’s fee and account requirements, and whether Apple will list a members-only app publicly or as unlisted.
- Google Play’s rules for an app that records caste, carried over from the second plan.
- Which duties under the privacy rules start on which date within the eighteen months, and a lawyer’s view on erasure by blanking and on children’s details.
- How well encrypted storage and background sync work in the current version of Expo.
- The current OTP SMS price and the time to register the sender.
- Every hour, date, size and price in this plan, which are my estimates.

* Who prepared the supplied boundary files, and the terms on which the government’s boundary data may be used.
* The official number of taluks, and the dates on which the two Bengaluru districts were renamed.
* How small the taluk boundaries become once converted for a phone.

**Sources opened for this plan**

- [Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution), Apple, read 19 December 2026
- [Digital Personal Data Protection Rules, 2025: government summary](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), Press Information Bureau, read 19 December 2026
- [Karnataka and Bengaluru assembly constituency maps](https://data.opencity.in/dataset/karnataka-and-bengaluru-assembly-constituency-maps), OpenCity, read 19 December 2026

* [List of taluks of Karnataka](https://en.wikipedia.org/wiki/List_of_taluks_of_Karnataka), Wikipedia, read 19 December 2026
* [KSRSAC boundary data](https://source.coop/krishnaglodha/ksrsac-gis/README.md), Source Cooperative, read 19 December 2026

**Earlier plans**

- [Arya Idiga community census: plan and pitch](https://claude.ai/artifact/4Qnvi5pQSakjJzuZ4qK5HB), for the research on past surveys, the national census dates and field costs
- [Arya Idiga census: panel debate, vote and top two architectures](https://claude.ai/artifact/FXwjJF6PzsM3Pak79giMRS), for the earlier comparison of designs
