# The keys of the kept test builds

One receipt key pair and one certificate authority, committed with their private halves on purpose (PA-49; S09, activity 12). They are published test vectors, not real keys: anyone can sign with them, and nothing may trust them but a test build.

A test build that is kept (`phase-1` and every later one) trusts exactly these two, so that it can still talk to a test server that is started in a later run. Every other build and stack gets keys made for that one time.

| File | What it is |
| --- | --- |
| `receipt.key` | The private half that signs the receipts: the value of the test server's `RECEIPT_SIGNING_KEY` |
| `receipt-public.json` | Its key ID and public half. A build takes it in a list: `RECEIPT_PUBLIC_KEYS="[$(cat receipt-public.json)]"` |
| `authority.pem` | The certificate authority, for the build's `TEST_AUTHORITY`. Valid until December 2046 |
| `authority-key.pem` | Its private half (EC P-256), which signs the certificate of the test server of a run |

- `tools/phone/phase-build` makes a build that is kept. `tools/phone/job-server authority <folder> kept` starts a server from these keys instead of new ones, and `tools/phone/kept-build` tries the one with the other.
- Live does not start with this receipt key: its public half is in `data/reference/receipt/test-public-keys.json`, by way of `tools/keys/published.py`. No production build trusts either key: `apps/mobile/app.config.ts` refuses to make one that is given them, and S29's release checks fail one that does.
- The files never change: a kept build could not be used with other keys. `tools/scan/allowed-secrets.json` allows the two private halves by their path and SHA-256, and the secret scan fails when one of them changes or stands anywhere else.
