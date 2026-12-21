# Screen map

Every screen in the first release: who sees it, how it is reached, how it behaves offline, and which stage builds it. Source: master plan Part 5 (57 screens), plus the screens the stages need that Part 5 does not list (marked +). A stage that adds or changes a screen updates its row here. Decision: ADR-0032.

**Offline column.** W: works fully offline. L: shows the last-fetched figures with their time. N: needs network and says so.

**Roles column.** All: every member. L: hobli leaders and above. T: taluk leaders and above. A: admins and above. S: super admins and owners. O: owners. D: data team. P: members of the access panel (a duty, not a level; ADR-0042).

## Start-up gates

Passed in this order at every start: encryption check, signed in, onboarding done, update notice, then the tabs. No app lock stands before the tabs: the app opens on Home, and Add household, the form, drafts and Add a helper ask for nothing; nothing locks while a form is open (PA-36, ADR-0043). The unlock is asked instead when a record is opened from My entries, at the Team tab and at the data team area, and then stays open 15 minutes. The onboarding controller runs Set PIN at its own step, after Profile set-up, only where the phone has no screen lock (S25; PA-36).

## Tabs

| Tab | Roles | Lands on |
| --- | --- | --- |
| Home | All | Home |
| My entries | All | My entries list |
| Team | L and above | Team landing |
| Announcements | All | Inbox |

Never more than four. The data team has no Team tab; their work is reached from the profile row on Home.

## Entry

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Welcome and language (with text size, PA-39) | All | First start | W | S05; text size added in S25 |
| Mobile number | All | Welcome | N | S05 |
| OTP | All | Mobile number | N | S05 |
| This number is not invited | All | Mobile number or OTP | N | S05 |
| Profile set-up (name, optional photo) | All | First sign-in | N | S25 |
| Set PIN (only on a phone with no screen lock) | All | Onboarding; Forgot PIN | W | S19 |
| Why we ask for location | All | Before the first form | W | S15 |
| Why we ask for alerts | All | Onboarding; first reminder | W | S19 |
| Unlock | All | A record opened from My entries; Team tab; data team area | W | S19 |
| + Encryption not available | All | Start-up gate | W | S06 |

## Home

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Home (profile row, Add household, second button "Add a helper" or "Add people" for leaders, own count as thanks, waiting count, needs-attention line, important announcement, reminders) | All | Tab | W | S18; profile row completed in S25; second button in S24 |
| + Add a helper (number typed or from contacts, Add, Share; own invitations below it; no passcode, approval or limit, PA-37) | All | Home second button | N | S24 |
| Sync details | All | Home waiting count | W | S18 |
| Update available or required (a dated notice, then a grace period before Add household stops, PA-34) | All | Start-up gate; Home | W | S18 |

## Collection

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Where are you meeting this family? (at their home, or somewhere else; the first question, PA-39) | All | Add household | W | S07 fixed; S12 |
| Consent notice | All | Where are you meeting this family? | W | S07 fixed; S13 |
| + Family declined: confirm the village | All | Consent notice | W | S13 |
| Place | All | Consent | W | S07 fixed; S14 |
| Household questions (sub-community as one list of large rows, optional questions last) | All | Place | W | S07 fixed; S12 |
| Members list ("How many people in the family?", then one compact row per person, questions under each row, presets visible, PA-39; a district pick under a member who lives elsewhere in Karnataka, PA-42) | All | Household questions | W | S12 |
| Added questions | All | Household step | W | S12 |
| Location status (no reading when met somewhere else) | All | Any step | W | S15 |
| Review | All | Members step | W | S07 fixed; S12 |
| Saved (thank you, own count, reference) | All | Review | W | S07 fixed; S12 |
| Possible duplicate | All | Household questions; Review | W | S15 |
| Resume draft | All | Add household with a draft open; My entries | W | S13 |

## My entries

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| List, with four fixed state chips | All | Tab | W | S18 |
| Record view (asks for an unlock first, PA-36) | All | List | W: a record still on the phone shows in full; a trimmed record shows the summary the phone keeps | S18 |
| Correction request | All | Record view | N | S38 |
| Held or returned record (a held one reads "Sent, with your leader", PA-34) | All | List; Home needs-attention line for a returned one | W | S18; reasons in S38 |

## Announcements

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Inbox | All | Tab | W (cached) | S26 |
| Announcement or notice | All | Inbox; push tap | W (cached) | S26 |
| Compose | L and above | Inbox | N | S55 |
| Sent (what was sent, to whom, how many people; no read counts: PA-30) | L and above | Inbox | L | S55 |

