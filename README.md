# Cianelle Luxe Fragrances

React/Vite storefront with a Node.js/Express API, MongoDB persistence and bcrypt password authentication. The cart and bundled product images remain in the frontend. New product photos are decoded, resized and stored as WebP in MongoDB. All account, catalogue, inventory, company settings and order access goes through `/api`.

## Collaborator setup

1. Install Node.js 24 and run `npm install` (or `npm ci` with the committed lockfile).
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your MongoDB connection string and `MONGODB_DB_NAME` to the database to use. The database user needs read/write and index creation permissions. The API creates collections and indexes automatically.
4. Use **MongoDB Atlas or a replica set**, including for local development. Checkout, cancellation and catalogue seeding use multi-document transactions; a standalone MongoDB server cannot run them. For a local replica set, a URI can look like `mongodb://127.0.0.1:27017/?replicaSet=rs0` after you configure and initialize `rs0`.
5. Run `npm run dev`. Open `http://localhost:5173`. This starts both the API on port 5000 and Vite, which proxies `/api` to the backend.
6. Create your account through the storefront. Grant that existing account admin access from a trusted terminal connected to the same database:

   ```powershell
   npm run admin:grant -- your-email@example.com
   ```

7. Sign in at `/admin`. The first administrator session seeds the bundled catalogue and default company settings once. Later visits preserve edits and stock. Reload or sign in again if the browser was already open before granting the role.

`MONGODB_URI` is the integration point for your collaborator's MongoDB configuration. No database credentials are embedded in source, and no external database is provisioned by this project. Keep `.env` out of Git. Never prefix database credentials with `VITE_`, which would expose them to browsers. You can optionally pin `APP_ORIGIN` to the exact frontend origin without a trailing slash; otherwise the API permits same-origin JSON writes using the incoming host.

Use npm run dev:isolated for a temporary local database with payment and email integrations disabled. This mode starts with an empty catalogue and does not connect to the production database. Account actions and checkout require a configured, running API. Once the API responds, its catalogue is authoritative, including an empty catalogue before initial seeding.

## Authentication and permissions

- Registration creates customer accounts only; client-supplied roles and password hashes are ignored.
- Passwords are hashed on the server with bcrypt at cost 12. Passwords must have at least 8 characters and no more than 72 UTF-8 bytes. Password whitespace is preserved.
- Sessions use random opaque tokens in HttpOnly, SameSite=Lax cookies. MongoDB stores only token hashes. Sessions expire after seven days and are revoked on logout; cookies use Secure in production.
- Email addresses have a unique index and are normalized to lowercase. Login and registration are limited per email and IP in MongoDB.
- APIs check the current database role on every admin request. To revoke admin access, set the account's `role` to `customer` in the `users` collection. Customers can read only their own orders.
- Existing external accounts and records are not imported automatically. Users need new accounts unless a separate data migration is performed. Legacy plaintext browser account utilities have been removed.

## Inventory and orders

Guests save the private tracking link shown after checkout. Anyone with the code can see status and dispatch updates. Signed-in orders appear in account history. Use Orders and settings in the admin dashboard to configure the pickup address, flat delivery fee in GHS and member discount percentage. Both amounts default to zero. Toggle Member preview under Products to restrict a product to signed-in shoppers until release. Payment for orders is collected on delivery or pickup.

The server prices each item from its product ID and quantity and checks the displayed total. The API reads current prices, computes totals in integer cents, creates an order and deducts stock in one MongoDB transaction. Concurrent checkout cannot oversell stock. Cancelling an unfinished order restores reserved inventory once in the same transaction; archived products stay archived. Delivery follows `Pending → Confirmed → Processing → Ready → Out for delivery → Delivered`. Enter the courier and expected arrival at dispatch. Mark pickup orders collected directly from Ready. Cancellation is available before completion. Orders are retained for history.

The frontend refreshes catalogue and order data every 15 seconds and after writes. Sessions are checked every 30 seconds. Images stay bundled and are matched by product ID; media uploads are not configured.

## API

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/health` | Public; checks database connectivity |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Public/session |
| GET | `/api/auth/me` | Signed-in user |
| GET | `/api/products`, `/api/settings/company` | Public |
| GET | `/api/orders` | Own orders; admins see all |
| POST | `/api/orders/create` | Guest with tracking code or signed-in user |
| POST | `/api/orders/track` | Private guest tracking code |
| POST | `/api/admin/catalog/seed` | Admin |
| POST | `/api/admin/products/update`, `/api/admin/products/archive` | Admin |
| POST | `/api/admin/orders/update-status` | Admin |
| POST | `/api/admin/settings/company` | Admin |

Writes accept JSON. Responses use `{ success, ... }` and an appropriate HTTP status. The old unauthenticated file-based product API has been replaced.

## Paystack test checkout

Set `PAYSTACK_SECRET_KEY` to a Paystack test secret starting with `sk_test_` in the server environment and restart the API. For Vercel, set it on the intended deployment environment and redeploy. Use `APP_ORIGIN` for a custom storefront origin, including the scheme and no trailing slash. Local checkout defaults to `http://localhost:5173`.

