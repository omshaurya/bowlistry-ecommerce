# Security and go-live acceptance
This project implements security controls but is not independently penetration tested or PCI/WCAG/DPDP certified. Do not deploy real payments until the acceptance checklist is complete.

## Threat model and OWASP mapping
| Threat | OWASP area | Controls and remaining concern |
|---|---|---|
| Cross-account order/address lookup | Broken access control | Owner query, RBAC and verified review guard; test all routes with two accounts |
| Credential theft/replay | Identification/authentication | bcrypt 12, dummy hash, rate limit, account lock, single owner account (database-enforced), 15m JWT, opaque rotating refresh hashes, family revocation; multi-tab refresh races may log out sessions |
| Secrets/PII | Cryptographic failures | HTTPS/HSTS, environment validation, AES-GCM mail payload, no tokens in localStorage, logging redaction; Atlas data retention/backups need operator policy |
| NoSQL injection/XSS | Injection | Strict schemas/IDs, sanitize/HPP, React escaped JSX, no unsafe HTML; audit file URLs and provider messages |
| Untrusted payment totals | Insecure design | DB-loaded inventory/prices, server discount/GST, integer paise, capture check, raw HMAC and unique event ID; reconcile late payments/refunds |
| Malformed upload | Security misconfiguration | Admin, file size/MIME/magic bytes, signed server upload/random key; advanced file bomb scanning/moderation and cloud-specific URL lock recommended |
| Vulnerable dependencies | Vulnerable components | Exact direct versions, lockfile, npm audit, weekly Dependabot and CI |
| OAuth forgery | Authentication/integrity | State, nonce, browser cookie, Google PKCE, provider JWKS claims, no silent email linking; Apple uses confidential code flow per documented parameters |
| Abuse and concurrency | Insecure design | Atomic stock transaction, order idempotency, COD max and email OTP, max open orders; SMS verification, shared rate limiter, bot protection recommended |
| Request forgery | SSRF | No server fetch of arbitrary URLs, only fixed OAuth endpoints and provider SDKs |
| Failure visibility | Logging/monitoring | Pino status-only, redacted headers, audit trail, mail failure records; add alerting and incident escalation |

## Pre-launch checklist
- [ ] Run npm ci/test/build/audit. Fix critical/high findings, review moderate findings and pin versions.
- [ ] Complete live integration tests using isolated test database, accounts and payment test credentials. No real card numbers.
- [ ] Perform third-party/manual security assessment and validate rate-limit behavior with actual proxy topology. Add shared store before multiple instances.
- [ ] Verify bearer access, refresh hash reuse, expiry, lockout, CSRF, OAuth state/nonce and role changes. The store owner signs in with username and password only (no two-step login, by owner decision), so use a long unique ADMIN_PASSWORD.
- [ ] Check Razorpay capture, webhook HMAC raw bytes, duplicate event delivery, insufficient stock, late payments, refunds, reconciliation and payment gateway compliance.
- [ ] Review SMTP domain authentication, encrypted queue payloads, bounce handling and alerts.
- [ ] Verify Atlas network allowlist, least privilege, TLS, database size, key rotation and tested encrypted backups.
- [ ] Validate real product prices, shipping serviceability, stock, GST rates and invoices, supplier safety certifications, warranty/return policy and age grading; don't market unverified health claims.
- [ ] Document legal business name, business/contact details, grievance channel, retention schedule, privacy notice, cancellation/refund policy and cookie notice. The included privacy text is a starting point, not legal advice.
- [ ] Verify DPDP notice, rights requests including correction/deletion, consent/withdrawal processes, appropriate handling of children’s data, vendor contracts and applicable commencement rules with Indian counsel. This store is intended for adult purchasers, not children’s accounts.
- [ ] Check WCAG AA contrast, screen reader navigation, focus, keyboard, zoom/reflow and reduced motion.
- [ ] Monitor failures, reconcile payments and stock daily. Keep ads paused until fulfilment is ready.

## Tests
`npm test` executes pure logic tests for secure randomness/hash, ownership, Zod validation, payment signature and webhook byte replay gate, stock and totals. Optional HTTP tests are skipped without an isolated running API and environment variables:
```bash
BOWLISTRY_TEST_URL=http://localhost:4000 BOWLISTRY_TEST_ORIGIN=http://localhost:5173 npm test
# For real ownership and refresh replay additionally provide:
# TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD, TEST_USER_B_ORDER
```
These must be verified disposable users with an order owned by B. The suite will intentionally invalidate A's refresh family. For full Mongo webhook replay testing send the same correctly signed payment.captured event and event ID from Razorpay test mode twice, assert only one event and confirmation, and assert stock remains reserved once. For race tests submit simultaneous orders for a one-unit item and confirm at most one succeeds. Unit checks are not substitutes for DB-backed integration. Automated accessibility and live provider tests are not performed without configured accounts.

## Security incidents
Pause ads and checkout if orders/payments may be unsafe. Preserve restricted logs and evidence, rotate impacted keys, revoke sessions, reconcile payment records with Razorpay, restore data only after remediation, and follow applicable notice/reporting requirements. Never paste secrets or customer PII into support requests.

To exercise the automated live webhook replay test, additionally set TEST_WEBHOOK_SECRET to the isolated test account webhook secret and TEST_DATABASE_URI to the same isolated Atlas database. The test signs an unknown-order event, sends it twice, asserts one event record, then checks changed raw bytes fail. It deletes only its uniquely named test event. Never use a live merchant database.
