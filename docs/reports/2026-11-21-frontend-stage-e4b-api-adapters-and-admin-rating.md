# Laporan `role-frontend` — Tahap E4B: Koneksi Adapter API Frontend V2 ↔ Backend & Total Rating Real di Dashboard Admin

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Handoff Acuan:** [093b-asisten-to-frontend-stage-e4b-api-adapters-and-admin-rating.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/093b-asisten-to-frontend-stage-e4b-api-adapters-and-admin-rating.md)
- **Status:** Selesai & Terverifikasi (Full-Stack Hijau)

---

## 1. Ringkasan Pekerjaan

### A. Perluasan Adapter API di `frontend/src/utils/`
Seluruh panggilan API menggunakan `request()` dari [client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts) (`credentials: 'include'`) dengan fallback aman ke cache lokal saat backend offline:
1. **[v2OperationalStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts#L649-L756)** (`+110 / -0` baris):
   - `fetchOperationalSettingsFromApi()` → `GET /operations/settings`, menormalisasi & menyimpan `storeOperations`, `deliveryOperations`, `businessProfile`, `paymentSettings` ke cache lokal; fallback diam-diam ke lokal bila offline.
   - `syncOperationalSettingsToApi(payload)` → menyimpan lokal + `PUT /admin/operations/settings`, mengembalikan `{ ok, synced, data, error }`.
2. **[v2PromoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts#L1035-L1201)** (`+170 / -0` baris):
   - `fetchPromosAndBannersFromApi()` → `GET /promotions/active` (sesuai rute nyata di `PublicPromotionsController`) & `GET /banners`, memetakan field backend (`name`, `minimumSubtotal`, `maximumDiscount`, `applicableCourier`, `promotions[0].code`) ke `V2PromoRule` & `V2HomeBanner`, menyinkronkan ke cache lokal bila tersedia.
   - `evaluateCheckoutPromosViaApi(input)` → `POST /promotions/evaluate` (payload strict sesuai `evaluatePromotionsSchema`), fallback mulus ke `evaluateCheckoutPromos(input)` lokal.
3. **[v2OrderReviewStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OrderReviewStorage.ts#L280-L433)** (`+154 / -0` baris):
   - Tipe `V2RatingSummary` + konstanta `MIN_REAL_REVIEWS = 5` & `BASELINE_RATING = 4.8`.
   - `computeLocalRatingSummary()` dengan formula Cold-Start Bayesian Blend identik backend (`< 5` ulasan → blend, `>= 5` ulasan → 100% real).
   - `submitOrderReviewToApi(orderNumber, payload)` → simpan lokal via `saveOrderReview()` + `POST /orders/:orderNumber/review`.
   - `fetchPublicRatingSummaryFromApi()` (`GET /orders/rating-summary`) & `fetchAdminRatingSummaryFromApi()` (`GET /admin/orders/rating-summary`) dengan fallback `computeLocalRatingSummary()`.

### B. Kartu Ringkas Total Rating Real di Dashboard Admin
- **[AdminV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminV2View.vue#L280-L329)** (`+70 / -0` baris):
  - Memanggil `fetchAdminRatingSummaryFromApi()` dan `fetchOperationalSettingsFromApi()` saat mount/refresh.
  - Menambahkan kartu ringkas **Total Rating Real** (tanpa halaman daftar ulasan, sesuai arahan user) menampilkan rata-rata real (`★ X.XX` atau `Belum ada ulasan`) dengan `tabular-nums`, jumlah ulasan real (`N ulasan`), serta badge status publik (**Cold-Start `N/5`** vs **100% Rating Real**) lengkap dengan keterangan nilai rating yang tampil di publik.
  - Menyinkronkan aksi toggle buka/tutup toko di `confirmToggleStore()` ke `syncOperationalSettingsToApi()`.

### C. Koneksi Transaksi & Operasional
1. **[V2OrderReviewModal.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2OrderReviewModal.vue#L101-L115)** (`+23 / -13` baris):
   - Menghubungkan `handleSubmit()` ke `await submitOrderReviewToApi(props.order.orderNumber, ...)` dengan state `isSubmitting` anti double-submit dan fallback lokal non-blocking.
2. **[CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L118-L125)** & **[CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L770-L855)** (`+57 / -10` baris):
   - Saat mount, memanggil `fetchOperationalSettingsFromApi()` dan `fetchPromosAndBannersFromApi()` di background lalu me-refresh state `deliveryOps`, `paymentOps`, `v2Promos`.
   - Saat submit checkout, mencoba kirim ke `POST /checkout` (rute nyata `PublicOrdersController` dengan header `Idempotency-Key`), menggunakan `orderNumber`/`rawAccessToken`/`status` dari server bila sukses, dan fallback mulus ke penyimpanan lokal eksisting bila offline/preview lokal.
3. **[PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L489-L525)** (`+19 / -2` baris):
   - Mengubah `handleSubmitPayment()` menjadi `async` dan mencoba kirim `POST /orders/:orderNumber/payment-proof` ke backend (dilewati untuk mode `demo-qris`/`demo-transfer`), sambil tetap menyinkronkan ke `localStorage` agar halaman Tracking tetap instan.
4. **[AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue#L199-L396)** (`+18 / -0` baris):
   - Memanggil `fetchOperationalSettingsFromApi()` saat mount, dan memanggil `syncOperationalSettingsToApi(...)` setiap kali Admin menyimpan status buka/tutup toko, catatan tutup, jadwal mingguan, pengaturan/jangkauan pengiriman, profil outlet, dan saluran pembayaran.

---

## 2. Bukti Verifikasi Full-Stack

| Perintah | Target | Hasil |
|---|---|---|
| `cd frontend && npm run build` (`vue-tsc -b && vite build`) | Frontend TypeScript + Production Bundle | **Exit code 0** (`2406 modules transformed`, built in `18.22s`, `AdminV2View`: `15.75 kB`, `index`: `236.16 kB`) |
| `npm run lint && npm run build` (`tsc --noEmit && nest build`) | Backend TypeScript + NestJS Build | **Exit code 0** |

---

## 3. Checklist SOP & Kepatuhan
- [x] Seluruh panggilan API menggunakan `request()` dari `@/api/client` (`credentials: 'include'`) — tanpa token `localStorage`.
- [x] Fallback aman ke cache lokal pada seluruh adapter dan view transaksi bila backend offline.
- [x] Angka rating & jumlah ulasan memakai kelas `tabular-nums`, tanpa layout shift (nilai awal langsung dihitung dari cache lokal).
- [x] Kontrak endpoint diverifikasi langsung dari controller backend (`GET /promotions/active`, `POST /checkout` + `Idempotency-Key`, `POST /orders/:orderNumber/payment-proof`, `POST /orders/:orderNumber/review`, `GET /admin/orders/rating-summary`, `GET /operations/settings`, `PUT /admin/operations/settings`).
- [x] `CHANGELOG.md` diperbarui di bagian `[Unreleased]`.

---

## 4. Log Penyimpangan
- *Catatan penyesuaian kontrak endpoint:* Handoff 093b menyebut `GET /promotions` dan `POST /orders`; setelah memverifikasi langsung controller backend nyata (`src/modules/promotions/promotions.controller.ts:31` dan `src/modules/orders/orders.module.ts:46`), endpoint publik aktual adalah `GET /promotions/active` dan `POST /checkout` (dengan header `Idempotency-Key`), sehingga adapter diarahkan ke endpoint aktual tersebut agar sinkron 100% dengan backend.
