# ADR-0022: Receipt and marker signing, ledger epochs, the TLS key and pinning

- **Status:** Engineering default adopted in the final revalidation, 2026-12-19; open to the owner's review
- **Source:** Master plan Part 8 ("What counts as a successful sync", "When the phone may let go of a record") and Part 9 ("Connection"); settles part of OQ-09
- **Related:** PA-25; ADR-0005; ADR-0020; ADR-0029; ADR-0030; [security.md](../architecture/security.md), section 7; [sync-protocol.md](../architecture/sync-protocol.md), sections 4, 5 and 10; S03; S08; S17; S26

## Decision

- Receipts are signed with Ed25519 over their fields joined in a fixed order, and each names its key.
- Every build carries two public keys: the current one and an offline spare. Old keys stay trusted and receipts never expire, so every released build can verify for the whole census. Each environment has its own keys.
- The ledger has an epoch, carried by receipts and markers. A restore that loses recent entries raises the epoch and names a floor; phones then send again what they hold above the floor. Changed 2026-12-20 (PA-25): entries at or below the floor survive the restore unchanged, so the phone keeps the floor of every resend instruction, accepts an older-epoch receipt at or below it, and lets a marker of the new epoch secure such records. Changed 2026-12-21 (PA-25, third audit): the check-in sends every instruction newer than the phone's epoch, oldest first, and the phone's epoch rises only through them, so no restore's floor is skipped; the floor is the head the restore left, from the restore's own record, and the raise is the first ledger write after the restore; every instruction is kept outside the database, so no epoch is used twice; and no record is trimmed unless the same check-in's signed `held` list confirms the server holds that revision. Changed 2026-12-24 (PA-64): the head that the restore left is only the highest that a floor can be. It is lower after a restore that removed an epoch with a lower floor, and 0 where entries were lost without anybody noticing, so that whatever a phone still believes is in the ledger (sync-protocol, section 5).
- The secured marker is signed with the receipt key. Its number is the highest ledger number inside the same snapshot as the nightly off-site copy, read from the manifest stored with that copy. It is published only after the stored object is read back and its checksum matches.
- TLS ends on a key the team holds. Renewals reuse that key. A spare key pair is made at the start and held offline by the two key holders.
- The app pins two public-key hashes, the live key and the spare, for the API host only. They are set by a build plugin in the Android network security configuration and the iPhone pinned-domains setting. The file store, the push services and the update service are not pinned.
- Changed 2026-12-22 (PA-46): there is no update service to pin or leave unpinned; see [ADR-0051](0051-app-changes-go-through-the-stores.md).

## Reason

- A phone removes a record's details on the strength of the marker. A loosely timed or unsigned "secured up to N" could cover records the backup does not hold.
- A public-key signature is checked by the phone with nothing secret inside the app.
- A host that changes its TLS key at renewal would lock every pinned phone out.

## Rejected

- HMAC for receipts. The phone would need the secret to check one, so anyone who opened the app could forge receipts.
- Taking the marker's number from the live ledger when the backup finishes. Entries written after the snapshot would be marked secured without being in the copy.
- Expiring old receipt keys. A phone offline for weeks could not verify a valid receipt.
- A runtime pinning library. It is one more native library to keep working, when both platforms offer the setting in the build.
- Pinning certificates, or pinning every host. A routine renewal or a third party's change would lock phones out.

## What follows from it

- The signed texts and the rule for key IDs stand in [data/reference/receipt/README.md](../../data/reference/receipt/README.md): the receipt as built by S08, and beside it the secured marker, the resend instruction and the held list of S17, each with right and wrong examples that the server and the phone both check themselves against. None ever changes: a later text gets another first line.
- As built by S17, a marker also needs that every entry and every record was read out of the copy's own file and found right, that the ledger still has the copy's last entry, that no loss has stopped the markers, and that no restore check has failed without a later one that passed, of the same copy or of a newer one (sync-protocol section 10). Until then phones are not told the earlier markers either, and no held list is signed for them, so that they trim nothing (PA-67). An older copy never takes the place of a newer one that does not pass.
- `RECEIPT_SIGNING_KEY` holds the seed of the current key, 32 bytes in base64. No server starts without it, and live refuses a key whose private half is published. `tools/keys/receipt-keypair` makes a pair, also from inside the image (`ops/runbooks/first-deploy.md`).
- Until the nightly copy runs against real storage, the marker stays at zero and phones trim nothing. A stand-in marker exists only in development and test builds, and CI checks that a release build cannot use it.
- After repeated pin failures with a working network, the app shows a local "update the app" screen.
- Key names, holders and rotation steps are in `ops/secrets-inventory.md`. The repository holds names only.
