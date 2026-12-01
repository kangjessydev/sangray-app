-- ADR-013 Fase 1A: Skema & Migrasi Maju Metode Pengiriman & Pembayaran Dinamis (Zero Data Loss)

-- 1. Tabel Master Metode Pengiriman (`shipping_methods`)
CREATE TABLE IF NOT EXISTS "shipping_methods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" varchar(40) NOT NULL,
  "name" varchar(100) NOT NULL,
  "description" text,
  "fulfillment_kind" varchar(30) NOT NULL,
  "pricing_mode" varchar(30) NOT NULL DEFAULT 'flat',
  "pricing_config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "operating_hours" jsonb,
  "max_distance_m" integer,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "shipping_methods_code_format_ck" CHECK ("code" ~ '^[a-z0-9_]+$'),
  CONSTRAINT "shipping_methods_fulfillment_kind_ck" CHECK ("fulfillment_kind" IN ('pickup', 'internal_courier', 'external_courier')),
  CONSTRAINT "shipping_methods_pricing_mode_ck" CHECK ("pricing_mode" IN ('free', 'flat', 'distance_base_per_km', 'tiered_zones')),
  CONSTRAINT "shipping_methods_max_distance_ck" CHECK ("max_distance_m" IS NULL OR "max_distance_m" > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "shipping_methods_code_uq"
  ON "shipping_methods" ("code");

CREATE INDEX IF NOT EXISTS "shipping_methods_active_sort_idx"
  ON "shipping_methods" ("is_active", "sort_order");

-- Seed & Backfill idempoten 3 metode pengiriman bawaan dari app_settings.delivery_operations
DO $$
DECLARE
  v jsonb;
  pickup_enabled boolean;
  pickup_prep integer;
  courier_enabled boolean;
  courier_fee bigint;
  courier_max_m integer;
  courier_start text;
  courier_end text;
  courier_slots jsonb;
  gosend_enabled boolean;
  gosend_fee bigint;
  gosend_peak_enabled boolean;
  gosend_peak_fee bigint;
  gosend_peak_start text;
  gosend_peak_end text;
  gosend_max_m integer;
  gosend_start text;
  gosend_end text;
BEGIN
  SELECT value INTO v FROM "app_settings" WHERE "key" = 'delivery_operations' LIMIT 1;

  pickup_enabled := COALESCE((v->>'isPickupEnabled')::boolean, true);
  pickup_prep := GREATEST(1, COALESCE((v->>'pickupPrepMinutes')::integer, 15));

  courier_enabled := COALESCE((v->>'isCafeCourierOnline')::boolean, true);
  courier_fee := GREATEST(0, COALESCE((v->>'cafeCourierFee')::bigint, 5000));
  courier_max_m := GREATEST(100, ROUND(COALESCE((v->>'courierMaxDistanceKm')::numeric, 3) * 1000)::integer);
  courier_start := COALESCE(NULLIF(v->>'cafeCourierStartTime', ''), '09:00');
  courier_end := COALESCE(NULLIF(v->>'cafeCourierEndTime', ''), '18:00');
  courier_slots := COALESCE(v->'courierActiveSlots', '["instant"]'::jsonb);

  gosend_enabled := COALESCE((v->>'isGoSendEnabled')::boolean, true);
  gosend_fee := GREATEST(0, COALESCE((v->>'gosendFee')::bigint, 12000));
  gosend_peak_enabled := COALESCE((v->>'gosendPeakEnabled')::boolean, false);
  gosend_peak_fee := GREATEST(0, COALESCE((v->>'gosendPeakFee')::bigint, 18000));
  gosend_peak_start := COALESCE(NULLIF(v->>'gosendPeakStartTime', ''), '16:00');
  gosend_peak_end := COALESCE(NULLIF(v->>'gosendPeakEndTime', ''), '19:00');
  gosend_max_m := GREATEST(100, ROUND(COALESCE((v->>'gosendMaxDistanceKm')::numeric, 15) * 1000)::integer);
  gosend_start := COALESCE(NULLIF(v->>'gosendStartTime', ''), '08:00');
  gosend_end := COALESCE(NULLIF(v->>'gosendEndTime', ''), '21:00');

  INSERT INTO "shipping_methods" (
    "code", "name", "description", "fulfillment_kind", "pricing_mode",
    "pricing_config", "operating_hours", "max_distance_m", "sort_order", "is_active"
  ) VALUES (
    'pickup',
    'Ambil Sendiri',
    'Ambil langsung di outlet Sangray tanpa ongkos kirim.',
    'pickup',
    'free',
    '{}'::jsonb,
    jsonb_build_object('prepMinutes', pickup_prep),
    NULL,
    10,
    pickup_enabled
  ) ON CONFLICT ("code") DO NOTHING;

  INSERT INTO "shipping_methods" (
    "code", "name", "description", "fulfillment_kind", "pricing_mode",
    "pricing_config", "operating_hours", "max_distance_m", "sort_order", "is_active"
  ) VALUES (
    'cafe_courier',
    'Kurir Kafe',
    'Diantar langsung oleh kurir internal Sangray dengan tarif hemat.',
    'internal_courier',
    'flat',
    jsonb_build_object(
      'flatFee', courier_fee,
      'peakHour', jsonb_build_object(
        'enabled', false,
        'startTime', '16:00',
        'endTime', '19:00',
        'surcharge', 0
      )
    ),
    jsonb_build_object(
      'startTime', courier_start,
      'endTime', courier_end,
      'activeSlots', courier_slots
    ),
    courier_max_m,
    20,
    courier_enabled
  ) ON CONFLICT ("code") DO NOTHING;

  INSERT INTO "shipping_methods" (
    "code", "name", "description", "fulfillment_kind", "pricing_mode",
    "pricing_config", "operating_hours", "max_distance_m", "sort_order", "is_active"
  ) VALUES (
    'gosend_estimate',
    'Estimasi GoSend',
    'Pengiriman instan via kurir eksternal untuk jangkauan lebih luas.',
    'external_courier',
    'flat',
    jsonb_build_object(
      'flatFee', gosend_fee,
      'peakHour', jsonb_build_object(
        'enabled', gosend_peak_enabled,
        'startTime', gosend_peak_start,
        'endTime', gosend_peak_end,
        'surcharge', GREATEST(0, gosend_peak_fee - gosend_fee)
      )
    ),
    jsonb_build_object(
      'startTime', gosend_start,
      'endTime', gosend_end
    ),
    gosend_max_m,
    30,
    gosend_enabled
  ) ON CONFLICT ("code") DO NOTHING;
END $$;

-- 2. Perluasan Tabel `payment_methods` berbasis Archetype (Zero Data Loss)
ALTER TABLE "payment_methods"
  ADD COLUMN IF NOT EXISTS "archetype" varchar(30) NOT NULL DEFAULT 'account_transfer',
  ADD COLUMN IF NOT EXISTS "description" text,
  ADD COLUMN IF NOT EXISTS "config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "allowed_order_types" jsonb NOT NULL DEFAULT '["delivery","pickup"]'::jsonb,
  ADD COLUMN IF NOT EXISTS "allowed_shipping_codes" jsonb,
  ADD COLUMN IF NOT EXISTS "min_order_amount" bigint,
  ADD COLUMN IF NOT EXISTS "max_order_amount" bigint,
  ADD COLUMN IF NOT EXISTS "requires_proof" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sort_order" integer NOT NULL DEFAULT 0;

ALTER TABLE "payment_methods" DROP CONSTRAINT IF EXISTS "payment_methods_archetype_ck";
ALTER TABLE "payment_methods"
  ADD CONSTRAINT "payment_methods_archetype_ck"
  CHECK ("archetype" IN ('qr_image', 'account_transfer', 'pay_on_fulfillment'));

ALTER TABLE "payment_methods" DROP CONSTRAINT IF EXISTS "payment_methods_amount_range_ck";
ALTER TABLE "payment_methods"
  ADD CONSTRAINT "payment_methods_amount_range_ck"
  CHECK (
    ("min_order_amount" IS NULL OR "min_order_amount" >= 0)
    AND ("max_order_amount" IS NULL OR "max_order_amount" >= 0)
    AND ("min_order_amount" IS NULL OR "max_order_amount" IS NULL OR "max_order_amount" >= "min_order_amount")
  );

CREATE INDEX IF NOT EXISTS "payment_methods_active_sort_idx"
  ON "payment_methods" ("is_active", "sort_order");

-- Backfill & Seed idempoten metode pembayaran dari app_settings.payment_settings
DO $$
DECLARE
  p jsonb;
  qris_enabled boolean;
  qris_url text;
  bank_enabled boolean;
  bank_name text;
  bank_number text;
  bank_holder text;
  cod_enabled boolean;
BEGIN
  SELECT value INTO p FROM "app_settings" WHERE "key" = 'payment_settings' LIMIT 1;

  qris_enabled := COALESCE((p->>'qrisEnabled')::boolean, true);
  qris_url := COALESCE(p->>'qrisImageUrl', '');
  bank_enabled := COALESCE((p->>'bankTransferEnabled')::boolean, true);
  bank_name := COALESCE(p->>'bankName', '');
  bank_number := COALESCE(p->>'bankAccountNumber', '');
  bank_holder := COALESCE(p->>'bankAccountHolder', '');
  cod_enabled := COALESCE((p->>'codEnabled')::boolean, true);

  UPDATE "payment_methods"
  SET
    "archetype" = 'qr_image',
    "requires_proof" = true,
    "allowed_order_types" = '["delivery","pickup"]'::jsonb,
    "allowed_shipping_codes" = NULL,
    "sort_order" = CASE WHEN "sort_order" = 0 THEN 10 ELSE "sort_order" END,
    "is_active" = qris_enabled,
    "config" = CASE
      WHEN "config" = '{}'::jsonb THEN jsonb_build_object(
        'qrImageUrl', qris_url,
        'merchantName', 'Sangray Kopi & Culture',
        'instruction', 'Scan kode QRIS lalu unggah bukti pembayaran.'
      )
      ELSE "config"
    END
  WHERE "code" = 'gopay_qris';

  UPDATE "payment_methods"
  SET
    "archetype" = 'account_transfer',
    "requires_proof" = true,
    "allowed_order_types" = '["delivery","pickup"]'::jsonb,
    "allowed_shipping_codes" = NULL,
    "sort_order" = CASE WHEN "sort_order" = 0 THEN 20 ELSE "sort_order" END,
    "is_active" = bank_enabled,
    "config" = CASE
      WHEN "config" = '{}'::jsonb THEN jsonb_build_object(
        'providerName', bank_name,
        'accountNumber', bank_number,
        'accountHolder', bank_holder,
        'instruction', 'Transfer sesuai total tagihan lalu unggah bukti transfer.'
      )
      ELSE "config"
    END
  WHERE "code" = 'bank_transfer';

  UPDATE "payment_methods"
  SET
    "archetype" = 'pay_on_fulfillment',
    "requires_proof" = false,
    "allowed_order_types" = '["delivery"]'::jsonb,
    "allowed_shipping_codes" = '["cafe_courier"]'::jsonb,
    "max_order_amount" = COALESCE("max_order_amount", 50000),
    "sort_order" = CASE WHEN "sort_order" = 0 THEN 30 ELSE "sort_order" END,
    "is_active" = cod_enabled,
    "config" = CASE
      WHEN "config" = '{}'::jsonb THEN jsonb_build_object(
        'instruction', 'Bayar tunai langsung ke kurir kafe saat pesanan tiba.',
        'requireCashConfirmationOnComplete', true
      )
      ELSE "config"
    END
  WHERE "code" = 'cash';

  INSERT INTO "payment_methods" (
    "code", "name", "type", "provider", "archetype", "description", "config",
    "allowed_order_types", "allowed_shipping_codes", "min_order_amount",
    "max_order_amount", "requires_proof", "sort_order", "is_active"
  ) VALUES (
    'cash_pickup',
    'Bayar di Kasir (Pickup)',
    'cash',
    'cash_pickup',
    'pay_on_fulfillment',
    'Bayar langsung di kasir saat mengambil pesanan di outlet (tanpa batas maksimal COD).',
    jsonb_build_object(
      'instruction', 'Lakukan pembayaran langsung di kasir saat pengambilan pesanan.',
      'requireCashConfirmationOnComplete', true
    ),
    '["pickup"]'::jsonb,
    '["pickup"]'::jsonb,
    NULL,
    NULL,
    false,
    40,
    true
  ) ON CONFLICT ("code") DO NOTHING;
END $$;

-- 3. Snapshot Metode Pembayaran pada `orders`
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "payment_method_snapshot" jsonb;

-- 4. Relasi `deliveries.shipping_method_id` & Pelonggaran Constraint `deliveries_type_ck`
ALTER TABLE "deliveries"
  ADD COLUMN IF NOT EXISTS "shipping_method_id" uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'deliveries_shipping_method_id_shipping_methods_id_fk'
  ) THEN
    ALTER TABLE "deliveries"
      ADD CONSTRAINT "deliveries_shipping_method_id_shipping_methods_id_fk"
      FOREIGN KEY ("shipping_method_id")
      REFERENCES "shipping_methods"("id")
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "deliveries_shipping_method_idx"
  ON "deliveries" ("shipping_method_id");

UPDATE "deliveries" d
SET "shipping_method_id" = sm."id"
FROM "shipping_methods" sm
WHERE d."shipping_method_id" IS NULL
  AND d."delivery_type" = sm."code";

ALTER TABLE "deliveries" DROP CONSTRAINT IF EXISTS "deliveries_type_ck";
ALTER TABLE "deliveries"
  ADD CONSTRAINT "deliveries_type_ck"
  CHECK (char_length(trim("delivery_type")) > 0);

-- 5. Pelonggaran Constraint `promotions_courier_ck` untuk Metode Pengiriman Dinamis
ALTER TABLE "promotions" DROP CONSTRAINT IF EXISTS "promotions_courier_ck";
ALTER TABLE "promotions"
  ADD CONSTRAINT "promotions_courier_ck"
  CHECK (char_length(trim("applicable_courier")) > 0);