## Settings, reached from the profile row on Home

| Screen | Roles | Offline | Stage |
| --- | --- | --- | --- |
| Profile | All | N to change | S25 |
| Language | All | W | S18 |
| Theme and text size | All | W | S18 |
| App lock | All | W | S19 |
| Alert preferences, and the permission state | All | W | S19 state row; S55 muting |
| Help | All | W | S50 |
| + Practice | All | W | S20 |
| Privacy notice and about | All | W | S25 |
| + Ask to leave | All | N | S27 |
| Sign out (guarded) | All | W | S19 |

## Team

Opening the tab asks for an unlock (PA-36; S19). The landing has three fixed groups, showing only what the role has: "Waiting for you" (rows with counts), "Your area" (numbers, the map), "People" (members, invite, pending, organisations). Owners and the named super admin also see the status row.

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Team landing | L and above | Tab | L | S24 shell; S28 |
| Area overview with basic counts | L and above | Landing | L | S34 |
| Drill-down by area | L and above | Area overview | L | S34 |
| + Expected households | T and above | Area overview | N | S34 |
| Members list | L and above | Landing | N | S28 |
| Member profile and activity | L and above | Members list | N | S28 |
| + Member actions (ask to stop, move, end a role or change a number; confirm or refuse another leader's request; lost phone; undo your own addition within 30 days). Taking something away is asked by one and confirmed by the person or a higher leader (PA-38) | L and above | Member profile | N | S27 |
| Invite | L and above | Home second button "Add people"; Landing; taluk card | N | S24 |
| Pending invitations | L and above | Landing | N | S24 |
| Organisations | S | Landing | N | S28 |
| + Viewing switch | A and above | Area overview | N | S28 |
| + A record in my area | Per the matrix | Members list; a review task | N | S28 |
| The map | A and above | Landing | L; draws offline | S36 |
| + Taluk card (a bottom sheet) | T and above, own taluks | The map; the list beside it; landing for taluk leaders | L | S36 |
| Duplicate review | T and above | Waiting for you | N | S37 |
| Held records | T and above | Waiting for you | N | S27 list; S38 review |
| Corrections and requests | T and above | Waiting for you | N | S38; families' requests in S39 |
| Approvals, with "Asked by me" | Per kind | Waiting for you | N | S33 |
| + Access panel cases (objections to a stop or a suspension; two agreeing votes decide) | P | Waiting for you | N | S33 |
| + Verification calls | T and above | Waiting for you | N | S40 |
| + Named data request | S | Landing | N | S47 |
| + Weekly totals sheet | S | Landing; inbox | L | S47 |
| + Emergency suspension (72 hours, reason and note; replaces the freeze, PA-38) | S | Member profile | N | S41 |

## Data team area, reached from the profile row on Home

Opening it asks for an unlock (PA-36; S19).

| Screen | Offline | Stage |
| --- | --- | --- |
| + Data team landing (Forms, Corrections to apply, State counts) | L | S34 |
| + Corrections to apply | N | S38 |
| + State counts | L | S34 |
| Questions list | N | S56 |
| Question editor | N | S56 |
| Preview | W once loaded | S56 |
| Publish and approve | N | S56 |
| Versions | N | S56 |

## Status

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Status card | O, and one named super admin | Team landing status row | L | S42 |

## For a person asked about or stopped

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| + A request about me (agree, or "This is a mistake") | All | Its notice in the inbox | N | S27 |
| + "This is a mistake" (objection to a stop or a suspension, sent to the access panel; to the owners until S33) | All | The notice of the stop or suspension | N | S27 |

## What a notice opens

| Kind | Opens |
| --- | --- |
| Sync reminder | Sync details |
| Record held or returned | That record in My entries |
| Correction decided | That record in My entries |
| New form version | Inbox item |
| New phone or security alert | Inbox item |
| Approval waiting | Approvals |
| A request about you (PA-38) | A request about me |
| You were stopped or suspended (PA-38) | "This is a mistake" |
| Access panel case waiting | Access panel cases |
| Announcement | Inbox item |

There are no links into the app from outside it in the first release. The invitation link opens a web page with the store buttons, not the app.

## Not in the app

Reports, filters, data tables, charts, comparisons, downloads, population maps, household dots, chat, replies, groups (master plan Parts 2 and 13). The "four fixed state chips" in My entries are not filters over data: they are the four record states.
