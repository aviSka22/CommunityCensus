# The first deployment of an environment

**When:** once for test, then once for live. **Who:** the technical lead, with a key holder for steps 5 and 9. **Before:** the provider has passed `ops/provider-checklist.md` (D14).

What only a person can do is below. Everything else is `ops/deploy/provision`. Do test first and completely; live is the same list again with its own account, database, stores and secrets. Nothing here has been done until step 10 says so.

1. **The server.** Open the hosting account in the organisation's name and switch on two-step sign-in. Make a blank Ubuntu 26.04 LTS server in the Indian region, with your own key. Open ports 80 and 443 to everyone, and the administration port to your addresses only.
2. **The database.** Make a managed PostgreSQL 18 with PostGIS, a standby in another zone, point-in-time restore and no public address, in the same private network. Make one empty database named `census`.
3. **The storage.** In the same account, one private bucket for files, with a key pair of its own. In a second account under another sign-in, one private bucket for the copies, with object lock switched on at its making, and a key pair of its own.
4. **The name.** Point the public name (`api.` and the domain) at the server. Go on when `getent hosts <name>` on another machine gives the server's address.
5. **The secrets.** On a computer that is not the server, with a key holder:
   - `ops/tls/make-keys keys` makes the TLS key and its spare and prints two hashes. Give the hashes to the app's build (S26). The spare goes offline with the two key holders.
   - `docker run --rm --network none --entrypoint age-keygen <image> -pq=false > backup.key` makes the backup key pair. The line `# public key:` is `BACKUP_PUBLIC_KEY`. The file goes offline with the two key holders, on two media.
   - `docker run --rm --network none --user "$(id -u):$(id -g)" --volume "$PWD:/keys" --entrypoint python <image> -m app.modules.sync.keypair /keys/receipt.key` makes the pair that signs receipts. Run it again with `/keys/receipt-spare.key` for the spare. Each run prints a line with the public half and its ID: give both lines to the app's build (S09). `receipt.key` holds the value of `RECEIPT_SIGNING_KEY`. The spare goes offline with the two key holders, on two media, and never to a server.
   - Passwords, `IDENTIFIER_HASH_KEY` and `OTP_HASH_KEY`: `openssl rand -hex 32` for each.
   - Build the package from the commit to be deployed, `ops/image/build --package package.tar`, copy it to the server, and there: `sudo mkdir -p /opt/communitycensus && sudo tar -xf package.tar -C /opt/communitycensus`.
   - `sudo /opt/communitycensus/ops/deploy/provision test` (or `live`). It installs what the server needs, makes the settings files in `/etc/communitycensus/`, and stops with the names that are still missing. Fill them in with `sudoedit`. Database addresses end in `?sslmode=require` or stricter. Copy `keys/key.pem` to `/etc/communitycensus/tls/key.pem`, and then remove it and `receipt.key` from the other computer.
6. **The SMS provider.** In MSG91's console: register the sender and the text of `server/app/modules/signin/sms/texts.json` once in each language, with one variable named `code`. Put the key into `MSG91_AUTH_KEY` and the two IDs into `MSG91_TEMPLATE_KN` and `MSG91_TEMPLATE_EN`. Switch on the low-balance alert. Until then a test server runs with `OTP_PROVIDER=standin` and `OTP_STANDIN_OUTBOX_DIR=/tmp`, and `docker exec communitycensus-api-1 python -m app.modules.signin.sms.peek --mobile <number>` shows a code. Live does not start with it.
7. **The organisation's contact for alerts.** Write the name and the mailbox into the provider's alerts for "server down" and for spending. It is a person who will still be there after the developer has gone.
8. **Provision.** With the database's admin account, which is used for this one run and never kept:

   ```
   read -rs DATABASE_URL_ADMIN && export DATABASE_URL_ADMIN
   sudo --preserve-env=DATABASE_URL_ADMIN /opt/communitycensus/ops/deploy/provision test
   unset DATABASE_URL_ADMIN
   ```

   It prepares the database, gets the certificate, installs the timers, migrates, loads the state with its districts and taluks, version 1 of the form and the state's location rule, starts the API and the worker, and runs the smoke test. The last line is `provision: done`. Run it a second time without the admin account: it must say `0 changes`. From another network: `ops/smoke/run <name>`.
9. **The copy.** The nightly copy is on as soon as `OFFSITE_BUCKET` is set. Make the first one now, as root on the server:

   ```
   docker exec -e OPERATOR_ID=<your name> communitycensus-worker-1 entry ops backup nightly-copy
   ```

   Then restore it. Make an empty database `restore_check` beside the real one. The key holder brings the private key on a medium, and takes it away afterwards:

   ```
   read -rs PGPASSWORD && export PGPASSWORD
   sudo --preserve-env=PGPASSWORD /opt/communitycensus/ops/backup/restore-verify \
     <the manifest that the copy printed> /media/<medium>/backup.key postgresql://<admin>@<host>/restore_check
   unset PGPASSWORD
   ```

   Both must say `"result": "verified"`. The target is dropped by the command.

   Only then write `OFFSITE_STORE_VERIFIED=true` into `/etc/communitycensus/server.env` and run `provision` again. Until then live tells no phone that its households are in a copy, and every phone keeps their details. After a change of the store the setting is taken out, until a copy came back from the new one.
10. **Record it.** Fill in the rows FV-S03-01 to FV-S03-04 of `docs/FIELD-VERIFICATION.md`, tick `ops/access-policy.md` and put the names in `ops/secrets-inventory.md`. Two nights later look at `entry ops status`: `nightly_copy_result` is `verified` with that night's time.

**If a step stops.** Each script names what is missing or wrong and can be run again. A failed deployment puts the earlier image back; the first one has none, so both programs stay stopped. `docker compose -p communitycensus logs` shows the server's own words, which never hold a family's data.

**The form.** On live version 1 comes as withdrawn, and nobody may collect on it: its names are made up. The committee's form is a later version. Load and publish it before gate G1, by the steps in `data/reference/forms/README.md`.

**The places.** The first deployment brings the state, 31 districts and 240 taluks. The hoblis, villages and wards are a list of their own. The official one comes with the image once it is committed; load it before gate G1:

   ```
   docker exec -e OPERATOR_ID=<your name> communitycensus-worker-1 entry places load karnataka-1
   ```

Until then a test server takes the made-up list that the test builds of the app carry. Write it with `tools/synthetic/places`, copy the folder `data/reference/places` to the server, and load it from there. Live refuses it.

   ```
   docker run --rm --env-file /etc/communitycensus/server.env --env OPERATOR_ID=<your name> \
     --volume <folder>:/places:ro <image> places load synthetic-1 --folder /places
   ```

**A later release.** Unpack the new package over `/opt/communitycensus` and run `provision` again, or `ops/deploy/deploy <image>` for an image that is already there. `/etc/communitycensus/deployments.log` keeps each change.
