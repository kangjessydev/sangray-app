# Brief Handoff: Tahap 1B — Penyeragaman Kontrak Sintaks V2 (Sisi Admin & Kurir)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (lanjutan dari Tahap 1A, mengacu pada `docs/contract/v2-order-syntax-contract.md`)

## Acuan Wajib
Baca `docs/contract/v2-order-syntax-contract.md` sebelum mengedit. Semua field dan enum wajib mengikuti kontrak baku tersebut.

## Ruang Lingkup Perubahan (Tahap 1B: Sisi Admin & Kurir)

### 1. `frontend/src/views/AdminOrdersV2View.vue`
- **Pengiriman (`delivery.deliveryType`):** gunakan `getOrderDeliveryType(order)` dari `@/utils/adminOrderHelpers` untuk mendeteksi `gosend_estimate` vs `cafe_courier` (menggantikan pembacaan langsung `order.deliveryType` atau pengecekan `'gosend'`).
- **Pembatalan (`cancellationReason`):** baca dan tulis `order.cancellationReason` (bukan `order.cancelReason`). Pastikan kartu riwayat menampilkan keterangan yang ramah jika bernilai `'payment_expired'` (mis. `'Batas waktu pembayaran habis (Expired otomatis)'`).
- **Riwayat Status & Catatan Selesai:** catat penyelesaian order (`completed`) ke `order.statusHistories` (`{ id, newStatus: 'completed', note, createdAt }`) dan tampilkan catatan penyelesaian di kartu riwayat dari `statusHistories` terakhir (dengan fallback aman bila perlu, tanpa bergantung pada kolom non-DB `completionNote`).
- **Pembayaran (`paymentStatus` & `paymentMethodCodeSnapshot`):** pastikan `verifyPaymentConfirm` mengubah `paymentStatus = 'paid'` dan `status = 'confirmed'` (atau jika di alur demo Admin langsung siap diracik `'confirmed'`/`'placed'`, pastikan transisi `confirmed` -> `preparing` & modal `Terima Pesanan` tetap mulus; sesuai `v2-order-syntax-contract.md`, konfirmasi bayar API mengarah ke `'confirmed'`, atau bila di UI ingin tetap bisa diterima di tab Pesanan Baru, pastikan filter `Pesanan Baru` / KPI `newCount` menangani `'placed'` dan `'confirmed'`).
- **Lengkapi Modal `Terima Pesanan` (`isAcceptOrderSheetOpen`):** tampilkan juga badge metode pembayaran (`COD` / `QRIS` / `Transfer Bank`) serta info pecahan/kembalian COD (`codPaidAmount`, `codChangeAmount`, `isExactCash`) di ringkasan modal agar konsisten dengan kartu & detail.

### 2. `frontend/src/views/AdminOrderDetailV2View.vue`
- **Pengiriman (`delivery.deliveryType`):** gunakan `getOrderDeliveryType(order)` dari `@/utils/adminOrderHelpers` untuk `isGoSendOrder` & `isCafeCourierOrder`.
- **Addons (`addonGroupNameSnapshot` & `addonNameSnapshot`):** pada `getKitchenOptionRows(item)`, utamakan membaca `addon?.addonGroupNameSnapshot` dan `addon?.addonNameSnapshot` (dengan fallback `groupNameSnapshot`/`optionNameSnapshot`).
- **Pembatalan (`cancellationReason`):** baca dan tulis `order.cancellationReason` (bukan `order.cancelReason`), dengan tampilan ramah untuk `'payment_expired'`.
- **Catatan Selesai:** simpan dan baca catatan selesai melalui `statusHistories` (`note`), bukan hanya `completionNote`.
- **Konfirmasi Pembayaran (`confirmPaymentPaid`):** samakan dengan kontrak (`paymentStatus = 'paid'`, `status = 'confirmed'` bila sebelumnya `awaiting_payment`).

### 3. `frontend/src/views/CourierV2View.vue`
- **Filter & Pengiriman:** gunakan `getOrderDeliveryType(o)` dari `@/utils/adminOrderHelpers` pada `isValidCafeCourierOrder` (`o.orderType === 'delivery' && getOrderDeliveryType(o) === 'cafe_courier' && o.status !== 'awaiting_payment'`).
- **Data Demo `DEMO_COURIER_ORDERS`:** perbarui agar patuh pada `v2-order-syntax-contract.md`:
  - `delivery: { deliveryType: 'cafe_courier', deliveryTimingType: 'asap' | 'scheduled' }`
  - `cancellationReason` (bukan `cancelReason`)
  - `paymentStatus: 'unpaid'` untuk `cash` dan `'paid'` untuk non-cash siap antar
  - `addons` memakai `addonGroupNameSnapshot` & `addonNameSnapshot`
  - Catatan selesai di `statusHistories[].note` (bukan hanya `completionNote`).
- **Pembacaan Field Kontrak:** pastikan template/helper di `CourierV2View.vue` membaca `addonNameSnapshot` (fallback `optionNameSnapshot`), `cancellationReason`, dan `statusHistories`.

## Batasan
- Hanya ubah 3 file di atas (`AdminOrdersV2View.vue`, `AdminOrderDetailV2View.vue`, `CourierV2View.vue`).
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
