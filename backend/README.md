# Naseer Perfumes API

Separate Express 5 REST API for the Naseer Perfumes storefront. It uses PostgreSQL and TypeScript and is versioned under `/api/v1`.

## Requirements

- Node.js 24 LTS
- Docker Desktop (for the local PostgreSQL service)
- npm

## Local setup (Windows CMD)

From the repository root:

```cmd
copy backend\.env.example backend\.env
docker compose up -d database
cd backend
npm install
npm run build
npm run db:migrate:local
npm run dev
```

Before starting the database, replace the sample Postgres password in both `POSTGRES_PASSWORD` and `DATABASE_URL`. Generate two different random secrets of at least 32 characters for `AUTH_ACCESS_TOKEN_SECRET` and `OTP_HASH_SECRET`. Keep `backend\.env` private.

The API listens on `http://localhost:4000`.

## Local S3-compatible product image storage (RustFS)

A payment card or Cloudflare subscription is not required for local development. The repository includes a separate RustFS Compose file pinned to stable 1.0.7; it does not change the PostgreSQL Compose workflow and binds both ports to loopback only.

See [the complete local RustFS guide](../docs/LOCAL-MEDIA-STORAGE-RUSTFS.md). In brief, add a generated `RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY` pair and matching `MEDIA_STORAGE_*` values to `backend/.env`, then run from the repository root:

```cmd
docker compose --env-file backend/.env -f docker-compose.media.yml up -d
```

From `backend\\`, run `npm run build` and `npm run media:local:setup` to create the dedicated `naseer-perfumes-media-dev` bucket and its local-only anonymous GetObject policy. Then run `npm run media:smoke-test` with the explicit confirmation variable to verify upload, read-back, public URL and delete. The local setup script refuses production, non-loopback providers and any bucket other than the exact dev bucket. Do not use the local bucket or credentials in production.

## Initial Owner bootstrap (one time)

The API intentionally has no public endpoint for creating the first admin. After the database migrations are applied, stop the API and set these values in `backend\.env` temporarily:

```env
ADMIN_BOOTSTRAP_ENABLED=true
ADMIN_BOOTSTRAP_USERNAME=owner
ADMIN_BOOTSTRAP_EMAIL=owner@example.com
ADMIN_BOOTSTRAP_PASSWORD=a-unique-random-password-at-least-16-characters
```

