# ADR-0015: Data stays in India; push carries no family data; two OTP routes

- **Status:** Approved decision
- **Source:** Master plan Parts 9 and 11; OP4
- **Related:** ADR-0003; ADR-0029; ADR-0030; ADR-0031; ADR-0034; S03; S24; S30; S41; S44; S45; S46 (stage numbers converted 2026-12-19, PA-18)

## Decision

- Servers, backups and the file store are in India. OTP goes through an Indian provider.
- Push alerts carry a title only and no family data. Error reports are stripped of personal details.
- Changed 2026-12-19 (PA-10, ADR-0034): push reaches Android phones through Firebase and iPhones through Apple's push service directly. No push goes through a third relay. Before: the plan named Firebase alone, which does not reach iPhones as written.
- OTP is sent only to invited or member numbers, with a second route ready before the pilot.

## Reason

- The register holds names, numbers, sub-community, location and ration card type for lakhs of families.
- One SMS route failing on an onboarding day would leave hundreds of new members outside.

## What follows from it

- Real family data exists only on the live environment. Test servers never hold it.
