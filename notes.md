# Bowlistry engineering notes
**Owner:** Mohak Purwar · **Architecture:** MERN monorepo · **Domain:** bowlistry.com
**Brand:** approachable premium multi-category shop, not a single-product shop. Logo is a shopping bag with a stylized B. Primary plum #38245B, mango #FFBB45, ivory #FFF9EE, with readable dark/light palettes. System sans-serif typography avoids a remote font dependency. The logo and cover are included in client/public.

## 1. Technology choices
| Technology | Why it is used | Where to study in source |
|---|---|---|
| React | Component-based UI, hooks, reusable product cards and forms | client/src/main.jsx |
| Vite | Fast dev reload, bundling, static assets, dev API proxy | client/vite.config.js |
| React Router | Product/category/checkout/account/admin navigation and browser history | main.jsx Routes |
| Tailwind CSS | Utility styling plus custom brand tokens, responsive design | tailwind.config.js, styles.css |
| Framer Motion | Cart drawer, transitions, badges, reduced-motion support | motion, AnimatePresence, MotionConfig |
| GSAP & ScrollTrigger | Scroll reveals, hero parallax, cart fly animation | Home, fly |
| Zustand | Cart, wishlist, theme and separate in-memory auth session | store.js, api.js |
| Node.js | Async JavaScript server and IO | server/src/index.js |
| Express | REST API, routing, middleware, error handling | index.js and router modules |
| MongoDB Atlas | Managed document database; replica-set transactions, indexes, cloud operations | models.js |
| Mongoose | Schemas, indexes, validators, transaction/session APIs | models.js, orders.js |
| Zod | Strict external-input schema validation, field allowlists | validate.js |
| bcryptjs | Password hashes with cost 12; pure JS avoids native deployment friction | auth.js |
| jsonwebtoken + jose | Short-lived first-party JWT; external ID token claims and provider JWKS validation | security.js, auth.js |
| crypto | Random tokens, SHA-256 hashes, HMAC signatures, constant-time comparison, AES-GCM | core.js, security.js |
| Helmet/CORS/CSRF/HPP | Harden browser resource loading and prevent common cross-origin and parameter attacks | index.js, security.js |
| express-rate-limit | Burst limits on API/credentials/coupons/COD | index.js, auth.js, orders.js |
| express-mongo-sanitize | Removes unsafe Mongo operators from incoming object keys; strict Zod also rejects unexpected structure | index.js |
| Razorpay | Hosted checkout, server-side INR order creation, captured-payment verification | orders.js, Checkout |
| Nodemailer | SMTP transactional email through provider of choice | mail.js |
| Mongo-backed worker | Durable email retries with lease, exponential delay, failed records and checkout expiry | mail.js, orders.js |
| Cloudinary + multer + file-type | Admin-only server-signed media uploads with size/MIME/magic-byte checks | admin.js |
| Pino | Structured log with request/response metadata and redaction | index.js |
| Node test runner | Pure security/business logic tests and optional live endpoint tests | server/test |
| GitHub Actions + Dependabot | Repeatable build, audit CI and weekly dependency updates | .github |
| Docker | Reproducible build/runtime artefact | Dockerfile |

## 2. System architecture and request lifecycle
```mermaid
flowchart TD
 Browser["React / Vite storefront"] --> Proxy["HTTPS / custom domain"]
 Proxy --> API["Express API and static bundle"]
 API --> Auth["Authentication and RBAC"]
 API --> Catalog["Catalog and orders"]
 API --> Admin["Admin operations"]
 Auth --> DB[("MongoDB Atlas")]
 Catalog --> DB
 Admin --> DB
 Catalog --> Pay["Razorpay checkout"]
 Pay --> Webhook["Signed raw webhook"]
 Webhook --> Catalog
 Admin --> Media["Cloudinary"]
 Auth --> Queue["Persistent mail queue"]
 Catalog --> Queue
 Queue --> SMTP["SMTP provider"]
```
In development, Vite serves the browser and proxies /api to Express. In production, Express serves client/dist and the API on the same origin. API requests enter global rate limiting and security middleware, then a schema-specific router, auth/RBAC where necessary, a transaction or query, and a JSON response. Errors are centralized. Webhooks are registered ahead of JSON parsing so HMAC signs the exact incoming bytes.

