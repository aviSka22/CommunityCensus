# Privacy and data (always applies)

The register will hold names, mobile numbers, sub-community (caste), location and ration card type for lakhs of families. Source: master plan Parts 2, 9, 16 and 19.

## In the repository

- No real personal data of any family or member, in any file, test, fixture, screenshot, log sample or commit message.
- No secrets: no keys, tokens, passwords, signing keys, certificates, SMS or push credentials, database addresses with credentials. Example environment files hold names only.
- Test and demonstration data is synthetic, made by the generator in `tools/synthetic/`. Synthetic mobile numbers must not be real allocated numbers.
- Do not paste real records into prompts, issues, stage files or handoff notes. Refer to records by ID only.
- The Karnataka boundary files are in `data/boundaries/`, as the user supplied them. Never edit, replace or regenerate them; follow `data/boundaries/PROVENANCE.md`. The official place lists are also supplied by the user. Do not download or generate substitutes for either. Record the source and terms of use of anything supplied when it arrives.

## In the system

- Real family data exists only on the live environment. Development and test servers never hold it.
- Logs, error reports, crash reports, audit rows and push alerts never carry names, mobile numbers, answers or record content. Use record IDs.
- Collect only the questions in the plan. No Aadhaar, card numbers, health questions, documents, or photographs of families or houses.
- A phone stores only its own member's records. Nothing exports records to files, messaging apps or another phone.
- Named data leaves the system only through the two-person request route.
- Data, backups and the file store stay in India.

## If something goes wrong

- If personal data or a secret is found in the repository, stop, tell the user at once, and do not try to hide it by rewriting history without their instruction.
- A record lost, or data seen by someone who should not see it, is severity 1: it is reported to the user the same session.
