# Handoff: Fase 1B ADR-013 — Mesin Tarif Terstruktur & CRUD Dinamis Metode Pengiriman/Pembayaran

- **Dari:** `role-database`   **Untuk:** `role-backend`   **Tanggal:** `2026-11-25`
- **Status:** `closed` (Sub-Fase 1B-1 & 1B-2 selesai diverifikasi 2026-11-25)
- **Rujukan:** [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-013**), [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md), [2026-11-25-database-adr013-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-database-adr013-schema.md).

---

## Ringkasan Skema Siap Pakai (Hasil Fase 1A)
1. **Tabel Baru `shipping_methods`** (`src/database/schema.ts`):
   - `code` (`varchar(40)` UNIQUE, `^[a-z0-9_]+$`), `name`, `description`, `fulfillment_kind` (`'pickup'|'internal_courier'|'external_courier'`), `pricing_mode` (`'free'|'flat'|'distance_base_per_km'|'tiered_zones'`), `pricing_config` (`jsonb`), `operating_hours` (`jsonb`), `max_distance_m` (`integer > 0` nullable), `sort_order`, `is_active`.
   - Sudah ter-seed 3 baris: `pickup`, `cafe_courier`, `gosend_estimate`.
2. **Tabel Diperluas `payment_methods`** (`src/database/schema.ts`):
   - Tambahan: `archetype` (`'qr_image'|'account_transfer'|'pay_on_fulfillment'`), `description`, `config` (`jsonb`), `allowed_order_types` (`jsonb string[]`), `allowed_shipping_codes` (`jsonb string[]` nullable), `min_order_amount` (`bigint >= 0` nullable), `max_order_amount` (`bigint >= 0` nullable), `requires_proof` (`boolean`), `sort_order`.
   - Sudah ter-seed 4 baris: `gopay_qris`, `bank_transfer`, `cash` (COD Kurir maks `50000`), `cash_pickup` (Bayar di Kasir Pickup tanpa batas maks).
3. **Kolom & Constraint Diperbarui:**
   - `orders.payment_method_snapshot` (`jsonb` nullable) — wajib diisi saat checkout baru; order historis bernilai `null`.
   - `deliveries.shipping_method_id` (`uuid` FK → `shipping_methods.id` `ON DELETE SET NULL`) + `deliveries_type_ck` kini menerima kode dinamis non-empty.
   - `promotions_courier_ck` kini menerima `'all'` atau kode metode pengiriman dinamis non-empty.

---

## Rekomendasi Pemecahan Sub-Fase Backend (Phase-Gating)
Agar setiap sesi tetap ramping dan mudah diaudit, kerjakan dalam **2 sub-fase**:

### Sub-Fase 1B-1: Mesin Tarif Terstruktur & CRUD Admin Metode Pengiriman/Pembayaran
1. **Structured Pricing Engine (Pure Helper + Unit Tests `BIGINT`):**
   - Dukung 4 `pricing_mode`: `free`, `flat`, `distance_base_per_km` (proporsional atas kelebihan jarak di atas `includedDistanceM`, lalu **bulat ke atas ke kelipatan `Rp 1.000`** sesuai ADR-013), dan `tiered_zones`.
   - Dukung `peakHour` (jam normal vs jam sibuk WIB `Asia/Jakarta`) di semua kurir.
   - Validasi `pricing_config` dengan Zod *discriminated union* berdasarkan `pricing_mode` (dilarang `NaN`, angka negatif, atau float rupiah).
   - Sediakan endpoint **Live Simulator** admin (uji jarak mis. 0.5 km – 5 km / input jarak custom + flag jam sibuk) tanpa menulis ke DB.
2. **CRUD Admin & Publik `shipping_methods` & `payment_methods`:**
   - Endpoint Admin (`@Roles('owner', 'manager')`): `GET/POST/PATCH/DELETE` (atau nonaktifkan/arsip aman jika sudah dipakai di `deliveries`/`orders`, dengan proteksi minimal 1 metode pengiriman & 1 metode pembayaran harus tetap aktif).
   - Endpoint Publik: `GET /shipping-methods` & `GET /payment-methods` (hanya yang `is_active = true`, terurut `sort_order`).
   - Validasi `config` `payment_methods` dengan Zod sesuai `archetype` (termasuk `isValidSafeImageUrl` maks 2 MB untuk `qr_image`).

### Sub-Fase 1B-2: Integrasi Pricing, Checkout, Payments, & RBAC Kurir
1. **`PricingService.calculateQuote()`:** Membaca metode aktif dari `shipping_methods` (bukan lagi tarif flat hardcoded dari `app_settings.delivery_operations`).
2. **`OrdersRepository` & `OrdersDto`:**
   - Hapus hardcode `z.enum(['cash', 'bank_transfer', 'gopay_qris'])` & `deliveryType` hardcoded; validasi dinamis terhadap baris aktif di `payment_methods` & `shipping_methods` (termasuk cek `allowed_order_types`, `allowed_shipping_codes`, `min_order_amount`, `max_order_amount`).
   - Ganti pengecekan `code === 'cash'` menjadi `method.archetype === 'pay_on_fulfillment'` (fallback `'cash'` untuk order lama dengan `payment_method_snapshot = null`).
   - Simpan snapshot lengkap ke `orders.payment_method_snapshot` dan tautkan `deliveries.shipping_method_id` + `fulfillment_kind` di `deliveries.pricing_rule_snapshot`.
3. **RBAC Kurir:** Ubah pengecekan kurir dari `deliveryType === 'cafe_courier'` menjadi `fulfillmentKind === 'internal_courier'` (dengan fallback `deliveryType === 'cafe_courier'` untuk order lama).
4. **Kontrak API:** Perbarui [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md) dan jalankan seluruh unit & integration tests (`npm test`).

---

## Aturan Validasi Wajib di Layer Backend
- `shipping_methods.code` wajib unik & cocok `^[a-z0-9_]+$` (tangani PG `23505` → `409 Conflict`).
- `payment_methods.min_order_amount <= max_order_amount` (jika keduanya diisi) dan keduanya `>= 0` (`bigint`).
- Jangan hapus metode yang memiliki riwayat pesanan/pengiriman secara paksa; utamakan nonaktifkan (`is_active = false`) atau pastikan `ON DELETE SET NULL` tetap menjaga snapshot historis.
- Semua angka moneter wajib `bigint` di TS dan diserialisasi sebagai string di JSON.