### Logical data model
| Collection | Important fields and invariant |
|---|---|
| users | unique normalized email; provider subject; selected-hidden password; role (one admin, unique index single_owner), addresses, wishlist |
| refreshes | unique SHA-256 token hash; family, user, used/revoked, TTL expiry |
| tokens | unique hash, purpose, user and TTL; consumed atomically |
| oauths | hashed state, browser-bound hash, nonce, PKCE verifier, expiry |
| products | slug unique, images, price/MRP in paise, material/care, stock, active; text index |
| reviews | unique (product,user); only delivered-order purchasers |
| orders | snapshots of lines, GST, fees, address, status, payment IDs, idempotency key; unique gateway IDs |
| coupons | unique code, percent, cap, minimum basket, expiry |
| codproofs / codcounters | expiring hashed email code, attempt ceiling and atomic open-order counter |
| mails | unique message key, encrypted template data, lease, next attempt, failure code |
| events | unique verified gateway event ID for replay protection |
| audits | actor ID, action, target and timestamp, no raw customer PII |
Indexes should initialize before traffic starts. TTL indexes are background cleanup, not a substitute for explicit expiry checks.

### Customer checkout sequence
```mermaid
sequenceDiagram
 participant C as Customer
 participant API as Express
 participant DB as MongoDB
 participant R as Razorpay
 participant W as Mail worker
 C->>API: Quote product IDs and quantities
 API->>DB: Read active products and coupon
 API-->>C: Server-calculated quote
 C->>API: Address, method, idempotency key
 API->>DB: Transaction: reserve stock, create order
 API->>R: Create INR order (online)
 R-->>API: Provider order ID
 API-->>C: Order ID and public checkout key
 C->>R: Hosted checkout
 R->>API: Signed capture webhook
 API->>DB: Verify exact total, deduplicate, confirm
 API->>DB: Enqueue confirmations
 W->>DB: Claim pending email
 W-->>C: Send confirmation via SMTP
```
Online checkout reserves stock for 30 minutes. The worker restores cancelled/expired reservations atomically in the same transaction as status update. A late captured payment is flagged for reconciliation instead of claiming that unavailable stock exists. COD verifies a short-lived OTP via confirmed email, caps order value, limits open orders to two, and reserves stock before confirmation.

### Authentication sequence
- Sign-up normalizes email, hashes password with bcrypt cost 12, sends generic response and queues verification with a random single-use token. The token itself is hashed; email queue payload containing the link is encrypted.
- Sign-in compares against a dummy bcrypt hash when no account exists, and locks accounts after repeated failures.
- Access token: issuer/audience-bound HS256, 15 minutes, stored only in React memory. Refresh token: random opaque value, hash stored in database, HttpOnly/Secure production/SameSite Strict cookie. Refresh rotates in a transaction. Reuse marks the whole family revoked; API also checks a live family record.
- CSRF: the server issues a random double-submit cookie and returns the value; state-changing requests must carry matching X-CSRF-Token plus exact Origin. OAuth callback exception uses a one-time browser-bound state and nonce instead.
- Google: authorization code with S256 challenge, server exchange, JWKS validation of issuer, audience, expiry, subject and nonce. Apple: confidential code exchange using an ES256 client-secret JWT, form_post callback, browser-bound state and JWKS validation. Apple web configuration requires HTTPS; its documented flow doesn't expose PKCE parameters, so it isn't simulated.
- Never link an existing local account solely by matching a social identity email; the app rejects ambiguous accounts.

## 3. API route reference
| Method & route | Purpose | Permission |
|---|---|---|
| GET /api/health | Readiness | public |
| GET /api/auth/csrf | CSRF value | public |
| POST /api/auth/register, /login, /forgot, /reset, /verify, /resend | Account lifecycle | public + CSRF |
| POST /api/auth/refresh, /logout | Rotation and revocation | CSRF plus cookie |
| GET /api/auth/me | Safe profile | bearer |
| POST /api/auth/address; DELETE /api/auth/address/:id | Saved address | owner |
| POST /api/auth/wishlist/:id | Toggle saved product | owner |
| GET /api/auth/oauth/:provider/start and callback | Social sign-in | state + nonce |
| GET /api/products | Search, category, price and sorting | public |
| GET /api/products/detail/:slug, /saved?ids= | Product details / saved items | public |
| POST /api/products/:id/review | Verified buyer review | verified owner |
| POST /api/orders/quote | Authoritative totals | CSRF |
| POST /api/orders/cod/request, /cod/verify | COD OTP | verified user |
| POST /api/orders | Create idempotent order | verified user |
| POST /api/orders/:id/verify | Verify checkout signature | owner |
| GET /api/orders and /:id | Order history/tracking | owner |
| POST /api/payments/webhook | Signed payment events | gateway HMAC |
| GET/POST /api/admin/products; PUT/DELETE /api/admin/products/:id | Product management | admin |
| POST /api/admin/images | Validated image upload | admin |
| GET /api/admin/orders; PATCH /api/admin/orders/:id | Order fulfilment | admin |
| GET/POST /api/admin/coupons | Coupon management | admin |
| GET /api/admin/dashboard | Revenue and orders | admin |
| GET /api/privacy/export; DELETE /api/privacy/account | Data rights | owner |