Add a product and select **Test payment with Paystack** at checkout. Paystack returns to `/checkout/paystack`. For payments completed without a browser return, set the Paystack test webhook URL to `https://<storefront-domain>/api/paystack/webhook`. The server validates the signature and verifies the transaction with Paystack.

The sandbox records verified GHS payments in `testPayments`. It preserves the bag and stock and creates no fulfillment order. The regular **Place order** action stays separate. Live transactions require a separate, explicit configuration described below.

## Vercel

The existing Vite deployment uses `api/index.js` as one Node.js function. `vercel.json` routes `/api/*` to that function before the frontend fallback. Add server-only `MONGODB_URI` and `MONGODB_DB_NAME` in Vercel's environment settings for each deployment environment, allow the deployment to connect to MongoDB, then redeploy. Set `APP_ORIGIN` separately for each environment if pinning it; a production origin will reject writes from a preview domain.

Run `npm start` for the standalone API. For a production deployment outside Vercel, proxy `/api` from the frontend's HTTPS origin to this server; the browser client deliberately uses same-origin cookies. `npm run dev:api` and `npm run dev:web` start each development process separately. `npm run preview` needs the API running separately.

## Verification

```powershell
npm test
npm run lint
npm run build
```

The integration tests start an isolated temporary MongoDB replica set using `mongodb-memory-server`; they do not connect to your configured database. The first run downloads a MongoDB binary and therefore requires network access. Tests cover authentication, permissions, server pricing, transaction rollback, concurrent stock reservations, cancellation and catalogue initialization.

## Production operations

- Use a dedicated deployment database account with readWrite on the store database. Avoid broad network access where fixed outbound addresses are available. Use separate preview credentials. Never put production credentials in browser variables or test workflows.
- Configure owner management only after independently verifying the owner identity. Set OWNER_EMAIL and OWNER_USER_IDS to the confirmed administrator email and exact MongoDB users document ID. Both values must match. Leave them unset to disable role changes. A recipient must have a verified email before promotion. Store administrators can still operate the catalogue, orders and settings.
- Under My account or the store overview, select Account security. Use a standard time-based authenticator and securely retain the setup key. Enabling or disabling it ends all sessions. Password reset does not remove the second factor. Losing the authenticator and backup key requires manual identity verification by the database operator.
- Set APP_ORIGIN to the exact HTTPS origin, RESEND_API_KEY and MAIL_FROM to enable email verification, reset links, order confirmations, receipts and restock alerts. Verify the sender and test delivery before rollout. Without these, guests must save their tracking link. WhatsApp status links open a draft for manual sending.
- In Orders and settings, an empty zone list uses the flat delivery fee. A zero threshold disables free shipping by order value. The threshold uses the merchandise subtotal before discounts. A promotion and a membership discount use the higher percentage only.
- Before accepting real payments, configure the Paystack webhook at /api/paystack/webhook, verify the business account, and confirm delivery and refund policies. Live payment requires PAYSTACK_MODE=live, an sk_live_ secret and APP_ORIGIN. Do not use live secrets in development. Sandbox transactions remain isolated. Signed charge notifications and return visits reconcile with the provider. Unpaid online reservations expire after 30 minutes on catalogue traffic or an authenticated request to /api/maintenance with a CRON_SECRET bearer token. Pay-on-receipt orders require manual acceptance or cancellation. Reconcile late payments, failed refunds and ambiguous provider errors in Paystack before retrying. A cancelled paid order allows one full refund request after password confirmation.
- Product photos accept up to five JPEG, PNG or WebP files of 2.4 MB and 20 megapixels each. Create one entry per size. Monitor database storage as the catalogue grows.
- GitHub Actions runs checks for pushes and pull requests. Enable Actions on the fork and require the check in branch protection to gate merges. The hourly health job checks the fork domain and uses GitHub failure notifications. Check Actions after changing the domain.
- Backups are opt-in. Use a separate read-only database URI as BACKUP_URI and a recovery recipient's exported public OpenPGP key as BACKUP_PUBLIC_KEY in repository secrets. Store the private key offline. Configure BACKUP_DB and ENABLE_STORE_BACKUP=true as repository variables only after authorizing encrypted artifact storage. Run the snapshot workflow manually and verify recovery before relying on the daily schedule. Encrypted artifacts expire after 14 days. Export them to approved longer-term storage as needed.
- Restore into a separate empty database. Decrypt store.gpg with the offline key in a protected workspace. Each line contains one BSON EJSON record with name and document. Use BSON.EJSON.parse with relaxed false and insert documents into the corresponding collections. Recreate indexes by starting the API against the restored database, then compare order counts, product stock, images and sign-in. Sessions and pending recovery links are intentionally excluded.
