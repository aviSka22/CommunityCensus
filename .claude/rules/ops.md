---
paths:
  - "ops/**/*"
  - "docs/architecture/release-and-operations.md"
  - "docs/architecture/data-export.md"
---

# Operations

The design is `docs/architecture/release-and-operations.md`. Source: master plan Parts 11, 12, 15, 19 and 20.

## Honesty

- Nothing is deployed, uploaded to a store, provisioned or restored on a hosted system until a person records that it was, in `docs/FIELD-VERIFICATION.md`. Scripts and runbooks proven against the local stack are not a deployment.
- Where a credential is needed, use a named placeholder. Never invent a credential.

## Environments

- Development, a test copy that mirrors live, and live. All hosting in India. Real family data only on live.
- No credential in the repository or in CI logs. Names only, in `ops/env/` and `ops/secrets-inventory.md`; values in the host's and CI's secret stores.
- The server is one container image, run as the API, the worker and the migration job. No orchestrator. On test and live, a live compose file (`ops/compose/live.yaml`) runs it on a plain Linux server set up by `ops/deploy/provision`, with no database and no store in it; a second compose file, with both, is for local work and CI (PA-50, ADR-0054).
- The release database login is used only for migrations.
- Technical-team access: named personal accounts, two-step sign-in on every provider, database access only through a logged route.

## Backups

- Five layers: standby database; continuous backup; a nightly encrypted logical dump in a separate account, write-once for 90 days from S44 (before it, verified by read-back each night; release-and-operations section 7); a monthly offline encrypted copy whose key is held by someone else; the phones.
- Targets: lose no more than 5 minutes of data; be running again within 4 hours.
- The nightly copy is dumped from an exported snapshot. Its manifest holds the highest ledger number in that snapshot. The secured marker is published only from the manifest, after the stored copy is read back and its checksum matches.
- The standby database and the off-site copy are never cost-cutting targets.
- After any restore of a primary, the API and the worker stay stopped; the restore is recorded (`ops/sync/record-restore`, or S44's restore commands); grants, function owners and triggers are checked against a database migrated from empty and the chain is verified (PA-51); then the ledger epoch is raised, with the floor from that record (sync-protocol section 10); then the erasure list is applied again, reconciliation runs and the smoke test passes, and only then does the system reopen.

## The restore drill

- Weekly, automatic: restore and verify. Monthly, in full: restore last night's off-site copy to a restore target; compare household count, last ledger number and its hash with live; verify the whole ledger chain; apply the erasure list; put the time and result on the status card.
- A restore target is a short-lived, isolated database inside the live account, unreachable by test builds, destroyed after the run with the destruction logged. Live data is never restored to a test server.
- A failed drill is an incident the same day.

## Releases

- Order: internal testers, the pilot group, a share of members, everyone. One planned release a week at most, never on the busiest collection day.
- One signing identity per platform for the whole census. A directly handed-out APK is the Play-signed one.
- The way back is: halt the roll-out, or release a fixed build with a higher number. A phone's stored records are never part of what is rolled back.
- Old app versions keep uploading for the whole census. A minimum version applies to new collection only.
- No over-the-air updates. App code and wording change only through a new build (PA-46).
- Every released build is archived with its source maps and checksum.

## Named data and exports

- A named extract is produced only by the one standard script, only for an approved request, for one district at most, with the requester's name and request number on every row. No request, no extract, whatever the rank.
- The portable export is a script, never a screen or a route. It is written only into backup custody unless two owners have approved a release.
- An audit search is run only on an owner's written request.

## Procedures

- One page each in `ops/runbooks/`, stating the trigger, the first fifteen minutes, the steps, who decides, who is told, and how recovery is confirmed.

## Conventions added during implementation

None yet.