## 4. Start from your Mac
Install Node 22 or newer, Git, a terminal and a code editor such as VS Code. Check the versions. Open Terminal inside the unzipped Bowlistry folder:
```bash
npm ci
cp .env.example .env
openssl rand -hex 48
openssl rand -hex 32
```
Place the first value in JWT_SECRET and the second in DATA_ENCRYPTION_KEY. Set remaining provider credentials. Use a password manager for an ADMIN_PASSWORD of at least 14 characters. Use separate test and live keys, databases and provider clients.

### MongoDB Atlas
1. Sign in to https://www.mongodb.com/atlas. Create a project and an M0 cluster for development. Select a nearby region if available.
2. Create a database user with readWrite access only to the Bowlistry database. Use a different backup user for backup operations. Never use your personal Atlas login in the app.
3. Under Network Access, allow your Mac's current public IP for development and your host's fixed egress IP for production. Avoid 0.0.0.0/0.
4. In Connect > Drivers copy the connection string into MONGO_URI; URL-encode reserved password characters; add database bowlistry_dev or bowlistry_prod. Retain TLS.
5. Confirm the deployment supports multi-document transactions. Initialize indexes with app startup. M0 is resource constrained; load-test, budget for higher tiers and monitor storage.
6. Run npm run seed (development environment); check collections in Atlas Data Explorer.
7. For backup, use mongodump with least-privilege backup credentials in a protected environment, encrypt the archive, retain multiple off-site copies and test mongorestore into an isolated database. Atlas optional managed M0 backup availability varies; consult current Atlas backup documentation. Never restore over production without a recovery plan.

### Razorpay (test first)
1. Create/verify your merchant account at https://dashboard.razorpay.com/. Enable Test Mode. Generate test Key ID and secret and place in RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.
2. Configure order creation and automatic capture in Dashboard according to your merchant settings. The server calls razorpay.orders.create with INR minor units.
3. In Webhooks, configure an HTTPS staging endpoint /api/payments/webhook for payment.captured and payment.failed. Generate a dedicated webhook secret and set RAZORPAY_WEBHOOK_SECRET (different from the API secret). Localhost needs a controlled HTTPS staging endpoint or tunnel.
4. Test with Razorpay's official test payment methods. Confirm exact order ID, amount, currency, capture status and duplicate event handling. Do not use real customer card details for tests.
5. Complete merchant KYC, verify live domain, refund/capture settings and applicable payment operating requirements. Switch all three secrets to live counterparts only after security and checkout validation. Never expose the API secret client-side.
6. Hosted checkout handles payment information; the application does not store card data. Confirm applicable PCI obligations with the provider; hosted checkout is not automatic compliance certification.

### Google OAuth
1. In Google Cloud Console create a project, consent configuration and OAuth Web application.
2. Authorized redirect URIs exactly match API_ORIGIN + /api/auth/oauth/google/callback — e.g. http://localhost:4000/api/auth/oauth/google/callback for dev and https://bowlistry.com/api/auth/oauth/google/callback for live.
3. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Add test users when in testing mode.
4. Publish consent screen when eligible. Restrict to openid/email/profile, test invalid state, replay and wrong issuer/audience in staging.

### Sign in with Apple
1. Enroll in Apple Developer (account terms/fees may apply). Create an App ID with Sign in with Apple and an associated Services ID for the website.
2. Configure web domain and exact return URL https://bowlistry.com/api/auth/oauth/apple/callback (use separate HTTPS staging callback for testing). Apple does not permit localhost callback.
3. Create a Sign in with Apple key, download the .p8 privately, record team ID, key ID and Services ID. Set APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_CLIENT_ID and APPLE_PRIVATE_KEY with newline escapes. Never commit the key. Server generates short-lived ES256 client secrets.
4. Verify domain as requested by Apple. Configure private relay email domains with Apple when needed. Test POST callback with state and nonce; revoked keys require rotation.

