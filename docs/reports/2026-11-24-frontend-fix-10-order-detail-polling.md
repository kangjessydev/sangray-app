# Laporan Eksekusi Fix-10 — Frontend Admin Order Detail & KDS/Kurir/Tracking Polling Hygiene

- **Tanggal:** 2026-11-24
- **Peran:** `role-frontend`
- **Fase Roadmap:** **Fix-10** (Gelombang 5 — **P0**) dari [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md)
- **Temuan yang Ditutup:** `F-C02`, `F-H06` (polling stop), `F-H13` (FE `paymentStatus` & COD konfirmasi), `F-H24`, `F-M09` (FE `cancellationReason`), `F-M25`, `F-M29` (`CourierV2View` Bearer kosong)

---

## 1. Ringkasan Perubahan per File

### 1.1 [AdminOrderDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailV2View.vue)
- **F-C02 (`CRITICAL`):**
  - Menghapus seluruh pengecekan `!authStore.token` dan header `Authorization: Bearer ...` pada `fetchOrderDetail()`, `updateStatus()`, `handleConfirmCancel()`, dan `confirmPayment()` (`L173-L406`) — autentikasi staf kini otomatis menggunakan `HttpOnly` cookie (`credentials: 'include'` di `client.ts`).
  - Mengganti pengecekan `err?.status === 401` menjadi `err instanceof ApiError && err.statusCode === 401` (`L25`, `L195`, `L277`, `L342`, `L398`) dan memanggil `authStore.clearSession(true)`.
  - Menambahkan `detailAbortController` (`AbortController`) pada `fetchOrderDetail()` dan membersihkan pada `onUnmounted()` (`L161`, `L181-L183`, `L536-L538`).
- **F-M09:** Mengirim `cancellationReason: note` bersama `status: 'cancelled'` dan `note` pada `handleConfirmCancel()` (`L320-L327`).
- **F-H13:** Menggunakan respons otoritatif server (`updated?.status`, `updated?.paymentStatus`, `updated?.prepEstimateMinutes`, `updated?.updatedAt`) saat menyinkronkan state lokal dan customer storage pada `updateStatus()` (`L252-L273`), `handleConfirmCancel()` (`L320-L337`), dan `confirmPayment()` (`L376-L393`), tanpa hardcode `paymentStatus = 'paid'`.

### 1.2 [AdminOrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrdersV2View.vue)
- **F-H24 & F-H06:**
  - Memisahkan flag `isFetchingOrders` dari `isLoadingOrders` (`L87`) agar silent polling tidak tumpang tindih dengan initial load maupun sesama silent poll.
  - Menambahkan `fetchOrdersController` (`AbortController`), flag `pollingStoppedDueToAuth`, helper `stopPolling()`, dan `handleVisibilityChange()` (`L118-L137`, `L222-L287`, `L543-L586`).
  - Menghentikan polling (`stopPolling()`) segera saat menerima `err instanceof ApiError && err.statusCode === 401` (`L267-L271`).
  - Menerapkan guard `document.visibilityState === 'hidden'` pada interval polling & focus handler, serta refresh ringan saat tab kembali `visible` (`L543-L570`).
- **Kompatibilitas `Fix-6` (`hasPaymentProof`):**
  - Mengenali `order.hasPaymentProof || getOrderPaymentProofUrl(order)` untuk badge `Ada Bukti` di daftar KDS (`L1322`).
  - Melakukan lazy-fetch `GET /admin/orders/:id` (dengan `AbortController`) saat `openPaymentVerifySheet()` dibuka untuk order yang `hasPaymentProof === true` namun `paymentProofUrl` belum terisi dari list endpoint (`L605-L640`).

### 1.3 [CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue)
- **F-M29:** Menghapus seluruh header `Authorization: Bearer ...` kosong dan pengecekan `authStore.token` pada `fetchCourierOrders()` (`L404-L459`) dan `updateDeliveryStatus()` (`L554-L621`).
- **F-H24 & F-H06:**
  - Menambahkan `isFetching` terpisah dari `loading`, `courierAbortController` (`AbortController`), `pollingStoppedDueToAuth`, `stopPolling()`, guard `document.visibilityState === 'hidden'`, dan listener `visibilitychange` (`L65-L88`, `L404-L459`, `L723-L756`).
  - Menghentikan polling segera saat `err instanceof ApiError && err.statusCode === 401` (`L441-L445`, `L607-L611`).
