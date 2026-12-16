# Bowlistry production audit — 16 Dec 2026

## Fix status (updated after the code fixes)

| Finding | Status |
|---|---|
| B2 image uploads | **Fixed in code.** Uploads go to `UPLOAD_DIR`. The Docker image sets `/data/products` and you must mount a persistent volume at `/data`. The server logs a warning in production if it isn't set. |
| H1 skipped tests | **Done.** All 13 tests pass against a local test database. |
| H2 analytics consent | **Fixed.** Tag Manager loads only after "Accept analytics". The privacy page explains it and lets visitors change their choice. |
| H3 admin login | **Fixed.** 5 failed attempts lock the admin account for 30 minutes. Two-step login was later removed at the owner's request; the store has one owner account, enforced by a unique database index. |
| H4 proxy setting | **Fixed.** Configurable with `TRUST_PROXY` (default 1). |
| M1 coupon limits | **Fixed.** `maxUses` and `perUser` (default once per customer), editable in Admin → Coupons. |
| M3 inventory exposure | **Fixed.** Public APIs return available units capped at 10, and never `held`. |
| M4 wishlist | **Fixed.** Capped at 100, and the product must exist. |
| M5 admin emails | **Fixed.** Admin gets a "New paid order" email, and the late-payment email is now titled "Payment needs review". |
| M7 SEO | **Partly fixed.** `robots.txt` and a dynamic `/sitemap.xml` are added. The product-title flash is not fixed. |
| M8 Docker | **Partly fixed.** `HEALTHCHECK` is added. The Atlas IP allowlist is still yours to do. |
| B1, B3–B8, M2, M6 | **Need you.** Accounts, keys, real product data and legal details. |


Scope: server (`server/src`), client (`client/src`), config, Dockerfile, CI, the seeded Atlas database, and the running app at localhost:5173.

## Results of the checks run

| Check | Result |
|---|---|
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm run build` | Passes |
| `npm test` | 8 pass, 0 fail, **5 skipped** (see H1) |
| Browser console on /shop and product page | No errors (the old `useEffect(async…)` and 401 errors no longer appear) |
| `.env` in git | Ignored, not tracked |

## Blockers — fix before going live

**B1. Production must use one origin for the site and the API.**
`server/src/config.js:103` refuses to start in production unless `APP_ORIGIN` and `API_ORIGIN` are the same HTTPS origin. So `api.bowlistry.com` will not work. Use:
- `APP_ORIGIN=https://bowlistry.com` and `API_ORIGIN=https://bowlistry.com`
- Google OAuth client: JavaScript origin `https://bowlistry.com` (redirect `www` to the bare domain, or add it too). Redirect URI `https://bowlistry.com/api/auth/oauth/google/callback`.
- Razorpay webhook URL: `https://bowlistry.com/api/razorpay/webhook`

**B2. Uploaded product images are lost on every redeploy.**
`server/src/inventory.js:13` writes admin uploads into `client/public/products/` inside the container. Container disks reset on redeploy, and a second instance would not see the files. Use a persistent volume mounted at that path, or move uploads to Cloudinary (the validator already accepts `https://res.cloudinary.com/` URLs).

**B3. Development and production share one database.**
Your local `.env` now points at the Atlas database `bowlistry`, the same one production would use. Local testing would create real users, orders and stock changes in production data. The seed ran in development mode, so it also created the `WELCOME10` coupon (10% off, 90 days, no usage limit) in that database. Use a separate database (for example `bowlistry_dev`) locally, and delete or deliberately keep `WELCOME10` in production.

**B4. Email does not reach customers.**
`SMTP_HOST` points at `127.0.0.1` (a local mail catcher). Without real SMTP, email verification, password reset, and payment/shipping emails never arrive. Configure a real provider and SPF, DKIM and DMARC on `bowlistry.com`.

**B5. Razorpay is in test mode.**
- Switch to live keys after KYC approval: `RAZORPAY_MODE=live`, live `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`, and a new live `RAZORPAY_WEBHOOK_SECRET`.
- In the Razorpay dashboard, subscribe the webhook to `payment.captured` and `payment.failed`.
- Confirm **automatic capture** is on. The code only confirms `captured` payments (`server/src/orders.js:391`). An authorized but uncaptured payment leaves the order pending, and after 30 minutes the order is cancelled while the customer's money is still held.

