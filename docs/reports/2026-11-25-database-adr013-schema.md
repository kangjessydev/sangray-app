# Laporan Database: Fase 1A ADR-013 — Skema & Migrasi Maju Metode Pengiriman & Pembayaran Dinamis

- **Peran:** `role-database`
- **Tanggal:** `2026-11-25`
- **Handoff Sumber:** [099-asisten-to-database-adr013-shipping-payment-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/099-asisten-to-database-adr013-shipping-payment-schema.md)
- **Profil Risiko:** `ketat` (*Zero Data Loss*)

---

## Ringkasan Perubahan
1. **Migrasi Baru:** [0010_adr013_shipping_payment_methods.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0010_adr013_shipping_payment_methods.sql) (`+275` baris SQL idempoten) & pembaruan [_journal.json](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/meta/_journal.json) (`idx: 10`).
2. **Skema Drizzle:** [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts) (`+65/-7` baris):
   - Menambahkan tabel `shippingMethods` (`shipping_methods`) beserta 2 index (`shipping_methods_code_uq`, `shipping_methods_active_sort_idx`) & 4 check constraint.
   - Memperluas `paymentMethods` (`payment_methods`) dengan 9 kolom berbasis *archetype* (`archetype`, `description`, `config`, `allowedOrderTypes`, `allowedShippingCodes`, `minOrderAmount`, `maxOrderAmount`, `requiresProof`, `sortOrder`), index `payment_methods_active_sort_idx`, & 2 check constraint baru.
   - Menambahkan `orders.paymentMethodSnapshot` (`jsonb`), `deliveries.shippingMethodId` (FK → `shipping_methods.id` `ON DELETE SET NULL`) + index `deliveries_shipping_method_idx`, melonggarkan `deliveries_type_ck` & `promotions_courier_ck`, serta menambahkan `shippingMethodsRelations` & `deliveriesRelations`.
3. **Dokumentasi Kontrak & Jejak Perubahan:**
   - [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md) (diperbarui menjadi 31 tabel).
   - [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md).
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## Bukti Verifikasi
1. **Uji Eksekusi & Idempotensi 2x di PostgreSQL Development:**
   - `RUN 1 OK` & `RUN 2 OK` (exit code `0`, tanpa error).
   - **`shipping_methods` (3 baris ter-backfill dari `app_settings.delivery_operations`):**
     - `pickup` (`pickup`, `free`, `prepMinutes: 15`, `is_active: true`)
     - `cafe_courier` (`internal_courier`, `flat`, `flatFee: 5000`, `max_distance_m: 1000`, `09:00-19:00`, `activeSlots: ["instant","13:00 - 15:00","15:00 - 17:00"]`)
     - `gosend_estimate` (`external_courier`, `flat`, `flatFee: 12000`, `peakHour.surcharge: 6000`, `max_distance_m: 2000`, `08:00-21:00`)
   - **`payment_methods` (4 baris ter-backfill dari `app_settings.payment_settings` + seed baru):**
     - `gopay_qris` (`qr_image`, `requires_proof: true`, `config.qrImageUrl` terisi)
     - `bank_transfer` (`account_transfer`, `requires_proof: true`, `config.providerName: "BCA Syariah"`, `accountNumber: "9988776655"`)
     - `cash` (`pay_on_fulfillment`, `requires_proof: false`, `allowed_order_types: ["delivery"]`, `allowed_shipping_codes: ["cafe_courier"]`, `max_order_amount: "50000"`)
     - `cash_pickup` (`pay_on_fulfillment`, `requires_proof: false`, `allowed_order_types: ["pickup"]`, `allowed_shipping_codes: ["pickup"]`, `max_order_amount: null`)
   - **Zero Data Loss Check:**
     - `orders_count`: `48` (sebelum `48`)
     - `deliveries_count`: `4` (sebelum `4`), `deliveries_linked`: `4/4` tertaut ke `shipping_methods.id`
     - `promotions_count`: `90` (sebelum `90`)
2. **Build & TypeScript Check:**
   - `npm run build && npm run lint` (`nest build` & `tsc --noEmit`) → **exit code `0`**.

---

## Checklist SOP Database
- [x] Persetujuan eksplisit user diterima sebelum eksekusi migrasi (ADR-003).
- [x] Migrasi maju idempoten (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`, tanpa `DROP TABLE`/`DROP COLUMN`/`TRUNCATE`).
- [x] Semua FK baru memiliki B-Tree index (`deliveries_shipping_method_idx`) + composite index lookup aktif (`shipping_methods_active_sort_idx`, `payment_methods_active_sort_idx`).
- [x] Kolom moneter menggunakan `BIGINT` (`min_order_amount`, `max_order_amount`), timestamp menggunakan `TIMESTAMPTZ`.
- [x] Tidak mengubah migrasi lama (`0000`–`0009`) maupun constraint exclusion di `0000_initial.sql`.
- [x] `database-schema.md`, `project-map.md`, dan `CHANGELOG.md` diperbarui pada sesi yang sama.

## Handoff yang Dibuat
- [100-database-to-backend-adr013-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/100-database-to-backend-adr013-pricing-shipping-payment.md) → tujuan: `/role-backend` (Fase 1B-1 & 1B-2 ADR-013).
