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
| B-01 | API foundation, environment validation, CORS, security headers, request IDs, JSON limit, shared DB rate limiting, health/readiness | Implemented in this branch |
| B-02 | PostgreSQL schema, migration runner, product/category catalog read APIs, variants/media/fragrance notes | Implemented in this branch |
| B-03 | Customer registration/login, email/phone OTP, password reset, refresh-token rotation, address book, guest identity | Not started |
| B-04 | Admin authentication, owner/manager authorization, MFA, session revocation, audit-log service and secure owner bootstrap | Schema foundation only |
| B-05 | Server-authoritative guest cart, variant validation, inventory reservation/release, coupon validation and price recalculation | Guest cart create/read/add/update/remove/clear APIs implemented; reservation, coupon application and checkout repricing remain open |
| B-06 | Transactional checkout, guest/registered orders, immutable item/address/price snapshots, order idempotency, COD | Schema foundation only |
| B-07 | Payment-provider adapter, initiation, signed callbacks/webhooks, verification, reconciliation, refund flow | Schema foundation only; provider choice and merchant credentials required |
| B-08 | Courier adapter, consignment creation, tracking callbacks, COD remittance and reverse shipment | Schema foundation only; courier agreement and API credentials required |
| B-09 | Email/SMS/WhatsApp notifications, review submission/moderation, newsletter confirmation, content/settings APIs | Schema foundation only |
| B-10 | Admin catalogue/inventory/order/customer/coupon/content APIs, analytics and export | Schema foundation only |
| B-11 | Security hardening, backup/restore drills, observability, load testing, OWASP testing and production deployment runbook | Not started |

## SRS traceability and current gaps

| SRS requirement | Current evidence | Remaining work / gate |
|---|---|---|
| Product catalogue, categories, names, descriptions, notes, sizes, BDT, stock and 3D model | PostgreSQL tables and read-only catalogue APIs | Admin write API, image/GLB storage policy, product data approval and frontend API adapter |
| Search, sort and filter | Read API supports query across product names, slug, short description, family, note names and tags; category/family/price filters and popularity/newest/price sorting | Verify against final owner-approved product catalogue |
| Product detail and 360° viewer metadata | API returns media, variants and note pyramid | Actual approved 3D assets and frontend integration |
| Guest and registered users, OTP, account profiles, saved addresses | Customer, session, OTP and address schema | Secure auth services, OTP provider, rate limits by destination, consent and deletion workflow |
| Cart and checkout | Guest cart endpoints use random opaque token, hash-only persistence, DB-derived BDT prices, 30-day expiry and transactional cart/variant row locks; PostgreSQL integration test covers concurrent stock contention | Inventory is not reserved by cart; checkout must reprice/revalidate and reserve inventory atomically. Registered-user cart merge, shipping/tax rules and order state machine remain open |
| Coupon and discounts | Coupon/redemption schema | Atomic validation and redemption service with concurrency tests |
| bKash, Nagad, Rocket, cards and COD | Payment schema and method enum | Gateway choice, merchant account, sandbox/live credentials, callback signing and reconciliation. COD can be implemented separately after delivery terms are approved |
| Courier, real-time tracking and COD collection | Shipment schema | Pathao/eCourier (or chosen provider) agreement, API keys, callback verification and delivery/COD settlement rules |
| Admin owner/manager roles, products, inventory, orders, customers, reports and settings | Admin role/session/audit schema foundation | Authentication, role guards, services, dashboards and audit coverage |
| Reviews and moderation | Review schema with pending/approved/rejected states | Verified-purchase policy, APIs, moderation and abuse controls |
| Newsletter | Subscriber schema | Confirmation/unsubscribe flow and email provider |
| Analytics and exports | Product sales counter and audit/order data foundations | Analytics event contract, reporting queries and export permissions |
| Privacy/security and reliability | TLS-required production config, request limits, parameterized SQL, redacted logs, migration locking | Threat model, penetration test, backup/restore, retention, deletion and load testing |

## External inputs still required from the SRS owner

The SRS identifies company address/trade licence/TIN, final product names/sizes/prices, shipping rates, return terms and legal policy language as TBD. Payment and courier services also require merchant/provider onboarding and API credentials. These are release blockers, not values to invent in code.

## Acceptance gates

No phase is considered complete from compilation alone. Each phase must provide:
1. Unit tests for validation and business rules.
2. PostgreSQL integration tests for persistence, constraints and rollback behavior.
3. Negative tests for malformed input, unauthorized access and invalid state transitions.
4. Concurrency/idempotency tests where money or inventory changes.
5. A current CI run for the exact commit SHA.
6. An updated traceability table and documented unresolved external dependencies.

The current B-01/B-02/B-05 guest-cart slice does not authorize production orders or live payments. Cart contents are not stock reservations and may become unavailable before checkout.
