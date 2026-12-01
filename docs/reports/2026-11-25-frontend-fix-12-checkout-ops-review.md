# Laporan Eksekusi `Fix-12` (Gelombang 6 — P0): Frontend Checkout Pin/Quote/Slots, WIB, COD Limit, Review Server-First & Promo Stacking Sync

- **Tanggal:** 2026-11-25
- **Peran:** `role-frontend`
- **Referensi Roadmap:** `docs/reports/2026-11-24-master-fix-roadmap.md` (`Fix-12`)
- **Temuan Ditutup:** `F-C08` (FE), `F-C09` (FE), `F-C17` (FE), `F-H07` (FE), `F-H09`, `F-H10` (FE), `F-H22`, `F-M07`, `F-L05`, `F-L06`, serta Handoff `Fix-4` (`v2PromoStorage.ts`)

---

## 1. Ringkasan Perubahan per Berkas

| Berkas | Perubahan Utama | Estimasi Baris (+/-) |
|---|---|---|
| `frontend/src/views/CheckoutV2View.vue` | Wajib pin peta valid untuk delivery tanpa fallback `SANGRAY_CAFE_COORDS` (`F-C08`); persistent `checkoutAttemptKey` berbasis `crypto.randomUUID()` dengan reset berbasis `checkoutFingerprint` (`F-C09`); blokir submit & banner jelas saat toko tutup WIB (`F-C17`); batas COD `<= 50000n` & larangan COD untuk GoSend (`F-H10`/`F-H07`); integrasi `POST /pricing/delivery-quote` & `GET /operations/delivery-slots` (`F-H07`, `F-H09`, `F-H10`); pengiriman `subtotal`/`deliveryFee` BIGINT sebagai string (`F-M07`/`F-L05`), pengiriman `exitIntentClaimed`, & toast konfirmasi selisih `serverOrder.totalAmount` vs `grandTotal` (`F-L06`) | `+388 / -90` |
| `frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue` | Indikator wajib pin peta & CTA `Tandai Pin` (`F-C08`), tampilan tarif quote server (`cafeCourierDisplayFee`, `gosendDisplayFee`), radius GoSend dinamis, dan ringkasan jadwal server (`scheduledSummaryLabel`) | `+21 / -11` |
| `frontend/src/components/v2/checkout/CheckoutScheduleSheet.vue` | Sinkronisasi penuh dengan hari & slot `GET /operations/delivery-slots` (`ServerDeliverySlotDay`, `isClosed`, `closedReason`, `isAvailable`, `allowAsap`, `asapUnavailableReason`) | `+106 / -41` |
| `frontend/src/components/v2/checkout/CheckoutPaymentSheet.vue` | Tampilkan `codBlockedReason` yang akurat (maksimal Rp 50.000, tidak tersedia untuk GoSend, atau nonaktif) | `+7 / -4` |
| `frontend/src/stores/cart.ts` | Batas `MAX_ITEM_QUANTITY = 50` & `MAX_CART_LINE_ITEMS = 50` di `sanitizeQuantity`, `addItem`, dan `updateQuantity` dengan return `CartMutationResult` (`F-M07`) | `+45 / -20` |
| `frontend/src/stores/location.ts` | Hapus hardcode `MAX_CAFE_COURIER_DISTANCE_M = 3000`; ganti dengan `courierMaxDistanceM` dinamis dari `setServerCourierMaxDistanceM` / `loadDeliveryOperations()`, serta helper `isValidDeliveryCoordinate` yang menolak `(0, 0)` (`F-H07`, `F-L05`) | `+38 / -14` |
| `frontend/src/components/v2/V2AddressMapSheet.vue` | Hapus import `MAX_CAFE_COURIER_DISTANCE_M` & teks statis `3 km`; terima prop `courierMaxDistanceM` dinamis | `+12 / -3` |
| `frontend/src/utils/v2OperationalStorage.ts` | Tambah `getJakartaTimeParts()` memakai `Intl.DateTimeFormat(..., { timeZone: 'Asia/Jakarta', hourCycle: 'h23' })`, boundary `< endMinutes`, dukungan carry-over cross-midnight, serta *write-after-success* pada `syncOperationalSettingsToApi` (`F-C17`, `F-H09`, `F-H22`) | `+179 / -20` |
| `frontend/src/utils/v2OrderReviewStorage.ts` | Ubah `submitOrderReviewToApi` menjadi **server-first**: wajib `accessToken`, kirim `POST /orders/:orderNumber/review?token=...` dulu, hanya simpan ke `localStorage` jika `2xx`; bila gagal kembalikan `{ review: null, synced: false, error }` tanpa *phantom lock* (`F-H22`) | `+49 / -18` |
| `frontend/src/components/v2/V2OrderReviewModal.vue` | Tangani `!result.synced || !result.review`, tampilkan alert error jujur di modal, tidak mengunci `existingReview` maupun menutup modal saat gagal (`F-H22`) | `+20 / -1` |
| `frontend/src/utils/v2PromoStorage.ts` | Sinkronkan `evaluateCheckoutPromos` untuk `exit_intent` & `isStackable: false` 100% identik dengan `src/modules/promotions/promotions.helper.ts`, `getLocalIsoDateString` WIB (`Asia/Jakarta`), dan kirim `subtotal`/`deliveryFee` BIGINT sebagai string pada `evaluateCheckoutPromosViaApi` (Handoff `Fix-4`, `F-M07`) | `+104 / -37` |
| `CHANGELOG.md` | Mencatat penghapusan fallback koordinat kafe, hardcode `3000m`, slot statis, dan optimistic write beserta alasannya pada `[Unreleased]` | `+2 / -0` |
| `docs/reports/2026-11-24-master-fix-roadmap.md` | Status `Fix-12` diperbarui menjadi `DONE` | `+1 / -1` |

