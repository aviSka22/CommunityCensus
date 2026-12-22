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
| `tls/` | The held key, its hash, the renewal. `timers/` runs it daily |
| `env/` | Example settings: names only |
| `runbooks/` | One page for each procedure |
| `provider-checklist.md`, `access-policy.md`, `secrets-inventory.md` | What a host must offer, who may reach it, and who holds what |
