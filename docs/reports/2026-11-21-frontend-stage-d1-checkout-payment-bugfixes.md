# Laporan Pengerjaan Tahap D1: Bugfix Kritis Transaksi (`CheckoutV2View`, `PaymentV2View`) & Radius Default Kurir Kafe 1 km

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-21
- **Handoff Acuan:** [087-asisten-to-frontend-stage-d1-checkout-payment-bugfixes.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/087-asisten-to-frontend-stage-d1-checkout-payment-bugfixes.md)
- **Audit Acuan:** [2026-11-21-inspektur-stage-a2-customer-transaction.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-21-inspektur-stage-a2-customer-transaction.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code 0)

---

## 1. Ringkasan Perubahan per Berkas

### A. [v2OperationalStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts)
- **Default Radius Kurir Kafe 1 km:** Mengubah `DEFAULT_DELIVERY_OPERATIONS.courierMaxDistanceKm` dari `3` menjadi `1` km ([v2OperationalStorage.ts:93](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts#L91-L94)).
- **Proteksi `QuotaExceededError`:** Menambahkan `isQuotaExceededError()` dan `safeLocalStorageSetItem()` yang mengembalikan `{ ok, isQuotaExceeded, error }` serta mencatat `console.warn` saat penulisan `localStorage` gagal, lalu menghubungkannya ke `writeRawItem()` tanpa memutus kompatibilitas pemanggil eksisting ([v2OperationalStorage.ts:134-169](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OperationalStorage.ts#L134-L169)).

### B. [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) & Sub-komponen `components/v2/checkout/`
1. **Blokir Pilihan & Submit di Luar Radius Kurir Kafe & Estimasi GoSend:**
   - Menambahkan `gosendMaxDistanceKm`, `isInGoSendRange`, `isCafeCourierSelectable`, dan `isGoSendSelectable`, serta `watchEffect` yang otomatis memindahkan pilihan ke `gosend_estimate` (jika dalam radius) atau `pickup` bila lokasi berada di luar radius ([CheckoutV2View.vue:211-244](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L211-L244)).
   - Menambahkan validasi radius Kurir Kafe, radius Estimasi GoSend, status aktif layanan, dan status aktif metode pembayaran di `handleSubmitCheckout()` ([CheckoutV2View.vue:659-708](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L659-L708)).
   - Menonaktifkan kartu Kurir Kafe & Estimasi GoSend di [CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue#L150-L310) lengkap dengan badge `"Di Luar Radius"` dan pesan *"Melebihi batas radius Kurir Kafe / Estimasi GoSend (maks X km)"*.
2. **Sinkronisasi Pengaturan Antar-Tab & Reactive Clock:**
   - Mengganti listener promo-only menjadi `refreshAllCheckoutSettings()` yang menyinkronkan `v2Promos`, `deliveryOps`, `paymentOps`, dan `nowTick` pada event `focus` & `storage` ([CheckoutV2View.vue:53-112](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L53-L112)).
   - Menambahkan reactive clock `nowTick` (interval 60 detik, dibersihkan di `onUnmounted`) yang diteruskan ke `isTimeWithinOperationalWindow()` dan `getActiveGoSendFee()`.
3. **Validasi COD Custom, Exit-Intent Timer, Double-Submit, & `BigInt` Safety:**
   - Menambahkan `codValidationError` di [CheckoutV2View.vue:584-603](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L584-L603), menampilkan error inline di [CheckoutPaymentSummarySection.vue:146-162](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPaymentSummarySection.vue#L146-L162), dan memblokir submit bila nominal COD `< grandTotal`.
   - Memanggil `stopExitIntentTimer()` di dalam `dismissExitIntentModal()` ([CheckoutV2View.vue:508-512](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L508-L512)).
   - Menambahkan guard `hasSubmittedOrder.value` dan `await router.push(...)` di `handleSubmitCheckout()` untuk mencegah double-submit ([CheckoutV2View.vue:639-875](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L639-L875)).
   - Menggunakan sanitasi integer aman `toSafePositiveInt()` / `toSafeQuantityBigInt()` sebelum `BigInt(quantity)` di [CheckoutV2View.vue:605-609](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L605-L609) & [CheckoutCartUpsellSection.vue:79-83](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutCartUpsellSection.vue#L79-L83), serta menyertakan `straightLineDistanceM` di `pendingSnapshot` ([CheckoutV2View.vue:784-787](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue#L784-L787)).
4. **Penyeragaman Istilah (`docs/glossary.md`):**
   - `'Ambil Mandiri'` → `'Ambil Sendiri'` ([CheckoutFulfillmentSection.vue:48-78](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue#L48-L78))
   - `'Langsung diracik barista'` → `'Langsung disiapkan dapur'` ([CheckoutFulfillmentSection.vue:323](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue#L323))
   - `'GoSend Instant'` / `'GoSend'` → `'Estimasi GoSend'` ([CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutFulfillmentSection.vue), [CheckoutPaymentSummarySection.vue:175](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPaymentSummarySection.vue#L175), [CheckoutPaymentSheet.vue:106](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/checkout/CheckoutPaymentSheet.vue#L106)).

### C. [PaymentV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue)
1. **Fix State QRIS Setelah Submit:**
   - Memperbaiki `isExpired` agar tidak pernah menjadi `true` ketika `isOrderPaidOrSubmitted` bernilai `true` (mencegah false-expired screen pada QRIS).
   - Menghentikan countdown (`stopCountdown()`) pada submit maupun saat load order yang sudah tersubmit/terbayar, memblokir double-submit QRIS di `handleSubmitPayment()`, dan menampilkan kartu status *"Konfirmasi pembayaran terkirim — Menunggu verifikasi kasir"* + CTA menuju `/tracking/:id` ([PaymentV2View.vue:113-163](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L113-L163), [PaymentV2View.vue:713-753](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L713-L753)).
2. **Validasi Bukti Bayar Sesuai Kontrak:**
   - Menggunakan `getStoredPaymentProofsMap()`, `findPaymentProofForOrder()`, dan `isValidPaymentProofRecord()` dari [v2OrderHelper.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2OrderHelper.ts) sehingga objek kosong `{}` tidak lagi dianggap bukti bayar valid ([PaymentV2View.vue:315-326](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L315-L326)).
3. **Proteksi `QuotaExceededError` & Hapus Silent Demo Fallback:**
   - Membungkus penyimpanan bukti bayar & pending payment menggunakan `safeLocalStorageSetItem()` dengan `try/catch` + pesan error/toast ramah bila storage penuh ([PaymentV2View.vue:498-580](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L498-L580)).
   - Menghapus silent fallback ke `buildDemoOrder` untuk `orderId` tak dikenal; hanya aktif untuk mode demo eksplisit (`demo-qris` / `demo-transfer`), selebihnya menampilkan empty/not-found state dengan tombol ke `/pesanan` & `/` ([PaymentV2View.vue:299-310](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L299-L310), [PaymentV2View.vue:645-681](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L645-L681)).
4. **Hardening Clipboard, Cleanup Timer, `BigInt` Safety, & Istilah Glossary:**
   - Membungkus `navigator.clipboard.writeText` dalam `try/catch` dan membersihkan `copyResetTimer` di `onUnmounted()` ([PaymentV2View.vue:461-482](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L461-L482)).
   - Mengamankan `handleReorder()` dengan `toSafeBigIntAmount()` terhadap `NaN`.
   - Menyeragamkan `'antrean seduh'` → `'antrean dapur'` ([PaymentV2View.vue:782](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentV2View.vue#L782)).

---

## 2. Bukti Verifikasi

1. **Type-Check & Production Build (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **Exit code 0**, `✓ 2402 modules transformed.`, `✓ built in 14.65s`.
   - Ukuran chunk terdampak:
     - `CheckoutV2View-C8Caynk3.js`: `62.67 kB` (gzip `16.64 kB`)
     - `PaymentV2View-CRuwF3M6.js`: `35.42 kB` (gzip `10.79 kB`)
     - `v2OperationalStorage-TqZQnP9B.js`: `10.18 kB` (gzip `2.90 kB`)
2. **Audit Grep Istilah Terlarang:**
   - Perintah: `grep -rnE "Ambil Mandiri|diracik|barista|GoSend Instant|antrean seduh" frontend/src/views/CheckoutV2View.vue frontend/src/views/PaymentV2View.vue frontend/src/components/v2/checkout/ frontend/src/components/v2/payment/`
   - Hasil: **`CLEAN: 0 forbidden glossary terms`**.
3. **CHANGELOG Discipline:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) telah diperbarui pada bagian `[Unreleased] -> ### Diperbaiki`.
