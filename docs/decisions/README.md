# Decisions

One short file per architecture decision, with its reason. The master plan stays the source of truth; these files make its key decisions quick to find and give later decisions a home.

- **Approved decision** means the master plan makes the choice. The file cites the plan section.
- **Assumption** means planning proposed it and the user has not yet confirmed it.
- New decisions made during implementation (for example the items in OQ-09) get the next number. A decision is never edited to mean something else: write a new file that replaces it and mark the old one "Replaced by ADR-NNNN".
- Keep each file under about 40 lines.

## Architecture at a glance

An invited member records a household on a phone with no network. The phone keeps the record, as final bytes with a hash, in an encrypted database, and sends it when it can. The server stores those exact bytes and a ledger entry in one transaction and returns a signed receipt; only then does the phone show the record as sent. The working register is built from the stored submissions and can be rebuilt from them. Access is by role and area, checked on the server on every request. Sensitive actions need two people. One server program, one PostgreSQL database and one worker run everything, in India. A separate analytics application joins the same server later.

## Index

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-repository-is-project-memory.md) | The repository is the project memory | Approved |
| [0002](0002-repository-layout.md) | Repository layout | Assumption |
| [0003](0003-technology-stack.md) | Technology stack | Approved |
| [0004](0004-one-server-one-database-one-worker.md) | One app, one server program, one database, one worker | Approved |
| [0005](0005-verified-signed-receipts.md) | A record is synced only on a verified, signed receipt | Approved |
| [0006](0006-submissions-and-ledger-are-never-altered.md) | Submissions as received and a hash-chained ledger; the register is rebuilt from them | Approved |
| [0007](0007-no-deletion-versions-erasure.md) | No deletion; every change adds a version; erasure by blanking | Approved |
| [0008](0008-access-by-role-and-area.md) | Access is decided by role plus area, enforced on the server | Approved |
| [0009](0009-phone-holds-only-own-records.md) | A phone stores only what its own member entered | Approved |
| [0010](0010-two-person-approvals-one-mechanism.md) | Sensitive actions need two people, through one approvals mechanism | Approved |
| [0011](0011-encrypted-phone-storage.md) | Encrypted SQLite with a start-up check; the key is not tied to a fingerprint | Approved |
| [0012](0012-no-web-console-analytics-later.md) | No web console in the first release; analytics is a separate, later application | Approved |
| [0013](0013-map-from-bundled-boundaries.md) | The map is drawn from boundary shapes stored in the app | Approved |
| [0014](0014-versioned-forms-bounded-builder.md) | Versioned forms, every version accepted, a bounded builder | Approved |
| [0015](0015-data-in-india-push-and-otp.md) | Data stays in India; push carries no family data; two OTP routes | Approved |
| [0016](0016-low-cost-phone-limits.md) | Built for low-cost phones, with written speed limits | Approved |