### SMTP / email
- Choose Brevo, Zoho or Gmail SMTP; create credentials for transactional sending. Use an authenticated domain sender rather than a personal mailbox. Set SMTP_HOST, SMTP_PORT (587 STARTTLS or 465 TLS), SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM and ADMIN_EMAIL. Gmail may require app-specific credentials and account eligibility; check quotas.
- In the provider console add and verify bowlistry.com as sender domain. Copy their exact DNS SPF, DKIM and DMARC instructions. Publish a single SPF TXT record with authorized senders (do not create multiple SPF records), provider-issued DKIM selectors as TXT/CNAME, and _dmarc TXT. Begin with a monitoring DMARC policy, review reports, then move to quarantine/reject when legitimate senders align. Do not invent selector values.
- Verify records using dig or provider diagnostics. Test deliverability, TLS, alignment and bounced emails.
- Queue uses an atomic database lease; retries six times with exponential backoff, stores failure code and next-run. A crash after provider acceptance but before marking sent can duplicate email; template and stable Message-ID help diagnosis. Use a transactional provider with webhooks and real delivery monitoring for scale.
- Templates: verification, welcome, password reset, order confirmation, successful/failed payment, shipped, delivered, new-order admin alert, COD OTP, cancellation. Branded purple/gold HTML plus text fallback.

### Cloudinary
1. Create a Cloudinary account, free tier for staging if suitable. Find Cloud Name, API key and API secret. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.
2. Keep secrets server-side. Admin forms send multipart upload to /api/admin/images. Magic bytes and claimed MIME must match; max 5 MB, JPEG/PNG/WebP only. Random file IDs and conservative transformations. Server SDK signs the upload; no unsigned upload preset is needed.
3. Product CRUD permits approved HTTPS Cloudinary delivery URLs only. Upload each of 4–6 real photos, verify rights, size, materials and alt-text; store URLs in image order. Demo placeholders must not be used in paid campaigns.
4. Monitor storage/bandwidth. For production restrict access to your specific Cloudinary cloud name, review transformations, moderation, file decompression limits and lifecycle/deletion policy.

### Running
```bash
npm run seed
npm run dev
# browser: http://localhost:5173
npm test
npm run build
```
Development permits HTTP cookies (Secure=false only in development), uses Vite proxy, and loads the same APIs with local test credentials. Production requires HTTPS same origin; startup validates every configuration key.

## 5. Step-by-step: placing an order (customer)
1. Navigate to the home page and browse Toys & Games or search a product.
2. Open the product detail page; inspect images, price, MRP/discount, availability and durability notes.
3. Click Add to bag. The cart animation opens the drawer. Change quantity or remove items.
4. Go to checkout. Register with email/password (or use Google/Apple on configured environment); verify email.
5. Enter name, phone, address, city, state and six-digit PIN. Choose a saved address if available.
6. Enter a coupon (WELCOME10 only seeded in development). Apply it. Review server quote: subtotal, allocated GST, discount, shipping and optional COD fee.
7. Select Razorpay for online payment; click Place order; complete test gateway checkout. For COD, send code to verified email, verify, then submit. No real card data in tests.
8. Server reserves inventory, confirms online captured payment or accepted COD order, and sends order emails.
9. Account > Order history shows the current shipping/payment status and tracking code. Review only after the admin marks delivery complete.

## 6. Step-by-step: push a product from admin to storefront
1. Run seed once to create the single owner account; sign in at /admin with ADMIN_USERNAME and ADMIN_PASSWORD. Re-running seed updates that owner's username and email and never adds a second admin.
2. Open Admin dashboard > Products. Select New product or Edit an inactive seeded item.
3. Input product name, URL slug (lowercase, hyphen separated and unique), category, description, selling price / MRP in INR, GST rate and actual available stock.
4. Upload 4–6 supplier-approved images using the image picker. URLs are appended after backend validation. Remove any placeholder URL from the list.
5. Enter at least two verified durability points, material/care, warranty terms and expected use conditions. Do not invent performance claims. Confirm supplier safety documents, legal product label, and certifications where applicable.
6. Set Published checked and optionally Featured. Save. The server validates fields, records admin actor/action and writes product record. Open Shop and product URL in a private browser window to confirm.
7. To change existing stock, use the actual sellable stock after reconciling reservations. To delist, Archive (soft delete) preserves historical orders.
8. Orders tab: review new order, pack, assign carrier tracking, mark Shipped. After actual delivery, mark Delivered. Paid cancellations/refunds require a manual Razorpay reconciliation process; do not cancel blindly.
9. Coupons tab: set percent, cap/minimum in paise, expiry and active state. Dashboard shows total captured online and collected COD revenue.

