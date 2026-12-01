-- Migrasi maju idempoten (zero data loss) untuk Batch P1-B Fase 1A:
-- 1. Guard kuota & persentase promotions (usage_count <= usage_limit, percentage <= 100, case-insensitive lower(code))
-- 2. Guardrails moneter orders & payments + partial unique index payments (pending/processing & paid/refunded)
-- 3. Proteksi ON DELETE RESTRICT untuk 8 FK transaksi kritis (po_batches & master data transaksi — ADR-016 K5)

ALTER TABLE "promotions" DROP CONSTRAINT IF EXISTS "promotions_usage_ck";
--> statement-breakpoint
ALTER TABLE "promotions"
  ADD CONSTRAINT "promotions_usage_ck" CHECK (
    "usage_count" >= 0
    AND ("usage_limit" IS NULL OR "usage_limit" > 0)
    AND ("usage_limit" IS NULL OR "usage_count" <= "usage_limit")
    AND ("max_uses_per_customer" IS NULL OR "max_uses_per_customer" > 0)
  );
--> statement-breakpoint
ALTER TABLE "promotions" DROP CONSTRAINT IF EXISTS "promotions_percentage_max_ck";
--> statement-breakpoint
ALTER TABLE "promotions"
  ADD CONSTRAINT "promotions_percentage_max_ck" CHECK (
    "discount_type" <> 'percentage' OR "discount_value" <= 100
  );
--> statement-breakpoint
DROP INDEX IF EXISTS "promotions_code_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "promotions_code_lower_uq"
  ON "promotions" (lower("code"))
  WHERE ("code" IS NOT NULL);
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_monetary_consistency_ck";
--> statement-breakpoint
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_monetary_consistency_ck" CHECK (
    "product_discount_total" <= "subtotal"
    AND "delivery_discount" <= "delivery_fee"
    AND "total_amount" = ("subtotal" - "product_discount_total") + ("delivery_fee" - "delivery_discount")
  );
--> statement-breakpoint
ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_paid_amount_positive_ck";
--> statement-breakpoint
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_paid_amount_positive_ck" CHECK (
    "status" <> 'paid' OR "amount" > 0
  );
--> statement-breakpoint
DROP INDEX IF EXISTS "payments_order_paid_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payments_order_paid_uq"
  ON "payments" ("order_id")
  WHERE ("status" IN ('paid', 'partially_refunded', 'refunded'));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payments_order_active_pending_uq"
  ON "payments" ("order_id")
  WHERE ("status" IN ('pending', 'processing'));
--> statement-breakpoint
DO $$
DECLARE
  rec record;
  old_con text;
BEGIN
  FOR rec IN
    SELECT *
    FROM (
      VALUES
        ('promotions', 'po_batch_id', 'po_batches', 'promotions_po_batch_id_po_batches_id_fk'),
        ('orders', 'po_batch_id', 'po_batches', 'orders_po_batch_id_po_batches_id_fk'),
        ('orders', 'payment_method_id', 'payment_methods', 'orders_payment_method_id_fkey'),
        ('order_discounts', 'promotion_id', 'promotions', 'order_discounts_promotion_id_fkey'),
        ('order_items', 'product_id', 'products', 'order_items_product_id_fkey'),
        ('order_items', 'variant_id', 'product_variants', 'order_items_variant_id_fkey'),
        ('payments', 'payment_method_id', 'payment_methods', 'payments_payment_method_id_fkey'),
        ('deliveries', 'shipping_method_id', 'shipping_methods', 'deliveries_shipping_method_id_shipping_methods_id_fk')
    ) AS t(tbl, col, ref_tbl, new_con_name)
  LOOP
    FOR old_con IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.contype = 'f'
        AND c.conrelid = format('public.%I', rec.tbl)::regclass
        AND a.attname = rec.col
    LOOP
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', rec.tbl, old_con);
    END LOOP;

    EXECUTE format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I("id") ON DELETE RESTRICT',
      rec.tbl,
      rec.new_con_name,
      rec.col,
      rec.ref_tbl
    );
  END LOOP;
END $$;
