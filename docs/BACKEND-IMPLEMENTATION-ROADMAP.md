# Naseer Perfumes — Backend Implementation Roadmap

**Source of requirements:** `Naseer Perfumes E-Commerce Website — SRS v1.0`, dated 2026-12-03. The SRS is a draft and contains owner-supplied TBD items. This roadmap does not silently convert a TBD into a product or legal fact.

## Architecture decision

- Separate Node.js 24 LTS + Express 5 REST service in `backend/`.
- PostgreSQL as the relational source of truth.
- TypeScript strict mode, Zod input/config validation, `pg` parameterized queries.
- API prefix `/api/v1`; JSON error envelope and request correlation IDs.
- Integer paisa storage for BDT monetary values.
- Numbered SQL migrations are immutable after application and checksum-verified.
- Secrets stay in deployment environment variables; no credentials are committed.

## Implementation phases

| Phase | Scope | Status |
|---|---|---|
| B-01 | API foundation, environment validation, CORS, security headers, request IDs, JSON limit, shared DB rate limiting, health/readiness | Implemented |
| B-02 | PostgreSQL schema, migration runner, product/category catalog read APIs, variants/media/fragrance notes | Implemented |
| B-03 | Customer registration/login, email/phone OTP, password reset, refresh-token rotation, address book, guest identity | Customer registration, scrypt password verification, email/phone OTP lifecycle, reset, channel-specific login verification, 15-minute access tokens, rotating 30-day refresh sessions and logout/revocation implemented. Customer address list/create/update/delete APIs enforce session authentication and ownership, serialize mutations on the customer row, enforce one default with a partial unique index, and promote a replacement default on clear/delete. Registered customer order list/detail APIs are session-authenticated, pagination-bounded and customer-ID scoped; detail returns immutable order/item/payment/shipment snapshots. Real OTP delivery provider remains an external dependency |
| B-04 | Admin authentication, owner/manager authorization, MFA, session revocation, audit-log service and secure owner bootstrap | Owner login, 12-hour revocable/rotating session, separate admin JWT audience, DB-backed Owner/Manager role guard, login/logout/owner-bootstrap audit events and one-time advisory-locked CLI Owner bootstrap implemented. Owner-only Manager lifecycle now includes one-time invitations (48-hour expiry, hash-only token storage, rate-limited acceptance), team listing, invitation revocation and Manager deactivation with immediate session revocation. MFA remains open |
| B-05 | Server-authoritative cart, variant validation, inventory reservation/release, coupon validation and price recalculation | Guest cart create/read/add/update/remove/clear APIs implemented; cart is not a stock reservation; checkout is the reservation boundary |
| B-06 | Transactional checkout, guest/registered orders, immutable item/address/price snapshots, order idempotency, COD | COD-only transactional checkout implemented with server-derived prices, configurable shipping/tax, coupon validation, immutable snapshots, stock reservation, pending COD payment row, guest order token and same-key replay. PostgreSQL integration covers missing-settings rollback, coupon calculations, idempotency, and concurrent last-stock contention. Owner settings API and role-protected admin order dashboard are implemented. Order transitions are transactionally validated; cancellation releases reserved inventory, delivery consumes it, and COD collection is a separately audited action |
| B-07 | Payment-provider adapter, initiation, signed callbacks/webhooks, verification, reconciliation, refund flow | Schema foundation only; provider choice and merchant credentials required |
| B-08 | Courier adapter, consignment creation, tracking callbacks, COD remittance and reverse shipment | Schema foundation only; courier agreement and API credentials required |
| B-09 | Email/SMS/WhatsApp notifications, review submission/moderation, newsletter confirmation, content/settings APIs | Verified-purchase reviews, Owner/Manager moderation, double-opt-in newsletter and public content-page/banner APIs implemented; actual email delivery adapter, campaign sending and content policy approval remain open |
| B-10 | Admin catalogue/inventory/order/customer/coupon/content APIs, analytics and export | Admin catalogue, inventory, order fulfilment, coupon, customer, review moderation, newsletter, content, Owner-controlled store profile and read-only analytics APIs implemented; campaign delivery, CSV export and advanced reporting remain open |
| B-11 | Security hardening, backup/restore drills, observability, load testing, OWASP testing and production deployment runbook | Not started |

## SRS traceability and current gaps

