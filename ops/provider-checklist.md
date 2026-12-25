# What a hosting provider must offer

For choosing the host (D14) and for gate G1. No provider is named anywhere in the design ([ADR-0054](../docs/decisions/0054-one-plain-server-per-environment-and-the-handover-package.md)): one that passes every "must" line fits. Fill in one copy of the answers for each candidate, outside the repository if it holds a price or an account name. Source: master plan Parts 11, 15 and 19.

**Must**

| # | What | How to see it |
| --- | --- | --- |
| 1 | Servers, database, file store and copies are all in a region in India, and the contract says that the data stays there | The region's name on each of the four; the contract (IN-G1-02) |
| 2 | Two separate environments, test and live, that cannot reach each other's database or stores | Two projects or accounts |
| 3 | A server with Ubuntu 26.04 LTS (the one that CI proves), 2 processors, 4 GB of memory, 40 GB of disk, reached by a personal account with a key | The provider's list. The sizes are an assumption until S51 measures them |
| 4 | A managed PostgreSQL 18 with PostGIS 3.6 | The provider's list of versions and extensions |
| 5 | Its admin account may create roles and the extension, and is needed only for the preparation step; nothing else needs a superuser | `provision` passes on the test environment |
| 6 | Restore to any point in time of at least the last 7 days | The database's backup page |
| 7 | A standby in another zone that loses no committed transaction when it takes over | The provider says "synchronous". If it does not, a take-over is handled as a restore: the API and the worker stay stopped until the ledger epoch is raised (S17) |
| 8 | A private network between server and database, and no public address on the database | A connection from outside fails (FV-S03-04) |
| 9 | Encrypted disks under the server, the database and the stores | The provider's documents |
| 10 | S3-compatible object storage, private by default, with a key pair for each bucket | The file-store tests pass against it |
| 11 | A second storage account, under another sign-in than the first, whose bucket has object lock switched on when it is made (it cannot be added later at every provider) | The bucket's settings. The 90-day lock itself comes with S44. A rule that removes old copies can be limited to keys that begin with `nightly/`, because what lies under `resend/` is kept for the whole census (S17) |
| 12 | Traffic on ports 80 and 443 reaches the server itself, with nothing in between that ends TLS, because the key must be one that the team holds | `ops/smoke/run` from outside shows the held key's hash |
| 13 | A connection limit on the database above the two pools plus 5, which is 25 with the defaults, and with room for the desk process's two small pools (S58) | `ops status` says `connections_fit: true` |
| 14 | An access log of every sign-in to the console and to the database | The log's page |
| 15 | Two-step sign-in, and a personal account for each person | The console's settings |
| 16 | An alert on spending | The billing page |
| 17 | The database writes to its disk before it says that something is stored: `fsync` and `full_page_writes` are on, and nobody can turn them off (OQ-39) | `SHOW fsync; SHOW full_page_writes;` both say `on` |
| 18 | What the database writes into its own log can be kept free of rows: `log_error_verbosity = terse` and `log_parameter_max_length_on_error = 0` can be set, and statements are not logged. Otherwise a row that is refused stands in the log with its names and numbers | `SHOW log_error_verbosity; SHOW log_parameter_max_length_on_error; SHOW log_statement;` say `terse`, `0` and `none` |

**The certificate.** Test and live need a certificate from an authority that speaks ACME. Its chain must be trusted by the system store of Android 7.0, the app's floor. If it is not, its root is shipped in the app as a trust anchor (engineering default; S26). A chain that Android 7.0 does not trust would stop those phones syncing. An authority that also asks for an account key (external account binding) needs an addition to `ops/tls/renew` first.

**Asked, not required.** Does the host give a readable standby that accepts read-only queries? The desktop application reads it from S58 where it exists (OQ-38, ADR-0048).

**Answers**

| Candidate | Lines that fail | Readable standby | Checked by | Date |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