From `backend\`:

```cmd
npm run build
npm run admin:bootstrap
```

The bootstrap command obtains a PostgreSQL advisory transaction lock and creates an Owner only when the `admin_users` table contains zero rows. It writes an audit event. A second bootstrap attempt is permanently rejected once an admin row exists. The API server refuses to start while `ADMIN_BOOTSTRAP_ENABLED=true`.

Immediately after the command succeeds, remove the bootstrap username/email/password from `backend\.env`, set `ADMIN_BOOTSTRAP_ENABLED=false`, and then start the API. Never put the bootstrap password in source control, CI variables, a PR, or a deployment that runs the API process.

## Current endpoints

- `GET /health/live` — process liveness; independent from PostgreSQL.
- `GET /health/ready` — readiness check against PostgreSQL.
- `GET /api/v1` — API discovery.
- `GET /api/v1/categories` — active categories and published-product counts.
- `GET /api/v1/products` — published catalogue with query, category, family, price, sort and pagination filters. Search includes fragrance note names and tags.
- `GET /api/v1/products/:slug` — product detail, active variants, media and fragrance notes.
- `POST /api/v1/cart` — create a 30-day guest cart and receive its one-time opaque token.
- `GET /api/v1/cart` — read the cart using `X-Cart-Token`.
- `POST /api/v1/cart/items` — add a product variant using database price and current available stock.
- `PATCH /api/v1/cart/items/:itemId` — update quantity after stock validation.
- `DELETE /api/v1/cart/items/:itemId` — remove one cart item.
- `DELETE /api/v1/cart` — clear the guest cart.
- `POST /api/v1/orders/checkout` — validate and submit checkout with a required `Idempotency-Key`, guest cart token, current DB prices, settings and inventory locks.
- `GET /api/v1/orders/:orderNumber` — read the immutable order summary using `X-Order-Token`.
- `POST /api/v1/auth/register` — create an unverified customer account.
- `POST /api/v1/auth/otp/request` — request email/phone verification or password-reset code.
- `POST /api/v1/auth/otp/verify` — verify a six-digit code; password reset also accepts `newPassword`.
- `POST /api/v1/auth/login` — sign in using a verified email or verified Bangladeshi mobile number and password.
- `POST /api/v1/auth/refresh` — rotate the customer HttpOnly refresh cookie; requires `X-Refresh-Request: 1`.
- `GET /api/v1/auth/me` — resolve current customer from a bearer access token.
- `POST /api/v1/auth/logout` — revoke the current customer session.
- `GET /api/v1/account/addresses` — list addresses owned by the authenticated customer.
- `POST /api/v1/account/addresses` — add a Bangladesh delivery address; the first address becomes the default automatically.
- `PATCH /api/v1/account/addresses/:addressId` — update an owned address or atomically change the default.
- `DELETE /api/v1/account/addresses/:addressId` — delete an owned address and promote another address if the default was removed.
- `POST /api/v1/admin/auth/login` — admin sign-in by username or email.
- `POST /api/v1/admin/auth/refresh` — rotate the separate admin HttpOnly cookie; requires `X-Admin-Refresh-Request: 1`.
- `GET /api/v1/admin/auth/me` — resolve the active Owner/Manager and database session.
- `POST /api/v1/admin/auth/logout` — revoke the current admin session.
- `GET /api/v1/admin/settings/checkout` — Owner-only read of shipping/tax/COD settings.
- `PUT /api/v1/admin/settings/checkout` — Owner-only update of checkout settings with an audit event.
- `GET /api/v1/admin/settings/store` / `PUT /api/v1/admin/settings/store` — Owner-only bilingual store profile and public contact/social settings.
- `GET /api/v1/admin/team` — Owner-only team roster; `POST /api/v1/admin/team/invitations` creates a one-time Manager invitation token; `DELETE` invitation/manager routes revoke invitations or deactivate a Manager and revoke sessions.
- `POST /api/v1/admin/team/invitations/accept` — public one-time invitation acceptance with a 16–128 character password.
- `GET /api/v1/admin/catalog/products/:productId` — authenticated product detail, variant and media workspace data.
- `PUT /api/v1/admin/catalog/products/:productId/media/upload` — Owner/Manager-only raw image upload. The backend checks actual bytes, MIME signature and alt text, writes the object to S3-compatible storage, and registers it as the primary product image in PostgreSQL.
- Admin catalog routes provide product/category creation and editing, publish/archive controls, variant pricing/availability, and media URL registration; inventory adjustments are separately audited.

All monetary values are integer paisa (BDT × 100). Convert paisa to display Taka in the frontend adapter; do not use floating-point arithmetic for backend money calculations.

## Authentication, roles and OTP delivery

- Customer/admin passwords use Node.js scrypt with a random salt and versioned parameters.
- Customer and admin access JWTs use different audiences and expire after 15 minutes; an admin token cannot authenticate on customer routes or the reverse.
- Refresh tokens are random opaque values; only hashes are stored in PostgreSQL. Rotation invalidates the previous token. Customer sessions last 30 days; admin sessions last 12 hours.
- Refresh tokens are delivered in HttpOnly cookies. Production uses Secure + SameSite=None, exact-origin credentialed CORS and a required custom refresh header.
- Admin authorization resolves the current session and role from PostgreSQL for each request; deactivated users and revoked/expired sessions are rejected.
- OTP codes and destinations are HMAC-hashed before storage. OTPs expire after 10 minutes, allow at most five verification attempts and have a per-destination request limit.
- Password login failures are limited per IP + identifier. Password reset revokes all existing customer sessions.
- Admin login/logout and initial Owner creation are written to the audit log.
- API logs never include request bodies, authorization headers, OTPs, cookies, tokens or passwords.

The app currently has an injectable OTP delivery port but no configured email or SMS provider. Until a real provider is selected and credentials are deployed, OTP request endpoints correctly return `503 OTP_DELIVERY_NOT_CONFIGURED`; the backend does not pretend to send messages. Use the fake in-memory delivery adapter only in automated tests.

## Guest cart guarantees

Cart tokens are returned only once at creation and stored as hashes. Cart operations lock the cart row and variant row in PostgreSQL transactions, ignore client-supplied price, calculate totals from database price and reject quantities above the current available stock. Cart quantity is not a stock reservation. Checkout revalidates price/availability in PostgreSQL, creates immutable order-item and address snapshots, reserves stock, records a pending COD payment and consumes the cart in one transaction. Checkout is deliberately disabled until an Owner-controlled `checkout_config` setting exists with `shippingFeePaisa`, `taxRateBps` and `codEnabled`. Unsupported gateway methods return `503 PAYMENT_PROVIDER_NOT_CONFIGURED`.

## Database migrations

Migrations are immutable once applied. The migration runner:
- obtains a PostgreSQL advisory lock,
- applies each migration in a transaction,
- stores a SHA-256 checksum,
- rejects a changed checksum for an already-applied migration.

Build before running the production migration command:

```cmd
npm run build
npm run db:migrate
npm start
```

Never edit an applied migration. Add a new numbered SQL migration for schema changes.

## Not production-ready yet

The repository includes authenticated admin catalogue, inventory, order, customer, coupon, review, content, newsletter, analytics, team and settings APIs, corresponding admin workspaces, and direct product-image upload to a configured S3-compatible provider. Manager invitations are delivered manually: the one-time token is displayed once and must be shared through an approved secure channel. Local RustFS can exercise S3 upload/read/delete without a cloud subscription; production R2/S3 credentials and a public HTTPS domain remain unconfigured.

Still open: production email/SMS OTP delivery, MFA, production object-storage credentials/domain verification and live-provider acceptance, order cancellation/fulfilment and reserved-stock release/consumption lifecycle, payment gateway onboarding/callback verification/reconciliation/refunds, courier integration and COD remittance, notification delivery, newsletter confirmation delivery, account deletion/retention, backup/restore drills, OWASP/penetration testing, load testing and production runbooks. No payment, OTP, courier or live production media provider is claimed to be connected. Do not accept live orders or payments until provider credentials, owner-approved commercial data and end-to-end acceptance tests are complete.
