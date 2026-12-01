-- Fix-1: Audit Hardening Migration (100% Idempotent, Zero Data Loss)
-- Closes: F-C14, F-C06 (DB), F-C11 (DB), F-H03, F-H12 (DB), F-H16 (DB), F-M14, F-M15, F-M16 (DB)

-- 1. [F-C14] Guarantee columns & constraints from orphan 0007_promotions_po_courier.sql on fresh DBs
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "po_batch_id" uuid;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "applicable_courier" varchar(30) DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "is_auto_apply" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotions_po_batch_id_po_batches_id_fk'
  ) THEN
    ALTER TABLE "promotions"
      ADD CONSTRAINT "promotions_po_batch_id_po_batches_id_fk"
      FOREIGN KEY ("po_batch_id") REFERENCES "public"."po_batches"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotions_courier_ck'
  ) THEN
    ALTER TABLE "promotions"
      ADD CONSTRAINT "promotions_courier_ck"
      CHECK ("applicable_courier" IN ('all', 'cafe_courier', 'gosend_estimate'));
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

-- 2. [F-H03] Drop legacy admin_users_role_check & enforce admin_users_role_ck with courier role
ALTER TABLE "admin_users" DROP CONSTRAINT IF EXISTS "admin_users_role_check";--> statement-breakpoint
ALTER TABLE "admin_users" DROP CONSTRAINT IF EXISTS "admin_users_role_ck";--> statement-breakpoint
ALTER TABLE "admin_users"
  ADD CONSTRAINT "admin_users_role_ck"
  CHECK ("role" IN ('owner', 'manager', 'staff', 'courier'));--> statement-breakpoint

-- 3. [F-C06, F-H16] Promo usage quota, order po_batch_id FK, and po_batches max_quota check
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "usage_limit" integer;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "usage_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "max_uses_per_customer" integer;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'promotions_usage_ck'
  ) THEN
    ALTER TABLE "promotions"
      ADD CONSTRAINT "promotions_usage_ck"
      CHECK (
        "usage_count" >= 0
        AND ("usage_limit" IS NULL OR "usage_limit" > 0)
        AND ("max_uses_per_customer" IS NULL OR "max_uses_per_customer" > 0)
      );
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "po_batch_id" uuid;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_po_batch_id_po_batches_id_fk'
  ) THEN
    ALTER TABLE "orders"
      ADD CONSTRAINT "orders_po_batch_id_po_batches_id_fk"
      FOREIGN KEY ("po_batch_id") REFERENCES "public"."po_batches"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'po_batches_max_quota_ck'
  ) THEN
    ALTER TABLE "po_batches"
      ADD CONSTRAINT "po_batches_max_quota_ck"
      CHECK ("max_quota" IS NULL OR "max_quota" > 0);
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

-- 4. [F-C11] Prevent duplicate paid payment records per order
CREATE UNIQUE INDEX IF NOT EXISTS "payments_order_paid_uq"
  ON "payments" USING btree ("order_id")
  WHERE ("status" = 'paid');--> statement-breakpoint

-- 5. [F-H12] Payment expiry timestamp & partial index for awaiting_payment sweeper
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_payment_expires_idx"
  ON "orders" USING btree ("payment_expires_at")
  WHERE ("status" = 'awaiting_payment' AND "payment_expires_at" IS NOT NULL);--> statement-breakpoint

-- 6. [F-M14] Composite Primary Keys on junction tables banner_products & banner_promotions
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.banner_products'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE "banner_products"
      ADD CONSTRAINT "banner_products_pkey" PRIMARY KEY ("banner_id", "product_id");
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.banner_promotions'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE "banner_promotions"
      ADD CONSTRAINT "banner_promotions_pkey" PRIMARY KEY ("banner_id", "promotion_id");
  END IF;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

-- 7. [F-M15] Missing Foreign Key & hot-filter B-tree indexes
CREATE INDEX IF NOT EXISTS "orders_status_created_desc_idx"
  ON "orders" USING btree ("status", "created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_po_batch_idx"
  ON "orders" USING btree ("po_batch_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_payment_method_idx"
  ON "orders" USING btree ("payment_method_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_items_order_idx"
  ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_items_product_idx"
  ON "order_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_items_variant_idx"
  ON "order_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_item_addons_addon_option_idx"
  ON "order_item_addons" USING btree ("addon_option_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_discounts_promotion_idx"
  ON "order_discounts" USING btree ("promotion_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "order_status_histories_order_created_idx"
  ON "order_status_histories" USING btree ("order_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_order_idx"
  ON "payments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "deliveries_courier_idx"
  ON "deliveries" USING btree ("courier_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "promotions_po_batch_idx"
  ON "promotions" USING btree ("po_batch_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "promotions_active_window_idx"
  ON "promotions" USING btree ("is_active", "starts_at", "ends_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "products_category_active_idx"
  ON "products" USING btree ("category_id", "is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_variants_product_idx"
  ON "product_variants" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_addon_groups_product_idx"
  ON "product_addon_groups" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_addon_options_group_idx"
  ON "product_addon_options" USING btree ("group_id");--> statement-breakpoint

-- 8. [F-M16] Case-insensitive unique variant name per product
CREATE UNIQUE INDEX IF NOT EXISTS "product_variants_product_lower_name_uq"
  ON "product_variants" USING btree ("product_id", lower("name"));
