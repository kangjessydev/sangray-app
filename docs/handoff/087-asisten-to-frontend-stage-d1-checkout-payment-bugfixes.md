---
id: 087-asisten-to-frontend-stage-d1-checkout-payment-bugfixes
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 087: Tahap D1 — Bugfix Kritis Transaksi (`CheckoutV2View`, `PaymentV2View`) & Radius Default Kurir Kafe 1 km

## Konteks
Berdasarkan hasil Audit Tahap A2 (`docs/reports/2026-11-21-inspektur-stage-a2-customer-transaction.md`) dan catatan user (`courierMaxDistanceKm` default 1 km), setelah struktur modular `CheckoutV2View` & `PaymentV2View` dirapikan di Tahap C4, sekarang kita bereskan seluruh temuan bug kritis/tinggi pada alur transaksi Customer.

## Ruang Lingkup Tahap D1

### 1. `frontend/src/utils/v2OperationalStorage.ts`
- Ubah default `courierMaxDistanceKm` pada `DEFAULT_DELIVERY_OPERATIONS` dari `3` menjadi **`1`** km (sesuai kesepakatan operasional user; Admin tetap bisa mengubahnya kapan saja di `AdminAccountV2View`).
- Lindungi penulisan `localStorage.setItem` agar tidak diam-diam menelan `QuotaExceededError` tanpa indikasi (atau return `boolean` / lempar error terkontrol bila penyimpanan gagal, tanpa merusak pemanggil eksisting).

### 2. `frontend/src/views/CheckoutV2View.vue` (dan sub-komponennya di `components/v2/checkout/` seperlunya)
- **Blokir Pilihan & Submit di Luar Radius Kurir Kafe & GoSend:**
  - Jika lokasi pengantaran sudah diset (`distanceM !== null`) dan `distanceM > deliveryOps.courierMaxDistanceKm * 1000`: **disable** opsi Kurir Kafe (tampilkan pesan jelas *"Melebihi batas radius Kurir Kafe (maks X km)"*) dan otomatis pindahkan pilihan ke `gosend_estimate` (jika dalam radius GoSend) atau `pickup`.
  - Jika `distanceM > deliveryOps.gosendMaxDistanceKm * 1000`: **disable** opsi `gosend_estimate` (tampilkan pesan *"Melebihi batas radius Estimasi GoSend (maks X km)"*) dan cegah submit delivery jika metode pengiriman terpilih tidak valid/di luar radius.
- **Sinkronisasi Pengaturan Antar-Tab & Reaktivitas Jam Aktif / Peak Fee:**
  - Refresh `deliveryOps` & `paymentOps` (bukan hanya `v2Promos`) pada event `focus` & `storage`.
  - Gunakan reactive clock ref (`nowTick` diperbarui tiap 60 detik dengan cleanup di `onUnmounted`) agar `isTimeWithinOperationalWindow` & `getActiveGoSendFee` (peak hour) reaktif, bukan ter-cache sejak mount.
- **Validasi COD Custom & Exit-Intent Timer & Double-Submit:**
  - Jika COD memilih nominal `custom` dan `codCashAmount < grandTotal`: tampilkan peringatan/validasi error yang jelas (jangan diam-diam diabaikan!).
  - Panggil `stopExitIntentTimer()` di dalam `dismissExitIntentModal()` dan `onUnmounted()`.
  - `await router.push(...)` saat selesai submit checkout agar tap ganda tidak memicu error `"Keranjang masih kosong"`.
  - Hindari `BigInt(i.quantity)` mentah pada nilai non-integer (gunakan sanitasi integer aman), dan sertakan `straightLineDistanceM` pada `pendingSnapshot` sesuai kontrak.
- **Seragamkan Istilah (`docs/glossary.md`):**
  - `'Ambil Mandiri'` -> `'Ambil Sendiri'`
  - `'Langsung diracik barista'` -> `'Langsung disiapkan dapur'`
  - `'GoSend Instant'` / `'GoSend'` (pada label metode) -> `'Estimasi GoSend'`

### 3. `frontend/src/views/PaymentV2View.vue` (dan sub-komponennya di `components/v2/payment/` seperlunya)
- **Fix State QRIS Setelah Submit:**
  - Setelah user klik *"Saya Sudah Bayar"* pada QRIS (`hasSubmittedPayment === true`), hentikan countdown (`stopCountdown()`), nonaktifkan tombol submit agar tidak bisa double-submit, dan tampilkan status jelas *"Konfirmasi pembayaran terkirim — Menunggu verifikasi kasir"* + tombol menuju Tracking (`/tracking/:id`) sehingga tidak pernah masuk layar *"Waktu Habis — Pesanan dibatalkan otomatis"*.
- **Validasi Bukti Bayar Sesuai Kontrak (`v2-order-syntax-contract.md`):**
  - Gunakan `isValidPaymentProofRecord` dari `@/utils/v2OrderHelper` (jangan pakai `Boolean(submittedProof)` yang menganggap `{}` kosong sebagai bukti valid).
- **Proteksi `QuotaExceededError` & Hapus Fallback Silent Demo:**
  - Bungkus `localStorage.setItem` saat upload bukti transfer dalam `try/catch` dengan toast error ramah jika storage penuh (jangan crash uncaught!).
  - Jika `orderId` tidak ditemukan di `localStorage` (dan bukan mode demo eksplisit), tampilkan empty/not-found state yang jujur dengan tombol kembali ke `/pesanan` atau `/` (jangan diam-diam memuat `SG-20261117-DEMO1` yang bisa di-submit!).
  - Bungkus `navigator.clipboard.writeText` dengan `try/catch`, bersihkan `setTimeout` di `onUnmounted()`, dan seragamkan `'antrean seduh'` -> `'antrean dapur'`.

## Verifikasi Tahap D1
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-d1-checkout-payment-bugfixes.md`.
