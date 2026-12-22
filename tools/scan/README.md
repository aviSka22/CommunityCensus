# The three scans

Run by the `security-scans` job of `ci.yml` on every push; each also runs by hand.

| Command | Looks for | Fails on |
| --- | --- | --- |
| `tools/scan/secret-scan` | Secrets in the files and in the whole history (gitleaks) | Any secret; or when it misses the dummy key it makes for itself first |
| `tools/scan/dependency-scan` | Advisories against both lockfiles (osv-scanner) | A high or critical advisory, or one without a severity, that is not allowed below; a wrong or expired entry |
| `tools/scan/code-scan` | Flaws in our own code and workflows (semgrep, rules at the commit in `rules-commit`) | A finding of high severity |

`allowed-advisories.json` holds the only exceptions, each `{"id", "package", "why", "reason", "expires"}`. `why` is `no-fix` (refused as soon as a fix exists) or `needs-new-sdk` (ADR-0028, PA-51). `expires` is a date; CI fails once it has passed.

One rule is left out of the code scan, `dangerous-subprocess-use-audit`: it reports every call that starts a program with anything but a fixed text, whether or not anything is wrong. The rules on shell use and on input that reaches a command stay on, and Ruff reports every such call in the server.
