-- Migrasi maju idempoten (zero data loss) untuk Batch P1-D Fase 1A:
-- 1. Kolom brute-force lockout & integrity CHECK pada admin_users ([SEC-08])
-- 2. Relasi couriers.admin_user_id FK -> admin_users(id) ON DELETE SET NULL + unique 1:1 ([SEC-08])

ALTER TABLE "admin_users"
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "admin_users"
  ADD COLUMN IF NOT EXISTS "locked_until" timestamptz;
--> statement-breakpoint
ALTER TABLE "admin_users"
  ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "admin_users" DROP CONSTRAINT IF EXISTS "admin_users_security_ck";
--> statement-breakpoint
ALTER TABLE "admin_users"
  ADD CONSTRAINT "admin_users_security_ck" CHECK (
    "token_version" >= 0
    AND "failed_login_attempts" >= 0
    AND char_length(trim("password_hash")) > 0
  );
--> statement-breakpoint
ALTER TABLE "couriers"
  ADD COLUMN IF NOT EXISTS "admin_user_id" uuid;
--> statement-breakpoint
ALTER TABLE "couriers" DROP CONSTRAINT IF EXISTS "couriers_admin_user_id_fkey";
--> statement-breakpoint
ALTER TABLE "couriers"
  ADD CONSTRAINT "couriers_admin_user_id_fkey"
  FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "couriers_admin_user_uq"
  ON "couriers" ("admin_user_id")
  WHERE ("admin_user_id" IS NOT NULL);
