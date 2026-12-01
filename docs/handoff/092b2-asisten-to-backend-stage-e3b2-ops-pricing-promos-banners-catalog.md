---
id: 092b2-asisten-to-backend-stage-e3b2-ops-pricing-promos-banners-catalog
from: role-asisten
to: role-backend
status: open
date: 2026-11-21
---

# Handoff 092b2: Tahap E3B-2 — Operations/Pricing (Radius 1 km + GoSend Peak), Promotions Stacking V2, Banners V2, & Catalog DTO V2

## Konteks
Tahap E2 (`role-database`) telah menambahkan seluruh kolom V2 ke `schema.ts`, Tahap E3A telah menyelesaikan Auth `HttpOnly Cookie` & `RolesGuard`, dan Tahap E3B-1 telah menyelesaikan modul `orders` & `order_reviews` (+ Cold-Start Rating).
Pada Tahap E3B-2 ini, kita selaraskan 4 modul backend tersisa (`operations`/`pricing`/`payments`, `promotions`, `banners`, `catalog`) dengan seluruh fitur Frontend V2 dan validasi server-side 100%.

## Ruang Lingkup Tahap E3B-2

### 1. Operations, Pricing, & Payments (`src/modules/operations/`, `src/modules/pricing/`, `src/modules/payments/`)
- **`operations.module.ts` & `operations.dto.ts`:**
  - Tambahkan endpoint publik **`GET /operations/settings`** dan endpoint admin **`PUT /admin/operations/settings`** (dilindungi `AdminAuthGuard` + `RolesGuard` `@Roles('owner', 'manager', 'staff')`) yang membaca/menyimpan JSON tervalidasi Zod di tabel `app_settings` (kunci `store_operations`, `delivery_operations`, `business_profile`, `payment_settings`):
    - Default `delivery_operations.courierMaxDistanceKm = 1` (1 km), lengkap dengan `cafeCourierStartTime`, `cafeCourierEndTime`, `cafeCourierFee`, `isGoSendEnabled`, `gosendStartTime`, `gosendEndTime`, `gosendMaxDistanceKm`, `gosendFee`, `gosendPeakEnabled`, `gosendPeakStartTime`, `gosendPeakEndTime`, `gosendPeakFee`, `isPickupEnabled`, `pickupPrepMinutes`.
    - Validasi Zod: `startTime < endTime` pada jadwal/jam aktif/peak hour yang aktif, serta cegah seluruh metode bayar/kirim dimatikan sekaligus.
  - Tambahkan endpoint publik **`GET /payments/channels`** (di `payments.module.ts` atau `operations.module.ts`) yang mengembalikan saluran pembayaran aktif (QRIS, Transfer Bank, COD) dari `app_settings`.
- **`pricing.service.ts`:**
  - Ganti hardcode `3000m` (3 km) & tarif datar menjadi membaca pengaturan `delivery_operations` dari `app_settings` (fallback aman ke default `courierMaxDistanceKm = 1` km jika belum ada di DB).
  - Terapkan evaluasi jam aktif Kurir Kafe & Estimasi GoSend serta tarif **Peak Hour GoSend** (`gosendPeakEnabled`, `gosendPeakStartTime`..`gosendPeakEndTime` -> `gosendPeakFee`, selain itu `gosendFee`) secara server-side!

### 2. Promotions Stacking V2 (`src/modules/promotions/`)
- **`promotions.dto.ts`:**
  - Perluas schema create/update promo untuk menerima field baru dari `schema.ts`: `description`, `promoType` (`'voucher' | 'payment_method' | 'delivery' | 'exit_intent'`), `isStackable`, `targetPaymentMethod`, `countdownSeconds`, `validUntil` (`YYYY-MM-DD` nullable), `terms`, `howToUse`.
  - Tambahkan DTO `evaluatePromotionsSchema` untuk endpoint evaluasi checkout.
- **`promotions.service.ts` & `promotions.controller.ts`:**
  - Tambahkan endpoint publik **`POST /promotions/evaluate`**: mengevaluasi stacking promo V2 di server (`voucher` + `payment_method` + `delivery` + `exit_intent`, mengecualikan promo kedaluwarsa `validUntil < today`, mematuhi `isStackable` vs eksklusif, dan memastikan diskon tidak pernah melebihi subtotal/ongkir).
  - Lindungi endpoint mutasi admin (`POST/PATCH/DELETE /admin/promotions`) dengan `AdminAuthGuard` + `RolesGuard`.

### 3. Banners V2 (`src/modules/banners/`)
- **`banners.dto.ts` & `banners.service.ts`:**
  - Jadikan `imageUrl` opsional/nullable (karena banner tema V2 `forest`/`espresso`/`sage` tidak wajib gambar).
  - Dukung field baru: `badge`, `theme` (`'forest' | 'espresso' | 'sage'`, default `'forest'`), `targetPath`, `promoCode`.
  - Pastikan `GET /banners` dan `GET /banners/:slug` mengembalikan field-field baru tersebut.

### 4. Catalog DTO V2 (`src/modules/catalog/`)
- **`catalog.dto.ts`:**
  - Perluas Zod `.strict()` schema pada `product`, `variant`, `addonGroup`, dan `addonOption` agar menerima field UX V2 dari `schema.ts`:
    - `products`: `badge`, `tag`, `prepTime`, `nutritionNote` (semua opsional/nullable).
    - `variants`: `icon` (opsional/nullable).
    - `addonGroups`: `displayType` (`'tab' | 'radio' | 'checkbox'`), `visibleVariantIds` (`string[]` opsional/nullable); plus validasi: bila `minSelections >= 1` dan `options` disediakan, tolak jika `options.length === 0`.
    - `addonOptions`: `description`, `badge`, `icon` (semua opsional/nullable).
  - Pastikan repository/service menyimpan dan mengembalikan field-field baru tersebut.

### 5. Unit Test
- Tambahkan/perbarui unit test (misal `src/modules/promotions/promotions-evaluate.spec.ts` atau test pure helper) untuk memverifikasi evaluasi stacking promo V2 (`isStackable`, `validUntil` expired, diskon tidak melebihi subtotal) dan kalkulasi tarif GoSend Peak Hour & radius `1` km!

## Verifikasi Tahap E3B-2
- Jalankan `npm run lint` (`tsc --noEmit`), `npm run build` (`nest build`), dan jalankan unit test yang tidak membutuhkan DB aktif (`node --test dist/modules/auth/auth.spec.js dist/modules/orders/order-rating.spec.js ...`).
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-backend-stage-e3b2-ops-pricing-promos-banners-catalog.md`.
