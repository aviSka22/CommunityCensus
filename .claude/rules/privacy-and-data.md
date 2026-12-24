# Privacy and data (always applies)

The register will hold names, mobile numbers, sub-community (caste), location and ration card type for lakhs of families. Source: master plan Parts 2, 9, 16 and 19.

## In the repository

- No real personal data of any family or member, in any file, test, fixture, screenshot, log sample or commit message.
- No secrets: no keys, tokens, passwords, signing keys, certificates, SMS or push credentials, database addresses with credentials. Example environment files hold names only.
- Test and demonstration data is synthetic, made by the generator in `tools/synthetic/`. Synthetic mobile numbers must not be real allocated numbers.
- Do not paste real records into prompts, issues, stage files or handoff notes. Refer to records by ID only.
- The Karnataka boundary files are in `data/boundaries/`, as the user supplied them. Never edit, replace or regenerate them; follow `data/boundaries/PROVENANCE.md`. The official place lists are also supplied by the user. Do not download or generate substitutes for either. Record the source and terms of use of anything supplied when it arrives.

## In the system

- Real family data exists only on the live environment and, from gate G4, in the encrypted desk datasets on bound computers and the files saved out of them (ADR-0047). Development and test servers never hold it. A restore of live data goes only to a restore target inside the live account, destroyed after the run.
- Logs, error reports, diagnostics, audit rows and push alerts never carry names, mobile numbers, answers or record content. Use record IDs. No personal data in any URL. A CI check seeds marked synthetic values and fails the build if one appears in any of these.
- Reasons are chosen from coded lists. A free-text note is kept only with its workflow row.
- **Already counted** (S15): a member may ask about anybody's mobile number. The answer is yes or no, a taluk and a date, and nothing that leads to a family or to who collected it. The number stands in the body of the question alone.
- Collect only the questions in the plan. No Aadhaar, card numbers, health questions, documents, or photographs of families or houses.
- A phone stores only its own member's records. Nothing on a phone exports records to files, messaging apps or another phone.
- In the first release, named data leaves the system only through the two-person request route. From gate G4 it also leaves by desk export, under a desk export right confirmed by a second owner (PA-41, ADR-0047). A full export leaves backup custody only on two owners' approval.
- Data, backups and the file store stay in India.

## If something goes wrong

- If personal data or a secret is found in the repository, stop that work and tell the user at once. In an unattended build (PA-48): remove it in a new commit, treat a secret as leaked (stop using it, note that it must be replaced), and write it under "Waiting for the owner" in PROGRESS without repeating the value. Do not try to hide it by rewriting history without the user's instruction.
- A record lost, or data seen by someone who should not see it, is severity 1: it is reported to the user the same session (in an unattended build, in PROGRESS under "Open defects" and "Waiting for the owner").
