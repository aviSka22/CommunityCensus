# Every secret and account, and who holds it

Names only. A value never stands in the repository. For gate G1 each holder is a named person (D6); until then the holders are the roles below. A secret that was seen by anyone who should not have it is changed the same day. S46 adds and rehearses the full rotation step for each.

**Roles standing in for names:** *key holder 1* and *key holder 2* (two people who are not on the technical team's daily work), *technical lead*, *owner*.

Each environment has its own value of every secret. "Server" is `/etc/communitycensus/` on the application server, readable by root only.

**Made now**

| Name | What it is for | Where the value lives | Two holders | How it is changed | Stage |
| --- | --- | --- | --- | --- | --- |
| The database's admin account | The one preparation of the database, and restores | The provider's console | Technical lead, owner | In the console | S02 |
| `DATABASE_URL_RELEASE` (login `census_release`) | Migrations | Server, `release.env` | Technical lead, key holder 1 | New address in the file, then `provision` with `DATABASE_URL_ADMIN`, which sets the password | S02 |
| `DATABASE_URL_APP` (login `census_app`) | The API and the worker | Server, `server.env` | Technical lead, key holder 1 | The same way | S02 |
| `IDENTIFIER_HASH_KEY` | Keyed hashes of mobile numbers and names in by-products | Server, `server.env` | Key holders 1 and 2 | Not changed on a schedule: old hashes no longer match afterwards | S01 |
| `RECEIPT_SIGNING_KEY` | Signs the receipts. Phones know the server's receipts by its public half, which is no secret | Server, `server.env` | Key holders 1 and 2 | The spare's private half goes into the file, then `provision`: every released app knows both public halves. Then a new spare is made, and reaches the phones with the next app release. The old public half stays in the app, because receipts never expire | S08 |
| The spare of the receipt key | Takes over when the first is lost, or was seen by anyone who should not have it | Private half: offline with the holders, two media in two places. Never on a server until it takes over, nor in the image, in the repository or in a CI log | Key holders 1 and 2 | As above | S08 |
| `OTP_HASH_KEY` | Hashes of the one-time codes | Server, `server.env` | Key holders 1 and 2 | A new value in the file, then `provision`. Codes sent in the five minutes before stop working | S05 |
| `MSG91_AUTH_KEY` and the MSG91 account | Sending the codes by SMS | Server, `server.env`; the provider's console | Technical lead, owner | A new key in the console, then the file, then `provision`, then remove the old key | S05 |
| `FILE_STORE_ACCESS_KEY`, `FILE_STORE_SECRET_KEY` | The file store's one bucket | Server, `server.env` | Technical lead, key holder 1 | A second key pair in the console, then the file, then `provision`, then remove the old pair | S03 |
| `OFFSITE_ACCESS_KEY`, `OFFSITE_SECRET_KEY` | The nightly copies, the instructions of `ops/sync/raise-epoch` and the pauses of the markers in the second account: writing and reading them, and listing their keys | Server, `server.env` | Technical lead, key holder 1 | The same way | S03 |
| The backup key pair | The nightly copy is encrypted to its public half, `BACKUP_PUBLIC_KEY`, which is no secret | Private half: offline with the holders, two media in two places. Never on a server, in the image, in the repository or in a CI log | Key holders 1 and 2 | A new pair for new copies. The old private half is kept as long as any copy made with it | S03 |
| The TLS key and its spare | Phones know the server by them (S26) | Key: server, `tls/key.pem`, and offline. Spare: offline only | Key holders 1 and 2 | Only by an app release that knows the next spare. Never at a certificate's renewal | S03 |
| The second storage account | Holds the copies, under another sign-in | The provider's console | Key holder 1, owner | Recovery details with the owner | S03 |

**Accounts whose loss would stop the census** (Part 15, "also backed up")

| Name | Two holders | Stage |
| --- | --- | --- |
| The domain, with its registrar's recovery details | Owner, technical lead | S03 |
| The hosting account, with its recovery details | Owner, technical lead | S03 |

**Made by later stages.** A row moves up when its stage makes it.

| Name | Stage |
| --- | --- |
| The second SMS provider's account and key | S24 |
| App signing keys, the upload key, both store accounts | S29 |
| The alert channel, the uptime check and the heartbeat addresses | S30 |
| Push credentials of both platforms | S41 |
