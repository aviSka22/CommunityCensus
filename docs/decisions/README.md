# Decisions

One short file per architecture decision, with its reason. The master plan stays the source of truth; these files make its key decisions quick to find and give later decisions a home.

- **Approved decision** means the master plan makes the choice, or the owner gave it as an instruction (ADR-0001). The file cites its source.
- **Owner requirement** means the owner's final revalidation brief asked for it.
- **Engineering default** means planning chose it where the plan is silent; it stands until the owner overrules it.
- **Assumption** means planning proposed it and the owner has not yet confirmed it.
- New decisions made during implementation get the next number. A decision is never edited to mean something else: write a new file that replaces it and mark the old one "Replaced by ADR-NNNN". The one exception: while a record is still open to the owner's review (records 0017 to 0055, and earlier records changed by the revalidations), a correction made by a row in plan-amendments is written into it as a dated "Changed" line that cites the row, so the record and the register agree and the old wording stays visible.
- Keep each file under about 40 lines.
- The detailed designs live in [`docs/architecture/`](../architecture/system-overview.md). The records here say why each choice was made and what was rejected.

## Architecture at a glance

An invited member records a household on a phone with no network. The phone keeps the record, as final bytes with a hash, in an encrypted database, and sends it when it can. The server stores those exact bytes and a ledger entry in one transaction and returns a signed receipt; only then does the phone show the record as sent. The working register is built from the stored submissions and can be rebuilt from them. Access is by role and area, checked on the server on every request. Sensitive actions need two people. One server program, one PostgreSQL database and one worker run everything, in India. A separate, read-only Electron desktop application joins the same server later, for about 50 authorised people (ADR-0044).

## Index

