-- Fix: Hapus legacy unnamed CHECK constraints dari 0000_initial.sql yang belum terhapus oleh 0007 & 0010
-- 1. Hapus deliveries_delivery_type_check (membatasi delivery_type hanya cafe_courier/gosend_estimate)
ALTER TABLE "deliveries" DROP CONSTRAINT IF EXISTS "deliveries_delivery_type_check";--> statement-breakpoint

-- Sapu bersih CHECK constraint lama pada deliveries yang masih membatasi enum cafe_courier/gosend_estimate
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'deliveries'
      AND c.contype = 'c'
      AND c.conname <> 'deliveries_type_ck'
      AND pg_get_constraintdef(c.oid) ILIKE '%cafe_courier%'
      AND pg_get_constraintdef(c.oid) ILIKE '%gosend_estimate%'
  LOOP
    EXECUTE format('ALTER TABLE public.deliveries DROP CONSTRAINT IF EXISTS %I', con_name);
  END LOOP;
END $$;--> statement-breakpoint

ALTER TABLE "deliveries" DROP CONSTRAINT IF EXISTS "deliveries_type_ck";--> statement-breakpoint
ALTER TABLE "deliveries"
  ADD CONSTRAINT "deliveries_type_ck"
  CHECK (char_length(trim("delivery_type")) > 0);--> statement-breakpoint

-- 2. Hapus orders_check (legacy unnamed constraint yang melarang scheduled_at IS NOT NULL pada delivery)
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_check";--> statement-breakpoint

-- Sapu bersih CHECK constraint lama pada orders yang masih memaksa scheduled_at IS NULL untuk delivery
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'orders'
      AND c.contype = 'c'
      AND c.conname <> 'orders_fulfillment_ck'
      AND pg_get_constraintdef(c.oid) ILIKE '%scheduled_at IS NULL%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I', con_name);
  END LOOP;
END $$;--> statement-breakpoint

ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_fulfillment_ck";--> statement-breakpoint
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_fulfillment_ck"
  CHECK ((("order_type" = 'pickup' and "delivery_address" is null and "delivery_latitude" is null and "delivery_longitude" is null and "delivery_fee" = 0) or ("order_type" = 'delivery' and "delivery_address" is not null and "delivery_latitude" is not null and "delivery_longitude" is not null and ("delivery_timing_type" in ('asap','preorder') or ("delivery_timing_type" = 'scheduled' and "scheduled_at" is not null)))));
