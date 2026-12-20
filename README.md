# Bowlistry

React and Vite storefront with an Express API and MongoDB. The server owns prices in paise, inventory, accounts, carts and payment status. Guests can browse and save favourites. Adding an item prompts sign-in and preserves the selection. Customer history is at /account/orders. Staff sign in separately at /admin.

## Local setup

### December 2026 catalogue preview

With dependencies installed and local MongoDB running on port 27027, run `npm run catalog:preview` and open [the local shop](http://127.0.0.1:4179/shop). This builds the storefront and loads the catalogue into the dedicated local database `bowlistry_catalog_dec26`. It ignores the configured remote database. Re-running refreshes the listings by slug and preserves local stock counts. The regular seed command still manages the original demo data separately.

The supplier catalogue supplies prices and photos but no verified stock or comparison prices. New listings start at zero stock. The selling price is the lowest whole-rupee amount ending in 99 at least ₹2,000 above cost. Keep `server/data/december-2026/products.json` outside the public client because it contains supplier costs in paise. The eight featured listings use new AI studio and lifestyle images. Other galleries show the supplier photo and a details card.

### Original demo

1. Use Node 22+ and run `npm ci`. Start a MongoDB replica set with transaction support. On this configured Mac the local replica set uses port 27027.
2. For a fresh installation copy .env.example to .env. Preserve an existing .env. Set MONGO_URI, ADMIN_USERNAME (3–64 characters), ADMIN_EMAIL and ADMIN_PASSWORD (at least 14 characters, maximum 72 UTF-8 bytes). Generate JWT_SECRET with `openssl rand -hex 48` and DATA_ENCRYPTION_KEY with `openssl rand -hex 32`. Keep the encryption key stable and backed up privately.
3. Run `npm run seed` to initialise the catalogue and admin. Seeding preserves existing passwords. Run `npm run dev` and open [Bowlistry](http://localhost:5173). The API uses port 4000.
4. Use `npm run build` and `npm test`. Provider and database tests need fixtures and may skip without them. See [verification](TEST-RESULTS.md).

## Provider setup

Store secrets only in the root .env or hosting secret manager. Restart the API after changes. Never prefix private values with VITE_.

- [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) — configure branding and audience in Google Cloud. Create a Web application OAuth client. Add http://localhost:5173 and the exact live HTTPS origin as authorised JavaScript origins. Add test users if restricted. Set GOOGLE_CLIENT_ID to the value ending in .apps.googleusercontent.com. The popup sends an ID token to the API. It needs no client secret. Sign in twice and check the same customer history opens.
- Email verification and password recovery use SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and MAIL_FROM. Use a verified sender. Typically use 587 with false for STARTTLS or 465 with true for implicit TLS. Test an actual reset link.
- [Razorpay](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys) — generate a test key pair in Test mode. Set RAZORPAY_MODE=test, RAZORPAY_KEY_ID (rzp_test_ prefix) and RAZORPAY_KEY_SECRET. Enable automatic capture. Generate a separate RAZORPAY_WEBHOOK_SECRET with `openssl rand -hex 32`. Configure the identical value in the [webhook dashboard](https://razorpay.com/docs/webhooks/validate-test/) with payment.captured and payment.failed at https://YOUR-DOMAIN/api/razorpay/webhook. Local testing needs a public HTTPS endpoint forwarding the raw request to the API. Keep the key secret separate from the webhook secret.
- Product uploads use local WebP storage. Apple and Cloudinary settings are optional. PIN lookup needs no account.

See [production setup](LAUNCH.md). The header music uses Web Audio to play an original synthesis of the public-domain Jingle Bells melody. No third-party recording is bundled.