| SRS requirement | Current evidence | Remaining work / gate |
|---|---|---|
| Product catalogue, categories, names, descriptions, notes, sizes, BDT, stock and 3D model | PostgreSQL tables and read-only catalogue APIs | Admin write API, image/GLB storage policy, product data approval and frontend API adapter |
| Search, sort and filter | Search spans product names, slug, short description, family, note names and tags; category/family/price filters and popularity/newest/price sorting | Verify against final owner-approved product catalogue |
| Product detail and 360° viewer metadata | API returns media, variants and note pyramid | Actual approved 3D assets and frontend integration |
| Guest and registered users, OTP, account profiles, saved addresses | Customer registration, scrypt password checks, destination-hashed OTP challenges, email/phone channel verification, reset, rotating sessions, logout and login/OTP rate buckets. Saved-address CRUD is authenticated and owner-scoped; single-default updates and promotion are transactionally serialized and DB-constrained | Real email/SMS sender, account deletion/retention and frontend cookie/access-token integration |
| Cart and checkout | Guest cart endpoints use random opaque token, hash-only persistence, DB-derived BDT prices, 30-day expiry and transactional cart/variant row locks. COD checkout revalidates live price/stock, locks variants, calculates coupon/shipping/tax in integer paisa, writes immutable order/address snapshots, reserves inventory, writes a pending COD payment and consumes the cart atomically. Idempotency retry and concurrent last-unit checkout are PostgreSQL integration-tested | Owner-managed `checkout_config` now controls shipping fee, tax basis points and COD enablement, with transactional updates and audit events. Order status transitions and customer-visible status history are implemented. Cancellation releases reservations and delivery consumes them atomically; returns remain a manual inspection/refund workflow. Gateway payment methods fail closed; no courier/provider is connected |
| Coupon and discounts | Percentage/fixed-paisa campaign management, date/usage constraints, audited Owner/Manager APIs, and checkout redemption with row locking and usage counters | Add concurrent coupon-redemption tests and owner-approved campaign rules |
| bKash, Nagad, Rocket, cards and COD | Payment schema and method enum | Gateway choice, merchant account, sandbox/live credentials, callback signing and reconciliation. COD can be implemented separately after delivery terms are approved |
| Courier, real-time tracking and COD collection | Shipment schema | Chosen courier agreement, API keys, callback verification and delivery/COD settlement rules |
| Admin owner/manager roles, products, inventory, orders, customers, reports and settings | Initial Owner bootstrap, admin login, separate JWT audience, DB-verified session/role guard, Owner-only Manager invitations/activation/deactivation, invitation revocation and audit events | Manager invite/deactivation, MFA, admin catalogue/inventory/order/customer/coupon/content APIs, dashboard, reports and audit coverage for all mutations |
| Reviews and moderation | Review schema with pending/approved/rejected states | Verified-purchase policy, APIs, moderation and abuse controls |
| Newsletter | Subscriber schema | Confirmation/unsubscribe flow and email provider |
| Analytics and exports | Product sales counter and audit/order data foundations | Analytics event contract, reporting queries and export permissions |
| Privacy/security and reliability | TLS-required production config, scrypt passwords, audience-scoped signed tokens, rotating hashed refresh tokens, DB-backed role/session checks, OTP/login limits, parameterized SQL, redacted logs and migration locking | Threat model, penetration test, backup/restore, retention, deletion and load testing |

## External inputs still required from the SRS owner

The SRS identifies company address/trade licence/TIN, final product names/sizes/prices, shipping rates, return terms and legal policy language as TBD. Payment and courier services require provider onboarding and API credentials. OTP delivery additionally requires an approved email/SMS provider and API credentials. These are release blockers, not values to invent in code.

## Acceptance gates

No phase is considered complete from compilation alone. Each phase must provide:
1. Unit tests for validation and business rules.
2. PostgreSQL integration tests for persistence, constraints and rollback behavior.
3. Negative tests for malformed input, unauthorized access and invalid state transitions.
4. Concurrency/idempotency tests where money or inventory changes.
5. A current CI run for the exact commit SHA.
6. An updated traceability table and documented unresolved external dependencies.

