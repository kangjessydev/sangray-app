# Brief: Fase 1A ADR-013 — Skema & Migrasi Maju Metode Pengiriman & Pembayaran Dinamis (*Zero Data Loss*)

- **Untuk:** `role-database`   **Dari:** `role-asisten`   **Tanggal:** `2026-11-25`
- **Disetujui user:** ya (rencana fase ADR-013 disetujui 2026-11-25; tetap wajib minta izin user sebelum eksekusi migrasi sesuai ADR-003)
- **Status:** `closed` (selesai diverifikasi 2026-11-25 — lihat laporan `docs/reports/2026-11-25-database-adr013-schema.md`)

## Tujuan
Menambahkan skema tabel `shipping_methods`, memperluas `payment_methods` berbasis *archetype*, dan melonggarkan constraint hardcoded metode pengiriman/pembayaran pada `orders`, `deliveries`, & `promotions` secara **migrasi maju (*zero data loss*)** beserta pembaruan kontrak skema.

## Konteks
- **Keputusan Arsitektur:** [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-013** & **ADR-003** profil risiko **ketat**).
- **Riset Acuan:** [2026-11-25-research-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-research-pricing-shipping-payment.md) (Bagian 2.1 & 2.2).
- **Skema & Migrasi Saat Ini:**
  - [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts) (`paymentMethods` baris 102–106, `orders` baris 108–153, `deliveries` baris 216–230, `promotions` baris 232–264).
  - Migrasi terakhir: `src/database/migrations/0009_auth_token_version.sql` (migrasi baru memakai urutan `0010_*`).
- **Kontrak & Konvensi:** [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md), [conventions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/conventions.md), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md).
- **Anti-Regresi:** Periksa [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md); jangan mengubah migrasi lama (`0000`–`0009`), jangan menghapus constraint exclusion kustom di `0000_initial.sql`, dan pertahankan `delivery_zones`, `delivery_pricing_rules`, `couriers`, serta `payment_webhook_events` (ADR-012).

## Yang diminta
1. **Tabel Baru `shipping_methods`** di `src/database/schema.ts` & migrasi maju `0010_*`:
   - Kolom: `id` (UUID PK), `code` (`varchar(40)` UNIQUE NOT NULL, pola slug/snake_case), `name` (`varchar(100)` NOT NULL), `description` (`text`), `fulfillment_kind` (`varchar(30)` NOT NULL, `CHECK IN ('pickup','internal_courier','external_courier')`), `pricing_mode` (`varchar(30)` NOT NULL, `CHECK IN ('free','flat','distance_base_per_km','tiered_zones')`), `pricing_config` (`jsonb` NOT NULL DEFAULT `'{}'::jsonb` — menyimpan tarif, `baseFee`, `includedDistanceM`, `pricePerKm`, `roundingIncrement`, `tiers`, dan konfigurasi `peakHour`), `operating_hours` (`jsonb`), `max_distance_m` (`integer`, nullable, `CHECK > 0`), `sort_order` (`integer` NOT NULL DEFAULT 0), `is_active` (`boolean` NOT NULL DEFAULT true), `created_at`, `updated_at`.
   - Index performa untuk lookup aktif & urutan (`(is_active, sort_order)`).
   - **Seed/Backfill idempoten** 3 metode bawaan dengan `code` persis sama: `pickup` (`fulfillment_kind = 'pickup'`, `pricing_mode = 'free'`), `cafe_courier` (`fulfillment_kind = 'internal_courier'`), dan `gosend_estimate` (`fulfillment_kind = 'external_courier'`), mem-backfill nilai konfigurasi aktif dari `app_settings` (`key = 'delivery_operations'`) jika tersedia agar operasional berjalan tidak berubah.
