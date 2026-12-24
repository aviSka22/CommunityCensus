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
- After any restore of a primary, the API and the worker stay stopped; the restore is recorded (`ops/sync/record-restore`, or S44's restore commands); grants, function owners and triggers are checked against a database migrated from empty and the chain is verified (PA-51); then the ledger epoch is raised, with the floor from that record or a lower one, and then the command says why (sync-protocol sections 5 and 10); its reason is `loss_found_late`, whatever was restored, if the markers were paused before (`ops status` says so), or if the server had lost entries without anybody noticing and took records since (S17); when it refuses because of receipts since the restore, nothing is restored again, which would lose them: a copy of the server as it is (`ops/compose/one-off --while-stopped ops backup nightly-copy`) is recorded instead; then the erasure list is applied again, the committed places, forms and location rules are loaded again, because phones may have newer ones than the copy (S17), reconciliation runs and the smoke test passes, and only then does the system reopen.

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

- **The whole package in one command** (S03): `tools/checks/stack-tests` builds the image, starts the stack, deploys, copies, restores, sets up a blank server and scans; `--keep` leaves the stack running. By hand: `ops/compose/stack up [image]`, `down`, and `run <command>` with its environment. Its settings and throwaway secrets lie in `~/.cache/communitycensus-stack/`, never in the repository folder.
- **On a server** (S03): `ops/deploy/provision test|live` from a package of `ops/image/build --package`; `ops/deploy/deploy <image>` for a release; `ops/smoke/run <name>` from anywhere.
- **Commands of the technical team** (S03): `docker exec -e OPERATOR_ID=<name> <worker> entry ops status | backup nightly-copy | settings check`; `ops/backup/restore-verify <manifest> <private key file> <target>`. A new one is a function in `server/app/core/ops/cli.py`; each use is an audit entry, the result goes to standard output and the log to standard error.
- **A manifest exists only for a copy that was read back** (S03). A step of a run fails through `with step("name"):`, which turns every error into a step and a code; the text of an error, which can hold an address or a row, goes nowhere.
- **A password never stands on a command line** (S03): a program of PostgreSQL gets its address from `postgres_environment()`.
- **The copy holds every schema that a `census_` role owns** (S03), and only PostGIS among the extensions. A new extension must be added to `pg_dump`'s options in `backup.py` and to the bootstrap step.
- **A database's admin is no superuser on a host** (S03): what needs one more right is granted in `migrations/bootstrap/`, and `tests/recovery/test_hosted_admin.py` proves the whole way without a superuser.
- **A new timer** (S03) is a `.service` and a `.timer` in `ops/timers/`; `provision` installs whatever stands there.
- **A copy is compared with itself** (S17): `server/app/core/ops/compare.py` reads the finished file to its end before it is encrypted, and compares the ledger and the records in it. A file that cannot be read is no copy. A wrong record does not fail the copy, which is still far better than none; it ends the markers until a copy is whole again. So does a restore check that failed, until one passes, of the same copy or of a newer one: only that check proves that the key of the holders opens the copies, and an older copy can be from before the fault (`server/app/modules/sync/restore_checks.py`).
- **Whose word a marker is** (S17): live publishes one only while `OFFSITE_STORE_VERIFIED` is true. A person writes that after a copy came back from this very store (`ops/runbooks/first-deploy.md`, step 9), and takes it out when the store changes. Everywhere else a marker says `standin`, which no released app accepts, and live does not start with `SECURED_STANDIN_ENABLED`.
- **A command beside a stopped server** (S17): `ops/compose/one-off [--while-stopped] <words>` runs it in a container of its own, from the image that was last in service. `ops/sync/record-restore`, `ops/sync/raise-epoch`, `ops/reconcile/run` and `ops/reconcile/show` are such commands; the first two refuse while the API or the worker runs.
- **`resend/` in the off-site store never expires** (S17): each object there is an epoch that phones may have heard of, or one in which the markers were paused (`paused-<epoch>.json`), and without them no epoch can be raised. A rule that removes old copies names `nightly/` alone, and whoever moves the copies to another store takes `resend/` along.
