-- Fix-14 (F-M01): Revokasi sesi server-side menggunakan token_version pada admin_users
ALTER TABLE "admin_users"
  ADD COLUMN IF NOT EXISTS "token_version" integer NOT NULL DEFAULT 0;
