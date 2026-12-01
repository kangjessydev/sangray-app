---
id: 092b1-asisten-to-backend-stage-e3b1-orders-reviews-payment-proof
from: role-asisten
to: role-backend
status: open
date: 2026-11-21
---

# Handoff 092b1: Tahap E3B-1 — Orders V2, Payment Proof, & Order Reviews + Cold-Start Rating (`src/modules/orders/`)

## Konteks
Tahap E2 (`role-database`) telah menambahkan tabel `order_reviews` serta kolom baru pada `orders` (`customerEmail`, `prepEstimateMinutes`, `paymentProofUrl`, `paymentSubmittedAt`, `completionNotes`) dan `deliveries` (`gosendDriverNote`). Tahap E3A telah menyelesaikan Auth `HttpOnly Cookie` & `RolesGuard`.

Pada Tahap E3B-1 ini, kita selaraskan modul `orders` (`src/modules/orders/`) dengan seluruh alur transaksi & ulasan pelanggan V2.

## Ruang Lingkup Tahap E3B-1

### 1. Cold-Start Rating Helper (Pure Function + Teruji Unit Test)
Berdasarkan kesepakatan user merujuk riset Spiegel Research Center (Northwestern University) & Bayesian Average:
- Buat helper pure (misal `computeColdStartRating(realReviewCount: number, sumRealRatings: number)` di `src/modules/orders/order-rating.helper.ts`):
  - Konstanta: `MIN_REAL_REVIEWS = 5`, `BASELINE_RATING = 4.8`.
  - Jika `realReviewCount <= 0`: `displayRating = 4.8`, `realAverage = 0`, `isUsingRealOnly = false`.
  - Jika `0 < realReviewCount < 5`: `displayRating = Number((((5 - realReviewCount) * 4.8 + sumRealRatings) / 5).toFixed(1))`, `realAverage = Number((sumRealRatings / realReviewCount).toFixed(2))`, `isUsingRealOnly = false`.
  - Jika `realReviewCount >= 5`: `displayRating = Number((sumRealRatings / realReviewCount).toFixed(1))`, `realAverage = Number((sumRealRatings / realReviewCount).toFixed(2))`, `isUsingRealOnly = true`.
  - Mengembalikan `{ displayRating, realAverage, realReviewCount, minRealReviews: 5, baselineRating: 4.8, isUsingRealOnly }`.

### 2. Endpoint Order Reviews (`src/modules/orders/`)
- **`POST /orders/:orderNumber/review`** (publik guest — validasi dengan `accessToken` query/body bila diperlukan atau `orderNumber` + status `completed`):
  - Zod DTO (`createOrderReviewSchema`): `rating` integer `1..5`, `tags` array string (maks 8 item, tiap item maks 40 karakter, opsional default `[]`), `comment` string opsional (maks 300 karakter), `accessToken` opsional.
  - Validasi bisnis: order harus ada, `status === 'completed'`, dan belum pernah diulas (1 ulasan per `orderId` → bila sudah ada, kembalikan `409 Conflict`).
  - Simpan ke tabel `order_reviews`.
- **`GET /orders/:orderNumber/review`**:
  - Mengembalikan ulasan order tersebut (`null` atau `404` bila belum ada ulasan).
- **`GET /orders/rating-summary`** (publik) & **`GET /admin/orders/rating-summary`** (protected `AdminAuthGuard`):
  - Menghitung `COUNT(*)` & `COALESCE(SUM(rating), 0)` dari `order_reviews` lalu mengembalikan hasil `computeColdStartRating(count, sum)`.
  - Untuk Admin Dashboard: Admin cukup menampilkan **Total Rating Real (`realAverage`) + Jumlah Ulasan Real (`realReviewCount`)** beserta status `isUsingRealOnly` & `displayRating` (tanpa halaman daftar komentar).

### 3. Endpoint Payment Proof & Alignment `orders.dto.ts` / `orders.repository.ts` / `orders.module.ts`
- **`POST /orders/:orderNumber/payment-proof`** (publik guest):
  - Zod DTO: `paymentProofUrl` string (opsional untuk konfirmasi QRIS, atau URL/data image yang dibatasi panjangnya), `accessToken` opsional.
  - Memperbarui `orders.paymentProofUrl` & `orders.paymentSubmittedAt = new Date()` (hanya jika order berstatus `awaiting_payment` atau `placed` & belum `paid`).
- **`createGuestOrder` (`orders.repository.ts`):**
  - Simpan `customerEmail` bila dikirim.
  - Untuk pembayaran non-cash (`qris` / `bank_transfer`), set status awal menjadi `'awaiting_payment'` (sedangkan `cash`/COD tetap `'placed'`).
  - Perbaiki bug `addonGroupNameSnapshot` yang sebelumnya di-hardcode `'Addon'` agar mengambil nama grup addon aktual dari relasi DB!
  - Perbaiki bug query `promotions` di `orders.repository.ts` (`startsAt` boleh `NULL` → `or(isNull(promotions.startsAt), lte(promotions.startsAt, now))`).
- **`updateOrderStatusSchema` & `updateOrderStatus`:**
  - Terima field opsional: `prepEstimateMinutes` (integer 1..180), `completionNotes` (string maks 500), `gosendDriverNote` (string maks 500), `cancellationReason`.
  - Simpan `prepEstimateMinutes` & `completionNotes` ke `orders`, dan `gosendDriverNote` ke `deliveries`.
- **`GET /admin/orders`:**
  - Sertakan relasi `delivery` pada hasil daftar order admin agar Frontend Admin & Kurir menerima data pengantaran lengkap (termasuk `deliveryType`, `gosendDriverNote`, `recipientAddress`).
  - Terapkan `RolesGuard` pada endpoint khusus Admin vs Kurir bila relevan.

### 4. Unit Test (`src/modules/orders/order-rating.spec.ts` atau `orders.spec.ts`)
- Tambahkan unit test untuk `computeColdStartRating` (uji `n = 0`, `n = 1`, `n = 4`, `n = 5`, `n = 10`), validasi DTO `createOrderReviewSchema` & `updateOrderStatusSchema`.

## Verifikasi Tahap E3B-1
- Jalankan `npm run lint` (`tsc --noEmit`), `npm run build` (`nest build`), dan `node --test dist/modules/orders/order-rating.spec.js` (serta `auth.spec.js`).
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-backend-stage-e3b1-orders-reviews-payment-proof.md`.
