# ADR-0019: Defaults for open decisions and stand-ins for inputs

- **Status:** Owner requirement (final revalidation brief, 2026-12-19)
- **Source:** PA-02; master plan "Decisions that need your approval" (D1 to D17); Parts 17 and 21 (what people must supply)
- **Related:** ADR-0017; ADR-0018; ADR-0025; `docs/OPEN-QUESTIONS.md`; [ROADMAP.md](../ROADMAP.md)

## Decision

- A plan decision that carries a recommendation is adopted as the default. It stays changeable until the stage that uses it starts.
- A question that technical research and established practice can settle is settled now, with a documented default.
- Accounts, hosting, legal review, credentials, lists and wording are inputs. Each has a documented stand-in, and none blocks a stage.
- Only the decisions in Part A of `docs/OPEN-QUESTIONS.md` wait for the owner. BLOCKED is used for nothing else.
- The owner gives one instruction to start. No approval is asked between stages.
- Each stand-in is proven in CI. The real step is a written runbook, run when the account or credential exists, and is an [X] row for its gate (ADR-0018).

## Reason

- The brief: these prerequisites "are considered planned and will be arranged separately", and only genuine product decisions should need the owner.
- The earlier set marked five stages BLOCKED and gated all work on D1 and D16, which are matters between people, not engineering.
- A written default can be overruled. A question left open stops an unattended session.

## Rejected

- Waiting for each of D1 to D17 before the stage that uses it (the plan as written). Engineering would stop on matters that are not engineering.
- Proposing a value in each stage and asking the owner to confirm it (the earlier handling of OQ-08). That is an approval gate at nearly every stage.
- Splitting each blocked stage into an engineering half and a people's half (suggested by the audits). The [X] and [F] classes and three gates do the same with fewer stages.

## What follows from it

- Stand-ins named in the documents: the local production-like stack for hosting; a stand-in OTP route on development and test only; a CI signing key; a placeholder name, application ID and palette; a synthetic place list below taluk; form version 1 with placeholder sub-community names; Kannada written in a session and marked "awaiting review".
- No stand-in may reach live. The live server refuses to start with a development-only option set, and CI tests that.
- Adjustable numbers are defaults in one configuration table, reviewed at each release gate (ADR-0025).
- The owner can overrule any default. The change is recorded in `docs/OPEN-QUESTIONS.md` and in the amendments register.
