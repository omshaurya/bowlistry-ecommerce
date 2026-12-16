# Deploy Bowlistry

1. Provision a production [MongoDB Atlas cluster](https://www.mongodb.com/docs/atlas/connect-to-cluster/) with transactions and backups. Create a database user with readWrite on bowlistry, allow the host's outbound IP and set MONGO_URI from Connect → Drivers. Include /bowlistry before the query string and percent-encode credentials. A local database and its orders do not transfer automatically.
2. Deploy the repository root to a persistent Node 22 service with HTTPS. Mount durable writable storage at client/public/products for uploads. Use a single instance unless storage and rate limiting are shared. Set NODE_ENV=production and both APP_ORIGIN and API_ORIGIN to your exact HTTPS origin without a trailing slash. Use the host's PORT. Set fresh production secrets and admin details as in [README](README.md).
3. Build with `npm ci --include=dev && npm run build`. Run `npm run seed` against the new database once with production settings. Start with `npm start`. Connect DNS, verify TLS and check /api/health. Sign in at /admin with the seeded username and password. Confirm prices, stock, photos, categories and publication before launch.
4. Configure Google, SMTP and Razorpay test mode per README. Test registration, inbox verification, password recovery and Google login. Add a product as a guest, sign in, verify the bag and enter a valid delivery address. Cancel checkout, retry, simulate failure and then pay using Razorpay test details. Check /account/orders, /admin, webhook delivery and a single stock deduction even after replay. Mark a test order shipped and delivered. Check that a second customer cannot read it.
5. Confirm shipping fees, tax settings, support details, policies, refund workflow and fulfilment with the store owner. Keep test orders separate from live reporting. After merchant activation and successful tests, configure live keys, RAZORPAY_MODE=live and a separate live webhook secret and subscription. Restart and reconcile the first transaction with the provider dashboard. Monitor errors and test backup restoration.

## Vercel

`vercel.json` and `api/index.js` run the Express API as one Vercel function and serve the built storefront from client/dist. Import the repository root in Vercel and keep the build settings from `vercel.json`. Add the variables above plus `CRON_SECRET` (`openssl rand -hex 32`) and `NODEJS_HELPERS=0`, which keeps the raw webhook body intact for Razorpay signature checks. Leave out PORT and UPLOAD_DIR. Scope the variables to Production: preview URLs fail the same-origin check.

- Page URLs also go through the function, which adds per-page SEO tags and a text summary (`server/src/seo.js`). The build renames `index.html` to `app.html` so the home page reaches it too. Pages are cached at Vercel's edge for 10 minutes.
- Admin uploads are stored in MongoDB (`productimages`) because Vercel has no persistent disk. They are served from the same /products/... paths.
- Queued email and expired reservations are processed after requests, at most every 5 seconds per instance, and by the daily cron at /api/cron/work. On a Pro plan the cron can run every minute.
- Rate limits are kept per function instance, so they are looser than on a single server.
- In Atlas allow access from 0.0.0.0/0 because Vercel has no fixed outbound IP.
