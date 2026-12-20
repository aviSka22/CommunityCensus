# Brief for an independent reviewer (second audit of the CommunityCensus planning set)

You are one of several independent, read-only reviewers. Repository: /home/user/communitycensus (branch already checked out). It holds planning documents only; no application code exists, and none should.

## Rules
- Read only. Do not edit, create or delete any file in the repository. Do not run git commands that change anything. Never call tools whose names start with `mcp__hearthbot__`. If you start a subagent, pass model "opus" and give it these same rules.
- Write your findings to the one file named in your assignment, outside the repository (create its folder if needed).
- Judge against the documents and the owner's criteria below, not against anyone's earlier conclusions. Do not read docs/audits/2026-12-19-revalidation/RESUME.md section "Points for the lead", nor any file outside the repository other than this brief.
- Be concrete: every finding names the file and section (and line where useful), what is wrong, why it matters, and the smallest fix and where it belongs (a stage file, an architecture document, a rules file, OPEN-QUESTIONS, or a new row in docs/plan-amendments.md when a decision itself would change). Never propose changing docs/master-plan.md (its text is never rewritten).
- Severity: 1 = a saved record could be lost, a security hole, or a stage cannot be built at all; 2 = a fresh agent following the documents would build the wrong thing or get stuck (missing table/route/screen, wrong dependency, contradiction between two documents it must follow); 3 = inconsistency or gap that would cost time but not mislead; 4 = editorial.
- Mark each finding Fact (you checked it in the files) or Opinion. Say plainly what you could not check.
- Prefer a short list of real findings over a long list of style remarks.

## What the owner asked to be verified
Every master-plan requirement maps to one or more stages; every stage maps back to approved requirements; every stage has adequate acceptance criteria; every critical feature has a testing strategy; dependencies are correctly ordered; no contradictory decisions remain; no important requirement is missing; no critical stage is unnecessarily blocked; no production-readiness responsibility is missing; cross-platform, English and Kannada, offline-first and sync, data export and portability, security and authentication, UI/UX and design system, and deployment and release requirements are all covered; the documentation is complete, readable, consistent and usable as an implementation guide; and there are no hidden gaps that only appear when the whole application is considered as one integrated system.

## The documents
Start at CLAUDE.md, then docs/ROADMAP.md, docs/plan-amendments.md, docs/OPEN-QUESTIONS.md, docs/architecture/system-overview.md (index of the other architecture documents), docs/stages/README.md (the stage template), docs/decisions/README.md. The approved plan is docs/master-plan.md (its text stands except where plan-amendments.md changes it). Stage files: docs/stages/S01..S57-*.md. Rules: .claude/rules/. Other: docs/TRACEABILITY.md, docs/FIELD-VERIFICATION.md, docs/stages/after-first-release-outline.md. A checker exists: `python3 docs/audits/2026-12-19-revalidation/tools/check_stages.py` (template and roadmap conformance); its passing is not proof of quality.

## Output file format
Title line, then "Scope reviewed" (what you read in full, what you sampled), then a table: ID (your prefix + number) | Severity | Fact/Opinion | Where | Finding | Fix and its home. Then "Could not check". Then a one-paragraph overall verdict on your area. Final reply to the lead: the file path, counts by severity, and the severity 1 and 2 findings in one line each.
