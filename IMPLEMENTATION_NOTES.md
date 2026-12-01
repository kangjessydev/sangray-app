# Implementation notes and important caveats

## Important correction: scheduled pickup

`orders.scheduled_at` is nullable for ASAP pickup and populated for scheduled pickup. Delivery is currently ASAP-only, so delivery orders must have `scheduled_at IS NULL`. The database constraint intentionally permits either value for pickup.

## Drizzle schema vs SQL migration

`src/database/schema.ts` defines the application-facing Drizzle schema and common indexes/checks. `0000_initial.sql` additionally defines PostgreSQL-specific exclusion constraints that are best kept explicit in SQL:
- Active delivery distance zones cannot overlap.
- Active pricing rules cannot overlap for the same delivery type and zone (global rules use a reserved all-zero UUID sentinel in the expression).

Keep those exclusion constraints in the committed migration. If future generated migrations touch these tables, inspect generated SQL before applying it. Do not allow an auto-generated migration to silently drop custom constraints.

## Business rules not expressible as simple row constraints

The service layer must enforce:
- Variant belongs to the selected product; addon options belong to addon groups for that product.
- Selected addon counts satisfy each group's min/max selection rules.
- Order total equals item subtotal + delivery fee - discounts.
- Exactly one valid successful payment settles an order; payment attempts may be repeated.
- Legal order and delivery status transitions.
- Pickup schedule falls within the applicable opening window and preparation/advance-booking rules.
- Delivery method selection uses the configured radius and GoSend limit.
- A delivery record exists exactly when order_type is delivery. (Cross-table invariant; enforce in checkout transaction/service.)
- `orders.payment_status` is reconciled from payment records and COD collection events.

## Operational data and privacy

- Never store raw guest tracking tokens; store only a cryptographic hash. Return the raw token once at checkout.
- Do not expose customer phone/address through public catalog or order-number lookup.
- Define a retention/deletion policy for customer PII before production.
- Store provider webhook payloads only as long as operational/legal needs require; redact secrets and payment credentials.

## Known design choice to revisit

The current schema stores one `deliveries` row per order. If later you need multiple delivery attempts, split attempts into a child table and keep a stable delivery aggregate per order.
