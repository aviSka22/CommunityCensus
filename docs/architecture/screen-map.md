# Screen map

Every screen in the first release: who sees it, how it is reached, how it behaves offline, and which stage builds it. Source: master plan Part 5 (57 screens), plus the screens the stages need that Part 5 does not list (marked +). A stage that adds or changes a screen updates its row here. Decision: ADR-0032.

**Offline column.** W: works fully offline. L: shows the last-fetched figures with their time. N: needs network and says so.

**Roles column.** All: every member. L: hobli leaders and above. T: taluk leaders and above. A: admins and above. S: super admins and owners. O: owners. D: data team.

## Start-up gates

Passed in this order at every start: encryption check, signed in, app lock, onboarding done, update notice, then the tabs. While onboarding is not done, the app-lock gate passes the member on to the onboarding controller, which runs Set PIN at its own step, after Profile set-up (master plan Part 5; S25; PA-26).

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
| Welcome and language | All | First start | W | S05 |
| Mobile number | All | Welcome | N | S05 |
| OTP | All | Mobile number | N | S05 |
| This number is not invited | All | Mobile number or OTP | N | S05 |
| Profile set-up (name, optional photo) | All | First sign-in | N | S25 |
| Set PIN | All | Onboarding; Forgot PIN | W | S19 |
| Why we ask for location | All | Before the first form | W | S15 |
| Why we ask for alerts | All | Onboarding; first reminder | W | S19 |
| Unlock | All | Start-up gate | W | S19 |
| + Encryption not available | All | Start-up gate | W | S06 |

## Home

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Home (profile row, Add household, waiting count, needs-attention line, important announcement, reminders) | All | Tab | W | S18; profile row completed in S25 |
| Sync details | All | Home waiting count | W | S18 |
| Update available or required | All | Start-up gate; Home | W | S18 |

## Collection

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Consent notice | All | Add household | W | S07 fixed; S13 |
| + Family declined: confirm the village | All | Consent notice | W | S13 |
| Place | All | Consent | W | S07 fixed; S14 |
| Household questions | All | Place | W | S07 fixed; S12 |
| Members list | All | Household questions | W | S12 |
| Member form | All | Members list | W | S12 |
| Added questions | All | Household or member step | W | S12 |
| Location status | All | Any step | W | S15 |
| Review | All | Members step | W | S07 fixed; S12 |
| Saved | All | Review | W | S07 fixed; S12 |
| Possible duplicate | All | Household questions; Review | W | S15 |
| Resume draft | All | Add household with a draft open; My entries | W | S13 |

## My entries

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| List, with four fixed state chips | All | Tab | W | S18 |
| Record view | All | List | W: a record still on the phone shows in full; a trimmed record shows the summary the phone keeps | S18 |
| Correction request | All | Record view | N | S38 |
| Held or returned record | All | List; Home needs-attention line | W | S18; reasons in S38 |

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

The landing has three fixed groups, showing only what the role has: "Waiting for you" (rows with counts), "Your area" (numbers, the map), "People" (members, invite, pending, organisations). Owners and the named super admin also see the status row.

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Team landing | L and above | Tab | L | S24 shell; S28 |
| Area overview with basic counts | L and above | Landing | L | S34 |
| Drill-down by area | L and above | Area overview | L | S34 |
| + Expected households | T and above | Area overview | N | S34 |
| Members list | L and above | Landing | N | S28 |
| Member profile and activity | L and above | Members list | N | S28 |
| + Member actions (deactivate, replace, move, new number, lost phone) | L and above | Member profile | N | S27 |
| Invite | L and above | Landing; taluk card | N | S24 |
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
| + Verification calls | T and above | Waiting for you | N | S40 |
| + Named data request | S | Landing | N | S47 |
| + Weekly totals sheet | S | Landing; inbox | L | S47 |
| + Freeze an account | O | Member profile | N | S41 |

## Data team area, reached from the profile row on Home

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

## What a notice opens

| Kind | Opens |
| --- | --- |
| Sync reminder | Sync details |
| Record held or returned | That record in My entries |
| Correction decided | That record in My entries |
| New form version | Inbox item |
| New phone or security alert | Inbox item |
| Approval waiting | Approvals |
| Announcement | Inbox item |

There are no links into the app from outside it in the first release. The invitation link opens a web page with the store buttons, not the app.

## Not in the app

Reports, filters, data tables, charts, comparisons, downloads, population maps, household dots, chat, replies, groups (master plan Parts 2 and 13). The "four fixed state chips" in My entries are not filters over data: they are the four record states.
