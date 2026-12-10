# Cianelle Luxe Fragrances

React/Vite storefront with a Node.js/Express API, MongoDB persistence and bcrypt password authentication. The cart and bundled product images remain in the frontend. All account, catalogue, inventory, company settings and order access goes through `/api`.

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

The storefront can render its bundled product preview without database configuration. Account actions and checkout require a configured, running API. Once the API responds, its catalogue is authoritative, including an empty catalogue before initial seeding.

## Authentication and permissions

- Registration creates customer accounts only; client-supplied roles and password hashes are ignored.
- Passwords are hashed on the server with bcrypt at cost 12. Passwords must have at least 8 characters and no more than 72 UTF-8 bytes. Password whitespace is preserved.
- Sessions use random opaque tokens in HttpOnly, SameSite=Lax cookies. MongoDB stores only token hashes. Sessions expire after seven days and are revoked on logout; cookies use Secure in production.
- Email addresses have a unique index and are normalized to lowercase. Login and registration are limited per email and IP in MongoDB.
- APIs check the current database role on every admin request. To revoke admin access, set the account's `role` to `customer` in the `users` collection. Customers can read only their own orders.
- Existing external accounts and records are not imported automatically. Users need new accounts unless a separate data migration is performed. Legacy plaintext browser account utilities have been removed.

## Inventory and orders

The browser submits only product IDs and quantities. The API reads current prices, computes totals in integer cents, creates an order and deducts stock in one MongoDB transaction. Concurrent checkout cannot oversell stock. Cancelling an unfinished order restores reserved inventory once in the same transaction; archived products stay archived. Statuses follow `Pending → Confirmed → Processing → Ready → Delivered`, with cancellation allowed before delivery. Orders are retained for history.

The frontend refreshes catalogue and order data every 15 seconds and after writes. Sessions are checked every 30 seconds. Images stay bundled and are matched by product ID; media uploads are not configured.

## API

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/health` | Public; checks database connectivity |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Public/session |
| GET | `/api/auth/me` | Signed-in user |
| GET | `/api/products`, `/api/settings/company` | Public |
| GET | `/api/orders` | Own orders; admins see all |
| POST | `/api/orders/create` | Signed-in user |
| POST | `/api/admin/catalog/seed` | Admin |
| POST | `/api/admin/products/update`, `/api/admin/products/archive` | Admin |
| POST | `/api/admin/orders/update-status` | Admin |
| POST | `/api/admin/settings/company` | Admin |

Writes accept JSON. Responses use `{ success, ... }` and an appropriate HTTP status. The old unauthenticated file-based product API has been replaced.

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
