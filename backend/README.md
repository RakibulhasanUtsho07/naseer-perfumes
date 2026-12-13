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
- `POST /api/v1/auth/register` — create an unverified customer account.
- `POST /api/v1/auth/otp/request` — request email/phone verification or password-reset code.
- `POST /api/v1/auth/otp/verify` — verify a six-digit code; password reset also accepts `newPassword`.
- `POST /api/v1/auth/login` — sign in using verified email or Bangladeshi mobile number and password.
- `POST /api/v1/auth/refresh` — rotate the HttpOnly refresh cookie; requires `X-Refresh-Request: 1`.
- `GET /api/v1/auth/me` — resolve current customer from a bearer access token.
- `POST /api/v1/auth/logout` — revoke the current session.

All monetary values are integer paisa (BDT × 100). Convert paisa to display Taka in the frontend adapter; do not use floating-point arithmetic for backend money calculations.

## Authentication and OTP delivery

- Passwords use Node.js scrypt with a random salt and a versioned parameter string.
- Access tokens are HMAC-SHA256 signed and expire after 15 minutes.
- Refresh tokens are random opaque values; only hashes are stored in PostgreSQL. Refresh rotates the stored hash and old refresh tokens cannot be replayed.
- Refresh tokens are delivered in an HttpOnly cookie. Production uses Secure + SameSite=None, exact-origin credentialed CORS and a required custom refresh header.
- OTP codes and destinations are HMAC-hashed before storage. OTPs expire after 10 minutes, allow at most five verification attempts and have a per-destination request limit.
- Password login failures are limited per IP + destination. Password reset revokes all existing customer sessions.
- API logs never include request bodies, authorization headers, OTPs, cookies or tokens.

The app currently has an injectable OTP delivery port but no configured email or SMS provider. Until a real provider is selected and credentials are deployed, OTP request endpoints correctly return `503 OTP_DELIVERY_NOT_CONFIGURED`; the backend does not pretend to send messages. Use the fake in-memory delivery adapter only in automated tests.

## Guest cart guarantees

Cart tokens are returned only once at creation and stored as hashes. Cart operations lock the cart row and variant row in PostgreSQL transactions, ignore client-supplied price, calculate totals from database price and reject quantities above the current available stock. Cart quantity is not a stock reservation; checkout must revalidate price and reserve inventory atomically.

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

Customer authentication and guest cart foundations are implemented, but this is not the completed e-commerce backend. Real OTP delivery, admin authentication/authorization, admin CRUD, inventory reservation/release, coupons, transactional checkout/order lifecycle, payment gateway adapters/callback verification, courier APIs, notifications, review moderation, analytics, account deletion/retention and production backup/restore drills remain open. No payment or courier provider is claimed to be connected. Do not accept live orders or payments until those modules, provider credentials, owner-approved commercial data and end-to-end acceptance tests are complete.