- **F-H13:**
  - Mengirim `codCashConfirmed: true` pada payload `PATCH /admin/orders/:id/status` saat kurir menyelesaikan pengantaran COD dan mencentang konfirmasi tunai diterima (`L565-L571`, `L670-L681`).
  - Menyinkronkan `status` dan `paymentStatus` memakai respons server (`serverUpdated?.paymentStatus ?? updatedOrder?.paymentStatus`) tanpa hardcode `'paid'` (`L589-L600`).

### 1.4 [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue)
- **F-H06 & Polling Hygiene:**
  - Mengimpor `ApiError` (`L29`), menambahkan `trackingAbortController` (`AbortController`) dan `pollingStoppedDueToTerminalError` (`L85-L95`).
  - Memperluas `isTerminalOrderStatus()` untuk mencakup `completed`, `cancelled`, dan `payment_expired` (`L150-L157`).
  - Menghentikan polling otomatis (`stopPolling()` + `pollingStoppedDueToTerminalError = true`) saat menerima `401` atau `404` (`err instanceof ApiError && (err.statusCode === 401 || err.statusCode === 404)`), termasuk pada silent polling (`L251-L263`).
  - Menambahkan guard `document.visibilityState === 'hidden'` pada `handleWindowFocus()` serta listener `visibilitychange` (`L624-L664`).

### 1.5 [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue)
- **F-M25:**
  - Membatasi auto-refresh (mount & `window.focus`) HANYA untuk pesanan non-terminal (`!isTerminalOrderStatus(o.status)`, mengecualikan `completed`, `cancelled`, dan `payment_expired`) (`L302-L307`, `L347-L353`).
  - Menerapkan batch concurrency limit `SYNC_BATCH_CONCURRENCY = 3` dengan `AbortController` (`refreshAbortController`) serta guard `isSyncingOrders` & `document.visibilityState === 'hidden'` (`L303`, `L331-L426`, `L486-L495`).
  - Menampilkan banner error ringan (`role="alert"`) dengan tombol `Coba Lagi` ketika sebagian atau seluruh penyegaran status pesanan gagal (`L854-L875`).

---

## 2. Bukti Verifikasi

1. **Typecheck & Production Build (`cd frontend && npm run build`):**
   - `vue-tsc -b && vite build` -> **Exit code `0`** (`✓ 2405 modules transformed`, `✓ built in 15.23s`).
   - Seluruh 5 chunk view terbangun bersih:
     - `AdminOrderDetailV2View-CXH69YFS.js` (`37.15 kB | gzip: 10.28 kB`)
     - `AdminOrdersV2View-YiXSdVTp.js` (`35.64 kB | gzip: 10.21 kB`)
     - `CourierV2View-DqkPDVpm.js` (`38.06 kB | gzip: 11.01 kB`)
     - `TrackingV2View-Ok7qi9-Z.js` (`35.03 kB | gzip: 10.46 kB`)
     - `OrdersV2View--bg9cg1D.js` (`30.68 kB | gzip: 9.77 kB`)
2. **Grep sisa `authStore.token` & `Bearer `:**
   - Perintah: `grep -rn "authStore\.token\|Bearer " frontend/src/views/AdminOrderDetailV2View.vue frontend/src/views/CourierV2View.vue`
   - Hasil: **0 baris cocok** (`exit 0` tanpa output).
3. **Grep sisa `err?.status`:**
   - Perintah: `grep -rnE "err\?\.status\b" frontend/src/views/AdminOrderDetailV2View.vue frontend/src/views/AdminOrdersV2View.vue frontend/src/views/CourierV2View.vue frontend/src/views/TrackingV2View.vue`
   - Hasil: **0 baris cocok** (`exit 0` tanpa output).

---

## 3. Catatan Handoff ke Fase Berikutnya (`Fix-11`)
- `Fix-10` menutup seluruh temuan P0 Gelombang 5 (`Fix-9` + `Fix-10` kini `DONE`).
- Lanjut ke **Fix-11** (Gelombang 6 — FE): Upload Bukti Bayar, QRIS, Invoice API/QR Lokal & Pesan Lagi (`PaymentV2View.vue`, `PaymentBankTransferCard.vue`, `InvoiceV2View.vue`, `AdminOrderReceiptSheet.vue`, dll.).