---

## 2. Bukti Verifikasi

### A. Build & Type-Check (`cd frontend && npm run build`)
- Perintah: `cd frontend && npm run build` (`vue-tsc -b && vite build`)
- Hasil: **`exit 0`** (`✓ 2454 modules transformed`, `✓ built in 15.90s`, 0 error TypeScript / Vite).

### B. Audit `grep -rn`
1. **Tidak ada fallback `SANGRAY_CAFE_COORDS` di submit checkout delivery:**
   ```
   frontend/src/views/CheckoutV2View.vue:11:  SANGRAY_CAFE_COORDS,
   frontend/src/views/CheckoutV2View.vue:502:    SANGRAY_CAFE_COORDS.lat,
   frontend/src/views/CheckoutV2View.vue:503:    SANGRAY_CAFE_COORDS.lng,
   ```
   *(Hanya digunakan untuk menghitung estimasi jarak Haversine lokal sebelum quote server datang; payload `POST /checkout` menggunakan `guestStore.profile.latitude/longitude` yang tervalidasi oleh `hasValidDeliveryPin`.)*
2. **Zona waktu WIB (`Asia/Jakarta` & `hourCycle: 'h23'`) di `v2OperationalStorage.ts`:**
   ```
   frontend/src/utils/v2OperationalStorage.ts:286:    timeZone: 'Asia/Jakarta',
   frontend/src/utils/v2OperationalStorage.ts:292:    hourCycle: 'h23',
   ```
3. **Hardcode `MAX_CAFE_COURIER_DISTANCE_M` bersih di seluruh `frontend/src/`:**
   ```
   NONE (CLEAN)
   ```
4. **Server-first review di `v2OrderReviewStorage.ts` & `V2OrderReviewModal.vue`:**
   - `saveOrderReview` pada `submitOrderReviewToApi` (`v2OrderReviewStorage.ts:428`) hanya dieksekusi setelah `await request('/orders/.../review?token=...', { method: 'POST' })` berhasil (`2xx`).
   - `V2OrderReviewModal.vue` memeriksa `if (!result.synced || !result.review)` sebelum mengunci atau menutup modal.

---

## 3. Checklist SOP `role-frontend`
- [x] Membaca `role-frontend/SKILL.md`, `docs/conventions.md`, serta kontrak backend aktual (`pricing.dto.ts`, `pricing.module.ts`, `pricing.service.ts`, `operations.module.ts`, `orders.dto.ts`, `orders.module.ts`, `orders.repository.ts`, `promotions.helper.ts`, `promotions.dto.ts`).
- [x] Menggunakan kembali sub-komponen checkout & modal yang ada tanpa duplikasi.
- [x] Mematuhi anti-AI-slop, `tabular-nums` pada nominal/slot, `role="alert"` pada error banner, serta tombol semantik `<button>`.
- [x] Verifikasi `vue-tsc -b && vite build` lulus (`exit 0`).
- [x] `CHANGELOG.md` dan tracker `docs/reports/2026-11-24-master-fix-roadmap.md` diperbarui.
