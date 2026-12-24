# Bowlistry

React and Vite storefront with an Express API and MongoDB. The server owns prices in paise, inventory, accounts, carts and payment status. Guests can browse and save favourites. Adding an item prompts sign-in and preserves the selection. Customer history is at /account/orders. Staff sign in separately at /admin.

## Local setup

### December 2026 catalogue preview

With dependencies installed and local MongoDB running on port 27027, run `npm run catalog:preview` and open [the local shop](http://127.0.0.1:4179/shop). This builds the storefront and loads the catalogue into the dedicated local database `bowlistry_catalog_dec26`. It ignores the configured remote database. Re-running refreshes the listings by slug and preserves local stock counts. The regular seed command still manages the original demo data separately.

The supplier catalogue supplies prices and photos but no verified stock or comparison prices. New listings start at zero stock. `server/data/december-2026/products.json` holds only item codes and names. Supplier costs and the markup are private, in `.local/december-2026-supplier.json`, which Git ignores. Keep your own backup of that file.

The preview selects AI photos when both `<sku>-studio.webp` and `<sku>-scene.webp` are present under `client/public/products/dec26/`. Until the complete pair is ready, the gallery shows the supplier photo alone. The generated text cards are excluded. Gallery changes preserve the eight featured products and the shop order.

### Cloudflare R2 catalogue images

Create a Cloudflare account and enable R2 Standard storage. Create a bucket named `bowlistry-images`. Connect an image subdomain you own under the bucket's Settings → Custom Domains. Cloudflare's `r2.dev` URL is intended for development, so use a custom domain for the production shop.

Create an R2 API token with Object Read & Write access scoped to this bucket. Add `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` and `R2_PUBLIC_URL` to your local `.env`. The public URL is the domain origin, such as `https://images.example.com`. Keep the key and secret out of Git and chat messages.

Run `npm run images:check` to count the active gallery files without connecting to R2. Run `npm run images:upload` after configuring the account. The uploader checks file hashes so reruns skip unchanged objects and upload revised photos. It uploads only images currently used by the catalogue. Text cards and superseded supplier photos are excluded. It never deletes bucket objects.

After upload and public delivery verification, the script writes `server/data/december-2026/photos.json` and updates the image route in `vercel.json`. Commit both with the code before deploying. The placeholder `__R2_PUBLIC_HOST__` must be replaced by a successful upload before production deployment.

The image directory is ignored but older images are still tracked by Git. After verifying R2 delivery, remove the directory from Git tracking with `git rm -r --cached client/public/products/dec26`, then commit. This preserves the local files. It does not remove image blobs from previous commits.

Cloudflare setup reference: [Public R2 buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/).

### Original demo setup

1. Use Node 22+ and run `npm ci`. Start a MongoDB replica set with transaction support. On this configured Mac the local replica set uses port 27027.
2. For a fresh installation copy .env.example to .env. Preserve an existing .env. Set MONGO_URI, ADMIN_USERNAME (3–64 characters), ADMIN_EMAIL and ADMIN_PASSWORD (at least 14 characters, maximum 72 UTF-8 bytes). Generate JWT_SECRET with `openssl rand -hex 48` and DATA_ENCRYPTION_KEY with `openssl rand -hex 32`. Keep the encryption key stable and backed up privately.
3. Run `npm run seed` to initialise the catalogue and admin. Seeding preserves existing passwords. Run `npm run dev` and open [Bowlistry](http://localhost:5173). The API uses port 4000.
4. Use `npm run build` and `npm test`. Provider and database tests need fixtures and may skip without them. See [verification](TEST-RESULTS.md).

## Provider setup

Store secrets only in the root .env or hosting secret manager. Restart the API after changes. Never prefix private values with VITE_.

- [Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) — configure branding and audience in Google Cloud. Create a Web application OAuth client. Add http://localhost:5173 and the exact live HTTPS origin as authorised JavaScript origins. Add test users if restricted. Set GOOGLE_CLIENT_ID to the value ending in .apps.googleusercontent.com. The popup sends an ID token to the API. It needs no client secret. Sign in twice and check the same customer history opens.
- Email verification and password recovery use SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and MAIL_FROM. Use a verified sender. Typically use 587 with false for STARTTLS or 465 with true for implicit TLS. Test an actual reset link.
- [PhonePe Payment Gateway](https://developer.phonepe.com/payment-gateway) — takes online payments. Copy the test client ID, secret and version from Developer Settings in the PhonePe Business dashboard. Set PHONEPE_MODE=test, PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET and PHONEPE_CLIENT_VERSION. Create a webhook with SHA authentication for checkout.order.completed and checkout.order.failed at https://YOUR-DOMAIN/api/phonepe/webhook, and set the same PHONEPE_WEBHOOK_USERNAME and PHONEPE_WEBHOOK_PASSWORD. Orders are only marked paid after PhonePe's Order Status API confirms them.
- Cash on delivery shows a "trust fee" (COD_FEE_PAISE) crossed out to ₹0. It is never charged. Set it to 0 to hide it.
- Each order emails the customer an animated receipt and emails ADMIN_EMAIL the full order. Both need the SMTP settings.
- Excel report: Admin > Dashboard > Download Excel. The same file is emailed to ADMIN_EMAIL each week, covering Monday 8 am to Monday 8 am (India). It leaves out password hashes, sessions and one-time codes.
- Shipping is manual: enter the courier tracking number in the admin panel and mark the order shipped.
- Products, categories and photos are managed in Git only. See [catalog/README.md](catalog/README.md). Each production deploy copies them to MongoDB. Admin changes stock only. Apple and Cloudinary settings are optional. PIN lookup needs no account.

See [production setup](LAUNCH.md). The header music uses Web Audio to play an original synthesis of the public-domain Jingle Bells melody. No third-party recording is bundled.