The current B-01/B-02/B-03/B-04/B-05/B-06 foundation still does not authorize production launch. Checkout returns 503 until Owner-controlled shipping/tax/COD settings exist; online payment and courier providers are not connected. Manual courier onboarding, return/refund processing and real payment-provider integrations remain launch blockers; COD status and inventory transitions are internally enforced.


## Admin team lifecycle (B-04 extension)

- Owner-only endpoints: `GET /api/v1/admin/team`, `POST /api/v1/admin/team/invitations`, `DELETE /api/v1/admin/team/invitations/:invitationId`, and `DELETE /api/v1/admin/team/managers/:managerId`.
- Public invite acceptance: `POST /api/v1/admin/team/invitations/accept`. The invitation is a 384-bit random bearer token; only its SHA-256 hash is persisted, it expires after 48 hours, and it can be accepted once. Acceptance requires a 16+ character password.
- No email sender is claimed. The token is returned once to an authenticated Owner for manual delivery through an approved secure channel. It must never be placed in logs, analytics, or support tickets.
- Manager deactivation is transactional: mark inactive, revoke every active Manager session, and record an audit event. Owners cannot be deactivated through this Manager-only endpoint.
- Invitation acceptance attempts are IP-keyed/HMAC-keyed and limited using the existing PostgreSQL-backed auth attempt store.
- This does not complete admin MFA, fine-grained feature permissions, or the admin catalogue/order/settings APIs. These remain launch gates.


## Registered customer order history

- `GET /api/v1/account/orders?page=1&limit=10` lists only the authenticated customer's orders. Page size is bounded (1–50), newest orders appear first, and the response reports `hasMore`.
- `GET /api/v1/account/orders/:orderNumber` returns only an order belonging to the authenticated customer, with immutable item/price/address snapshots and safe payment/shipment status fields. A different customer's order returns 404 even when the order number is known.
- Guest checkout order lookup remains a separate capability-token flow at `GET /api/v1/orders/:orderNumber`; guest and customer credentials are not interchangeable.


## Admin order fulfilment lifecycle

- Owner and Manager can list/search/filter orders and read full order snapshots through `/api/v1/admin/orders`.
- Allowed transitions are `pending → confirmed → processing → shipped → delivered`, with cancellation allowed only before shipment and return recorded only from delivered. Invalid transitions return 409.
- Shipped requires a manually entered courier name and optional HTTPS tracking URL/reference; this is not a courier API integration.
- Cancellation releases the order's reserved units. Delivery consumes both `stock_reserved` and `stock_on_hand`. Both inventory movement and status/audit events commit in the same PostgreSQL transaction.
- COD collection is a separate Manager/Owner action, available only after delivery. It updates the payment/order status and clears outstanding COD amount; no online gateway is simulated.
- Return status requires a note and does not automatically re-add stock or issue a refund. Physical inspection and refund processing remain manual gates.


## Admin catalog and inventory APIs

- Owner/Manager can manage categories, draft products, variants and HTTPS media metadata under `/api/v1/admin/catalog`.
- Publishing is blocked until a product has an active category, English and Bangla names, short/full descriptions, an active variant, and an active primary image with alt text.
- Product variant create/update payloads cannot directly change stock. All stock movements use `/api/v1/admin/inventory/adjustments`, with row locking, reason, note, immutable movement history and audit log. A negative adjustment cannot drop on-hand below reserved stock.
- Media endpoints register an already-hosted HTTPS asset; file uploads/object-storage credentials are not fabricated.


## Admin coupon management

- Owner and Manager can list/search/filter campaigns with bounded pagination through `GET /api/v1/admin/coupons`.
- `POST /api/v1/admin/coupons` creates percentage or fixed-paisa campaigns with minimum order, optional maximum discount, scheduled start/expiry, overall usage cap and per-customer redemption limit.
- `PATCH /api/v1/admin/coupons/:couponId` updates campaign terms or deactivates a coupon. Hard deletion and direct changes to `total_uses` are not exposed.
- Code uniqueness, percentage bounds, date ordering and usage-cap consistency are validated. Every create/update is written with an admin audit event in the same transaction.
- Checkout remains authoritative: it locks the coupon row, enforces date/minimum/usage limits and increments usage plus the redemption record within the order transaction. No frontend coupon dashboard or email campaign delivery is included in this API slice.


## Admin customer management

