-- Template Role PostgreSQL Least-Privilege untuk Produksi Sangray ([SEC-07])
-- Jalankan sebagai superuser/admin DB saat provisioning VPS baru (ganti password placeholder sebelum eksekusi).

-- 1. Role Migrator (hanya dipakai saat deploy/migrasi DDL)
CREATE ROLE sangray_migrator WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_MIGRATOR_PASSWORD' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;

-- 2. Role Runtime Aplikasi (dipakai oleh NestJS DATABASE_URL di produksi)
CREATE ROLE sangray_app WITH LOGIN PASSWORD 'REPLACE_WITH_STRONG_APP_PASSWORD' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;

-- 3. Default timeouts anti-DoS pada level role aplikasi
ALTER ROLE sangray_app SET statement_timeout = '15s';
ALTER ROLE sangray_app SET lock_timeout = '5s';
ALTER ROLE sangray_app SET idle_in_transaction_session_timeout = '30s';

-- 4. Hak akses schema public
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO sangray_migrator;
GRANT USAGE ON SCHEMA public TO sangray_app;

-- 5. Hak akses minimum pada tabel operasional (tanpa TRUNCATE/DROP)
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO sangray_app;
GRANT DELETE ON TABLE
  idempotency_keys,
  push_subscriptions,
  banners,
  banner_products,
  banner_promotions,
  product_variants,
  product_addon_groups,
  product_addon_options,
  business_exceptions
TO sangray_app;

-- 6. Imutabilitas tabel audit & webhook (append-only untuk sangray_app)
REVOKE UPDATE, DELETE ON TABLE
  order_status_histories,
  delivery_status_histories,
  payment_webhook_events
FROM sangray_app;

-- 7. Default privileges untuk migrasi masa depan yang dijalankan oleh sangray_migrator
ALTER DEFAULT PRIVILEGES FOR ROLE sangray_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE ON TABLES TO sangray_app;
