# Screen map

Every screen in the first release: who sees it, how it is reached, how it behaves offline, and which stage builds it. Source: master plan Part 5 (57 screens), plus the screens the stages need that Part 5 does not list (marked +). A stage that adds or changes a screen updates its row here. Decision: ADR-0032.

**Offline column.** W: works fully offline. L: shows the last-fetched figures with their time. N: needs network and says so.

**Roles column.** All: every member. L: hobli leaders and above. T: taluk leaders and above. A: admins and above. S: super admins and owners. O: owners. D: data team.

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
| Mobile number | All | Welcome; Sign in again, from inside the app | N | S05 |
| OTP | All | Mobile number | N | S05 |
| This number is not invited | All | Mobile number or OTP | N | S05 |
| Profile set-up (name, optional photo) | All | First sign-in | N | S25 |
| Set PIN (only on a phone with no screen lock; twice the same, then a tick) | All | Unlock, where there is none yet or it was forgotten; App lock; Onboarding (S25) | W | S19 |
| Why we ask for location (once on a phone, and not where every rule is Off) | All | Before the first form | W | S15 |
| Why we ask for alerts | All | Onboarding; first reminder | W | S19 |
| Unlock (it stands in place of the page, at its address, and leads to that page; the phone's own question, or the PIN of the app; after ten wrong ones, or a forgotten one, a sign-in with a code) | All | A record opened from My entries; Team tab; data team area | W; the sign-in needs network and says so | S19 |
| + Confirm that it is you (a step, not a page: the phone's own question, or the PIN of the app, before the request goes) | Whoever has the action | The sheet of a risky action | N | S19; first used in S24 |
| + Encryption not available (three messages: no cipher in the build; the phone's storage or key store does not answer, also before it is known who is signed in; earlier work was kept, Continue) | All | Start-up gate; it stands in place of every other screen, so no link leads past it | W | S06 |

## Home

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Home (profile row, Add household, second button "Add a helper" or "Add people" for leaders, own count as thanks, waiting count with the last sync, needs-attention line, the count of families that others on this phone have not sent, important announcement, reminders) | All | Tab | W | S18; profile row completed in S25; second button in S24 |
| + Add a helper (number typed or from contacts, Add, Share; own invitations below it, each with its state in words; no passcode or limit, PA-37; a sanchalaka's addition waits for a leader's approval, PA-53) | All | Home second button | N | S24 |
| Sync details (how many wait, the last sync, why they are still here, one row for each by its reference, Sync now) | All | Home waiting count | W | S18 |
| Update available or required (driven by the latest and minimum build in the check-in; its button opens the store, PA-46; when required, a dated notice, then a grace period before Add household stops, PA-34; also where the records are of a newer app, and then with no way past it) | All | Start-up gate; Home | W | S18 |

Home names the member and no family. Its line on the sending reads sending now, all sent, or how many families are not yet sent, and shows once a family is on the phone. Another line counts those that need attention, among them the ones that the server has refused five times in a row (S16). Why families are not sent is on Sync details; Home says it only where the member has to do something, and then above the counts: sign in again, also while the families go on being sent, or look at the phone's date. The start-up gate of the update says each thing once: that a newer version is there, that one is needed by a day, and that the day has come. Home keeps saying the last two (S18).

## Collection

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Where are you meeting this family? (at their home, or somewhere else; the first question, PA-39) | All | Add household | W | S07; S12 |
| Consent notice (the notice of the form's version, Kannada first, with its number; the second question only after a yes) | All | Where are you meeting this family? | W | S07; S13 |
| + Family declined: confirm the village, or choose it in the same four rows (Back leads to the notice, with nothing changed) | All | Consent notice after a No, with Next, and once with Back out of the form | W | S13 |
| Place (four rows, from the district to the village or ward, each opening its list with a search; the place of the last household stands there already) | All | Consent | W | S07; S14 |
| Household questions (sub-community as one list of large rows, optional questions last) | All | Place | W | S12 |
| Members list ("How many people in the family?", then one card per person holding that person's questions, one card open at a time, presets visible, PA-39, PA-52) | All | Household questions; Added questions | W | S12 |
| Added questions (of the household; left out while the form has none. Those about a person stand on that person's card) | All | Household questions | W | S12 |
| + Who is answering (the members of 18 or over, or every member where nobody is; the head stands chosen, PA-39) | All | Members list | W | S12 |
| Location status (a sheet: whether the phone looks, has found the household, and how near; no reading when met somewhere else; at Save it asks why there is none, where the district wants one) | All | The line under the title of a step, from Place on; Review, with Save | W | S15 |
| Review (every answer in groups, each line opening its question and leading back) | All | Who is answering | W | S12 |
| Saved (thank you, own count, reference) | All | Review | W | S12 |
| Possible duplicate | All | Household questions; Review | W | S15 |
| Resume draft (every unfinished household, the newest first, with Resume and Discard; main button Start new. The change of a saved one is resumed here, and given up on its own page) | All | Add household with a draft open | W | S13 |
| + Little space left (a bottom sheet with one button, Continue; it never stops a form) | All | Add household, from Home or Saved | W | S07 |

The pages up to Saved are one route, with Resume draft and the page for the village of a family that declined, and the form's service says which of them stands, so no link leads into the middle of a form. The header counts five steps: the meeting place and the notice are the first, the added questions stand in the third, and who is answering in the fourth.

## My entries

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| List, with four fixed state chips (a draft opens the form, a saved household its page. At the end, under a heading of their own, stand those that only the server has: reference, village, date and status, with the time at which it was asked; no page opens for them) | All | Tab; Home's line for what needs attention, narrowed to it | W; those that only the server has: L, and N until they were fetched | S18 |
| Record view (asks for an unlock first, PA-36. Change, while the server has not the household, opens Review over it and leads back; while a change is open, Go on and Give up stand there) | All | List | W: a record still on the phone shows in full; a trimmed record shows the summary the phone keeps | S18 |
| Correction request | All | Record view | N | S38 |
| Held or returned record: the same page, which says why and what to do (a held one reads "Sent, with your leader", PA-34) | All | List; Home needs-attention line for a returned one | W | S18; reasons in S38 |

## Announcements

| Screen | Roles | Reached from | Offline | Stage |
| --- | --- | --- | --- | --- |
| Inbox | All | Tab | W (cached) | S18, empty; S26 |
| Announcement or notice | All | Inbox; push tap | W (cached) | S26 |
| Compose | L and above | Inbox | N | S55 |
| Sent (what was sent, to whom, how many people; no read counts: PA-30) | L and above | Inbox | L | S55 |

## Settings, reached from the profile row on Home

| Screen | Roles | Offline | Stage |
| --- | --- | --- | --- |
| Profile | All | N to change | S25 |
| Language | All | W | S18 |
| Theme and text size | All | W | S18 |
| App lock (which unlock this phone uses; Set PIN or Change PIN where it has no screen lock) | All | W | S19 |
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
| + Member actions (Pause access, Restore, give or end a role, move, replace a leader, change a number, lost phone; undo your own addition within 30 days). One leader above the member does it alone, in one step (PA-44) | L and above | Member profile | N | S27 |
| Invite | L and above | Home second button "Add people"; Landing; taluk card | N | S24 |
| Pending invitations ("Waiting for your approval" first: Approve, Do not approve, one tap each, PA-53) | L and above | Landing | N | S24 |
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
| + Lock this owner's account, and Unlock (a note is needed to lock; PA-45) | O | Another owner's Member profile | N | S41 |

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

## What a notice opens

| Kind | Opens |
| --- | --- |
| Sync reminder | Sync details |
| Record held or returned | That record in My entries |
| Correction decided | That record in My entries |
| New form version | Inbox item |
| New phone or security alert | Inbox item |
| A helper waits for approval (leaders) | Pending invitations |
| A helper was approved or not approved (the adder) | Add a helper |
| Approval waiting | Approvals |
| Your access is paused (PA-44) | Inbox item, with no button: access is paused, your saved families are safe, please speak to your leader |
| Announcement | Inbox item |

There are no links into the app from outside it in the first release. The invitation link opens a web page with the store buttons, not the app.

## Not in the app

Reports, filters, data tables, charts, comparisons, downloads, population maps, household dots, chat, replies, groups (master plan Parts 2 and 13). The "four fixed state chips" in My entries are not filters over data: they are the four record states.
