---
id: 093b-asisten-to-frontend-stage-e4b-api-adapters-and-admin-rating
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 093b: Tahap E4B — Koneksi Adapter API Frontend V2 ↔ Backend & Total Rating Real di Dashboard Admin

## Konteks
Tahap E2 (`role-database`), Tahap E3A & E3B (`role-backend`), dan Tahap E4A (`HttpOnly Cookie` Auth di Frontend) telah selesai dan lulus seluruh lint/build/test.
Pada Tahap E4B ini, kita menyambungkan layer utilitas storage dan halaman utama transaksi/admin Frontend V2 ke endpoint Backend nyata (melalui `request()` di `@/api/client` yang sudah mengirim `credentials: 'include'`), dengan fallback aman ke cache lokal jika backend sedang offline saat preview lokal.

## Ruang Lingkup Tahap E4B

### 1. Adapter API di `frontend/src/utils/`
- **`frontend/src/utils/v2OperationalStorage.ts`:**
  - Tambahkan `fetchOperationalSettingsFromApi()` → memanggil `GET /operations/settings`; bila berhasil, sinkronkan `store_operations`, `delivery_operations`, `business_profile`, dan `payment_settings` ke cache lokal & kembalikan datanya (bila gagal/offline, fallback diam-diam ke cache lokal).
  - Tambahkan `syncOperationalSettingsToApi(payload)` → memanggil `PUT /admin/operations/settings` (mengembalikan `{ ok, synced, error }`), tetap menjaga penyimpanan cache lokal.
- **`frontend/src/utils/v2PromoStorage.ts`:**
  - Tambahkan `fetchPromosAndBannersFromApi()` → memanggil `GET /promotions` dan `GET /banners`, lalu menyinkronkan ke cache lokal bila tersedia (fallback aman ke cache lokal bila offline).
  - Tambahkan `evaluateCheckoutPromosViaApi(input)` → memanggil `POST /promotions/evaluate`, dengan fallback ke `evaluateCheckoutPromos(input)` lokal bila server tidak terjangkau.
- **`frontend/src/utils/v2OrderReviewStorage.ts`:**
  - Tambahkan tipe `V2RatingSummary`: `{ displayRating: number; realAverage: number; realReviewCount: number; minRealReviews: number; baselineRating: number; isUsingRealOnly: boolean }`.
  - Tambahkan helper lokal `computeLocalRatingSummary()` (menggunakan formula sama: `MIN_REAL_REVIEWS = 5`, `BASELINE_RATING = 4.8`, Bayesian Blend saat `< 5`, 100% real saat `>= 5` dari `sangray_v2_order_reviews`).
  - Tambahkan `submitOrderReviewToApi(orderNumber, payload)` → memanggil `POST /orders/:orderNumber/review`, tetap simpan ke `saveOrderReview()`.
  - Tambahkan `fetchPublicRatingSummaryFromApi()` → `GET /orders/rating-summary` (fallback `computeLocalRatingSummary()`).
  - Tambahkan `fetchAdminRatingSummaryFromApi()` → `GET /admin/orders/rating-summary` (fallback `computeLocalRatingSummary()`).

### 2. Total Rating Real di Dashboard Admin (`frontend/src/views/AdminV2View.vue`)
- Sesuai arahan user (*"di sisi admin cukup total ratingnya saja, tidak perlu halaman daftar ulasan"*):
  - Panggil `fetchAdminRatingSummaryFromApi()` saat mount/refresh.
  - Tambahkan **kartu ringkas Total Rating** di Dashboard Admin menampilkan:
    - **Rating Real:** `★ X.XX` (atau `Belum ada ulasan` jika `realReviewCount === 0`) dengan `tabular-nums`,
    - **Jumlah Ulasan Real:** `N ulasan`,
    - **Info Status Publik:** badge kecil yang menjelaskan secara jujur apakah tampilan publik sedang memakai *Transisi Cold-Start (`< 5` ulasan → tampil `displayRating`)* atau sudah *100% Rating Real (`>= 5` ulasan)*.

### 3. Koneksi Transaksi & Operasional (`V2OrderReviewModal.vue`, `CheckoutV2View.vue`, `PaymentV2View.vue`, `AdminAccountV2View.vue`)
- **`V2OrderReviewModal.vue`:** Saat user submit ulasan, panggil `await submitOrderReviewToApi(order.orderNumber, ...)` (non-blocking fallback ke lokal bila offline, tetap 1x per order).
- **`CheckoutV2View.vue`:**
  - Saat mount, panggil `fetchOperationalSettingsFromApi()` dan `fetchPromosAndBannersFromApi()` di background lalu refresh state `deliveryOps`, `paymentOps`, `v2Promos`.
  - Saat submit order (`handleSubmitCheckout`), coba kirim `POST /orders` ke backend dulu; bila sukses pakai `orderNumber`/`accessToken` dari server, bila jaringan/server offline fallback mulus ke penyimpanan lokal eksisting!
- **`PaymentV2View.vue`:**
  - Saat user klik *"Saya Sudah Bayar"* / kirim bukti bayar, coba kirim `POST /orders/:orderNumber/payment-proof` ke backend (tetap sinkronkan ke cache lokal eksisting agar Tracking tetap instan).
- **`AdminAccountV2View.vue`:**
  - Saat Admin menyimpan jadwal mingguan, pengaturan pengiriman, saluran pembayaran, atau profil usaha, panggil `syncOperationalSettingsToApi(...)` selain menyimpan ke cache lokal.

## Verifikasi Tahap E4B
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Jalankan juga `npm run lint` dan `npm run build` di root (backend) untuk memastikan full-stack hijau.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-e4b-api-adapters-and-admin-rating.md`.
