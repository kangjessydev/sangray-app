# Laporan Sesi `role-backend` — Tahap E3B-1: Orders V2, Payment Proof, & Order Reviews + Cold-Start Rating

- **Tanggal:** 2026-11-21
- **Peran:** `role-backend`
- **Handoff Acuan:** [092b1-asisten-to-backend-stage-e3b1-orders-reviews-payment-proof.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/092b1-asisten-to-backend-stage-e3b1-orders-reviews-payment-proof.md)
- **Status:** Selesai & Terverifikasi (`npm run lint`, `npm run build`, 24/24 unit test hijau)

---

## 1. Ringkasan Perubahan

| Berkas | Jenis | Ringkasan |
|---|---|---|
| [order-rating.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/order-rating.helper.ts) | Baru | Fungsi pure `computeColdStartRating(realReviewCount, sumRealRatings)` dengan `MIN_REAL_REVIEWS = 5` & `BASELINE_RATING = 4.8` (Cold-Start Bayesian Blend saat `< 5`, 100% real saat `>= 5`). |
| [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts) | Diubah | Tambah `customerEmail` & `'preorder'` pada `checkoutSchema`; tambah `prepEstimateMinutes`, `completionNotes`, `gosendDriverNote` pada `updateOrderStatusSchema`; tambah `createOrderReviewSchema` & `submitPaymentProofSchema` (dengan validasi prefix aman anti-XSS). |
| [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts) | Diubah | Selaraskan `createGuestOrder` (`awaiting_payment` untuk non-cash, simpan `customerEmail`, fix `addonGroupNameSnapshot` via `innerJoin(productAddonGroups)`, fix `promotions.startsAt` nullable via `or(isNull(...), lte(...))`); tambah metode `listAdminOrders` (include `delivery` + `recipientAddress`), `updateOrderStatus` (`prepEstimateMinutes`, `completionNotes`, `gosendDriverNote`), `submitPaymentProof`, `createOrderReview` (`409 Conflict` bila duplikat), `getOrderReview`, dan `getRatingSummary`. |
| [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) | Diubah | Bersihkan controller dari query DB langsung (Strict 4-Layer); tambah endpoint `GET /orders/rating-summary` (didaftarkan sebelum `:orderNumber`), `POST /orders/:orderNumber/review`, `GET /orders/:orderNumber/review`, `POST /orders/:orderNumber/payment-proof`, dan `GET /admin/orders/rating-summary` (didaftarkan sebelum `:id`, dijaga `AdminAuthGuard` + `RolesGuard` `@Roles('owner','manager','staff')`). |
| [order-rating.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/order-rating.spec.ts) | Baru | 11 unit test mencakup `computeColdStartRating` (`n = 0, 1, 4, 5, 10`, negatif/NaN) dan validasi Zod DTO. |
| [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) | Diubah | Mencatat pembaruan Tahap E3B-1 di bagian `[Unreleased]`. |

---

## 2. Daftar Endpoint Baru & Diperbarui

| Method | Path | Guard / Akses | Perilaku |
|---|---|---|---|
| `GET` | `/orders/rating-summary` | Publik | Agregasi `COUNT(*)` & `COALESCE(SUM(rating), 0)` dari `order_reviews` -> `computeColdStartRating`. |
| `POST` | `/orders/:orderNumber/review` | Publik Guest (+ opsional `accessToken`/`?token=`) | Validasi order `completed` & 1 ulasan per order (`409 Conflict` bila duplikat); simpan ke `order_reviews` (`201 Created`). |
| `GET` | `/orders/:orderNumber/review` | Publik Guest (+ opsional `?token=`) | Mengembalikan objek ulasan atau `null` bila belum diulas (`404` bila order tidak ada). |
| `POST` | `/orders/:orderNumber/payment-proof` | Publik Guest (+ opsional `accessToken`/`?token=`) | Perbarui `paymentProofUrl` & `paymentSubmittedAt` untuk order `awaiting_payment`/`placed` yang belum `paid`, plus catat histori. |
| `GET` | `/admin/orders` | `AdminAuthGuard`, `RolesGuard` (`owner`, `manager`, `staff`, `courier`) | Menyertakan relasi `delivery` (termasuk `deliveryType`, `gosendDriverNote`, `recipientAddress`) secara batching (tanpa N+1). |
| `GET` | `/admin/orders/rating-summary` | `AdminAuthGuard`, `RolesGuard` (`owner`, `manager`, `staff`) | Mengembalikan `{ displayRating, realAverage, realReviewCount, minRealReviews, baselineRating, isUsingRealOnly }` untuk dashboard admin. |
| `PATCH` | `/admin/orders/:id/status` | `AdminAuthGuard`, `RolesGuard` (`owner`, `manager`, `staff`, `courier`) | Menyimpan `prepEstimateMinutes` & `completionNotes` ke `orders`, serta `gosendDriverNote` ke `deliveries` secara atomik dalam transaksi. |

---

## 3. Bukti Verifikasi

Perintah:
```bash
npm run lint && npm run build && node --test dist/modules/orders/order-rating.spec.js dist/modules/auth/auth.spec.js
```

Hasil:
- `tsc --noEmit`: **Exit 0** (0 error TypeScript).
- `nest build`: **Exit 0**.
- `node --test`: **24/24 test lulus** (`11` test di `order-rating.spec.js` + `13` test di `auth.spec.js`, `0` fail).

---

## 4. Checklist Kepatuhan SOP `role-backend`

- [x] **Strict Layering:** Controller hanya melakukan routing, validasi `ZodValidationPipe`, dan delegasi ke `OrdersRepository`.
- [x] **Anti-N+1:** Query `product_addon_groups` memakai `innerJoin`, dan `listAdminOrders` melakukan batch fetch `order_items` & `deliveries` via `inArray` + `Promise.all`.
- [x] **Atomisitas & Concurrency:** `createGuestOrder`, `updateOrderStatus`, dan `submitPaymentProof` dieksekusi dalam `this.db.transaction(...)`; duplikasi ulasan dilindungi pengecekan awal + tangkapan Postgres unique constraint `23505` -> `409 Conflict`.
- [x] **Keamanan:** `submitPaymentProofSchema` menolak protokol berbahaya (`javascript:`), perbandingan token memakai `safeTimingEqual`, dan rute statis (`rating-summary`) didaftarkan sebelum rute dinamis (`:orderNumber` / `:id`).
- [x] **CHANGELOG Discipline:** `[Unreleased]` di `CHANGELOG.md` telah diperbarui.
