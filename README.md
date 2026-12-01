# Cafe Ordering — Technical Blueprint (MVP)

Baseline stack:
- Node.js LTS + TypeScript
- NestJS REST API
- PostgreSQL
- Drizzle ORM + drizzle-kit
- Vue 3 + Vite PWA (frontend decision accepted as baseline)
- VPS deployment (baseline; sizing/provider remains TBD)

## Architecture decisions

1. **Modular monolith**: one NestJS deployable, separated by business domain. No microservices, Redis, or message broker in MVP.
2. **API-first**: customer PWA, admin UI, and courier view use the same versioned REST API.
3. **PostgreSQL is the source of truth** for prices, availability, delivery rules, orders, payments, and status history.
4. **Money** is stored as `BIGINT` rupiah. Do not convert arbitrary PostgreSQL BIGINT values to JS `number`; use `bigint` internally and serialize as decimal strings in JSON.
5. **IDs** use UUID. Human-readable `order_number` is separate and generated server-side.
6. **Snapshots** preserve product names/prices, addons, customer/address details, promotion effects, and delivery pricing at checkout time.
7. **No customer account/address book**. Guest order stores customer data only as an order snapshot.
8. **Manual stock** means `products.is_available` and variant/addon availability flags; no inventory ledger in MVP.
9. **Delivery selection**: straight-line distance <= 3,000m selects cafe courier; beyond that selects GoSend estimate, subject to a configurable maximum distance. GoSend API is not integrated.
10. **Pickup** supports ASAP (`scheduled_at IS NULL`) and scheduled pickup. Slot capacity is unlimited.
11. **Tracking** is status-history based, protected by a high-entropy guest token. No live GPS.
12. **Business timezone** is `Asia/Jakarta`; timestamps are stored as `TIMESTAMPTZ`.

## Repository layout

```text
cafe-ordering/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── common/                  # guards, pipes, filters, decorators
│   ├── database/
│   │   ├── database.module.ts
│   │   ├── schema.ts
│   │   └── migrations/
│   ├── infrastructure/          # payment, maps/distance, storage, notifications
│   └── modules/
│       ├── auth/                 # admin authentication and authorization
│       ├── catalog/              # categories, products, variants, addons
│       ├── operations/           # opening hours, exceptions, pickup rules, pause
│       ├── pricing/              # quote, delivery fee, promotion calculation
│       ├── checkout/             # validation + atomic order creation
│       ├── orders/               # order lifecycle and history
│       ├── payments/             # payment attempts, webhook processing
│       ├── deliveries/           # courier assignment, GoSend estimate, status
│       ├── tracking/             # guest token tracking endpoint
│       ├── notifications/        # transactional notifications
│       └── reporting/            # operational and sales summaries
├── drizzle.config.ts
├── package.json
└── tsconfig.json
```

Each domain module should own its controller, application service, DTO, and domain rules. Avoid a generic repository abstraction unless a concrete need appears. Controllers should not contain pricing or state-transition logic.

## Initial API surface

### Public
- `GET /api/v1/catalog`
- `GET /api/v1/catalog/:slug`
- `GET /api/v1/operations/status`
- `POST /api/v1/checkout/quote`
- `POST /api/v1/checkout`
- `GET /api/v1/tracking/:token`

### Admin / courier (authenticated)
- `POST /api/v1/admin/auth/login`
- `GET /api/v1/admin/orders`
- `PATCH /api/v1/admin/orders/:id/status`
- CRUD `/api/v1/admin/products`
- CRUD `/api/v1/admin/promotions`
- CRUD `/api/v1/admin/delivery-rules`
- CRUD `/api/v1/admin/operations`
- `PATCH /api/v1/courier/deliveries/:id/status`

### Payment provider
- `POST /api/v1/webhooks/payments/:provider`

## Transaction and reliability rules

- Checkout must recalculate all prices on the server; never trust client-supplied price, discount, or shipping values.
- Require an `Idempotency-Key` header on checkout. Same key + same request hash returns the original result; same key + different request hash returns `409 Conflict`.
- Create order, items, item addons, discounts, delivery, initial histories, and payment attempt (if applicable) in one PostgreSQL transaction.
- Do not call a payment gateway while holding a database transaction open. Commit the order/payment attempt first, then create the gateway transaction; persist the provider reference and handle failures/retries.
- Webhook signature must be verified before processing. Insert provider event under unique `(provider, provider_event_id)`; duplicate events must be harmless.
- Payment state transitions must be monotonic and validated. A late/duplicate callback must not resurrect a cancelled or expired order without an explicit recovery policy.
- Status updates and matching history rows must be written in the same transaction.
- Use optimistic concurrency (`updated_at` or a dedicated version column) for admin status changes to avoid stale updates.
- All API errors use a consistent envelope; never expose raw SQL, secrets, or gateway payloads to customers.

## Delivery calculation

1. Calculate straight-line distance from cafe coordinates to customer coordinates.
2. If distance <= configured `own_delivery_radius_m` (initially 3,000), choose `cafe_courier`.
3. Otherwise choose `gosend_estimate`, only if within configured GoSend maximum distance. That maximum remains TBD.
4. Estimate road distance using a configurable correction factor; the factor is an approximation, not a route API result.
5. Calculate fee from the selected effective pricing rule. Store the rule inputs and resulting estimate in `deliveries.pricing_rule_snapshot`.
6. For GoSend, label the amount as an estimate. Record actual external cost and subsidy separately when known; do not claim the estimate is a confirmed provider fare.

## Operating hours and scheduling

- `business_hours.day_of_week` uses ISO weekday: Monday=1 through Sunday=7.
- Overnight opening windows are represented by `closes_next_day=true`.
- `business_exceptions` override weekly hours for a specific local date.
- Pickup scheduling validates local cafe time, opening window, exception override, preparation buffer, and advance-booking horizon.
- The database stores absolute instants in `TIMESTAMPTZ`; API accepts/returns ISO-8601 timestamps. UI displays `Asia/Jakarta`.

## Migration workflow

```bash
npm install
cp .env.example .env
# Set DATABASE_URL
npm run db:apply-initial
# For subsequent changes, generate/review forward migrations with drizzle-kit
npm run db:generate
npm run db:studio
```

The checked-in SQL migration is hand-authored and includes PostgreSQL exclusion constraints. Apply the initial baseline with `npm run db:apply-initial` (requires the PostgreSQL `psql` client). Keep SQL migrations committed and reviewed. Before using `drizzle-kit migrate` for later generated migrations, establish Drizzle Kit migration metadata/snapshot from this baseline and verify it against the live schema; do not assume the hand-authored baseline alone is a generated Drizzle snapshot. Do not edit an already-applied migration; create a forward migration instead.

## Still TBD before production

- Cafe name, address, latitude/longitude
- Final delivery zone boundaries and all fee values
- GoSend maximum supported distance and estimate methodology
- Minimum order, preparation buffer, advance-booking horizon
- Payment gateway/provider and supported payment methods
- Refund/cancellation policy and payment expiry duration
- Data retention period for customer phone/address snapshots
- VPS provider, sizing, backup retention, monitoring, object storage
- Whether admin/courier/customer frontends share one Vue app or separate builds