Records 0017 to 0038 were written in the final revalidation of 2026-12-19. In their rows, "Owner requirement" means the owner's final revalidation brief asked for it, and "Engineering default" means it was adopted in that revalidation and is open to the owner's review. Record 0039 was written on 2026-12-21, after the owner's review, for the server-load review he asked for (PA-32). Records 0044 to 0048 were written on 2026-12-21 for the desktop application (PA-40 to PA-43) and are open to the owner's review. Records 0049 to 0052 were written on 2026-12-22 for the owner's final decisions of that day (PA-44 to PA-47). Records 0053 and 0054 were written the same day in the final sign-off review (PA-48 to PA-50). 0055 records the owner's decision of the same day, after the sign-off (PA-53). Records from 0056 are written during the build.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-repository-is-project-memory.md) | The repository is the project memory | Approved |
| [0002](0002-repository-layout.md) | Repository layout | Engineering default (was an assumption; OQ-10 closed) |
| [0003](0003-technology-stack.md) | Technology stack | Approved |
| [0004](0004-one-server-one-database-one-worker.md) | One app, one server program, one database, one worker | Approved |
| [0005](0005-verified-signed-receipts.md) | A record is synced only on a verified, signed receipt | Approved |
| [0006](0006-submissions-and-ledger-are-never-altered.md) | Submissions as received and a hash-chained ledger; the register is rebuilt from them | Approved |
| [0007](0007-no-deletion-versions-erasure.md) | No deletion; every change adds a version; erasure by blanking | Approved |
| [0008](0008-access-by-role-and-area.md) | Access is decided by role plus area, enforced on the server | Approved |
| [0009](0009-phone-holds-only-own-records.md) | A phone stores only what its own member entered | Approved |
| [0010](0010-two-person-approvals-one-mechanism.md) | Sensitive actions need two people, through one approvals mechanism | Approved |
| [0011](0011-encrypted-phone-storage.md) | Encrypted SQLite with a start-up check; the key is not tied to a fingerprint | Approved |
| [0012](0012-no-web-console-analytics-later.md) | No web console in the first release; analytics is a separate, later application | Approved; replaced by 0044 |
| [0013](0013-map-from-bundled-boundaries.md) | The map is drawn from boundary shapes stored in the app | Approved |
| [0014](0014-versioned-forms-bounded-builder.md) | Versioned forms, every version accepted, a bounded builder | Approved |
| [0015](0015-data-in-india-push-and-otp.md) | Data stays in India; push carries no family data; two OTP routes | Approved |
| [0016](0016-low-cost-phone-limits.md) | Built for low-cost phones, with written speed limits | Approved |
| [0017](0017-plan-changes-only-through-the-amendments-register.md) | The plan changes only through the amendments register | Engineering default |
| [0018](0018-verification-classes-statuses-and-release-gates.md) | Verification classes, statuses and release gates | Owner requirement |
| [0019](0019-defaults-for-open-decisions-and-stand-ins-for-inputs.md) | Defaults for open decisions and stand-ins for inputs | Owner requirement |
| [0020](0020-sync-state-machine-and-protocol.md) | The sync state machine and protocol | Engineering default |
| [0021](0021-record-bytes-hashing-identifiers-and-household-reference.md) | Record bytes, hashing, identifiers and the household reference | Engineering default |
| [0022](0022-receipt-and-marker-signing-epochs-tls-key-and-pinning.md) | Receipt and marker signing, ledger epochs, the TLS key and pinning | Engineering default |
| [0023](0023-sessions-upload-credential-and-step-up-proof.md) | Sessions, the upload credential and the step-up proof | Engineering default |
| [0024](0024-local-store-per-member-database-key-handling-and-migration-runner.md) | The local store: a database per member, key handling and the migration runner | Engineering default |
| [0025](0025-server-foundations.md) | Server foundations | Engineering default |
| [0026](0026-permission-matrix-as-data-derived-rows-and-task-bound-reads.md) | The permission matrix as data, derived rows and task-bound reads | Engineering default |
| [0027](0027-approvals-with-several-confirmers.md) | Approvals with several confirmers | Engineering default |
| [0028](0028-toolchain-versions-and-the-upgrade-rule.md) | Toolchain versions and the upgrade rule | Engineering default |
| [0029](0029-builds-signing-distribution-and-over-the-air-updates.md) | Builds, signing, distribution and over-the-air updates | Engineering default; its distribution rule is an owner requirement (PA-08); over-the-air parts replaced by 0051 |
| [0030](0030-deployment-packaging-backups-format-and-the-restore-target.md) | Deployment packaging, the backup format and the restore target | Engineering default |
| [0031](0031-observability-without-personal-data.md) | Observability without personal data | Engineering default |
| [0032](0032-phone-app-structure-navigation-state-and-language-mechanics.md) | Phone app structure, navigation, state and language mechanics | Engineering default |
| [0033](0033-design-system-values-and-component-inventory.md) | Design system values and the component inventory | Engineering default |
| [0034](0034-one-inbox-model-and-push-per-platform.md) | One inbox model and push per platform | Engineering default |
| [0035](0035-portable-export.md) | The portable export | Owner requirement; who may release a full export is an engineering default (OQ-23) |
| [0036](0036-areas-fixed-ids-aliases-place-search-and-map-drawing.md) | Areas: fixed IDs, aliases, place search and map drawing | Engineering default |
| [0037](0037-collection-flow-clarifications.md) | Collection flow clarifications | Engineering default |
| [0038](0038-roadmap-of-57-stages.md) | A roadmap of 57 stages (changed by PA-40: 70 stages and gate G4) | Engineering default |
| [0039](0039-lean-server-load.md) | Lean server load: what phones report and what the server keeps | Owner requirement (PA-32); details are engineering defaults |
| [0040](0040-household-first-sync-and-check-in-reports.md) | A household is sent first; the check-in stores a report, not an answer | Owner decision (PA-33); details are engineering defaults |
| [0041](0041-sessions-that-never-interrupt-collection.md) | Sessions that never interrupt collection | Owner decision (PA-34); details are engineering defaults |
| [0042](0042-adding-people-and-taking-access-away.md) | Easy to add, two to stop, a panel for objections | Owner decision (PA-37, PA-38); only leaders' adding and undo stand; a sanchalaka's adding is replaced by 0055, the rest by 0049 and 0050 |
| [0043](0043-the-lock-guards-saved-families-not-collecting.md) | The lock guards saved families and leaders' work, not collecting | Owner decision (PA-36); details are engineering defaults |
| [0044](0044-the-desktop-application.md) | The later application is a read-only Electron desktop application | Owner decision (PA-40); details are engineering defaults |
| [0045](0045-backend-foundations-for-the-desktop-before-collection.md) | Backend foundations for the desktop, built before collection | Owner requirement (PA-42, PA-43); details are engineering defaults |
| [0046](0046-desktop-exports-by-ledger-window.md) | Desktop exports by ledger window, pulled in chunks, checked before the watermark moves | Owner requirement (PA-41); mechanism is an engineering default |
| [0047](0047-desktop-access-grants-and-local-data.md) | Desk access by grant on top of role and area; local data tied to the server | Owner requirement (PA-41); details are engineering defaults |
| [0048](0048-desktop-workload-isolation.md) | Desktop load kept away from collection | Owner requirement (PA-41); mechanism is an engineering default |
| [0049](0049-one-administrator-manages-access-below-them.md) | One administrator manages access below them, alone | Owner decision (PA-44); details are engineering defaults |
| [0050](0050-the-owner-lock-and-owner-changes-on-the-server.md) | The owner lock, and owner changes on the server | Owner decision (PA-45); mechanism is an engineering default |
| [0051](0051-app-changes-go-through-the-stores.md) | Every change to the phone app goes through the stores | Owner decision (PA-46) |
| [0052](0052-a-file-that-will-not-open-is-set-aside.md) | A member's file that cannot be opened is set aside, and collection carries on | Owner decision (PA-47) |
| [0053](0053-the-build-runs-unattended.md) | The build runs unattended | Owner requirement (PA-48, PA-49); mechanism is an engineering default |
| [0054](0054-one-plain-server-per-environment-and-the-handover-package.md) | One plain Linux server per environment, set up by script; one handover package | Engineering default (PA-50) |
| [0055](0055-a-leader-approves-a-helper-before-they-join.md) | A leader approves a sanchalaka's helper before they join | Owner decision (PA-53); details are engineering defaults |
| [0056](0056-record-byte-format-version-1.md) | Record byte format, version 1 | Engineering default (S06); stable |
| [0057](0057-form-definition-format-version-1.md) | Form definition format, version 1 | Engineering default (S10); stable |
