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

Edit `backend\.env` and replace the sample password in both `POSTGRES_PASSWORD` and `DATABASE_URL` with the same long random local password before starting the database. Keep this file private.

The API listens on `http://localhost:4000`.

## Endpoints in this foundation slice

- `GET /health/live` — process liveness; does not require PostgreSQL.
- `GET /health/ready` — readiness check against PostgreSQL.
- `GET /api/v1` — API discovery.
- `GET /api/v1/categories` — active categories and published-product counts.
- `GET /api/v1/products` — published products with pagination, category/family filters, price filters and sorting.
- `GET /api/v1/products/:slug` — product detail, active variants, media and fragrance notes.

Catalogue filters: `q`, `category`, `family`, `minPricePaisa`, `maxPricePaisa`, `sort`, `page`, and `limit`. Sort values: `popular`, `newest`, `price_asc`, `price_desc`.

All prices are represented as integer paisa to avoid floating-point money errors. The API currency is fixed to BDT in this schema. Convert paisa to display Taka in the frontend adapter; do not multiply or divide money values with floating-point arithmetic in the backend.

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

## Security baseline

- Exact CORS allowlist; no wildcard origins and no credentialed cross-origin cookies.
- Production configuration requires verified database TLS and HTTPS browser origins.
- Helmet security headers; Express fingerprinting disabled.
- JSON payload cap (32 KB), request IDs and structured request logs.
- PostgreSQL-backed rate limit shared across API replicas; only hashed client IP keys are stored.
- Parameterized SQL for all catalogue filters.
- API errors do not expose database messages, SQL, stack traces or secrets.
- Order, payment and idempotency tables are designed to retain immutable price/address snapshots.
- Do not store card numbers, card security codes, payment OTPs or raw gateway secrets in this application.

## Not production-ready yet

This is the first backend implementation slice, not the completed e-commerce backend. Authentication, OTP delivery, admin authorization, cart/checkout transaction services, stock reservation, coupons, order lifecycle, payment gateway callbacks, courier integration, notifications, review moderation, analytics and data-deletion workflows remain staged work. No payment or courier provider is claimed to be connected. Do not accept live orders through this API until those modules, production secrets, backups and end-to-end acceptance tests are complete.
