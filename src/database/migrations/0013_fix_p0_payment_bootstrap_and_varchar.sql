-- Migrasi maju idempoten (zero data loss) untuk 2 Blocker P0 Fase 1A:
-- 1. Bootstrap idempoten 4 metode bayar standar ADR-013 (gopay_qris, bank_transfer, cash, cash_pickup)
--    agar fresh DB deploy tidak kehilangan metode pembayaran delivery & db:seed tidak crash.
-- 2. Perlebar panjang kolom deliveries.delivery_type & promotions.applicable_courier dari varchar(30)
--    menjadi varchar(40) agar selaras dengan shipping_methods.code (varchar(40)) & mencegah SQLSTATE 22001.

DO $$
DECLARE
  p jsonb := '{}'::jsonb;
  qris_enabled boolean := true;
  qris_url text := '';
  bank_enabled boolean := true;
  bank_name text := '';
  bank_number text := '';
  bank_holder text := '';
  cod_enabled boolean := true;
BEGIN
  SELECT COALESCE("value", '{}'::jsonb)
  INTO p
  FROM "app_settings"
  WHERE "key" = 'payment_settings'
  LIMIT 1;

  IF p IS NULL THEN
    p := '{}'::jsonb;
  END IF;

  qris_enabled := COALESCE(NULLIF(p->>'qrisEnabled', '')::boolean, true);
  qris_url := COALESCE(p->>'qrisImageUrl', '');
  bank_enabled := COALESCE(NULLIF(p->>'bankTransferEnabled', '')::boolean, true);
  bank_name := COALESCE(p->>'bankName', '');
  bank_number := COALESCE(p->>'bankAccountNumber', '');
  bank_holder := COALESCE(p->>'bankAccountHolder', '');
  cod_enabled := COALESCE(NULLIF(p->>'codEnabled', '')::boolean, true);

  INSERT INTO "payment_methods" (
    "code", "name", "type", "provider", "archetype", "description", "config",
    "allowed_order_types", "allowed_shipping_codes", "min_order_amount",
    "max_order_amount", "requires_proof", "sort_order", "is_active"
  ) VALUES
    (
      'gopay_qris',
      'GoPay / QRIS Merchant',
      'online',
      'gopay_merchant',
      'qr_image',
      'Scan kode QRIS lalu unggah bukti pembayaran.',
      jsonb_build_object(
        'qrImageUrl', qris_url,
        'merchantName', 'Sangray Kopi & Culture',
        'instruction', 'Scan kode QRIS lalu unggah bukti pembayaran.'
      ),
      '["delivery","pickup"]'::jsonb,
      NULL,
      NULL,
      NULL,
      true,
      10,
      qris_enabled
    ),
    (
      'bank_transfer',
      'Transfer Bank (Rekening Pribadi)',
      'online',
      'manual_bank',
      'account_transfer',
      'Transfer sesuai total tagihan lalu unggah bukti transfer.',
      jsonb_build_object(
        'providerName', bank_name,
        'accountNumber', bank_number,
        'accountHolder', bank_holder,
        'instruction', 'Transfer sesuai total tagihan lalu unggah bukti transfer.'
      ),
      '["delivery","pickup"]'::jsonb,
      NULL,
      NULL,
      NULL,
      true,
      20,
      bank_enabled
    ),
    (
      'cash',
      'Tunai / COD (Maks. Rp 50.000)',
      'cash',
      'cash',
      'pay_on_fulfillment',
      'Bayar tunai langsung ke kurir kafe saat pesanan tiba.',
      jsonb_build_object(
        'instruction', 'Bayar tunai langsung ke kurir kafe saat pesanan tiba.',
        'requireCashConfirmationOnComplete', true
      ),
      '["delivery"]'::jsonb,
      '["cafe_courier"]'::jsonb,
      NULL,
      50000,
      false,
      30,
      cod_enabled
    ),
    (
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
    )
  ON CONFLICT ("code") DO NOTHING;
END $$;
--> statement-breakpoint
ALTER TABLE "deliveries" ALTER COLUMN "delivery_type" TYPE varchar(40);
--> statement-breakpoint
ALTER TABLE "promotions" ALTER COLUMN "applicable_courier" TYPE varchar(40);
