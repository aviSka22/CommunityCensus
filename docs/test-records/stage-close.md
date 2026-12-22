# Stage-close runs

The phone jobs (`.github/workflows/phone.yml`) run when app code changes, at stage close and nightly, not on every push (PA-48). Adding a line here is what "at stage close" means: the push that adds it starts them on the stage's finished code.

| Stage | Date | Last code commit | Phone run |
| --- | --- | --- | --- |
