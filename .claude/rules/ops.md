---
paths:
  - "ops/**/*"
---

# Operations

Source: master plan Parts 11, 12, 15, 19 and 20.

## Environments

- Development, a test copy that mirrors live, and live. All hosting in India. Real family data only on live.
- No credential in the repository or in CI logs. Keys live in the host's secret store.
- The release database login is used only for migrations.

## Backups

- Five layers: standby database; continuous backup; a nightly encrypted copy in a separate account, write-once for 90 days; a monthly offline encrypted copy whose key is held by someone else; the phones.
- Targets: lose no more than 5 minutes of data; be running again within 4 hours.
- A backup counts only after its checksum is verified. The "secured up to" number is published only after that.
- The standby database and the off-site copy are never cost-cutting targets.
- After any restore, the erasure list is applied again before the system reopens.

## The restore drill

- Monthly: restore last night's off-site copy to a fresh test server; compare household count, last ledger number and its hash with live; verify the whole ledger chain; put the time and result on the status card.
- A failed drill is an incident the same day.

## Releases

- Order: internal testers, the pilot group, a share of members, everyone. One planned release a week at most, never on the busiest collection day.
- Every release has a tested way back. A phone's stored records are never part of what is rolled back.
- Old app versions keep uploading for the whole census. A minimum version applies to new collection only.
- Over-the-air updates are for wording and small fixes, go to a pilot group first, and never change the phone database's structure without the full upgrade tests.

## Named data

- A named extract is produced only by the one standard script, only for an approved request, for one district at most, with the requester's name and request number on every row, and a 72-hour link. No request, no extract, whatever the rank.
- An audit search is run only on an owner's written request.

## Procedures

- One page each, stating the trigger, the first fifteen minutes, the steps, who decides, who is told, and how recovery is confirmed.

## Conventions added during implementation

None yet.
