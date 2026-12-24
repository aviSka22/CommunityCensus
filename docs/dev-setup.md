# Setting up a development machine

From a clean clone to a running server and app. Versions and the reasons for them: [ADR-0028](decisions/0028-toolchain-versions-and-the-upgrade-rule.md). Every command below was run in a development session on 2026-12-22 except those marked **not run there**.

## What is needed

- Node, the version in `.nvmrc`, with the npm it ships.
- [uv](https://docs.astral.sh/uv/) 0.11.32, and the Python of `server/.python-version`, installed beside it: this uv cannot fetch that version.
- A container runtime for the database, or PostgreSQL 18 with PostGIS 3.6 from the system's packages.
- For the phone app: JDK 17 and the Android SDK, or a Mac with the Xcode of ADR-0028. Expo Go cannot run this app, and nothing seen in Expo Go counts as a test.

## The server

```
cd server
uv sync --locked
../tools/dev/db-up                                  # the tests make their own databases in it
uv run pytest
env $(../tools/dev/db-prepare) uv run python -m app
curl http://127.0.0.1:8000/v1/health/ready
env $(../tools/dev/db-prepare) uv run python -m app.worker   # in a second window
```

All settings are named in `ops/env/development.env.example` and declared in `server/app/core/config/settings.py`. The server says which setting is missing and stops. `API_DOCS_ENABLED=true` shows the routes at `/v1/docs`.

`db-up` starts an empty database server that holds synthetic data only. `db-up --fresh` throws it away and starts again. `db-prepare` makes the tables in it, by the two steps of a real host: `python -m migrations bootstrap` with the admin account, then `python -m migrations` with the release login. It prints the settings for the server, whose own login can do neither. The keys among them are new each time, `RECEIPT_SIGNING_KEY` too, which signs the receipts. A phone app knows only the key it was built with, so keep one pair for as long as that build is in use:

```
tools/keys/receipt-keypair /tmp/receipt.key > /tmp/receipt-public.json   # the public half and its ID
echo "RECEIPT_SIGNING_KEY=$(cat /tmp/receipt.key)" >> /tmp/settings   # after db-prepare > /tmp/settings
```

`tools/datadict/check` compares [data-dictionary](data-dictionary.md) with the tables.

## The app

```
cd apps/mobile
npm ci
npm test
```

To run it on a phone or an emulator (**not run there**: that machine has no Android SDK and no Mac):

```
npx expo run:android          # or: npx expo run:ios
npm start
```

To sign in on a development build, start the server and enter a synthetic member. On an emulator the address is `http://10.0.2.2:8000`:

```
tools/dev/db-prepare > /tmp/settings
(set -a; . /tmp/settings; cd server; uv run python -m app)
(set -a; . /tmp/settings; OPERATOR_ID=me tools/people/add-member --mobile 0912345678 --name 'Synthetika Udaharane' --language kn)
export RECEIPT_PUBLIC_KEYS="[$(cat /tmp/receipt-public.json)]"   # without it nothing is ever marked sent
API_BASE_URL=http://10.0.2.2:8000 npx expo run:android       # in apps/mobile
(set -a; . /tmp/settings; tools/ops/otp-peek --mobile 0912345678)
```

The variant comes from `APP_VARIANT`: `development` (the default), `preview` or `production`. The folders `android/` and `ios/` are made by Expo from `app.config.ts` and are never edited or committed.

## After a change to a route

```
tools/openapi/write-snapshot                        # server/openapi/v1.json, from the code
(cd apps/mobile && npm run types:write)             # the app's types, from the snapshot
```

Commit both. CI refuses a stale one and any change that breaks a released route.

## After a change to storage or sync

The app's own store and sync engine are tried on this machine against the real server in containers, while the network, the server or the phone fails. This needs a container runtime and `npm ci` in `apps/mobile`:

```
tools/fault-injection/run                                   # all of it, on a stack of its own
```

To work on one case, keep a stack up:

```
FAULT_SWITCHES_ENABLED=true ops/compose/stack up
tools/fault-injection/run --here tools/fault-injection/suite/receipts.test.ts
ops/compose/stack down
```

To see a phone let go of a household's details, a test server has to say that it is in an off-site copy. `SECURED_STANDIN_ENABLED=true tools/ops/standin-marker --up-to <ledger number>` says so without a copy, with the server's other settings beside it; the phone does it seven days of the server's time later.

A kill test prints its seed; `KILL_SEED=<number>` before the command makes the same kills again. A walk that fails names its own, and `WALK_SEED=<number>` takes that one walk. `tools/fixtures/replay` asks today's server what the app of every earlier phase asked.

With an emulator or a phone on `adb` and a test build on it, the same is tried through the app itself. The app has to be built with `API_BASE_URL=https://localhost:8443` and with the authority and the receipt key that the first command makes; `tools/phone/job-server` says how (**not run there**):

```
tools/phone/job-server authority out/server
tools/phone/sync-flows org.example.communitycensus.preview out/server out/android/sync
```

## Test people

```
tools/synthetic/generate --seed 7 --count 100 > /tmp/households.jsonl
```

The generator is the only source of test names and numbers.

## All checks

The commands CI runs are in `.claude/rules/tests-ci.md`, "Commands".
