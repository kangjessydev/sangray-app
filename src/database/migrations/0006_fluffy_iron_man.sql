CREATE TABLE IF NOT EXISTS "banners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(150) NOT NULL,
	"slug" varchar(160) NOT NULL,
	"subtitle" varchar(250),
	"content" text,
	"image_url" text NOT NULL,
	"cta_text" varchar(50) DEFAULT 'Lihat Promo' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "banner_products" (
	"banner_id" uuid NOT NULL REFERENCES "banners"("id") ON DELETE cascade,
	"product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE cascade,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "banner_promotions" (
	"banner_id" uuid NOT NULL REFERENCES "banners"("id") ON DELETE cascade,
	"promotion_id" uuid NOT NULL REFERENCES "promotions"("id") ON DELETE cascade,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "banners_slug_uq" ON "banners" USING btree ("slug");
CREATE INDEX IF NOT EXISTS "banners_active_sort_idx" ON "banners" USING btree ("is_active", "sort_order");
CREATE INDEX IF NOT EXISTS "banner_products_banner_idx" ON "banner_products" USING btree ("banner_id");
CREATE INDEX IF NOT EXISTS "banner_products_product_idx" ON "banner_products" USING btree ("product_id");
CREATE INDEX IF NOT EXISTS "banner_promotions_banner_idx" ON "banner_promotions" USING btree ("banner_id");
CREATE INDEX IF NOT EXISTS "banner_promotions_promo_idx" ON "banner_promotions" USING btree ("promotion_id");
