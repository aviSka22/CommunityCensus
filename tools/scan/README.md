# The four scans

The first three run in the `security-scans` job of `ci.yml` on every push, the fourth in its `stack` job; each also runs by hand.

| Command | Looks for | Fails on |
| --- | --- | --- |
| `tools/scan/secret-scan` | Secrets in the files and in the whole history (gitleaks) | Any secret that is not allowed below; or when it misses the dummy key it makes for itself first, or allows it under another name or content |
| `tools/scan/dependency-scan` | Advisories against both lockfiles (osv-scanner) | A high or critical advisory, or one without a severity, that is not allowed below; a wrong or expired entry |
| `tools/scan/code-scan` | Flaws in our own code and workflows (semgrep, rules at the commit in `rules-commit`) | A finding of high severity |
| `tools/scan/image-scan <image>` | Secrets in every layer of the server's image, files deleted later included, and in its settings and history (gitleaks) | Any secret; or when it misses the dummy key it first hides in a deleted file |

`allowed-secrets.json` holds the only keys that may stand here: the published ones of `data/reference/test-only-keys/`, which are no secret (PA-49). An entry is `{"path", "sha256", "reason"}` and allows that file with that content, now and in the history. A changed file, or the same key in another file, is refused.

`allowed-advisories.json` holds the only exceptions of the second scan, each `{"id", "package", "why", "reason", "expires"}`. `why` is `no-fix` (refused as soon as a fix exists) or `needs-new-sdk` (ADR-0028, PA-51). `expires` is a date; CI fails once it has passed.

A finding of the code scan that is wrong about a line is silenced there, by the rule's name (`# nosemgrep: <rule>`), with the reason in a comment above it.

`tools/scan/log-scan <settings folder> <log>...` ends the `stack` job: it looks for the throwaway secrets of that very run in everything the job printed and the containers logged.

One rule is left out of the code scan, `dangerous-subprocess-use-audit`: it reports every call that starts a program with anything but a fixed text, whether or not anything is wrong. The rules on shell use and on input that reaches a command stay on, and Ruff reports every such call in the server.
