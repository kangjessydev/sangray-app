---
id: 079b-asisten-to-frontend-phase5b-admin-orders-refactor
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 079b: Fase 5B — Refactor & Sinkronisasi Kontrak pada `AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue`

## Konteks
Fase 5A (`079a`) telah menyediakan helper bersama di `adminOrderHelpers.ts` (`formatCancellationReason`, `getCompletionNote`, `getOrderPaymentProofUrl`, `syncOrderPatchToCustomerStorage`, safe date helpers).
Pada Fase 5B ini, selesaikan temuan Audit Fase 2 pada kedua halaman Admin Order (`AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue`).

## Ruang Lingkup (2 File)

### 1. `frontend/src/views/AdminOrdersV2View.vue`
- **Hapus Duplikasi Helper:** Impor `formatCancellationReason`, `getCompletionNote`, `getOrderPaymentProofUrl`, dan `syncOrderPatchToCustomerStorage` dari `@/utils/adminOrderHelpers`.
- **Sinkronisasi State & Kontrak:**
  - Pastikan setiap perubahan status / ETA (`prepEstimateMinutes`) / pembatalan / penyelesaian di `AdminOrdersV2View.vue` memanggil `syncOrderPatchToCustomerStorage(...)` agar `localStorage` Customer ikut terupdate.
  - Samakan aksi GoSend selesai (`completed`): set `paymentStatus = 'paid'` (konsisten dengan `AdminOrderDetailV2View`) dan catat entri di `statusHistories`.
  - Pastikan kalkulasi angka (total pendapatan/subtotal/diskon) aman dari `NaN` sebelum masuk ke `formatRupiah` / `formatCompactRupiah`.
- **Seragamkan Istilah Food-Delivery:**
  - `Orderan` -> `Pesanan`
  - `Diracik` / `Racik` / `Barista` / `Bar & Kitchen` -> `Disiapkan` / `Dapur`
  - `Menunggu Kurir Kafe` / `Sedang Diantar Kurir` konsisten dengan `v2OrderHelper` / `glossary.md`.

### 2. `frontend/src/views/AdminOrderDetailV2View.vue`
- **Hapus Duplikasi Helper:** Impor `formatCancellationReason`, `getCompletionNote`, `getOrderPaymentProofUrl`, `syncOrderPatchToCustomerStorage`, dan `safeFormatDateWib` (guard `Invalid Date` pada `formatDate`).
- **Sinkronisasi Kontrak & Fitur ETA:**
  - Ganti pembacaan `order.value?.discountAmount` menjadi `order.value?.productDiscountTotal` sesuai `v2-order-syntax-contract.md` (dengan fallback aman bila data lama).
  - Tambahkan pilihan **`prepEstimateMinutes`** (`10, 15, 20, 30` menit) saat Admin memproses/memulai menyiapkan pesanan (`preparing`), sejajar dengan `AdminOrdersV2View.vue`.
  - Pada aksi GoSend (`gosendDriverNote`), simpan catatan ke payload/order dan panggil `syncOrderPatchToCustomerStorage(...)` untuk setiap update status.
- **Seragamkan Istilah Food-Delivery:**
  - `Diracik` / `Barista` / `Bar & Kitchen` -> `Disiapkan` / `Dapur`.

## Verifikasi Fase 5B
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Jalankan `grep -inE "diracik|barista|bar & kitchen|orderan|di bar"` pada kedua file dan pastikan tidak ada sisa istilah lama.
- Perbarui `CHANGELOG.md` dan tulis laporan ke `docs/reports/2026-11-20-frontend-phase5b-admin-orders-refactor.md`.
