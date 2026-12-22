# ADR-0029: Builds, signing, distribution and over-the-air updates

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review. The third bullet under Decision is an owner requirement (PA-08). **Over-the-air parts replaced by [ADR-0051](0051-app-changes-go-through-the-stores.md)** (PA-46, 2026-12-22): variants, signing, distribution and the archive still stand.
- **Source:** Master plan Part 11 ("App updates"), Part 19 ("Releases") and Part 15 (what two named people hold); PA-07, PA-08
- **Related:** ADR-0015; ADR-0021; ADR-0022; ADR-0028; ADR-0031; [release-and-operations.md](../architecture/release-and-operations.md), sections 2 to 5; [security.md](../architecture/security.md), section 7; S01; S29

## Decision

- Three build variants with different application IDs: development, preview and production. The production ID is permanent once uploaded and is the owner's decision (OQ-22). A placeholder is used until then. Changed 2026-12-20 (PA-26): the pilot build is the production variant, because a pilot member must update in place to the store release with every unsent record kept, and only the same application ID allows that.
- One signing identity per platform for the whole census, so no phone ever needs an uninstall to change how it gets the app. On Android this is Play App Signing with a separate upload key.
- Distribution (owner requirement, PA-08): the stores stay the main route, and distribution does not depend on them alone. Android also has an APK by direct link, always the Play-signed universal APK. The iPhone app is prepared for unlisted distribution, with a public listing as the fallback and TestFlight for the pilot only. The limits of each route are written in release-and-operations section 4.
- One stage before the pilot build owns variants, signing, version numbers, the build archive and the update channel (PA-07). The update client, its channel and its signing certificate are compiled into every build from S01.
- Over-the-air updates carry wording and small fixes only. They are signed, staged and can be rolled back. The publish job refuses an update whose database version or byte-format version differs from the build it targets.
- Build service: Expo's build and update service, with a local build path kept working in CI.
- Changed 2026-12-22 (PA-49): CI builds by the local path; the build service is optional and no stage needs its account.
- Every released build is archived with its source maps and checksum.

## Reason

- An uninstall destroys unsent records (Part 8). An APK signed with a different key could replace the store copy only after an uninstall.
- The update channel and its certificate are compiled into each build, so the pilot build could not otherwise receive a wording fix.
- Upgrade tests need every earlier build.

## Rejected

- A self-hosted update server. It is one more service to run and secure; the plan budgets the hosted one, and the local build path prevents lock-in.
- Handing out an APK signed with the upload key or a CI key. Its signature differs from the Play copy.
- TestFlight or ad hoc installs as the main iPhone route. A TestFlight build stops working after 90 days, which would strand unsent records.
- The Apple Enterprise Program. It is for an organisation's own employees only.
- Unsigned code updates. If signed updates are not available on the service plan, code updates are switched off and wording is served from the census server (OQ-27).
- Leaving release engineering to the launch phase (the plan's order). See the second reason.

## What follows from it

- The way back from a bad build is to halt the roll-out, roll back the over-the-air update, or release a fixed build with a higher number. Stored records are never rolled back.
- An APK installed by direct link does not update by itself. The app's own version check tells the member.
- The build and update services carry code, never family data (ADR-0015).
- Signing keys are held by two named people from the moment they are created.