2. **Perluasan Tabel `payment_methods`** (ALTER TABLE ADD COLUMN idempoten, tanpa drop):
   - Tambah kolom: `archetype` (`varchar(30)` NOT NULL DEFAULT `'account_transfer'`, `CHECK IN ('qr_image','account_transfer','pay_on_fulfillment')`), `description` (`text`), `config` (`jsonb` NOT NULL DEFAULT `'{}'::jsonb`), `allowed_order_types` (`jsonb` NOT NULL DEFAULT `'["delivery","pickup"]'::jsonb`), `allowed_shipping_codes` (`jsonb`, nullable — null berarti semua metode pengiriman yang kompatibel), `min_order_amount` (`bigint`, nullable, `CHECK >= 0`), `max_order_amount` (`bigint`, nullable, `CHECK >= 0`), `requires_proof` (`boolean` NOT NULL DEFAULT true), `sort_order` (`integer` NOT NULL DEFAULT 0).
   - Evaluasi & selaraskan `payment_methods_type_ck` agar tetap kompatibel dengan data lama (`'cash'`, `'online'`) tanpa mematahkan kode existing sebelum Fase 1B.
   - **Backfill idempoten** baris existing (`cash`, `bank_transfer`, `gopay_qris`) dari `app_settings` (`key = 'payment_settings'`):
     - `gopay_qris` → `archetype = 'qr_image'`, `requires_proof = true`.
     - `bank_transfer` → `archetype = 'account_transfer'`, `requires_proof = true`.
     - `cash` (COD Kurir) → `archetype = 'pay_on_fulfillment'`, `requires_proof = false`, `allowed_order_types = '["delivery"]'`, `allowed_shipping_codes = '["cafe_courier"]'`, `max_order_amount = 50000`.
   - **Seed idempoten** metode baru `cash_pickup` (**Bayar di Kasir (Pickup)**): `type = 'cash'`, `archetype = 'pay_on_fulfillment'`, `requires_proof = false`, `allowed_order_types = '["pickup"]'`, `max_order_amount = NULL` (tanpa batas Rp 50.000 sesuai ADR-013).
3. **Snapshot & Pelonggaran Constraint pada `orders`, `deliveries`, & `promotions`:**
   - `orders`: tambah kolom `payment_method_snapshot` (`jsonb`, nullable — untuk order baru menyimpan snapshot metode pembayaran saat checkout; order lama tetap valid dengan `NULL`).
   - `deliveries`: tambah kolom `shipping_method_id` (`uuid`, nullable, FK ke `shipping_methods(id)` `ON DELETE SET NULL`) + index `deliveries_shipping_method_idx`; lepas constraint hardcoded `deliveries_type_ck` (ganti dengan check non-empty `char_length(trim(delivery_type)) > 0`) agar menerima kode metode pengiriman dinamis baru.
   - `promotions`: lepas constraint hardcoded `promotions_courier_ck` (ganti dengan check non-empty `char_length(trim(applicable_courier)) > 0`) agar promo dapat menargetkan kode metode pengiriman dinamis baru maupun `'all'`.
4. **Verifikasi & Dokumentasi:**
   - Perbarui `src/database/migrations/meta/_journal.json` secara sinkron.
   - Uji migrasi pada DB development (`psql` / skrip migrasi proyek) — pastikan **idempoten** (dijalankan 2x tidak error) dan data pesanan/metode lama tetap utuh (*zero data loss*).
   - Perbarui [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md), dan [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

## Di luar cakupan
- Tidak mengubah kode service/controller/DTO NestJS (`src/modules/*`) maupun frontend (`frontend/*`) — itu cakupan Fase 1B & 1C.
- Tidak membuat tabel notifikasi / `push_subscriptions` (ADR-014 dikerjakan pada Gelombang 2).
- Tidak men-drop tabel `delivery_zones`, `delivery_pricing_rules`, `couriers`, atau `payment_webhook_events`, dan tidak menghapus `app_settings` (`payment_settings`/`delivery_operations`) agar aplikasi tetap berjalan normal sebelum Fase 1B.

## Kriteria selesai
- File migrasi maju `src/database/migrations/0010_*.sql` bersifat idempoten (`IF NOT EXISTS` / `ON CONFLICT DO NOTHING` / `DO $$ ... END $$`) dan lulus eksekusi 2x berturut-turut di PostgreSQL development tanpa error.
- `src/database/schema.ts` 100% sinkron dengan migrasi SQL dan `npm run build` di root backend hijau (exit code 0).
- Query verifikasi membuktikan:
  - `shipping_methods` berisi minimal 3 baris (`pickup`, `cafe_courier`, `gosend_estimate`).
  - `payment_methods` berisi `cash`, `cash_pickup`, `bank_transfer`, `gopay_qris` dengan `archetype` & `config` ter-backfill benar.
  - Seluruh data `orders` & `deliveries` lama tetap utuh tanpa kehilangan 1 baris pun.
- [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md), dan [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui pada sesi yang sama.
- Laporan disimpan di `docs/reports/YYYY-MM-DD-database-adr013-schema.md`.

## Pertanyaan terbuka
- Pastikan format `app_settings` (`delivery_operations` & `payment_settings`) di DB development dibaca terlebih dahulu sebelum menulis query backfill SQL agar mapping JSONB-nya 100% cocok dengan data aktual.
