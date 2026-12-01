---
id: 075-asisten-to-frontend-fix-floating-bar-detection
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 075: Fix Deteksi Floating Active Order Bar untuk Status "Menunggu Verifikasi Kasir"

## Akar Masalah
Saat user klik **"Sudah Bayar"** di `PaymentV2View.vue`, `updatedOrder` disimpan ke `localStorage` dengan `status: 'awaiting_payment'` + `paymentSubmittedAt` (dan entri di `sangray_v2_payment_proofs`), serta belum memanggil `notifyV2OrdersUpdated()`.
Sementara `getActivePaidOrders()` di `frontend/src/utils/v2OrderReviewStorage.ts` hanya mengecek `ACTIVE_PAID_ORDER_STATUSES` (`placed`, `confirmed`, `preparing`, `ready`, `delivering`, `awaiting_verification`), sehingga pesanan yang baru dibayar dan sedang menunggu verifikasi kasir tidak terdeteksi oleh `V2FloatingOrderBar`.

## Perbaikan (Maks 3 File)
1. **`frontend/src/utils/v2OrderReviewStorage.ts`:**
   - Tambahkan `paymentSubmittedAt?: string` dan `paymentProofUrl?: string | null` pada `V2StoredOrder`.
   - Baca juga `sangray_v2_payment_proofs` di `getStoredUserOrders()` / `getActivePaidOrders()`.
   - Anggap sebuah order aktif sudah dibayar jika:
     - `isActivePaidOrderStatus(order.status)` bernilai `true`, **ATAU**
     - `order.status === 'awaiting_payment'` DAN bukti/konfirmasi bayar sudah dikirim (`Boolean(order.paymentSubmittedAt || order.paymentProofUrl)` atau ada entri di `sangray_v2_payment_proofs` untuk `order.orderNumber` / `order.id`).
   - Pastikan juga saat `order` seperti itu terdeteksi, ada helper/field atau status efektif sehingga UI menampilkan label `"Menunggu Verifikasi Kasir"`.
2. **`frontend/src/components/v2/V2FloatingOrderBar.vue`:**
   - Pastikan jika `order.status === 'awaiting_payment'` (yang lolos filter sudah bayar), teks yang tampil di bar adalah `"Menunggu Verifikasi Kasir"` (bukan fallback generik).
3. **`frontend/src/views/PaymentV2View.vue`:**
   - Panggil `notifyV2OrdersUpdated()` setelah `syncUserOrdersEntry(updatedOrder)` di `handleSubmitPayment()` agar `V2FloatingOrderBar` di `App.vue` langsung reaktif memperbarui daftar pesanan aktif dalam tab yang sama.

## Verifikasi
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` dan tulis laporan ke `docs/reports/2026-11-20-frontend-fix-floating-bar-detection.md`.
