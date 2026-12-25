# Operations

The design is `docs/architecture/release-and-operations.md`. No environment exists until a person records one in `docs/FIELD-VERIFICATION.md`.

| Here | What it is |
| --- | --- |
| `image/` | The one image: `build` makes it, `build --package` makes the file that a server gets |
| `compose/live.yaml` | The API, the worker and the migration on a server |
| `compose/compose.yaml`, `compose/stack` | The same with a database and a store, on one machine, for local work and CI |
| `deploy/provision` | A blank server to a running system. `deploy/deploy` is its last step, and each later release |
| `smoke/run` | Is a server well, seen from outside |
| `backup/restore-verify` | Prove that a nightly copy can be restored |
| `sync/record-restore`, `sync/raise-epoch` | After a restore of the server's own database, with the API and the worker stopped: write down where its ledger ends, then make every phone send again what the restore lost |
| `reconcile/show`, `reconcile/run` | What the nightly comparison of records, receipts, ledger and phones found, and the same comparison now |
| `compose/one-off` | What the four above are made of: one command of the image in a container of its own |
| `tls/` | The held key, its hash, the renewal. `timers/` runs it daily |
| `env/` | Example settings: names only |
| `runbooks/` | One page for each procedure |
| `provider-checklist.md`, `access-policy.md`, `secrets-inventory.md` | What a host must offer, who may reach it, and who holds what |
