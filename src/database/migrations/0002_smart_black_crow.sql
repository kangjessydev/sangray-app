ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_fulfillment_ck";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_check";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "delivery_timing_type" varchar(20) DEFAULT 'asap' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "delivery_slot_start" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "delivery_slot_end" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_scheduled_at_idx" ON "orders" USING btree ("scheduled_at");--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_delivery_timing_ck";--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_timing_ck" CHECK ("orders"."delivery_timing_type" in ('asap','scheduled'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_fulfillment_ck" CHECK ((("orders"."order_type" = 'pickup' and "orders"."delivery_address" is null and "orders"."delivery_latitude" is null and "orders"."delivery_longitude" is null and "orders"."delivery_fee" = 0) or ("orders"."order_type" = 'delivery' and "orders"."delivery_address" is not null and "orders"."delivery_latitude" is not null and "orders"."delivery_longitude" is not null and ("orders"."delivery_timing_type" = 'asap' or ("orders"."delivery_timing_type" = 'scheduled' and "orders"."scheduled_at" is not null)))));