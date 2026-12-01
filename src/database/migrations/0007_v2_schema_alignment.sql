CREATE TABLE IF NOT EXISTS "order_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_reviews_rating_ck" CHECK ("order_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "admin_users" DROP CONSTRAINT IF EXISTS "admin_users_role_ck";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_delivery_timing_ck";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_fulfillment_ck";--> statement-breakpoint
ALTER TABLE "banners" ALTER COLUMN "image_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "badge" varchar(60);--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "theme" varchar(24) DEFAULT 'forest' NOT NULL;--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "target_path" varchar(200);--> statement-breakpoint
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "promo_code" varchar(60);--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN IF NOT EXISTS "gosend_driver_note" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_email" varchar(160);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "prep_estimate_minutes" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_proof_url" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "payment_submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "completion_notes" text;--> statement-breakpoint
ALTER TABLE "product_addon_groups" ADD COLUMN IF NOT EXISTS "display_type" varchar(20) DEFAULT 'radio' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_addon_groups" ADD COLUMN IF NOT EXISTS "visible_variant_ids" jsonb;--> statement-breakpoint
ALTER TABLE "product_addon_options" ADD COLUMN IF NOT EXISTS "description" text;--> statement-breakpoint
ALTER TABLE "product_addon_options" ADD COLUMN IF NOT EXISTS "badge" varchar(60);--> statement-breakpoint
ALTER TABLE "product_addon_options" ADD COLUMN IF NOT EXISTS "icon" varchar(60);--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "icon" varchar(60);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "badge" varchar(60);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "tag" varchar(60);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "prep_time" varchar(40);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "nutrition_note" text;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "description" text;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "promo_type" varchar(30) DEFAULT 'voucher' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "is_stackable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "target_payment_method" varchar(40);--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "countdown_seconds" integer;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "valid_until" varchar(10);--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "terms" text;--> statement-breakpoint
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "how_to_use" text;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_reviews_order_id_orders_id_fk') THEN
    ALTER TABLE "order_reviews" ADD CONSTRAINT "order_reviews_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "order_reviews_order_uq" ON "order_reviews" USING btree ("order_id");--> statement-breakpoint
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_role_ck" CHECK ("admin_users"."role" in ('owner','manager','staff','courier'));--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'banners_theme_ck') THEN
    ALTER TABLE "banners" ADD CONSTRAINT "banners_theme_ck" CHECK ("banners"."theme" in ('forest','espresso','sage'));
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_prep_estimate_ck') THEN
    ALTER TABLE "orders" ADD CONSTRAINT "orders_prep_estimate_ck" CHECK ("orders"."prep_estimate_minutes" is null or "orders"."prep_estimate_minutes" > 0);
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_timing_ck" CHECK ("orders"."delivery_timing_type" in ('asap','scheduled','preorder'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_fulfillment_ck" CHECK ((("orders"."order_type" = 'pickup' and "orders"."delivery_address" is null and "orders"."delivery_latitude" is null and "orders"."delivery_longitude" is null and "orders"."delivery_fee" = 0) or ("orders"."order_type" = 'delivery' and "orders"."delivery_address" is not null and "orders"."delivery_latitude" is not null and "orders"."delivery_longitude" is not null and ("orders"."delivery_timing_type" in ('asap','preorder') or ("orders"."delivery_timing_type" = 'scheduled' and "orders"."scheduled_at" is not null)))));--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_addon_groups_display_type_ck') THEN
    ALTER TABLE "product_addon_groups" ADD CONSTRAINT "product_addon_groups_display_type_ck" CHECK ("product_addon_groups"."display_type" in ('tab','radio','checkbox'));
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'promotions_promo_type_ck') THEN
    ALTER TABLE "promotions" ADD CONSTRAINT "promotions_promo_type_ck" CHECK ("promotions"."promo_type" in ('voucher','payment_method','delivery','exit_intent'));
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'promotions_countdown_ck') THEN
    ALTER TABLE "promotions" ADD CONSTRAINT "promotions_countdown_ck" CHECK ("promotions"."countdown_seconds" is null or "promotions"."countdown_seconds" > 0);
  END IF;
END $$;
