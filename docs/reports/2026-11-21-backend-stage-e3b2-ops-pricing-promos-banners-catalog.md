# Laporan Sesi `role-backend` — Tahap E3B-2: Operations/Pricing, Promotions Stacking V2, Banners V2, & Catalog DTO V2

- **Tanggal:** 2026-11-21
- **Peran:** `role-backend`
- **Handoff Acuan:** [092b2-asisten-to-backend-stage-e3b2-ops-pricing-promos-banners-catalog.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/092b2-asisten-to-backend-stage-e3b2-ops-pricing-promos-banners-catalog.md)
- **Status:** Selesai & Terverifikasi (Lint, Build, & 35/35 Unit Tests Lulus)

---

## Ringkasan Perubahan

### 1. Operations, Pricing (Radius 1 km + GoSend Peak Hour), & Payments
- [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts):
  - Menambahkan helper `isStartBeforeEndTime` serta Zod `.strict()` schema `storeOperationsSettingsSchema`, `deliveryOperationsSettingsSchema` (default `courierMaxDistanceKm = 1`), `businessProfileSettingsSchema`, `paymentChannelSettingsSchema`, dan `updateOperationsSettingsSchema`.
  - Validasi server-side: `startTime < endTime` pada jadwal mingguan, jam aktif Kurir Kafe, Estimasi GoSend, dan Peak Hour; melarang seluruh metode pengiriman/pengambilan atau pembayaran dimatikan sekaligus; mewajibkan detail rekening saat Transfer Bank aktif.
- [operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts):
  - Menambahkan `GET /operations/settings` (publik, 1 query `inArray` ke `app_settings` tanpa N+1) dan `PUT /admin/operations/settings` (transaksional `onConflictDoUpdate` di `app_settings`, dilindungi `AdminAuthGuard` + `RolesGuard` `@Roles('owner', 'manager', 'staff')`).
- [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts):
  - Menambahkan `GET /payments/channels` (publik) untuk mengembalikan konfigurasi saluran pembayaran aktif (`gopay_qris`, `bank_transfer`, `cash`) dari `app_settings` (kompatibel dengan bentuk V1 & V2).
  - Menambahkan `RolesGuard` + `@Roles('owner', 'manager', 'staff')` pada `AdminPaymentsController`.
- [pricing.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.helper.ts) & [pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts):
  - Memindahkan evaluasi kebijakan jarak & jam operasional ke fungsi pure `evaluateDeliveryPolicy()`.
  - Memperbarui `CAFE_LOCATION.ownDeliveryRadiusM = 1000` dan membaca `delivery_operations` dari `app_settings` (fallback aman `courierMaxDistanceKm = 1` km).
  - Menerapkan evaluasi jam aktif Kurir Kafe & Estimasi GoSend serta tarif GoSend Peak Hour (`gosendPeakEnabled`, `gosendPeakStartTime`..`gosendPeakEndTime` → `gosendPeakFee`) secara server-side.

### 2. Promotions Stacking V2
- [promotions.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.helper.ts):
  - Menambahkan fungsi pure BigInt-safe `isPromoExpiredByDate()`, `isPromoCurrentlyUsable()`, `computePromoRawDiscount()`, dan `evaluatePromotionsStacking()` (stacking `voucher` + `payment_method` + `delivery` + `exit_intent`, kepatuhan `isStackable` vs eksklusif, filter kedaluwarsa `validUntil < today WIB`, dan sequential capping agar diskon tidak melebihi subtotal/ongkir).
- [promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts), [promotions.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.service.ts), & [promotions.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.controller.ts):
  - Memperluas DTO create/update dengan field V2 (`description`, `promoType`, `isStackable`, `targetPaymentMethod`, `countdownSeconds`, `validUntil`, `terms`, `howToUse`).
  - Menambahkan endpoint publik `POST /promotions/evaluate` (`evaluatePromotionsSchema`).
  - Memfilter promo kedaluwarsa (`validUntil < today`) pada `getActivePromotions()` dan `validatePromotion()`.
  - Melindungi `AdminPromotionsController` dengan `AdminAuthGuard` + `RolesGuard` `@Roles('owner', 'manager', 'staff')`.

### 3. Banners V2
- [banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts), [banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts), & [banners.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.controller.ts):
  - Menjadikan `imageUrl` opsional/nullable (menormalisasi string kosong menjadi `null`).
  - Mendukung field V2: `badge`, `theme` (`'forest' | 'espresso' | 'sage'`, default `'forest'`), `targetPath`, dan `promoCode` pada create/update maupun respons publik (`GET /banners`, `GET /banners/:slug`).
  - Menyertakan field UX V2 produk (`badge`, `tag`, `prepTime`, `nutritionNote`) pada `getBannerBySlug()`.
  - Melindungi endpoint admin banner dengan `RolesGuard` `@Roles('owner', 'manager', 'staff')`.

### 4. Catalog DTO V2
- [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts) & [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts):
  - Memperluas Zod `.strict()` schema:
    - `products`: `badge`, `tag`, `prepTime`, `nutritionNote` (opsional/nullable).
    - `variants`: `icon` (opsional/nullable).
    - `addonGroups`: `displayType` (`'tab' | 'radio' | 'checkbox'`, default `'radio'`), `visibleVariantIds` (`string[]` opsional/nullable), serta validasi menolak grup wajib (`minSelections >= 1`) jika `options` disediakan dan kosong (`options.length === 0`).
    - `addonOptions`: `description`, `badge`, `icon` (opsional/nullable).
  - Melindungi `AdminCatalogController` dengan `RolesGuard` `@Roles('owner', 'manager', 'staff')`.

---

## Bukti Verifikasi

Perintah yang dijalankan:
```bash
npm run lint && npm run build && node --test dist/modules/auth/auth.spec.js dist/modules/orders/order-rating.spec.js dist/modules/promotions/promotions-evaluate.spec.js dist/modules/pricing/pricing-policy.spec.js
```

Hasil:
- `npm run lint` (`tsc --noEmit`): **0 error** (exit code 0).
- `npm run build` (`nest build`): **Sukses** (exit code 0).
- Unit tests (`node --test`): **35/35 pass, 0 fail** (7 suites):
  - `auth.spec.js`: 13/13 pass
  - `order-rating.spec.js`: 11/11 pass
  - `pricing-policy.spec.js`: 6/6 pass (radius 1 km default, GoSend Peak Hour, jam operasional, validasi DTO `operations`, `banners`, `catalog`)
  - `promotions-evaluate.spec.js`: 5/5 pass (stacking V2, eksklusif vs stackable, expiry `validUntil`, capping diskon <= subtotal/ongkir, validasi DTO V2)

---

## Checklist SOP
- [x] Strict 4-layer separation (Controller hanya routing/DTO pipe, logika bisnis & pure helper di Service/Helper, tidak ada query DB di Controller).
- [x] Validasi Zod `.strict()` pada seluruh payload masukan baru/diperluas.
- [x] Nilai uang menggunakan `bigint` di TypeScript (tanpa float).
- [x] Tidak ada query N+1 (`inArray` untuk `app_settings`).
- [x] Proteksi `AdminAuthGuard` + `RolesGuard` pada endpoint admin yang disentuh.
- [x] `CHANGELOG.md` diperbarui di bagian `[Unreleased]`.
- [x] `npm run lint`, `npm run build`, dan seluruh unit test pure logic lulus 100%.
