# Handoff: Fase 1C ADR-013 — UI Admin CRUD Pengiriman/Pembayaran & Checkout Dinamis

- **Dari:** `role-backend`   **Untuk:** `role-frontend`   **Tanggal:** `2026-11-25`
- **Status:** `closed` (Sub-Fase 1C-1 & 1C-2 selesai diverifikasi 2026-11-25)
- **Rujukan:** [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-013**), [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md#L405-L435), [conventions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/conventions.md).

---

## Endpoint Siap Pakai (Terverifikasi di Backend)

### 1. Metode Pengiriman & Live Simulator
- **Publik:** `GET /api/v1/shipping-methods` → daftar metode pengiriman aktif (`isActive: true`, urut `sortOrder`).
- **Admin:**
  - `GET /api/v1/admin/shipping-methods`
  - `POST /api/v1/admin/shipping-methods` (`code`, `name`, `description`, `fulfillmentKind`, `pricingMode`, `pricingConfig`, `operatingHours`, `maxDistanceM`, `sortOrder`, `isActive`)
  - `PATCH /api/v1/admin/shipping-methods/:id`
  - `DELETE /api/v1/admin/shipping-methods/:id` (bisa mengembalikan `{ deleted: false, archived: true, item }` jika punya riwayat)
  - `POST /api/v1/admin/shipping-methods/simulate` → `{ pricingMode, pricingConfig, maxDistanceM?, sampleDistancesM? }` → `{ points: [{ distanceM, distanceKm, available, outOfRange, normalFee, peakFee, matchedTierLabel?, reason? }] }` (angka uang dalam string).

### 2. Metode Pembayaran (3 *Archetype*)
- **Publik:** `GET /api/v1/payment-methods?orderType=delivery|pickup&shippingCode=...` → daftar metode pembayaran aktif terfilter otomatis (mis. `pickup` memunculkan `cash_pickup` tanpa batas Rp 50rb, `cafe_courier` memunculkan `cash` maks Rp 50rb).
- **Admin:**
  - `GET /api/v1/admin/payment-methods`
  - `POST /api/v1/admin/payment-methods` (`code`, `name`, `archetype` (`qr_image | account_transfer | pay_on_fulfillment`), `description`, `config`, `allowedOrderTypes`, `allowedShippingCodes`, `minOrderAmount`, `maxOrderAmount`, `requiresProof`, `sortOrder`, `isActive`)
  - `PATCH /api/v1/admin/payment-methods/:id`
  - `DELETE /api/v1/admin/payment-methods/:id` (arsip aman bila ada riwayat).

### 3. Quote, Checkout & Instruksi Pembayaran
- `POST /api/v1/pricing/delivery-quote`: kini mengembalikan `availableMethods[]` lengkap dengan `deliveryFee`, `standardDeliveryFee`, `isPeakHour`, `available`, `outOfRange`, & `reason` per metode pengiriman.
- `POST /api/v1/checkout`: menerima `deliveryType` & `paymentMethodCode` dinamis (untuk Pickup tunai gunakan `cash_pickup`, untuk COD Kurir gunakan `cash`).
- `GET /api/v1/payments/instructions/:orderNumber?token=...`: mengembalikan `instructions` berbasis `archetype` (`qr_image`, `account_transfer`, `pay_on_fulfillment`) dari `paymentMethodSnapshot`.

---

## Rekomendasi Pemecahan Sub-Fase Frontend (Phase-Gating)
1. **Sub-Fase 1C-1 (Panel Admin — Schema Mirroring 100%):**
   - Ganti/tingkatkan pengaturan pengiriman di `AdminAccountView` (atau sheet domain `components/admin/account/`) menjadi **CRUD Metode Pengiriman** lengkap dengan **Structured Pricing Builder** (`free`, `flat`, `distance_base_per_km`, `tiered_zones`, `peakHour`) + **Live Simulator** uji jarak (`0.4 km` – `5 km`).
   - Tingkatkan pengaturan pembayaran menjadi **CRUD Metode Pembayaran** berbasis 3 *archetype* (`qr_image` dengan kompresi WebP <= 450 KB, `account_transfer`, `pay_on_fulfillment`), termasuk `allowedOrderTypes`, `allowedShippingCodes`, & `min/maxOrderAmount`.
   - Wajib menggunakan wrapper standar `<BottomSheet>` (`vaul-vue`), angka `tabular-nums`, dan tanpa `transition-all`.
2. **Sub-Fase 1C-2 (Checkout, Payment & Tracking Pelanggan):**
   - Render pilihan metode pengiriman di `CheckoutView` secara dinamis dari `availableMethods[]` / `GET /shipping-methods`.
   - Render pilihan metode pembayaran di `CheckoutView` secara dinamis dari `GET /payment-methods?orderType=...&shippingCode=...` (otomatis memakai `cash_pickup` untuk Pickup tanpa batas Rp 50rb dan `cash` untuk COD Kurir).
   - Render `PaymentView` berdasarkan `instructions.archetype` (`qr_image` / `account_transfer` / `pay_on_fulfillment`) agar metode pembayaran baru buatan Admin tampil sempurna tanpa hardcode kode.