**B6. Rotate every secret shared in chat, and use fresh production secrets.**
The MongoDB password, Google client secret and Razorpay secret were pasted into a chat. Rotate the MongoDB and Google ones. For production, generate new `JWT_SECRET`, `DATA_ENCRYPTION_KEY` and a new strong `ADMIN_PASSWORD`. Don't reuse local values.

**B7. Product information is placeholder text.**
Every product page shows "Supplier specification not yet verified", "Supplier warranty not yet verified" and "Depends on use and verified specifications". All products have stock 25 from the seed. MRPs show 40–50% off. Under Indian consumer and Legal Metrology rules, MRP and discount claims must be genuine, and material, warranty and country of origin must be correct. Replace with real data in the admin panel.

**B8. Legal requirements for an Indian e-commerce site are missing.**
The Consumer Protection (E-Commerce) Rules 2020 require the seller's legal name, address, GSTIN, customer-care contact, and a grievance officer's name and contact on the site. GST tax invoices are also not generated. Nothing in the code covers these.

## High

**H1. The payment and security integration tests have never run.**
5 of 13 tests are skipped because they need a test database and a running server: mock-gateway pricing and capture, CSRF and admin checks, session ownership, and webhook replay. Run them against a separate test database before launch (`TEST_DATABASE_URI`, plus the `TEST_*` variables in `server/test/http.test.js`).

**H2. Analytics loads before consent.**
`client/public/gtm-loader.js` loads Google Tag Manager for every visitor. Add a consent banner (or Google Consent Mode, default denied) and load analytics only after acceptance. Update the privacy page, which doesn't mention analytics.

**H3. Admin login has no lockout, and MFA is optional.**
`/api/auth/admin-login` (`server/src/auth.js:570`) is limited only to 15 tries per 15 minutes per IP, with no account lockout. TOTP exists but isn't required. Enable TOTP for the admin account and add a lockout like the customer login has.

**H4. Rate limits depend on the proxy setting.**
`server/src/index.js:46` sets `trust proxy` to 1. If the host sits behind two proxies (for example Cloudflare plus the platform's load balancer), every visitor appears to have the same IP. Then one person's failed logins block everyone. Set it to match the actual number of proxies on your host.

## Medium

- **M1. Coupons have no usage limits:** anyone can reuse any coupon any number of times. Add per-user and total limits if you plan to run promotions.
- **M2. No refund flow:** admin can't cancel a paid order (`server/src/admin.js:66`). Refunds and restocking are manual in the Razorpay dashboard.
- **M3. Public product API exposes inventory:** `stock` and `held` counts are returned to anyone. Return only an "in stock" or "low stock" flag.
- **M4. Wishlist is unbounded:** it accepts any id and has no size cap (`server/src/auth.js:250`).
- **M5. Admin isn't emailed about new paid orders:** only late-payment reviews notify admin, and that email's subject reads "New Bowlistry order", which is misleading.
- **M6. Email is slow:** the mail worker sends one email every 5 seconds, which is fine at low volume.
- **M7. SEO gaps:** there is no `robots.txt` or `sitemap.xml`. The product page title shows the slug ("Led ambient strip") before the data loads.
- **M8. Deployment:** the Dockerfile has no `HEALTHCHECK` (`/api/health` exists). Atlas Network Access must allow the production server's fixed IP.

## What already looks solid

- **Server-side pricing:** totals are recomputed from database prices, and stock is reserved inside a transaction.
- **Payment verification:** the Razorpay signature is checked with a timing-safe HMAC, then the payment is fetched from Razorpay and its amount and currency are matched to the order.
- **Webhook:** its HMAC is verified on the raw body, and replays are ignored.
- **Sessions:** access tokens last 15 minutes and are kept only in memory. Refresh tokens are httpOnly, rotate on use, and a reused token revokes all its sessions.
- **CSRF:** a double-submit token plus an exact origin check.
- **Input handling:** strict zod validation and Mongo operator sanitizing.
- **Passwords:** hashed with bcrypt at cost 12.
- **Logging:** cookies, auth headers and bodies are redacted.
- **Headers:** a helmet content security policy, and no `dangerouslySetInnerHTML` in the client.
- **Uploads:** checked by real file type, re-encoded with sharp, and given random file names.