## 7. Deployment and domain
Recommended first deployment: a paid/always-on Node hosting service in a near-India region with fixed egress IP (or VPS) because payment/webhook/email processing should not sleep. Create a private repository; upload source excluding .env. Use npm ci and npm run build; start npm start. Install all provider credentials as encrypted platform environment variables. Set NODE_ENV=production, APP_ORIGIN=https://bowlistry.com, API_ORIGIN=https://bowlistry.com, PORT provided by host. Same-origin serves React and /api.
- Host gives custom domain settings. Add bowlistry.com and www.bowlistry.com. Configure DNS A/AAAA or CNAME/ALIAS exactly as the host directs. An apex CNAME may not be allowed; use provider ALIAS/flattening or A record. Remove conflicting DNS records, but preserve SMTP MX/TXT records.
- Wait for DNS verification and host-managed certificate. Redirect HTTP to HTTPS and choose one canonical hostname; set cookie/API origins to the canonical HTTPS URL. Use a single reverse proxy hop as coded; deny direct public access to node port. HSTS is enabled in production.
- Configure Razorpay webhook and provider OAuth return URLs for production; SMTP DKIM/SPF/DMARC; Atlas allowlisted egress. Confirm /api/health and build static assets.
- Keep campaign paused until real inventory, checkout test, legal pages, returns and shipping policy, payment settlement/refunds, tracking and privacy validation pass. Confirm the campaign URL opens mobile storefront. Configure Meta Pixel/consent events only after a privacy review; current site deliberately has no ad tracking.
- Docker: docker build -t bowlistry . ; docker run --env-file .env -p 4000:4000 bowlistry. Use a HTTPS reverse proxy and secure secret injection in production, not a public unencrypted container port.

## 8. Testing checklist
| Scenario | Expected |
|---|---|
| Register & verify | Generic response; email accepted; expired/reused verify token rejected |
| Account login | Invalid login generic; five failures lock account |
| Refresh reuse | Used refresh rejected and family revoked; access token no longer works |
| CSRF & CORS | Invalid origin / mismatched or missing token denied |
| IDOR | User A cannot access user B's order/address |
| Price tampering | Request containing total/price rejected or ignored by server-only quote |
| Inventory | Two customers requesting last item: only one reserves successfully |
| Coupon | Expired/inactive/low-subtotal codes rejected; discount capped |
| Payment signature | Wrong payment ID/signature rejected |
| Webhook | Invalid raw HMAC rejected; replay same event ID only once; wrong amount rejected |
| COD | Verify OTP; failed/bad OTP capped; two open orders limit; max cart value |
| Reservation | Expired stock restored once; late capture payment_review alert |
| Email worker | Simulate SMTP outage; delayed retries and failed status after six |
| Upload | Wrong MIME, spoofed bytes, oversize and customer access denied |
| Review | Only delivered order buyer can review, update same review |
| Admin | Customer gets 403; update product, archive, fulfill; audit records |
| Accessibility | Keyboard checkout/drawer focus; contrast on both themes; screen reader labels; reduced motion; zoom 200% |
| Mobile | 320px, 375px, 768px, desktop; no clipping; payment modal tested |
| Recovery | Restore backup to isolated test database; verify orders and inventory |
| Privacy | Export own data, delete completed-order customer profile, preserve legally required transactional records |

## 9. Official documentation
- MongoDB Atlas backups: https://www.mongodb.com/docs/atlas/backup-restore-cluster/
- Razorpay integration and webhook guidance: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ and https://razorpay.com/docs/webhooks/
- Google OpenID Connect: https://developers.google.com/identity/openid-connect/openid-connect
- Apple authorization: https://developer.apple.com/documentation/signinwithapplerestapi/request-an-authorization-to-the-sign-in-with-apple-server
- Cloudinary server uploads: https://cloudinary.com/documentation/node_image_and_video_upload
- DPDP Rules notification: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- OWASP: https://owasp.org/www-project-top-ten/

### Product research signal (not verified sales ranking)
Recent Indian retailer and supplier trend lists include projectors, massage devices, magnetic charging accessories, handheld vacuums, resistance bands, magnetic construction toys and reusable bags. These sources are commercial, not independent sales measurement. See https://gadgetsnow.in/collections/trending-gadgets and https://befach.com/trending. Validate demand, stock, margin, legal compliance, and supplier quality before running ads.