- Owner and Manager can search/filter customers with bounded pagination through `GET /api/v1/admin/customers`; `GET /api/v1/admin/customers/:customerId` returns safe profile and aggregate order metrics only.
- Password hashes, refresh-token hashes, OTP challenges and access credentials are never selected for admin responses.
- `PATCH /api/v1/admin/customers/:customerId/status` can block or reactivate a customer. Blocking and revoking every active session commit with the audit event in one transaction.
- A pending/unverified customer cannot be activated by an admin; at least one email or phone verification timestamp is required.
- Customer login session creation locks and re-checks the customer row in the same transaction. This serializes login against admin blocking so a concurrent login cannot leave a fresh session alive after a block.
- Customer deletion, address inspection, direct password changes, and customer-facing UI are not included in this API slice.


## Review submission and moderation

- Authenticated customers can submit one review per published product only when they own a delivered order containing that product. The order is recorded on the review as verified-purchase evidence.
- New reviews always enter `pending`; customer-supplied status, customer ID, moderator ID and moderation timestamps are not accepted.
- Owner/Manager review queue: `GET /api/v1/admin/reviews?status=pending`. Moderation: `PATCH /api/v1/admin/reviews/:reviewId/moderation` with `approved` or `rejected` and an optional moderation note. Changes and actor identity are audited in the same transaction.
- Public `GET /api/v1/products/:slug/reviews` exposes approved reviews only, plus an aggregate count/average. Pending and rejected reviews remain visible only to their author and authorized admins.
- Migration 007 adds order linkage, moderation notes and a unique customer/product review constraint. It refuses to apply if existing duplicate customer/product reviews need owner reconciliation; it does not delete or merge them.

## Newsletter subscriber management

- `POST /api/v1/newsletter/subscribe` starts a 24-hour double-opt-in flow. Confirmation and unsubscribe bearers are random 256-bit tokens; only purpose-bound keyed hashes are stored. Responses never return bearer tokens.
- `POST /api/v1/newsletter/confirm` activates a pending address only with a valid, unexpired confirmation token. `POST /api/v1/newsletter/unsubscribe` consumes its unsubscribe token and revokes consent.
- Owner/Manager can list/search/filter subscribers with bounded pagination at `GET /api/v1/admin/newsletter/subscribers`, and record an admin unsubscribe with `POST /api/v1/admin/newsletter/subscribers/:subscriberId/unsubscribe`.
- No email provider or campaign sender is claimed. The API requires an injected `NewsletterDelivery` adapter and fails closed with 503 when one is not configured; campaign authoring/sending remains open.


## Content pages and homepage banners

- Owner/Manager can create, search, list and update content pages under `/api/v1/admin/content/pages`. Pages are bilingual and store an allow-listed JSON content-block model (heading, paragraph, HTTPS image, HTTPS link); arbitrary HTML is not accepted.
- Draft pages are private to authorized admins. Public `GET /api/v1/content/pages/:slug` returns published pages only. Publishing requires non-empty content blocks and bilingual titles.
- Owner/Manager can create, list, update, schedule and deactivate homepage banners under `/api/v1/admin/content/banners`. Public `GET /api/v1/content/banners` returns only active banners inside their configured start/end window.
- Migration 008 creates `content_pages` and `homepage_banners` with constrained slugs, JSON arrays, publication timestamps and schedule checks. Existing site settings are reused; no values are invented for the store.

## Store profile and admin analytics

- Owner-only `GET/PUT /api/v1/admin/settings/store` manages the bilingual store profile and support/social/logo fields. Updates are transactional and audited; the public `GET /api/v1/store/settings` reads only the explicitly public `store_profile` key. Checkout settings remain private and separately Owner-controlled.
- Owner/Manager read-only `GET /api/v1/admin/analytics/overview?from=YYYY-MM-DD&to=YYYY-MM-DD` returns bounded (maximum 366 days) order, delivered/cancelled/open counts, newly registered customers, order value, paid/collected payment totals, daily orders and collected payments, and top products by delivered units.
- Collected revenue is sourced only from payment rows in `paid` state with a `paid_at` timestamp. Delivered COD orders are not treated as collected until the COD payment is marked paid. Returned/cancelled order values are excluded from the order-value metric.
- CSV exports, campaign sends, payment-provider reconciliation, and financial accounting reports remain separate work; this endpoint is an operational dashboard summary, not a statutory ledger.
