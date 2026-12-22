# ADR-0051: Every change to the phone app goes through the stores

- **Status:** Owner decision (PA-46), 2026-12-22. **Replaces the over-the-air parts of [ADR-0029](0029-builds-signing-distribution-and-over-the-air-updates.md)**; its variants, signing, distribution and archive parts stand.
- **Source:** The owner's decision of 2026-12-22 ("Paid OTA updates: REJECTED. We will use Play Store updates"; "I don't want any in-app updates"); master plan Part 11 ("App updates"), Part 16, Part 19
- **Related:** PA-07; PA-08; ADR-0021; ADR-0028; ADR-0038; [release-and-operations.md](../architecture/release-and-operations.md), section 5; S01; S17; S18; S29; S53

## Decision

- Code and interface wording reach a phone only inside a build from the Play Store or the App Store, or the Play-signed APK by direct link (PA-08).
- No over-the-air updates. The update client is not installed. No update channel, update certificate, publish job, publish guard, stand-in update server or update rehearsal is built. No paid update plan is taken.
- Interface wording is not served from the census server either.
- **What still changes without a new build,** because it is data and not the app: form definitions and place lists, fetched from the census server in the sync run.
- **How a member learns of a new version:** the check-in carries the minimum build, the latest build and the store links; the app shows a plain notice that opens the store. The minimum-version rule is unchanged (PA-34): it never stops a saved household from being sent.
- **The way back from a bad build:** halt the roll-out, or release a fixed build with a higher number. Stored records are never rolled back.

## Reason

- The owner's decision. One way for code to reach a phone; nothing to sign, stage or roll back beside the store.
- No service plan to pay for or to depend on.

## Rejected

- Signed over-the-air updates on a paid plan (ADR-0029). Rejected by the owner.
- Unsigned or self-hosted over-the-air updates. One more thing to run and secure.
- Serving wording from the census server. It was only a fallback for the case where the paid plan was not taken, and it adds a second source of wording on every phone.

## What follows from it

- A wording mistake or a small fix waits for a store release and for each member to update. During the pilot every fix is a new build.
- A wrong question, option or place name is still corrected from the server, as a new form version or list.
- The desktop application's own updater (S59) is a separate matter and is not changed here.
