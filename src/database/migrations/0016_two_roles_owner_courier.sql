-- Migrasi idempoten penyederhanaan 2 role (owner & courier) — zero data loss
UPDATE "admin_users"
SET "role" = 'owner',
    "updated_at" = NOW()
WHERE "role" IN ('manager', 'staff');--> statement-breakpoint

ALTER TABLE "admin_users" ALTER COLUMN "role" SET DEFAULT 'courier';--> statement-breakpoint
ALTER TABLE "admin_users" DROP CONSTRAINT IF EXISTS "admin_users_role_ck";--> statement-breakpoint
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_role_ck" CHECK ("role" IN ('owner', 'courier'));
