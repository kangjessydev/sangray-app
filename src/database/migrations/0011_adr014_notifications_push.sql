-- ADR-014: Sistem Notifikasi In-App (2-Tab Promo/Info + Transaksi Admin/Kurir) & Web Push PWA Mandiri (VAPID)
-- Migrasi maju 100% aditif & idempoten (zero data loss).

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "audience" varchar(30) NOT NULL,
  "category" varchar(20) NOT NULL DEFAULT 'info',
  "title" varchar(140) NOT NULL,
  "body" text NOT NULL,
  "image_url" text,
  "target_path" varchar(255),
  "is_pinned" boolean NOT NULL DEFAULT false,
  "order_id" uuid REFERENCES "orders"("id") ON DELETE CASCADE,
  "promotion_id" uuid REFERENCES "promotions"("id") ON DELETE SET NULL,
  "banner_id" uuid REFERENCES "banners"("id") ON DELETE SET NULL,
  "created_by_admin_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
  "is_read" boolean NOT NULL DEFAULT false,
  "read_at" timestamp with time zone,
  "expires_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "notifications_audience_ck" CHECK ("audience" IN ('guest_broadcast', 'guest_order', 'admin', 'courier')),
  CONSTRAINT "notifications_category_ck" CHECK ("category" IN ('promo', 'info')),
  CONSTRAINT "notifications_guest_order_ck" CHECK ("audience" <> 'guest_order' OR "order_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_audience_cat_created_idx"
  ON "notifications" ("audience", "category", "created_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_pinned_created_idx"
  ON "notifications" ("is_pinned", "created_at" DESC)
  WHERE ("audience" = 'guest_broadcast');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_order_idx" ON "notifications" ("order_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_promotion_idx" ON "notifications" ("promotion_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_banner_idx" ON "notifications" ("banner_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_created_by_idx" ON "notifications" ("created_by_admin_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subscriber_type" varchar(20) NOT NULL,
  "admin_user_id" uuid REFERENCES "admin_users"("id") ON DELETE CASCADE,
  "guest_device_id" varchar(100),
  "endpoint" text NOT NULL,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "user_agent" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "last_pushed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "push_subscriptions_type_ck" CHECK ("subscriber_type" IN ('guest', 'admin', 'courier')),
  CONSTRAINT "push_subscriptions_actor_ck" CHECK (
    ("subscriber_type" = 'guest' AND "admin_user_id" IS NULL)
    OR ("subscriber_type" IN ('admin', 'courier') AND "admin_user_id" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_uq"
  ON "push_subscriptions" ("endpoint");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_subscriptions_type_active_idx"
  ON "push_subscriptions" ("subscriber_type", "is_active");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_subscriptions_admin_user_idx"
  ON "push_subscriptions" ("admin_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_subscriptions_guest_device_idx"
  ON "push_subscriptions" ("guest_device_id");
